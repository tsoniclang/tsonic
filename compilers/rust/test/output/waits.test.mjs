import assert from "node:assert/strict";
import test from "node:test";
import { heap, runClient } from "../support/build.mjs";
import { checkClient, emit, emitText } from "./source.mjs";

test("a Rust caller can distinguish direct tasks, returned task owners and plain results", () => {
    const { project, diagnostic } = emit(`
export async function work(): Task<int32> { return 4; }
export function later(): Task<int32> { return work(); }
export function plain(): int32 { return 2; }`);
    assert.equal(diagnostic, null);
    const flags = project.manifest.exports.map(e => [e.symbol, e.fails, e.waits, e.task]);
    assert.deepEqual(flags, [
        ["work", true, true, false],
        ["later", false, false, true],
        ["plain", false, false, false],
    ]);
    runClient(
        project,
        `
use tsonic_runtime::task::Delivery::Delivered;
fn main() {
    assert_eq!(library::plain(), 2);
    let executor = &library::case_driver::Executor;
    let ready = library::tsonic_driver::independent(library::work().unwrap(), executor).unwrap();
    let ready = ready.independent(|_, _, _| panic!("ready registration")).unwrap();
    ready.close().unwrap();
    let declined = tsonic_runtime::task::subscription(|_| Ok(Box::new(|live| {
        assert!(live);
        Err(tsonic_runtime::fault::Failure::new(tsonic_runtime::Text::literal("The index is out of range"), "close after refusal"))
    }))).unwrap();
    let failure = declined.independent(|_, _, independent| {
        assert!(independent);
        Err(tsonic_runtime::fault::Failure::new(tsonic_runtime::Text::literal("The index is out of range"), "refuse"))
    });
    assert_eq!(failure.err().unwrap().place(), "close after refusal");
    let polls = std::rc::Rc::new(std::cell::Cell::new(0));
    let observed = polls.clone();
    let pending = tsonic_runtime::task::started(std::future::poll_fn(move |_| {
        observed.set(observed.get() + 1);
        if observed.get() == 1 { std::task::Poll::Pending } else { std::task::Poll::Ready(Delivered(9)) }
    }), |_| Ok(())).unwrap();
    let pending = library::tsonic_driver::independent(pending, executor).unwrap();
    let pending = library::tsonic_driver::independent(pending, executor).unwrap();
    library::case_driver::finish(async { Ok(()) }).unwrap();
    assert_eq!(polls.get(), 2);
    library::case_driver::finish(async {
        assert!(matches!(pending.wait().await, Delivered(9)));
        Ok(())
    }).unwrap();
    library::later().release().unwrap();
    library::case_driver::finish(async {
        assert!(matches!(library::work()?.wait().await, Delivered(4)));
        let task = library::later().transfer();
        assert!(matches!(task.wait().await, Delivered(4)));
        Ok(())
    }).unwrap();
}`,
    );
});

const body = `
    let n: int32 = 0;
    try { n = await move(work); }
    catch (e) { n = 1; }
    finally {
        if (n === 0) throw new Error("closed");
        n += 2;
    }
    return n;`;

for (const arrow of [false, true]) {
    test("a suspended close skips catch and runs finally, arrow = " + arrow, () => {
        const { project, diagnostic } = emit(
            arrow
                ? `
export function run(child: owned<Task<int32>>): Task<int32> {
    const task = async (work: owned<Task<int32>>): Task<int32> => { ${body} };
    return task(move(child));
}`
                : `export async function run(work: owned<Task<int32>>): Task<int32> { ${body} }`,
        );
        assert.equal(diagnostic, null);
        runClient(
            project,
            `
use tsonic_runtime::{Owned, TryRelease, task::{started, Delivery::*}, native_future};
use std::{rc::Rc, cell::Cell};
fn main() {
    library::case_driver::finish(async {
        let calls = Rc::new(Cell::new(0));
        let mark = calls.clone();
        let wait = native_future(std::future::pending::<i32>(), move |_| {
            mark.set(mark.get() + 1);
            Ok(())
        });
        let input = started(wait, |_| Ok(()))?;
        let parent = library::run(Owned::new(input, TryRelease::try_release), &library::case_driver::Executor)${arrow ? "" : "?"};
        let error = parent.${arrow ? "release" : "close"}().unwrap_err();
        assert_eq!(calls.get(), 1);
        assert_eq!(error.message().as_str(), "closed");

        for fail in [false, true] {
            let child = started(async move {
                if fail { Failed(tsonic_runtime::fault::Failure::new(tsonic_runtime::Text::literal("The index is out of range"), "child")) } else { Delivered(5) }
            }, |_| Ok(()))?;
            let parent = library::run(Owned::new(child, TryRelease::try_release), &library::case_driver::Executor)${arrow ? "" : "?"};
            let task = ${arrow ? "parent.transfer()" : "parent"};
            let answer = task.wait().await;
            assert!(matches!(answer, Delivered(n) if n == (if fail { 3 } else { 7 })));
        }
        Ok(())
    }).unwrap();
}`,
        );
    });
}

