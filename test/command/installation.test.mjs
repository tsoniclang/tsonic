import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { application } from "../support/project.mjs";

const installation = process.env.TSONIC_CSHARP_INSTALL;
test("installed compiler uses its own runtime from another folder without Node", {
    skip: !installation && "requires a staged native installation"
}, () => {
    const cwd = mkdtempSync(join(tmpdir(),"installed csharp "));
    const home = resolve(installation);
    const command = join(home,"bin/tsonic-csharp");
    const run = action => execFileSync(command,[action],{cwd,env:{HOME:cwd,PATH:"",LC_ALL:"C"}});
    run("new");
    application(cwd);
    writeFileSync(join(cwd,"src/main.ts"),'export function main(): void { if (!new RegExp("x").test("x")) throw new Error("missing reader"); }');
    run("check");
    run("build");
    const manifest = JSON.parse(readFileSync(join(cwd,"out/csharp/manifest.json"),"utf8"));
    const version = readFileSync(join(home,"share/tsonic-csharp/version"),"utf8").trim();
    assert.equal(manifest.program,"tsonic-csharp " + version);
    assert.ok(manifest.files.includes("runtime/reader/Bridge.cs"));
    assert.ok(!JSON.stringify(manifest).includes(home));
});
