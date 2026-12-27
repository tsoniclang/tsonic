import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { command, run, sandbox, write } from "../../support/project.mjs";

const { applications, runApplication } = await import(new URL("../test/applications/run.mjs", import.meta.resolve("@tsonic/host/build")));

function runProgram(files, inputs) {
    const cwd = sandbox({ "tsonic.json": JSON.stringify({ main: "src/main.ts", targets: ["js"] }) });
    mkdirSync(join(cwd, "src"));
    for (const [name, text] of Object.entries(files)) write(cwd, "src/" + name, text);
    const print = { fails: false, thread: "any", requires: "nothing", inputs: [{}] };
    write(cwd, "src/console.rules.json", JSON.stringify({ print }));
    write(cwd, "src/console.mjs", 'export function print(text) { process.stdout.write(text + "\\n"); }\n');
    run(cwd, [command, "build"]);
    const child = spawnSync(process.execPath, ["out/js/start.mjs", ...inputs], { cwd, timeout: 15000, encoding: "utf8" });
    assert.ifError(child.error);
    return { code: child.status, output: child.stdout, errors: child.stderr };
}

for (const name of applications) test(name, () => runApplication(name, runProgram));
