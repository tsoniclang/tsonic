// The calculation uses the selected path and the order in which its scopes end.
// It does not inspect the checked body or the writer's choice of control flow.
import { runSet } from "./run.mjs";

const exits = ["normal", "return", "throw", "break", "continue", "break outer", "continue outer"];

function expected(exit, handled, wait, inner, outer) {
    const events = [];
    if (handled) {
        events.push(1, 2); // release the body owner before entering the handler
    }
    if (exit === "return") {
        events.push(3); // make the result
    }
    events.push(handled ? 4 : 1);
    if (wait) {
        events.push(5);
    }
    events.push(6);
    if (inner && exit === "return") {
        events.push(7); // the outer scope no longer has a pending owner
    }
    events.push(8);
    if (outer && !inner && exit === "return") {
        events.push(7);
    }
    if (outer || inner || exit === "throw") {
        events.push(outer ? 13 : inner ? 12 : 11);
    } else {
        if (exit !== "return") {
            if (exit === "normal") {
                events.push(9); // rest of the first iteration
            }
            if (!exit.startsWith("break")) {
                events.push(10); // second iteration
            }
        }
        events.push(14, exit === "return" ? 7 : 15); // delivered, then released by caller
    }
    return events;
}

const prelude = `import { record, notes } from "./boundary";
class Item {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Item>): void { record(this.id); }
}`;

function paths(wait) {
    const calls = [];
    for (const [index, exit] of exits.entries()) {
        for (const handled of [false, true]) {
            for (const inner of [false, true]) {
                for (const outer of [false, true]) {
                    calls.push({
                        call: "run",
                        with: [index, Number(handled), Number(inner), Number(outer)],
                        gives: expected(exit, handled, wait, inner, outer),
                    });
                }
            }
        }
    }
    const action = `
        if (mode === 1) return make();
        if (mode === 2) throw new Error("body");
        if (mode === 3) break;
        if (mode === 4) continue;
        if (mode === 5) break outer;
        if (mode === 6) continue outer;`;
    const params = "mode: int32, handle: boolean, first: boolean, last: boolean";
    return {
        name: wait ? "nested finalizers with await" : "nested finalizers",
        boundary: true,
        turn: wait,
        calls,
        source: `${prelude}
${wait ? 'import { later } from "./turn";' : ""}
function make(): Item { record(3); return new Item(7); }
function fail(): void { throw new Error("outer"); }
${wait ? "async " : ""}function work(${params}): ${wait ? "Task<Item>" : "Item"} {
    outer: for (let i: int32 = 0; i < 2; i += 1) {
        if (i === 1) { record(10); break; }
        try {
            try {
                const body = new Item(1);
                if (handle) throw new Error("enter");
                ${action}
            } catch (error) {
                if (error.message !== "enter") throw new Error("body");
                record(2);
                const handler = new Item(4);
                ${action}
            } finally {
                const inner = new Item(6);
                ${wait ? "await later(); record(5);" : ""}
                if (first) throw new Error("inner");
            }
        } finally {
            const outerItem = new Item(8);
            if (last) fail();
        }
        record(9);
    }
    return new Item(15);
}
export ${wait ? "async " : ""}function run(mode: int32, handle: int32, first: int32, last: int32): ${wait ? "Task<int32[]>" : "int32[]"} {
    try {
        const result = ${wait ? "await " : ""}work(mode, handle !== 0, first !== 0, last !== 0);
        record(14);
    } catch (e) {
        record(e.message === "outer" ? 13 : e.message === "inner" ? 12 : e.message === "body" ? 11 : 0);
    }
    return notes();
}`,
    };
}

// Run each loop on both early close and ordinary exhaustion. The offer
// that was suspended at close does not resume after the finalizer.
function closingLoop(name, body, events) {
    return {
        name,
        boundary: true,
        source: `${prelude}
function* items(): Sequence<int32> {
    try { yield 1; yield 2; }
    finally {
        ${body}
        record(99);
    }
}
export function run(stop: int32): int32[] {
    for (const item of items()) {
        record(item * 100);
        if (item === stop) break;
    }
    return notes();
}`,
        calls: [
            { call: "run", with: [1], gives: [100, ...events, 99] },
            { call: "run", with: [0], gives: [100, 200, ...events, 99] },
        ],
    };
}

