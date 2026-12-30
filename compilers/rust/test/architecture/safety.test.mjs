import { temporaryDirectory } from "../support/temporary.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { join, matchesGlob } from "node:path";
import { emit } from "../output/source.mjs";

const register = "test/architecture/remaining.tsv";
const shared = process.env.TSONIC_UNSAFE_EXCEPTIONS ?? "/shared/tsonic-reports/12-lowering/unsafe-exceptions.md";

async function approvals(decisions) {
    const entries = [];
    let active;
    for (const row of lines(await readFile("test/architecture/approved.tsv", "utf8"))) {
        if (row.startsWith("|")) {
            assert.ok(decisions.includes(row), row);
            active = row;
        } else {
            assert.ok(active, row);
            if (active.startsWith("| Rust, tests only |")) {
                assert.ok(row.startsWith("test/support/heap.rs\t"));
            }
            entries.push([row, active]);
        }
    }
    const result = new Map(entries);
    assert.equal(result.size, entries.length);
    return result;
}

function cases(text) {
    return text.split("\n").filter(line => /^\| Rust(?:, tests only)? \|/.test(line));
}

function inventory(file, text) {
    const sites = [];
    const native = file.endsWith(".rs") || file.startsWith("src/printer/");
    let owner = "module";
    for (const [line, source] of text.split("\n").entries()) {
        const code = source.trim();
        if (code.startsWith("//") || (!native && code.includes("assert."))) {
            continue;
        }
        const item = code.match(
            /^(?:export |pub(?:\(\w+\))? |async |unsafe |const |extern "[^"]+" )*(?:(?:fn|function|struct|enum|trait|class|type)\s+|impl(?:<[^>]*>)?\s+)(\w+)/,
        );
        if (item) {
            owner = item[1];
        }
        const raw = /&\s*raw\b|\*\s*(?:mut|const)\b/.test(code);
        // Ignore a source unsafe(() => ...) and provider metadata outside Rust.
        const operation = native ? /\bunsafe\b/ : /\bunsafe\s*(?:\{|fn\b|impl\b|trait\s+\w+\s*[:<{]|extern\b|\(\s*\w)/;
        if (!raw && !operation.test(code)) {
            continue;
        }
        sites.push({ key: [file, owner, code].join("\t"), at: file + ":" + (line + 1) });
    }
    return sites;
}

async function sources() {
    const sites = [];
    for (const folder of ["runtime", "src", "reader", "test", "build", "command", "host"]) {
        for (const path of await readdir(folder, { recursive: true })) {
            const file = folder + "/" + path;
            if (!/\.(?:rs|ts|mjs)$/.test(file) || path.startsWith("target/")) {
                continue;
            }
            if (file.startsWith("test/architecture/") && !path.endsWith(".rs")) {
                continue;
            }
            const text = await readFile(file, "utf8");
            if (folder !== "test") {
                assert.doesNotMatch(text, /heap\.rs|#\[global_allocator\]/, file);
            }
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
    return project.files
        .filter(file => file.path.endsWith(".rs"))
        .flatMap(file => inventory("output/" + file.path, file.text));
}

function compare(sites, remaining, exceptions) {
    const pending = remaining.slice();
    const allowed = new Set(exceptions.keys());
    const failures = [];
    for (const { key, at } of sites) {
        if (allowed.delete(key)) {
            continue;
        }
        const index = pending.indexOf(key);
        if (index >= 0) {
            pending.splice(index, 1);
        } else {
            failures.push(at + " " + key);
        }
    }
    assert.deepEqual(failures, [], "unregistered Rust sites\n" + failures.join("\n"));
    assert.deepEqual(pending, [], "remove retired sites");
    assert.deepEqual([...allowed], [], "remove retired exceptions");
}

function lines(source) {
    return source.split("\n").filter(Boolean);
}

// Match each occurrence once. A retired site cannot pay for a different one.
function subset(current, previous, revision) {
    const rows = previous.slice();
    for (const key of current) {
        const index = rows.indexOf(key);
        assert.notEqual(index, -1, "added to outstanding Rust sites at " + revision + " " + key);
        rows.splice(index, 1);
    }
}

function checkShrink(current) {
    for (const revision of ["HEAD", "HEAD^"]) {
        const previous = spawnSync("git", ["show", revision + ":./" + register], { encoding: "utf8" });
        if (previous.status !== 0) {
            continue;
        } // standalone checkout or initial inventory
        subset(current, lines(previous.stdout), revision);
    }
}

test("remaining Rust sites and the exact approved cases", async t => {
    const decisions = cases(await readFile("design/hld/08-tests.md", "utf8"));
    if (existsSync(shared) || process.env.TSONIC_UNSAFE_EXCEPTIONS) {
        assert.deepEqual(decisions, cases(await readFile(shared, "utf8")));
    }
    const approved = await approvals(decisions);
    const remaining = lines(await readFile(register, "utf8"));
    for (const [key, decision] of approved) {
        assert.ok(decisions.includes(decision), key);
        assert.ok(!remaining.includes(key), key);
    }
    const actual = [...(await sources()), ...emitted()];
    compare(actual, remaining, approved);
    checkShrink(remaining);
    t.diagnostic(remaining.length + " outstanding source lines, " + approved.size + " approved");
});

test("an equal site count cannot conceal replacement, duplication or a stale exception", () => {
    const [site] = inventory("helpers/a.rs", "fn f() { unsafe { a() } }");
    const other = inventory("helpers/a.rs", "fn f() { unsafe { b() } }");
    const before = [site.key, other[0].key];
    subset([other[0].key], before, "before");
    assert.throws(() => subset([other[0].key], [site.key], "before"), /added to outstanding/);
    assert.throws(() => subset([site.key, site.key], before, "before"), /added to outstanding/);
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
    const result = spawnSync("rustc", ["--edition=2024", "--crate-type=lib", "--emit=metadata", "-o", "-", "-"], {
        input,
        encoding: "utf8",
        timeout: 30000,
        maxBuffer: 1024 * 1024,
    });
    assert.ifError(result.error);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /E0453/);
    assert.match(result.stderr, /usage of an .unsafe. block/);
});

test("the test allocator rejects layout mismatches and stays out of products", async () => {
    const { files } = JSON.parse(await readFile("package.json", "utf8"));
    for (const pattern of files) {
        for (const path of ["test", "test/support", "test/support/heap.rs"]) {
            assert.ok(!matchesGlob(path, pattern), pattern);
        }
    }
    const dir = temporaryDirectory("rust-heap-");
    const bin = join(dir, "heap");
    const limits = { encoding: "utf8", timeout: 30000, maxBuffer: 1024 * 1024 };
    const build = spawnSync("rustc", ["--edition=2024", "--test", "test/support/heap.rs", "-o", bin], limits);
    assert.ifError(build.error);
    assert.equal(build.status, 0, build.stderr);
    const check = spawnSync(bin, ["--test-threads=1"], limits);
    assert.ifError(check.error);
    assert.equal(check.status, 0, check.stderr);
    assert.match(check.stdout, /rejects_incorrect_size_and_alignment_without_deallocating .* ok/);
    assert.match(check.stdout, /system_block_keeps_the_requested_alignment .* ok/);
});
