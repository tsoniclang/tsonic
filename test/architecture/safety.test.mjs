import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { emit } from "../output/source.mjs";

const register = "test/architecture/remaining.tsv";
const shared = process.env.TSONIC_UNSAFE_EXCEPTIONS ?? "/shared/tsonic-reports/12-lowering/unsafe-exceptions.md";

// Each entry needs an exact decision, its own isolated site and a proof test.
// None of the outstanding sites qualifies by virtue of its spelling.
const approved = new Map();

function cases(text) {
    return text.split("\n").filter(line => line.startsWith("| Rust |"));
}

function inventory(file, text) {
    const sites = [];
    const native = file.endsWith(".rs") || file.startsWith("src/printer/");
    let owner = "module";
    for (const [line, source] of text.split("\n").entries()) {
        const code = source.trim();
        if (code.startsWith("//") || (!native && code.includes("assert."))) continue;
        const item = code.match(/^(?:export |pub(?:\(\w+\))? |async |unsafe |const |extern "[^"]+" )*(?:(?:fn|function|struct|enum|trait|class|type)\s+|impl(?:<[^>]*>)?\s+)(\w+)/);
        if (item) owner = item[1];
        const raw = /&\s*raw\b|\*\s*(?:mut|const)\b/.test(code);
        // Ignore a source unsafe(() => ...) and provider metadata outside Rust.
        const operation = native ? /\bunsafe\b/ : /\bunsafe\s*(?:\{|fn\b|impl\b|trait\s+\w+\s*[:<{]|extern\b|\(\s*\w)/;
        if (!raw && !operation.test(code)) continue;
        sites.push({ key: [file, owner, code].join("\t"), at: file + ":" + (line + 1) });
    }
    return sites;
}

async function sources() {
    const sites = [];
    for (const folder of ["runtime", "src", "libraries", "platform", "test", "scripts", "command", "compiler"]) {
        for (const path of await readdir(folder, { recursive: true })) {
            const file = folder + "/" + path;
            if (!/\.(?:rs|ts|mjs)$/.test(file) || path.startsWith("target/")) continue;
            if (file.startsWith("test/architecture/") && !path.endsWith(".rs")) continue;
            const text = await readFile(file, "utf8");
            const found = inventory(file, text);
            if (folder === "runtime" && !found.length && path !== "lib.rs" && path.endsWith(".rs")) {
                assert.match(text, /^#!\[forbid\(unsafe_code\)\]$/m, file);
            }
            sites.push(...found);
        }
    }
    return sites;
}

function emitted() {
    const { project, diagnostic } = emit(`
        type Pair = { x: string, y: string };
        function same(x: string, y: string): boolean { return x === y; }
        export function run(x: string, y: string): boolean {
            const a: Pair = { x, y };
            return same(a.x, a.y);
        }`);
    assert.equal(diagnostic, null);
    return project.files.filter(file => file.path.endsWith(".rs")).flatMap(file => inventory("output/" + file.path, file.text));
}

function compare(sites, remaining, exceptions) {
    const pending = remaining.slice();
    const allowed = new Set(exceptions.keys());
    const failures = [];
    for (const { key, at } of sites) {
        if (allowed.delete(key)) continue;
        const index = pending.indexOf(key);
        if (index >= 0) pending.splice(index, 1);
        else failures.push(at + " " + key);
    }
    assert.deepEqual(failures, [], "unregistered Rust sites\n" + failures.join("\n"));
    assert.deepEqual(pending, [], "remove retired sites");
    assert.deepEqual([...allowed], [], "remove retired exceptions");
}

function lines(source) {
    return source.split("\n").filter(Boolean);
}

function checkShrink(current) {
    for (const revision of ["HEAD", "HEAD^"]) {
        const previous = spawnSync("git", ["show", revision + ":" + register], { encoding: "utf8" });
        if (previous.status !== 0) continue; // standalone checkout or initial inventory
        const rows = lines(previous.stdout);
        for (const key of current) {
            const index = rows.indexOf(key);
            assert.notEqual(index, -1, "added to outstanding Rust sites at " + revision + " " + key);
            rows.splice(index, 1);
        }
    }
}

test("remaining Rust sites and the exact approved cases", async t => {
    const decisions = cases(await readFile("docs/design/lowering.md", "utf8"));
    if (existsSync(shared) || process.env.TSONIC_UNSAFE_EXCEPTIONS) {
        assert.deepEqual(decisions, cases(await readFile(shared, "utf8")));
    }
    const remaining = lines(await readFile(register, "utf8"));
    for (const [key, decision] of approved) {
        assert.ok(decisions.includes(decision), key);
        assert.ok(!remaining.includes(key), key);
    }
    const actual = [...await sources(), ...emitted()];
    compare(actual, remaining, approved);
    checkShrink(remaining);
    t.diagnostic(remaining.length + " outstanding source lines, " + approved.size + " approved");
});

test("an equal site count cannot conceal replacement, duplication or a stale exception", () => {
    const [site] = inventory("helpers/a.rs", "fn f() { unsafe { a() } }");
    const other = inventory("helpers/a.rs", "fn f() { unsafe { b() } }");
    assert.throws(() => compare(other, [site.key], new Map()), /unregistered/);
    assert.throws(() => compare([site, site], [site.key], new Map()), /unregistered/);
    assert.throws(() => compare([], [], new Map([[site.key, "row"]])), /retired exceptions/);
});

test("a descendant cannot relax the safe tree or execute an unsafe block", () => {
    const input = `#![forbid(unsafe_code)]
mod child {
    #![allow(unsafe_code)]
    pub fn read(p: *const i32) -> i32 { unsafe { *p } }
}`;
    const result = spawnSync("rustc", ["--edition=2024", "--crate-type=lib", "--emit=metadata", "-o", "-", "-"],
        { input, encoding: "utf8", timeout: 30000, maxBuffer: 1024 * 1024 });
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /E0453/);
    assert.match(result.stderr, /usage of an .unsafe. block/);
});
