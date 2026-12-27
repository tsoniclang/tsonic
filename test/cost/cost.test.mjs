import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { application, moduleSource } from "../support/project.mjs";
import { groups, probes } from "./cases.mjs";

const read = path => readFileSync(path, "utf8");

// Each zero-argument probe occupies one source line. Bind by the ordinary source map.
// A change in mapping must fail here rather than silently measuring a different routine.
function driver(code, rows) {
    const methods = [...code.matchAll(/internal static [^\n()]+ (F\d+)\(\)\s*\{([\s\S]*?)#line default/g)];
    const calls = rows.map(row => {
        const matches = methods.filter(match => match[2].includes("#line " + row.line + " "));
        assert.equal(matches.length, 1, row.name + " must have one emitted probe");
        const wait = row.waits ? ".Wait(caller).GetResult()" : "";
        return `        Pair("${row.name}", () => M0.${matches[0][1]}()${wait}, () => ${row.hand});`;
    });
    // The immediate-task group needs one dispatcher and a caller for the ordinary Job wait.
    const body = rows.some(row => row.waits) ? `        Loop.Run(() => {
            var caller = new Execution<Unit, PlainItems<Unit>>();
${calls.join("\n")}
        });` : calls.join("\n");
    return `using Tsonic.Generated;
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

for (const group of Object.keys(groups)) test("cost relative to handwritten C# for " + group, () => {
    const dir = join(import.meta.dirname, group);
    const cwd = mkdtempSync(join(tmpdir(), "csharp-cost-"));
    const source = read(join(dir, "main.ts"));
    const rows = probes(group, source);
    const lines = source.split("\n");
    for (const row of rows) row.line = lines.push(row.definition);
    const entry = rows.some(row => row.waits) ? "async function main(): Task<void>" : "function main(): void";
    lines.push(`export ${entry} { ${rows.map(row => row.run).join(" ")} }`);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "src/main.ts"), lines.join("\n") + "\n");
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    application(cwd);
    const project = join(cwd, "Example.csproj");
    writeFileSync(project, read(project).replace("</PropertyGroup>", "<StartupObject>Cost.Measure</StartupObject></PropertyGroup>"));
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, stdio: "inherit" });
    copyFileSync(join(dir, "Hand.cs"), join(cwd, "Hand.cs"));
    copyFileSync(join(import.meta.dirname, "Measure.cs"), join(cwd, "Measure.cs"));
    writeFileSync(join(cwd, "Driver.cs"), driver(moduleSource(cwd), rows));
    execFileSync("dotnet", ["run", "--project", project, "-c", "Release"], {
        cwd, stdio: "inherit", env: { ...process.env, DOTNET_TieredCompilation: "0" },
    });
});