test("an async arrow starts at invocation even if it fails before waiting", () => {
    const { project, diagnostic } = emit(`
export function run(): Task<int32> {
    const work = async (): Task<int32> => { throw new Error("inside"); };
    return work();
}`);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /let work = closure_\d+;\s*started\(work\(\), /);
    runClient(
        project,
        `
fn main() {
    library::run().release().unwrap();
    library::case_driver::finish(async {
        let task = library::run().transfer();
        let failure = task.wait().await;
        assert!(matches!(failure, tsonic_runtime::task::Delivery::Failed(e) if e.message().as_str() == "inside"));
        Ok(())
    }).unwrap();
}`,
    );
});

test("unread execution errors end quietly and a pending task's close error enters its catch", () => {
    const { project, diagnostic } = emit(`
        async function bad(): Task<void> { throw new Error("execution"); }
        export function run(input: owned<Task<int32>>): int32 {
            try { const task = bad(); }
            catch (e) { return 1; }
            try { const pending = move(input); }
            catch (e) { return 2; }
            return 3;
        }`);
    assert.equal(diagnostic, null);
    runClient(
        project,
        `
use tsonic_runtime::{Owned, TryRelease, task::started, native_future, fault};
fn main() {
    library::case_driver::finish(async {
        for fails in [false, true] {
            let wait = native_future(std::future::pending::<i32>(), move |_| {
                if fails { Err(fault::Failure::new(tsonic_runtime::Text::literal("The index is out of range"), "close")) } else { Ok(()) }
            });
            let input = started(wait, |_| Ok(()))?;
            assert_eq!(library::run(Owned::new(input, TryRelease::try_release))?, if fails { 2 } else { 3 });
        }
        Ok(())
    }).unwrap();
}`,
    );
});

test("a wait with no possible value has no successful fallthrough", () => {
    const { project, diagnostic } = emit(`
async function fail(): Task<never> { throw new Error("missing"); }
export async function statement(): Task<int32> { await fail(); }
export async function expression(): Task<int32> { return await fail(); }`);
    assert.equal(diagnostic, null);
    checkClient(
        project,
        `
        use tsonic_runtime::task::Delivery::Failed;
        assert!(matches!(library::statement(&library::case_driver::Executor)?.wait().await, Failed(_)));
        assert!(matches!(library::expression(&library::case_driver::Executor)?.wait().await, Failed(_)));`,
    );
});

