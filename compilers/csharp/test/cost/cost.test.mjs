import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { join, resolve } from "node:path";
import { application, moduleSource, sdkTargets } from "../support/project.mjs";
import { host } from "../../build/command-package.mjs";
import { groups, probes } from "./cases.mjs";

const read = path => readFileSync(path, "utf8");

// Each zero-argument probe occupies one source line. Bind by the ordinary source map.
// A change in mapping must fail here rather than silently measuring a different routine.
function driver(code, rows) {
    const methods = [
        ...code.matchAll(
            /internal static [^\n()]+ (probe\w+)\((?:[\w@.:]+ (__executor))?\)\s*\{([\s\S]*?)#line default/g,
        ),
    ];
    let needsExecutor = false;
    const calls = rows.map(row => {
        const expected = "probe" + row.name[0].toUpperCase() + row.name.slice(1);
        const matches = methods.filter(
            match => match[1] === expected && new RegExp("#line " + row.line + "\\s").test(match[3]),
        );
        assert.equal(matches.length, 1, row.name + " must have one emitted probe");
        const caller = matches[0][2] ?? "";
        needsExecutor ||= caller !== "";
        let generated = `M0.${matches[0][1]}(${caller})`;
        if (row.waits) {
            generated = row.sequence ? `Complete(${generated})` : generated + ".Wait(caller).GetResult()";
        }
        const check = call => (row.sequence ? `Checked(${call}, ${row.turns}, ${row.sum}L)` : call);
        const pair = `        Pair("${row.name}", () => ${check(generated)}, () => ${check(row.hand)});`;
        if (row.name !== "labelledBreak") {
            return pair;
        }
        return (
            pair +
            `\n        Pair("countedBreak", () => ${generated}, () => Hand.CountedBreak(${groups.operations.labelledBreak}));`
        );
    });
    const probes = calls.join("\n");
    const run = needsExecutor
        ? `        using var owner = new global::Tsonic.Platform.Executor();
        owner.enter(__executor => {
${probes}
        });`
        : probes;
    const body = rows.some(row => row.waits && !row.sequence)
        ? `        var caller = new Execution<Unit, PlainItems<Unit>>();
${run}`
        : run;
    return `using Tsonic.Generated;
${rows.some(row => row.waits) ? "using Tsonic.Runtime;\n" : ""}using M0 = global::Tsonic.Generated.M0;
namespace Cost;
internal static partial class Measure
{
    public static int Main()
    {
${body}
        return failures;
    }
}
`;
}

for (const group of Object.keys(groups)) {
    test("cost relative to handwritten C# for " + group, () => {
        const dir = join(import.meta.dirname, group);
        const cwd = temporaryDirectory("csharp-cost-");
        const shared = join(host, "../../tests/cost");
        const source = read(join(shared, group + ".ts"));
        const rows = probes(group, source);
        const lines = source.split("\n");
        for (const row of rows) {
            row.line = lines.push(row.definition);
        }
        const entry = rows.some(row => row.waits) ? "async function main(): Task<void>" : "function main(): void";
        lines.push(`export ${entry} { ${rows.map(row => row.run).join(" ")} }`);
        mkdirSync(join(cwd, "src"));
        if (group === "waits") {
            const clock = read(join(shared, "clock.ts")).replace("native({", "native({ binds: Clock.tick,");
            writeFileSync(join(cwd, "src/clock.ts"), 'import { clock as Clock } from "./clock.cs";\n' + clock);
            copyFileSync(join(dir, "clock.cs"), join(cwd, "src/clock.cs"));
        }
        writeFileSync(join(cwd, "src/main.ts"), lines.join("\n") + "\n");
        writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
        application(cwd, { restore: false });
        const project = join(cwd, "Example.csproj");
        writeFileSync(
            project,
            read(project).replace("</PropertyGroup>", "<StartupObject>Cost.Measure</StartupObject></PropertyGroup>"),
        );
        execFileSync("dotnet", ["restore", "Example.csproj", "--disable-build-servers"], { cwd, timeout: 60000 });
        execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], {
            cwd,
            stdio: "inherit",
        });
        copyFileSync(join(dir, "Hand.cs"), join(cwd, "Hand.cs"));
        copyFileSync(join(import.meta.dirname, "Measure.cs"), join(cwd, "Measure.cs"));
        writeFileSync(join(cwd, "Driver.cs"), driver(moduleSource(cwd), rows));
        execFileSync("dotnet", ["run", "--project", project, "-c", "Release", ...sdkTargets(cwd)], {
            cwd,
            stdio: "inherit",
            env: { ...process.env, DOTNET_TieredCompilation: "0" },
        });
    });
}
