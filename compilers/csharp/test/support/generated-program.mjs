import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "./temporary.mjs";
import { dirname, join, resolve } from "node:path";
import { application, sdkTargets } from "./project.mjs";
import { host } from "../../build/command-package.mjs";

export function run(source, clock = false, probe, sources = {}) {
    const cwd = temporaryDirectory("csharp program ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(join(cwd, "src/main.ts"), source);
    for (const [file, text] of Object.entries(sources)) {
        const path = join(cwd, "src", file);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, text);
    }
    if (clock) {
        const clockSource = readFileSync(join(host, "../../tests/cost/clock.ts"), "utf8");
        writeFileSync(
            join(cwd, "src/Clock.ts"),
            'import { Clock as Provider } from "./Clock.cs";\n' +
                clockSource.replace("native({", "native({ binds: Provider.tick,"),
        );
        writeFileSync(
            join(cwd, "src/Clock.cs"),
            `using System.Threading.Tasks;
public static class Clock { public static Task tick() => new TaskCompletionSource().Task; }`,
        );
    }
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    const folder = join(cwd, "out/csharp/generated");
    const code = readdirSync(folder, { recursive: true })
        .filter(name => name.endsWith(".cs"))
        .map(name => readFileSync(join(folder, name), "utf8"))
        .join("\n");
    if (probe) {
        writeFileSync(join(cwd, "Probe.cs"), probe(code));
    }
    const report = execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
        encoding: "utf8",
    });
    assert.doesNotMatch(report, /warning [A-Z]+[0-9]+/);
    return code;
}