function* closingLoops() {
    for (const action of ["continue", "break"]) {
        yield closingLoop(
            `${action} through an inner finally during sequence cleanup`,
            `for (let i: int32 = 0; i < 3; i += 1) {
            try {
                if (i === 1) { ${action}; }
                record(i + 10);
            } finally { record(i + 20); }
            record(i + 30);
        }`,
            action === "continue" ? [10, 20, 30, 21, 12, 22, 32] : [10, 20, 30, 21],
        );
    }
    yield closingLoop(
        "labelled continue through two finalizers during sequence cleanup",
        `outer: for (let i: int32 = 0; i < 2; i += 1) {
            for (let j: int32 = 0; j < 2; j += 1) {
                try {
                    try { if (j === 0) { continue outer; } }
                    finally { record(i + 40); }
                } finally { record(i + 50); }
                record(60);
            }
            record(61);
        }`,
        [40, 50, 41, 51],
    );
    yield closingLoop(
        "continue with an owner and a local catch during sequence cleanup",
        `for (let i: int32 = 0; i < 2; i += 1) {
            const held = new Item(70 + i);
            try {
                try {
                    if (i === 0) { throw new Error("x"); }
                    continue;
                } finally { record(80 + i); }
            } catch { record(90 + i); continue; }
        }`,
        [80, 90, 70, 81, 71],
    );
    yield closingLoop(
        "return inside a function called during sequence cleanup",
        `const f = (n: int32): int32 => {
            try { if (n === 1) { return 5; } return 6; }
            finally { record(7); }
        };
        record(f(1));
        record(f(2));`,
        [7, 5, 7, 6],
    );
}

function* programs() {
    yield paths(false);
    yield paths(true);
    yield* closingLoops();
    yield {
        name: "a return from try or catch crosses one shared finalizer before fallible cleanup",
        boundary: true,
        source: `${prelude}
function read(n: int32): int32 {
    record(1);
    if (n === 0) throw new Error("read");
    return n;
}
function choose(n: int32): int32 {
    try { return read(n); }
    catch { return 7; }
    finally { record(2); }
}
function work(n: int32, fail: boolean): int32 {
    try {
        record(3);
        return choose(n);
    } finally {
        record(4);
        if (fail) throw new Error("cleanup");
    }
}
export function run(n: int32, fail: int32): int32[] {
    try { record(work(n, fail !== 0)); }
    catch (e) { record(e.message === "cleanup" ? 9 : 0); }
    return notes();
}`,
        calls: [
            { call: "run", with: [5, 0], gives: [3, 1, 2, 4, 5] },
            { call: "run", with: [0, 0], gives: [3, 1, 2, 4, 7] },
            { call: "run", with: [5, 1], gives: [3, 1, 2, 4, 9] },
            { call: "run", with: [0, 1], gives: [3, 1, 2, 4, 9] },
        ],
    };
    yield {
        name: "local jumps and function return during cleanup",
        boundary: true,
        source: `${prelude}
function work(): int32 {
    try { return 9; }
    finally {
        const read = (): int32 => { return 5; };
        here: for (let i: int32 = 0; i < 4; i += 1) {
            const local = new Item(i);
            switch (i) {
                case 0: continue here;
                case 1: record(read());
                default: break here;
            }
        }
    }
}
export function run(): int32[] { record(work()); return notes(); }`,
        calls: [{ call: "run", gives: [0, 5, 1, 2, 9] }],
    };
    for (const asynchronous of [false, true]) {
        const prefix = asynchronous ? "async " : "";
        yield {
            name: "resume or close " + (asynchronous ? "async " : "") + "sequence in try and catch",
            boundary: true,
            source: `${prelude}
${prefix}function* items(): ${asynchronous ? "AsyncSequence" : "Sequence"}<int32> {
    try {
        const body = new Item(2);
        yield 1;
        throw new Error("enter");
    } catch {
        const handler = new Item(5);
        yield 3;
        record(4);
    } finally {
        const cleanup = new Item(6);
    }
}
export ${prefix}function run(stop: int32): ${asynchronous ? "Task<int32[]>" : "int32[]"} {
    for ${asynchronous ? "await " : ""}(const item of items()) { record(item); if (item === stop) break; }
    return notes();
}`,
            calls: [
                { call: "run", with: [0], gives: [1, 2, 3, 4, 5, 6] },
                { call: "run", with: [1], gives: [1, 2, 6] },
                { call: "run", with: [3], gives: [1, 2, 3, 5, 6] },
            ],
        };
    }
    yield {
        name: "cleanup can await before the first offer",
        boundary: true,
        turn: true,
        source: `${prelude}
import { later } from "./turn";
async function* items(): AsyncSequence<int32> {
    try { record(1); }
    finally {
        const held = new Item(3);
        await later();
        record(2);
    }
    yield 4;
}
export async function run(): Task<int32[]> {
    for await (const item of items()) record(item);
    return notes();
}`,
        calls: [{ call: "run", gives: [1, 2, 3, 4] }],
    };
}

// A JavaScript task continues after its owner goes away. Only the targets
// with synchronous cancellation can observe the unwinding before run returns.
const closeWaiting = {
    name: "close a task awaiting cleanup with a pending result",
    boundary: true,
    turn: true,
    source: `${prelude}
import { later } from "./turn";
async function pending(): Task<Item> {
    try {
        try { return new Item(2); }
        finally {
            const held = new Item(1);
            await later();
            record(9);
        }
    } finally { record(3); }
}
export function run(): int32[] {
    { const pendingResult = pending(); }
    return notes();
}`,
    calls: [{ call: "run", gives: [1, 2, 3] }],
};

export async function compareFinalizers(compiler, options, immediate = false) {
    const cases = [...programs()];
    if (immediate) {
        cases.push(closeWaiting);
    }
    const { counts } = await runSet(compiler, cases, options);
    return counts;
}
