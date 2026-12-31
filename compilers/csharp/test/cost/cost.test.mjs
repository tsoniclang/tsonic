import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { join, resolve } from "node:path";
import { application, markedSource, sdkTargets } from "../support/project.mjs";
import { host } from "../../build/command-package.mjs";
import { groups, probes } from "./cases.mjs";

const read = path => readFileSync(path, "utf8");

// Each zero-argument probe occupies one source line. Bind by the ordinary source map.
// A change in mapping must fail here rather than silently measuring a different routine.
function driver(code, rows) {
    const owner = code
        .slice(0, code.search(/internal static [^\n()]+ probe\w+\(/))
        .match(/internal static class (@?\w+)/g)
        ?.at(-1)
        ?.split(" ")
        .at(-1);
    assert.ok(owner);
    const methods = [
        ...code.matchAll(
            /internal static [^\n()]+ (probe\w+)\((?:[\w@.:]+ (executor))?\)\s*\{([\s\S]*?)#line default/g,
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
        let generated = `${owner}.${matches[0][1]}(${caller})`;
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
        owner.enter(executor => {
${probes}
        });`
        : probes;
    const body = rows.some(row => row.waits && !row.sequence)
        ? `        var caller = new Execution<Unit, PlainItems<Unit>>();
${run}`
        : run;
    return `using Tsonic.Generated;
${rows.some(row => row.waits) ? "using Tsonic.Runtime;\n" : ""}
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
        if (group === "lists") {
            lines.unshift('import { byteCount } from "common:text";');
        }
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
        // This driver publishes jobs into CLR tasks even in an application with no public exports.
        if (group === "waits" && !existsSync(join(cwd, "out/csharp/runtime/async/Publication.cs"))) {
            const runtime = process.env.TSONIC_CSHARP_RUNTIME ?? resolve(import.meta.dirname, "../../runtime");
            copyFileSync(join(runtime, "async/Publication.cs"), join(cwd, "Publication.cs"));
        }
        copyFileSync(join(dir, "Hand.cs"), join(cwd, "Hand.cs"));
        copyFileSync(join(import.meta.dirname, "Measure.cs"), join(cwd, "Measure.cs"));
        writeFileSync(join(cwd, "Driver.cs"), driver(markedSource(cwd), rows));
        execFileSync("dotnet", ["run", "--project", project, "-c", "Release", ...sdkTargets(cwd)], {
            cwd,
            stdio: "inherit",
            env: { ...process.env, DOTNET_TieredCompilation: "0" },
        });
    });
}

test("a synchronous fixed array slice allocates no managed backing", () => {
    const cwd = temporaryDirectory("csharp-cost-slice-");
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `
function sumPair(data: Slice<int32>): int32 { return data[0] + data[1]; }
function sliceCost(n: int32): int32 {
    const values: int32[3] = [0, n, 2];
    return sumPair(values.slice(1, 3));
}
export function main(): void {
    if (sliceCost(5) !== 7) throw new Error("slice");
}
`,
    );
    application(cwd);
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    assert.match(markedSource(cwd), /int sumPair\((?:scoped )?global::System\.ReadOnlySpan<int> data\)/);
    writeFileSync(
        join(cwd, "SliceCost.cs"),
        `using System;
using Tsonic.Generated;
internal static class SliceCost
{
    public static int Main()
    {
        for (int i = 0; i < 1000; i++) if (main_2.sliceCost(i) != i + 2) return 1;
        long before = GC.GetAllocatedBytesForCurrentThread();
        int sum = 0;
        for (int i = 0; i < 10000; i++) sum += main_2.sliceCost(i);
        long bytes = GC.GetAllocatedBytesForCurrentThread() - before;
        if (sum != 50015000 || bytes != 0) throw new Exception($"sum {sum}, allocated {bytes} bytes");
        return 0;
    }
}
`,
    );
    execFileSync(
        "dotnet",
        ["run", "--project", "Example.csproj", "-c", "Release", "-p:StartupObject=SliceCost", ...sdkTargets(cwd)],
        { cwd, timeout: 90000 },
    );
});
