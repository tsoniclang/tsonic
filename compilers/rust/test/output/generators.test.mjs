import assert from "node:assert/strict";
import test from "node:test";
import { heap, runClient } from "../support/build.mjs";
import { emit } from "./source.mjs";

for (const exposed of [false, true]) {
    test("recursive delegation gives every item in order, public maker = " + exposed, () => {
        const { project, diagnostic } = emit(`import { Sequence } from "lang:sequences";

            function* branch(n: owned<int32>): Sequence<int32> {
                if (n > 0) { yield n; yield* branch(n - 1); }
            }
            ${exposed ? "export " : ""}function* outer(n: owned<int32>): Sequence<int32> {
                yield* branch(n);
            }
            export function read(n: int32, stop: boolean): int32 {
                let result: int32 = 0;
                for (const x of outer(n)) { result = result * 10 + x; if (stop) break; }
                return result;
            }`);
        assert.equal(diagnostic, null);
        runClient(
            project,
            `
fn main() {
    library::case_driver::finish(async {
        assert_eq!(library::read(4, false)?, 4321);
        assert_eq!(library::read(4, true)?, 4);
        ${
            exposed
                ? `
        use tsonic_runtime::sequence::Advance;
        let mut xs = library::outer(4).transfer();
        for n in [4, 3, 2, 1] {
            let Advance::Item(rest, item) = xs.next() else { panic!() };
            assert_eq!(item, n);
            xs = rest;
        }
        assert!(matches!(xs.next(), Advance::Exhausted));`
                : ""
        }
        Ok(())
    }).unwrap();
}`,
        );
    });
}

test("recursive changed items keep a finite Rust consumer type", () => {
    const { project, diagnostic } = emit(`import { Sequence } from "lang:sequences";

        function* levels(n: owned<int32>): Sequence<int32> {
            if (n === 0) yield 1;
            else for (const x of levels(n - 1)) yield x + 1;
        }
        export function read(n: int32): int32 {
            for (const x of levels(n)) return x;
            return 0;
        }`);
    assert.equal(diagnostic, null);
    runClient(
        project,
        `
fn main() {
    library::case_driver::finish(async {
        assert_eq!(library::read(7)?, 8);
        Ok(())
    }).unwrap();
}`,
    );
});

