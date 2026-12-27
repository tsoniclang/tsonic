import assert from "node:assert/strict";
import test from "node:test";
import { emit } from "./source.mjs";

test("an infallible async advance still routes close through finally", () => {
    const { project, diagnostic } = emit(`
        async function* rows(): AsyncSequence<int32> {
            try { yield 1; } finally { let done: boolean = true; }
        }
        export async function sum(): Task<int32> {
            let n: int32 = 0;
            try { for await (const x of rows()) n += x; }
            finally { n += 1; }
            return n;
        }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /\.next\(\)\.await[\s\S]*?if error\.closing/);
    assert.match(code, /items\.give\([\s\S]*?pending/);
});

test("an early return routes release failure to the catch enclosing the released scope", () => {
    const { project, diagnostic } = emit(`
        export async function pump(source: owned<AsyncSequence<int32>>, stop: boolean): Task<void> {
            try {
                if (stop) return;
                for await (const item of move(source)) { if (item === 2) return; }
            } catch (error) { const text = error.message; }
        }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    // A failure releasing the argument escapes. The loop's iterator belongs inside the try.
    const routes = text => [...text.matchAll(/let error = cleanup\.unwrap_err\(\);\s*(return Err\(error\)|break 'catch\d+ error);/g)]
        .map(match => match[1].split(" ")[0]);
    assert.deepEqual(routes(code), ["return", "break"]);
    assert.notDeepEqual(routes(code.replace(/(let error = cleanup\.unwrap_err\(\);\s*)return Err\(error\)/, "$1break 'catch0 error")), ["return", "break"]);
});

test("a comptime choice assigns its result on every reachable Rust branch", () => {
    const { project, diagnostic } = emit(`
        function kind<T extends Plain>(): uint8 {
            return comptime(is<T>(uint8(0))) ? 1 : 0;
        }
        export function read(): uint8 { return kind<uint8>(); }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /else \{\s*unreachable!\(\)/);
});

test("a failed continue releases the outer sequence only outside the retry handler", () => {
    const { project, diagnostic } = emit(`
function* items(n: owned<int32>): Sequence<int32> {
    try { yield n; } finally { if (n < 0) throw new Error("close"); }
}
export function retry(n: int32): int32 {
    const outer = items(n);
    let i: int32 = 0;
    while (i < 3) {
        i++;
        const request = items(i);
        try {
            const response = items(n);
            if (n === 0) continue;
        } catch (error) {
            if (i === 1) continue;
            throw move(error);
        }
    }
    for (const item of move(outer)) return item;
    return 0;
}
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    const failures = [...code.matchAll(/if cleanup\.is_err\(\) \{([^}]+)\}/g)].map(match => match[1]);
    assert.match(failures[0], /break 'catch\d+ error/);
    assert.doesNotMatch(failures[0], /try_release/);
    assert.match(failures[1], /try_release[\s\S]*return Err\(error\)/);
});

test("a conditional yield uses the same producer from inside and outside the module", () => {
    const { project, diagnostic } = emit(`
        export function* values(n: owned<int32>): Sequence<int32> {
            for (let i: int32 = 0; i < n; i += 1) if (i % 3 !== 0) yield i;
        }
        export function sum(n: int32): int32 {
            let result: int32 = 0;
            for (const i of values(n)) result += i;
            return result;
        }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /items\.give\(/);
    assert.match(code, /Advance::Item\(/);
    assert.doesNotMatch(code, /_cursor\(|sequence::cursor\(/);
});

test("a yield followed by work or protected by finally retains its close path", () => {
    const { project, diagnostic } = emit(`
        export function* values(n: owned<int32>): Sequence<int32> {
            for (let i: int32 = 0; i < n; i += 1) { yield i; yield n; }
        }
        export function* cleanup(n: owned<int32>): Sequence<int32> {
            try { yield n; } finally { if (n === 0) throw new Error("close"); }
        }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.equal(code.match(/items\.give\(/g)?.length, 3);
    assert.doesNotMatch(code, /fn step\(&mut self\)/);
});

test("always-ready contained calls preserve failure until wait and avoid a second poll", async () => {
    const { runClient } = await import("../support/build.mjs");
    const { project, diagnostic } = emit(`
async function one(bad: boolean): Task<int32> {
    if (bad) throw new Error("early");
    return 3;
}
async function two(bad: boolean): Task<int32> { return 1 + await one(bad); }
export async function run(bad: boolean): Task<int32> {
    const task = two(bad);
    try { return await move(task); } catch (e) { return e.message === "early" ? 5 : 6; }
}`);
    assert.equal(diagnostic, null);
    const code = project.files.find(file => file.path.endsWith("/m0.rs")).text;
    assert.equal(code.match(/task::ready\(/g)?.length, 2, code);
    assert.doesNotMatch(code, /pin!|\.wait\(\)\.await/);
    runClient(project, `
fn main() {
    tsonic_runtime::start::finish(async {
        for (bad, expected) in [(false, 4), (true, 5)] {
            let value = library::run(bad)?.wait().await;
            assert!(matches!(value, tsonic_runtime::task::Delivery::Delivered(n) if n == expected));
        }
        Ok(())
    }).unwrap();
}`);
});
