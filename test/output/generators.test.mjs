import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { runClient } from "../support/build.mjs";
import { emit } from "./source.mjs";

const heap = readFileSync(new URL("../support/heap.rs", import.meta.url), "utf8");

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
    // This producer never waits for outside work. Both closing edges
    // still have to enter their own finally, even if no test can stall it.
    assert.match(code, /Advance::Closed\(closed\) => \{[^}]*break 'finish\d+/);
    assert.match(code, /items\.give\([^]*?Delivery::Closed\(closed\) => \{[^}]*break 'finish\d+/);
    runClient(project, `
fn main() {
    tsonic_runtime::start::finish(async {
        let value = library::sum()?.wait().await;
        assert!(matches!(value, tsonic_runtime::task::Delivery::Delivered(2)));
        Ok(())
    }).unwrap();
}`);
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
    runClient(project, `
use tsonic_runtime::{fault, Owned, TryRelease, task::Delivery::*, sequence::async_sequence};
fn main() {
    tsonic_runtime::start::finish(async {
        for stop in [true, false] {
            let stream = unsafe { async_sequence(|items| async move {
                if let Closed(_) = items.start().await {
                    return Closed(Err(fault::bounds("argument")));
                }
                let Closed(_) = items.give(2, |_| panic!("already claimed")).await else {
                    panic!("expected an early return")
                };
                Closed(Err(fault::bounds("iterator")))
            }) };
            let source = Owned::new(stream, TryRelease::try_release);
            let answer = library::pump(source, stop)?.wait().await;
            if stop { assert!(matches!(answer, Failed(error) if error.place() == "argument")); }
            else { assert!(matches!(answer, Delivered(()))); }
        }
        Ok(())
    }).unwrap();
}`);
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
    // The request and response are still at Start. No user finally
    // runs there, so their failure destinations need a structural check.
    const retry = code.slice(code.indexOf("if let Err(error) = tsonic_runtime::TryRelease"));
    const end = "tsonic_runtime::TryRelease::try_release";
    const response = retry.slice(0, retry.indexOf(end, retry.indexOf(end) + 1));
    assert.match(response, /break 'catch\d+ error/);
    const request = retry.slice(response.length, retry.indexOf("break 'step"));
    assert.match(request, /try_release[^]*try_release[^]*return Err\(error\)/);
    runClient(project, `
fn main() {
    tsonic_runtime::start::enter(|| {
        assert_eq!(library::retry(0)?, 0);
        assert_eq!(library::retry(7)?, 7);
        assert_eq!(library::retry(-1).unwrap_err().message().as_str(), "close");
        Ok(())
    }).unwrap();
}`);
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
    assert.match(code, /sequence::walk\(/);
    assert.doesNotMatch(code, /sequence::local::<_, _, false>/);
    runClient(project, `
${heap}
fn main() {
    tsonic_runtime::start::enter(|| {
        let before = REQUESTED.load(Relaxed);
        assert_eq!(library::sum(1000)?, 332667);
        assert_eq!(REQUESTED.load(Relaxed), before);
        let mut stream = unsafe { library::values(1000).transfer() };
        let mut answer = 0;
        loop {
            match stream.next() {
                tsonic_runtime::sequence::Advance::Item(rest, value) => {
                    answer += value;
                    stream = rest;
                }
                tsonic_runtime::sequence::Advance::Exhausted => break,
                _ => panic!("unexpected delivery"),
            }
        }
        assert_eq!(answer, 332667);
        Ok(())
    }).unwrap();
}`);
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

test("direct traversal keeps both yields and a failing finalizer at early close", () => {
    const { project, diagnostic } = emit(`
        function* pair(fail: owned<boolean>): Sequence<int32> {
            try { yield 7; yield 11; }
            finally { if (fail) throw new Error("closing"); }
        }
        export function sum(stop: boolean, fail: boolean): int32 {
            let n: int32 = 0;
            try {
                for (const x of pair(fail)) {
                    n += x;
                    if (stop) break;
                }
            } catch (e) { return -n; }
            return n;
        }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /sequence::walk\(/);
    runClient(project, `
fn main() {
    tsonic_runtime::start::enter(|| {
        for stop in [true, false] {
            for fail in [true, false] {
                let n = if stop { 7 } else { 18 };
                assert_eq!(library::sum(stop, fail)?, if fail { -n } else { n });
            }
        }
        Ok(())
    }).unwrap();
}`);
});
