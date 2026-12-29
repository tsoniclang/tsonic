import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { test } from "node:test";
import { command, run, sandbox, write } from "../../support/project.mjs";

const { applications, runApplication } = await import(
    new URL("../../../tests/programs/applications/run.mjs", import.meta.resolve("@tsonic/host/build"))
);

function runProgram(files, inputs) {
    const settings = { main: "src/main.ts", targets: ["js"], slash: { module: "common:pattern", export: "literal" } };
    const cwd = sandbox({ "tsonic.json": JSON.stringify(settings) }, { "@tsonic/common": "*" });
    mkdirSync(join(cwd, "src"));
    for (const [name, text] of Object.entries(files)) {
        const binding =
            name === "console.ts"
                ? `import { print as writeLine } from "./print.js";
import { attr, native } from "lang:attributes";
attr(native({binds:writeLine, thread:"program", requires:"nothing", fails:false, reenters:false}));
`
                : "";
        write(cwd, "src/" + name, binding + text);
    }
    // A drop hook may print. Report a failed test output through the process status.
    write(
        cwd,
        "src/print.js",
        `import { writeSync } from "node:fs";
export function print(text) {
    try { writeSync(1, text + "\\n"); }
    catch { process.exitCode = 1; }
}
`,
    );
    run(cwd, [command, "build"]);
    // A private driver can carry the registration label without being an input file.
    const out = join(cwd, "out/js");
    for (const file of readdirSync(out).filter(name => name.endsWith(".mjs.map"))) {
        const map = join(out, file);
        const { sources } = JSON.parse(readFileSync(map, "utf8"));
        for (const source of sources) {
            assert.ok(statSync(new URL(source, pathToFileURL(map))).isFile(), file + " references " + source);
        }
    }
    const child = spawnSync(process.execPath, ["out/js/start.mjs", ...inputs], {
        cwd,
        timeout: 15000,
        encoding: "utf8",
    });
    assert.ifError(child.error);
    return { code: child.status, output: child.stdout, errors: child.stderr };
}

for (const name of applications) {
    test(name, () => runApplication(name, runProgram));
}
