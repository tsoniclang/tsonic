import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { changes } from "../src/history.mjs";
import { models } from "../src/verify.mjs";

const contract = (type, body = "design();") => "export function step(x:" + type + "):void {" + body + "}";
function version(design, code) {
    const file = text => new Map([["step.ts", text]]);
    return models([{ name: "shared", design: file(design), source: file(code) }]);
}
const a = contract("string", "run();"),
    b = contract("int32", "run();"),
    c = contract("boolean", "run();");
const first = version(contract("string"), a);
test("signature changes and retained steps require an earlier design, body edits give a hint", () => {
    const next = version(contract("int32"), b);
    assert.deepEqual(changes(next, [version(contract("int32"), a)]), []);
    assert.deepEqual(changes(version(contract("int32"), a), [first]), []);
    assert.deepEqual(
        changes(next, [first]).map(f => f.rule),
        [10],
    );
    const changed = version(contract("string"), a.replace("run", "log"));
    const hints = changes(changed, [first]);
    assert.equal(hints.length, 1);
    assert.equal(hints[0].hint, true);
    assert.equal(changes(changed, [version(a, a)]).filter(f => !f.hint)[0].rule, 10);
    assert.deepEqual(
        changes(version("// [lld] new text\n" + contract("string"), changed[0].source.parsed.get("step.ts").text), [
            first,
        ]),
        [],
    );
});
test("a merge inherits either declaration, a new resolution requires a matching parent design", () => {
    const second = version(contract("int32"), b),
        third = version(contract("boolean"), c);
    assert.deepEqual(changes(second, [first, second]), []);
    assert.deepEqual(changes(first, [first, second]), []);
    assert.deepEqual(
        changes(third, [first, second]).map(f => f.rule),
        [10],
    );
    assert.deepEqual(changes(third, [first, version(contract("boolean"), b)]), []);
});
test("a Git range reads each commit and ignores uncommitted edits", () => {
    const scratch = resolve(import.meta.dirname, "../.temp");
    mkdirSync(scratch, { recursive: true });
    const cwd = mkdtempSync(join(scratch, "history-"));
    const run = (cmd, args) =>
        execFileSync(cmd, args, {
            cwd,
            env: { ...process.env, TSONIC_DESIGN_HOST: process.env.TSONIC_DESIGN_HOST ?? resolve("compilers/shared") },
            encoding: "utf8",
            timeout: 35000,
            stdio: "pipe",
        });
    const git = (...args) =>
        run("git", [
            "-c",
            "user.email=fixture@example.invalid",
            "-c",
            "user.name=Fixture",
            "-c",
            "commit.gpgsign=false",
            ...args,
        ]);
    git("init", "-q");
    for (const path of ["code", "design/lld"]) {
        mkdirSync(join(cwd, path), { recursive: true });
    }
    function commit(type, src) {
        writeFileSync(join(cwd, "design/lld/step.ts"), contract(type, ""));
        writeFileSync(join(cwd, "code/step.ts"), src);
        git("add", "code", "design");
        git("commit", "-qm", "fixture");
        return git("rev-parse", "HEAD").trim();
    }
    mkdirSync(join(cwd, "design/hld"));
    writeFileSync(join(cwd, "design/HLD.md"), "[Modules](hld/modules.md)");
    writeFileSync(join(cwd, "design/hld/modules.md"), "| Folder | May use |\n| --- | --- |\n| . | |");
    const base = commit("string", a);
    const ahead = commit("int32", a);
    const ok = commit("int32", b);
    const bad = commit("boolean", c);
    writeFileSync(join(cwd, "code/step.ts"), "not valid {");
    const cli = resolve(import.meta.dirname, "../src/design.mjs");
    const check = end =>
        run(process.execPath, [
            cli,
            "check",
            "--range",
            base + ".." + end,
            "--component",
            "tiny",
            "code",
            "design/lld",
        ]);
    writeFileSync(join(cwd, "design/lld/extra.md"), "body");
    const markdown = commit("boolean", c);
    writeFileSync(join(cwd, "design/hld/modules.md"), "working tree has no table");
    assert.throws(
        () => check(markdown),
        e => e.stderr.includes("extra.md:1") && e.stderr.includes("rule 2"),
    );
    assert.match(check(ahead), /0 errors/);
    assert.match(check(ok), /0 errors/);
    assert.throws(
        () => check(bad),
        e => e.status === 1 && e.stderr.includes(bad.slice(0, 12)) && e.stderr.includes("step rule 10"),
    );
});

test("removal requires the design to drop the declaration first", () => {
    const removed = version("", "");
    assert.deepEqual(changes(removed, [version("", a)]), []);
    assert.deepEqual(
        changes(removed, [first]).map(f => f.rule),
        [10],
    );
});