test("an infallible async advance still routes close through finally", () => {
    const { project, diagnostic } = emit(`import { AsyncSequence } from "lang:sequences";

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
    assert.match(code, /use tsonic_runtime::sequence::(?:\{[^}]*\bItems\b[^}]*\}|Items);/);
    assert.match(code, /\bItems<'_, i32>/);
    assert.doesNotMatch(code, /unsafe \{ tsonic_runtime::sequence::(?:local|async_sequence)/);
    // This producer never waits for outside work. Both closing edges
    // still have to enter their own finally, even if no test can stall it.
    assert.match(code, /Advance::Closed\(_closed\) => \{[^}]*break 'finish\d+/);
    assert.match(code, /items\.give\([^]*?Delivery::Closed\(_closed\) => \{[^}]*break 'finish\d+/);
    runClient(
        project,
        `
fn main() {
    library::case_driver::finish(async {
        let value = library::sum(&library::case_driver::Executor)?.wait().await;
        assert!(matches!(value, tsonic_runtime::task::Delivery::Delivered(2)));
        Ok(())
    }).unwrap();
}`,
    );
});

test("an early return routes release failure to the catch enclosing the released scope", () => {
    const { project, diagnostic } = emit(`import { AsyncSequence } from "lang:sequences";

        export async function pump(source: owned<AsyncSequence<int32>>, stop: boolean): Task<void> {
            try {
                if (stop) return;
                for await (const item of move(source)) { if (item === 2) return; }
            } catch (error) { const text = error.message; }
        }
    `);
    assert.equal(diagnostic, null);
    runClient(
        project,
        `
use tsonic_runtime::{fault, Owned, TryRelease, task::Delivery::*, sequence::async_sequence};
fn main() {
    library::case_driver::finish(async {
        for stop in [true, false] {
            let stream = async_sequence(|items| async move {
                if let Closed(_) = items.start().await {
                    return Closed(Err(fault::Failure::new("The index is out of range", "argument")));
                }
                let Closed(_) = items.give(2, |_| panic!("already claimed")).await else {
                    panic!("expected an early return")
                };
                Closed(Err(fault::Failure::new("The index is out of range", "iterator")))
            });
            let source = Owned::new(stream, TryRelease::try_release);
            let answer = library::pump(source, stop, &library::case_driver::Executor)?.wait().await;
            if stop { assert!(matches!(answer, Failed(error) if error.place() == "argument")); }
            else { assert!(matches!(answer, Delivered(()))); }
        }
        Ok(())
    }).unwrap();
}`,
    );
});

test("a comptime choice assigns its result on every reachable Rust branch", () => {
    const { project, diagnostic } = emit(`import { Plain } from "lang:capabilities";
import { comptime } from "lang:comptime";

        function kind<T extends Plain>(): uint8 {
            return comptime(is<T>(uint8(0))) ? 1 : 0;
        }
        export function read(): uint8 { return kind<uint8>() + kind<uint16>(); }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.doesNotMatch(code, /unreachable!\(\)/);
    assert.equal(code.match(/fn kind</g)?.length, 1);
    assert.match(code, /const VALUE: bool = true;/);
    assert.match(code, /const VALUE: bool = false;/);
    runClient(project, "fn main() { assert_eq!(library::read(), 1u8); }");
});

test("a failed continue releases the outer sequence only outside the retry handler", () => {
    const { project, diagnostic } = emit(`import { Sequence } from "lang:sequences";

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
    assert.match(code, /async fn produce_f\d+\(/);
    // The request and response are still at Start. No user finally
    // runs there, so their failure destinations need a structural check.
    const first = code.search(/if let Err\(ts0_error\) = (?:tsonic_runtime::)?TryRelease::try_release/);
    assert.notEqual(first, -1);
    const retry = code.slice(first);
    const end = "TryRelease::try_release";
    const response = retry.slice(0, retry.indexOf(end, retry.indexOf(end) + 1));
    assert.match(response, /break 'catch\d+ ts0_error;/);
    const request = retry.slice(response.length, retry.indexOf("break 'step"));
    assert.match(request, /try_release[^]*try_release[^]*return Err\(ts0_error\)/);
    runClient(
        project,
        `
fn main() {
    library::case_driver::finish(async {
        assert_eq!(library::retry(0)?, 0);
        assert_eq!(library::retry(7)?, 7);
        assert_eq!(library::retry(-1).unwrap_err().message(), "close");
        Ok(())
    }).unwrap();
}`,
    );
});

test("one producer serves callers inside and outside, and an item allocates nothing", () => {
    const { project, diagnostic } = emit(`import { Sequence } from "lang:sequences";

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
    assert.equal(code.match(/async fn produce_f\d+\(/g)?.length, 1);
    runClient(
        project,
        `
${heap}
fn main() {
    library::case_driver::finish(async {
        let before = heap::REQUESTED.load(Relaxed);
        assert_eq!(library::sum(10)?, 27);
        let few = heap::REQUESTED.load(Relaxed) - before;
        assert_eq!(library::sum(1000)?, 332667);
        assert_eq!(heap::REQUESTED.load(Relaxed) - before, 2 * few);
        let mut stream = library::values(1000).transfer();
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
}`,
    );
});

test("a yield followed by work or protected by finally retains its close path", () => {
    const { project, diagnostic } = emit(`import { Sequence } from "lang:sequences";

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

test("only the direct wait takes the delivery and a saved task keeps its failure", () => {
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
    const code = project.files.find(file => file.path === "app/main.rs").text;
    assert.equal(code.match(/\bstarted\(/g)?.length, 1, code);
    assert.equal(code.match(/\breceive!\(/g)?.length, 2, code);
    assert.doesNotMatch(code, /task::ready|task::begin/);
    runClient(
        project,
        `
fn main() {
    library::case_driver::finish(async {
        for (bad, expected) in [(false, 4), (true, 5)] {
            let value = library::run(bad, &library::case_driver::Executor)?.wait().await;
            assert!(matches!(value, tsonic_runtime::task::Delivery::Delivered(n) if n == expected));
        }
        Ok(())
    }).unwrap();
}`,
    );
});

test("direct traversal keeps both yields and a failing finalizer at early close", () => {
    const { project, diagnostic } = emit(`import { Sequence } from "lang:sequences";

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
    runClient(
        project,
        `
fn main() {
    library::case_driver::finish(async {
        for stop in [true, false] {
            for fail in [true, false] {
                let n = if stop { 7 } else { 18 };
                assert_eq!(library::sum(stop, fail), if fail { -n } else { n });
            }
        }
        Ok(())
    }).unwrap();
}`,
    );
});

test("direct rounds resume return, error and labelled continue after the matching close", () => {
    const { project, diagnostic } = emit(`import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { Sequence } from "lang:sequences";
import { drop } from "lang:classes";

        class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
        function record(log: Arc<Log>, n: int32): void {
            log.value.n.store(log.value.n.load() * 10 + n);
        }
        class ResultOwner {
            log: Arc<Log>;
            constructor(log: Arc<Log>) { this.log = log.clone(); }
            @drop end(this: mut<ResultOwner>): void { record(this.log, 3); }
        }
        function* rows(log: owned<Arc<Log>>, n: owned<int32>, fail: owned<boolean>): Sequence<int32> {
            try { yield 1; yield 2; }
            catch (e) { record(log, 9); }
            finally { record(log, n); if (fail) throw new Error("close"); }
        }
        function first(log: Arc<Log>, fail: boolean): ResultOwner {
            for (const item of rows(log.clone(), 2, fail)) {
                try { return new ResultOwner(log); }
                finally { record(log, 1); }
            }
            throw new Error("empty");
        }
        export function run(mode: int32, fail: boolean): int32 {
            const log = new Arc<Log>(new Log());
            try {
                if (mode === 0) { const result = first(log, fail); }
                if (mode === 1) {
                    for (const item of rows(log.clone(), 2, fail)) throw new Error("body");
                }
                if (mode === 2) {
                    outer: for (const item of rows(log.clone(), 4, false)) {
                        for (const inner of rows(log.clone(), 2, fail)) {
                            record(log, item);
                            continue outer;
                        }
                    }
                }
            } catch (e) { record(log, e.message === "close" ? 5 : e.message === "body" ? 6 : 7); }
            return log.value.n.load();
        }
    `);
    assert.equal(diagnostic, null);
    runClient(
        project,
        `
fn main() {
    library::case_driver::finish(async {
        assert_eq!(library::run(0, false)?, 123);
        assert_eq!(library::run(0, true)?, 1235);
        assert_eq!(library::run(1, false)?, 26);
        assert_eq!(library::run(1, true)?, 25);
        assert_eq!(library::run(2, false)?, 12224);
        assert_eq!(library::run(2, true)?, 1245);
        Ok(())
    }).unwrap();
}`,
    );
});

test("a consuming round relays only an unchanged item and continues at the first unclaimed one", () => {
    const { project, diagnostic } = emit(`import { Sequence } from "lang:sequences";

        export function* relay(xs: owned<Sequence<int32>>): Sequence<int32> {
            yield* move(xs);
        }
        export function* plus(xs: owned<Sequence<int32>>): Sequence<int32> {
            for (const x of move(xs)) yield x + 1;
        }
        export function read(xs: owned<Sequence<int32>>, stop: boolean): int32 {
            let n: int32 = 0;
            for (const x of move(xs)) { n = n * 10 + x; if (stop) break; }
            return n;
        }
    `);
    assert.equal(diagnostic, null);
    runClient(
        project,
        `
use std::cell::Cell;
use tsonic_runtime::{Owned, TryRelease, sequence::{sequence, Advance}, task::Delivery::*};
fn main() {
    library::case_driver::finish(async {
        for changed in [false, true] {
            for (stop, fail) in [(false, false), (true, false), (true, true)] {
                let events = std::rc::Rc::new(Cell::new(0));
                let trace = events.clone();
                let xs = sequence(|items| async move {
                    if let Closed(end) = items.start().await { return Closed(end); }
                    for x in [1, 2, 3] {
                        trace.set(trace.get() * 10 + x);
                        if let Closed(end) = items.give(x, |_| panic!("claimed")).await {
                            trace.set(trace.get() * 10 + 4);
                            if fail { return Closed(Err(tsonic_runtime::fault::Failure::new("The index is out of range", "inner"))); }
                            return Closed(end);
                        }
                    }
                    trace.set(trace.get() * 10 + 5);
                    Delivered(())
                });
                let Advance::Item(rest, 1) = xs.next() else { panic!() };
                let input = Owned::new(rest, TryRelease::try_release);
                let stream = if changed { library::plus(input) } else { library::relay(input) };
                assert_eq!(events.get(), 1);
                let result = library::read(stream, stop);
                if fail { assert_eq!(result.unwrap_err().place(), "inner"); }
                else { assert_eq!(result?, if stop { 2 + changed as i32 } else { 23 + 11 * changed as i32 }); }
                assert_eq!(events.get(), if stop { 124 } else { 1235 });
            }
        }
        Ok(())
    }).unwrap();
}`,
    );
});

test("a nested immediate task delivers once at each await including failure", () => {
    const { project, diagnostic } = emit(`
        async function answer(bad: boolean): Task<int32> {
            if (bad) throw new Error("early");
            return 3;
        }
        async function plus(bad: boolean): Task<int32> { return 1 + await answer(bad); }
        export async function run(bad: boolean): Task<int32> {
            try { return await plus(bad); } catch (e) { return e.message === "early" ? 5 : 6; }
        }`);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.doesNotMatch(body, /task::(?:local|ready|begin)|pin!|\.wait\(\)/);
    assert.equal(body.match(/\breceive!\(/g)?.length, 2, body);
    runClient(
        project,
        `
fn main() {
    library::case_driver::finish(async {
        for (bad, expected) in [(false, 4), (true, 5)] {
            let result = library::run(bad, &library::case_driver::Executor)?.wait().await;
            assert!(matches!(result, tsonic_runtime::task::Delivery::Delivered(n) if n == expected));
        }
        Ok(())
    }).unwrap();
}`,
    );
});

test("computed arguments retain order, multiplicity, fixed positions and class ownership", () => {
    const { project, diagnostic } = emit(`
        import { comptime } from "lang:comptime";
        function smaller(a: uint32, b: uint32): boolean { return a < b; }
        function decide<A extends comptime<uint32>, B extends comptime<uint32>>(): boolean {
            return comptime(smaller(A, B));
        }
        function via<N extends comptime<uint32>, M extends comptime<uint32>>(): boolean {
            return decide<N, M>() && !decide<M, N>() && !decide<N, N>() && decide<N, 3>() && decide<N, M>();
        }
        class Gate<N extends comptime<uint32>> {
            admits(): boolean { return decide<N, 3>(); }
        }
        export function run(): boolean {
            const first = new Gate<1>();
            const second = new Gate<4>();
            return via<1, 2>() && !via<2, 1>() && !via<4, 5>() && first.admits() && !second.admits();
        }
    `);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const code = project.files.map(row => row.text).join("\n");
    assert.equal(code.match(/\bfn decide\w*\s*</g)?.length, 1, code);
    assert.equal(code.match(/\bfn via\w*\s*</g)?.length, 1, code);
    const head = code.match(/\bfn via\s*<[^{}]+/s)?.[0];
    assert.equal(head?.match(/\(\):/g)?.length, 4, code);
    assert.match(code, /const VALUE: bool = true;/);
    assert.match(code, /const VALUE: bool = false;/);
    runClient(project, "fn main(){assert!(library::run());}");
});
