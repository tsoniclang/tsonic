import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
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
function repository() {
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
    const cli = resolve(import.meta.dirname, "../src/design.mjs");
    return { cwd, git, design: (...args) => run(process.execPath, [cli, ...args]) };
}

test("a Git range reads each commit and ignores uncommitted edits", () => {
    const { cwd, git, design } = repository();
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
    const check = end => design("check", "--range", base + ".." + end, "--component", "tiny", "code", "design/lld");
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

test("one writer includes sibling sources in generation, snapshots and Git ranges", () => {
    const { cwd, git, design } = repository();
    const component = ["--component", "writer", "writer:src,command", "writer/design/lld"];
    for (const name of ["src", "command", "test", "design"]) {
        mkdirSync(join(cwd, "writer", name), { recursive: true });
    }
    const write = (file, text) => writeFileSync(join(cwd, "writer", file), text);
    write("design/HLD.md", "| Folder | May use |\n| --- | --- |\n| src | |\n| command | src |");
    write("src/value.ts", "export function value(): string { return 'ok'; }");
    write(
        "command/value.ts",
        'import {value} from "../src/value.js"; export function start(): string { return value(); }',
    );
    write("test/invalid.ts", "not valid {");
    for (const input of ["writer:src,src", "writer:src,", "writer:../src"]) {
        assert.throws(
            () => design("generate", "--component", "writer", input, "writer/design/lld"),
            error => error.stderr.includes("distinct source folder names"),
        );
    }
    assert.match(design("generate", ...component), /3 created/);
    assert.match(design("generate", "--check", ...component), /0 signature or file differences/);
    assert.match(design("check", ...component), /0 errors/);
    git("add", "writer");
    git("commit", "-qm", "base");
    write("command/value.ts", "export function start(): boolean { return false; }");
    git("add", "writer/command");
    git("commit", "-qm", "change the command without its design");
    assert.throws(
        () =>
            design(
                "check",
                "--range",
                "HEAD^..HEAD",
                "--component",
                "writer",
                "writer:src,missing",
                "writer/design/lld",
            ),
        error => error.stderr.includes("writer/missing contains no TypeScript files"),
    );
    write("src/value.ts", "not valid {");
    assert.throws(
        () => design("check", "--range", "HEAD^..HEAD", ...component),
        error => error.status === 1 && /writer\/command\/value.ts:.*start rule 10/.test(error.stderr),
    );
});

test("a writer resolves @command against the supplied command in the checkout and in history", () => {
    const { cwd, git, design } = repository();
    const args = [];
    for (const name of ["command", "writer"]) {
        mkdirSync(join(cwd, name, "src"), { recursive: true });
        args.push("--component", name, name + "/src", name + "/design/lld");
    }
    const write = (path, text) => writeFileSync(join(cwd, path), text);
    const item = "export class Answer { constructor() {} }";
    write("command/src/answer.ts", item);
    write(
        "writer/src/use.ts",
        'import {Answer} from "@command/answer"; export function make(): Answer { return new Answer(); }',
    );
    design("generate", ...args);
    assert.match(design("check", "--moving", ...args), /0 errors/);
    git("add", "writer", "command");
    git("commit", "-qm", "use command");
    write("command/src/answer.ts", item + "\n// internal edit");
    git("add", "command");
    git("commit", "-qm", "edit command");
    write("writer/design/lld/use.ts", 'import {Answer} from "@command/missing";');
    assert.match(design("check", "--moving", "--range", "HEAD^..HEAD", ...args), /0 errors/);
    assert.throws(
        () => design("check", "--moving", ...args),
        error => error.stderr.includes("missing command module missing.ts"),
    );
});

test("a grouped native writer resolves its complete design and checks real steps in nested files", () => {
    const { cwd, git, design } = repository();
    const write = (path, text) => {
        mkdirSync(join(cwd, path, ".."), { recursive: true });
        writeFileSync(join(cwd, path), text);
    };
    const writer = "compilers/rust";
    const args = ["--component", "rust", writer + ":src,host", writer + "/design/lld"];
    const check = (...more) => design("check", "--moving", ...args, ...more);
    const shared = "export class SourceText { readonly n: uint32; constructor(n: uint32) { this.n = n; } }";
    // The compiler supplies the portable arithmetic declarations at link time.
    const bits = readFileSync(resolve(import.meta.dirname, "../../../compilers/shared/src/platform/bits.ts"), "utf8");
    write("compilers/shared/src/platform/bits.ts", bits);
    write("compilers/shared/design/lld/platform/bits.ts", bits);
    write("compilers/shared/src/platform/text.ts", shared);
    write("compilers/shared/design/lld/platform/text.ts", shared);
    write("cli/command/src/answer.ts", "export class Answer {}");
    const host =
        'import {SourceText} from "./text.js"; export function decode(s: SourceText): SourceText { return s; }';
    const entry =
        'import {Answer} from "@command/answer"; import {SourceText} from "@platform/text"; export function use(s: SourceText, a: Answer): SourceText { return s; }';
    write(writer + "/host/decode.ts", host);
    write(writer + "/src/nested/main.ts", entry);
    design("generate", ...args);
    assert.match(check(), /0 errors/);
    git("add", "compilers", "cli");
    git("commit", "-qm", "initial grouped design");
    write("cli/command/src/answer.ts", "export class Answer {} // note");
    git("add", "cli");
    git("commit", "-qm", "provider edit");
    write("compilers/shared/design/lld/platform/text.ts", "export class Other {}");
    assert.throws(
        () => check(),
        err => err.stderr.includes("rule 1"),
    );
    assert.match(check("--range", "HEAD^..HEAD"), /0 errors/);
    write("compilers/shared/design/lld/platform/text.ts", shared);
    write(
        writer + "/design/lld/src/nested/main.ts",
        'import { design } from "../../design.js"; ' + entry.replace("return s;", "use(s, a); design();"),
    );
    assert.throws(
        () => check(),
        err => /rule 4 .*use\(s, a\)/.test(err.stderr),
    );
    write(writer + "/design/lld/host/decode.ts", host.replace("./text", "./missing"));
    assert.throws(
        () => check(),
        err => err.stderr.includes("rule 1") && err.stderr.includes("missing"),
    );
});