test("a public result whose release starts a task keeps the executor of its entry", () => {
    const { project, diagnostic } = emit(
        `
import { drop } from "lang:classes";
import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
type Log = Arc<Atomic<int32>>;
async function ready(): Task<void> {}
async function turn(before: owned<Task<void>>): Task<void> { await move(before); }
export class Holder {
    n: int32;
    log: Log;
    constructor(n: int32, log: owned<Log>) { this.n = n; this.log = move(log); }
    @drop end(this: mut<Holder>): void { this.log.value.fetchAdd(1); const task = turn(ready()); }
}
async function make(n: int32, log: owned<Log>): Task<Holder> { return new Holder(n, move(log)); }
async function outer(n: int32, log: owned<Log>): Task<Task<Holder>> { return make(n, move(log)); }
export function log(): Log { return new Arc<Atomic<int32>>(new Atomic<int32>(0)); }
export function ended(log: Log): int32 { return log.value.load(); }
export function plain(n: int32, log: Log): Holder { return new Holder(n, log.clone()); }
export function now(n: int32, log: Log): Task<Holder> { return make(n, log.clone()); }
export function nested(n: int32, log: Log): Task<Task<Holder>> { return outer(n, log.clone()); }
export async function later(n: int32, log: Log): Task<Holder> { return new Holder(n, log.clone()); }
export function pass(holder: owned<Holder>): Holder { return move(holder); }
export function eat(holder: owned<Holder>): int32 { return holder.n; }`,
    );
    assert.equal(diagnostic, null);
    runClient(
        project,
        `
${heap.split("\n")[0]}
use tsonic_runtime::task::Delivery::Delivered;
fn owners() {
    use library::*;
    let executor = &case_driver::Executor;
    let log = log().unwrap();
    let log = log.get();
    drop(plain(1, log, executor).unwrap());
    assert_eq!(ended(log), 1);
    drop(now(2, log, executor).unwrap());
    assert_eq!(ended(log), 2);
    drop(nested(3, log, executor).unwrap());
    assert_eq!(ended(log), 3);
    drop(later(4, log, executor).unwrap());
    assert_eq!(ended(log), 4);
    pass(plain(5, log, executor).unwrap(), executor).release().unwrap();
    assert_eq!(eat(plain(6, log, executor).unwrap(), executor).unwrap(), 6);
    assert_eq!(ended(log), 6);
    case_driver::finish(async {
        let Delivered(first) = nested(7, log, executor)?.transfer().wait().await else { panic!() };
        let Delivered(holder) = first.wait().await else { panic!() };
        assert_eq!(ended(log), 6);
        assert_eq!(eat(tsonic_runtime::OwnedWith::new(holder, executor.clone()), executor)?, 7);
        let Delivered(holder) = later(8, log, executor)?.wait().await else { panic!() };
        assert_eq!(ended(log), 7);
        drop(holder);
        assert_eq!(ended(log), 8);
        let Delivered(holder) = later(9, log, executor)?.wait().await else { panic!() };
        assert_eq!(eat(holder, executor)?, 9);
        Ok(())
    }).unwrap();
    assert_eq!(ended(log), 9);
}
fn main() {
    owners();
    heap::measure(owners);
}`,
    );
});

test("a wait delivers the owned optional record before a null test borrows it", () => {
    const { project, diagnostic } = emit(`
type Entry = { value: uint32 | null };
async function read(present: boolean): Task<Entry | null> {
    if (present) return { value: null };
    return null;
}
export async function has(present: boolean): Task<boolean> {
    return (await read(present)) !== null;
}`);
    assert.equal(diagnostic, null);
    checkClient(
        project,
        `use tsonic_runtime::task::Delivery::Delivered;
        for present in [false, true] {
            let task = library::has(present, &library::case_driver::Executor)?;
            assert!(matches!(task.wait().await, Delivered(found) if present == found));
        }`,
    );
});

test("a split task captures the assigned local and declares its empty destination after the cut", () => {
    const { project, diagnostic } = emit(`
async function result(n: int32): Task<int32[]> { return [n]; }
async function consume(source: int32[]): Task<int32> {
    let delivered: int32[];
    let saved: int32;
    if (source.len() > 0) saved = source[0];
    else saved = 7;
    {
        const work = result(saved);
        delivered = await move(work);
    }
    return saved + delivered.remove(0);
}
export async function run(): Task<int32> {
    const given: int32[] = [11];
    const blank: int32[] = [];
    const a = consume(given);
    const b = consume(blank);
    const first = await move(a);
    return first + await move(b);
}`);
    assert.equal(diagnostic, null);
    checkClient(
        project,
        `use tsonic_runtime::task::Delivery::Delivered;
        let task = library::run(&library::case_driver::Executor)?;
        assert!(matches!(task.wait().await, Delivered(36)));`,
    );
});

test("a started task owns an optional text payload across a wait and lends it once to its child", () => {
    const { project, diagnostic } = emitText(`
async function step(): Task<uint32> { return 1; }
async function count(text: string | null): Task<uint32> {
    if (text === null) return 0;
    return text.byteCount();
}
async function delayed(text: string | null): Task<uint32> {
    const n = await step();
    return n + await count(text);
}
function start(text: string | null): Task<uint32> { return delayed(text); }
export async function run(): Task<uint32> {
    const present = start("abc");
    const absent = start(null);
    const n = await move(present);
    return n + await move(absent);
}`);
    assert.equal(diagnostic, null);
    checkClient(
        project,
        `use tsonic_runtime::task::Delivery::Delivered;
        let task = library::run(&library::case_driver::Executor)?;
        assert!(matches!(task.wait().await, Delivered(5)));`,
    );
});
