import assert from "node:assert/strict";
import { test } from "node:test";
import { compileClient } from "../../../bootstrap/client.mjs";

const api = await compileClient("src/index.ts", { roots: ["test/verify/cleanup/close.tsonic.ts"] });

function observed(text, inspect = api.closeEffects) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 10000, 10000, 100);
    api.limitAnalysis(project, 512, 500000000, 100000);
    api.limitEvaluation(project, 10000000, 256, 33554432);
    api.addModule(
        project,
        "app",
        "entry",
        Buffer.from(
            text +
                `
        import { drop, finish } from "lang:classes";
        import { Sequence, AsyncSequence } from "lang:sequences";`,
        ),
    );
    api.nameModule(project, "entry.ts", "entry.ts", "entry.ts");
    api.addRoot(project, "app", "entry");
    const result = api.checkSource(project);
    assert.deepEqual(
        result.diagnostics.map(d => d.code),
        [],
    );
    return inspect(result.assembly?.program);
}

test("a decided arm is excluded even in a body without owned locals", () => {
    for (const condition of ["true", "false", "!true", "!false", "true && false", "false || true"]) {
        const body = "export function f(): int32 { if (" + condition + ") return 1; else return 2; }";
        assert.equal(
            observed(body, () => true),
            true,
        );
    }
});

const consumer = `
export function run(): string {
    try { for (const value of items()) { if (value === 1) break; } }
    catch (e) { return e.message; }
    return "missed the step";
}`;

test("close reaches a throwing loop step after a continue restores the enclosing handler", () => {
    const source = `
function step(i: int32): never { throw new Error("step"); }
function* items(): Sequence<int32> {
    try {
        for (let i: int32 = 0; i < 1; i = step(i)) {
            try { yield 1; } finally { continue; }
        }
    } catch (e) { throw new Error(e.message); }
}`;
    assert.equal(observed(source + consumer), "fails");
    assert.equal(observed(source.replace("throw new Error(e.message);", "return;") + consumer), "quiet");
    assert.equal(
        observed('function* items(): Sequence<int32> { yield 1; throw new Error("step"); }' + consumer),
        "quiet",
    );
});

test("closing a task can reach the code after a break in a finalizer", () => {
    const task = `
async function tick(): Task<void> {}
async function pending(): Task<void> {
    while (true) { try { await tick(); } finally { break; } }
    throw new Error("after");
}
export function run(): void { const task = pending(); }`;
    assert.equal(observed(task), "fails");
    assert.equal(observed(task.replace("finally { break; }", "finally { return; }")), "quiet");
});

test("sharing the inner finalizer emits one unconditional end per local value and exit", () => {
    const source = `
class Mark {
    n: int32;
    constructor(n: int32) { if (n === 0) throw new Error("zero"); this.n = n; }
    @drop end(this: mut<Mark>): void { this.n = 0; }
}
export function run(digit: int32): Mark {
    try { return new Mark(digit); }
    finally {
        const other = new Mark(2);
        try {} finally { const third = new Mark(digit - 1); }
    }
}`;
    assert.equal(observed(source, api.uniqueEnds), true);
});

test("only an asynchronous offer can still own the item at close", () => {
    const item = "class Item { constructor() {} @drop close(this: mut<Item>): void {} }";
    assert.equal(observed(item + "export function* plain(): Sequence<Item> { yield new Item(); }"), "no end");
    assert.equal(observed(item + "export async function* later(): AsyncSequence<Item> { yield new Item(); }"), "quiet");
    assert.equal(observed("export async function* plain(): AsyncSequence<int32> { let i = 1; yield i; }"), "no end");
});

test("suspension in a finalizer saves just its pending error or return value", () => {
    const source = `
async function later(): Task<void> {}
export async function read(n: int32): Task<int32> {
    try { if (n === 0) throw new Error("zero"); return n; }
    finally { await later(); }
}`;
    assert.equal(observed(source, api.exactWaits), true);
});

test("a failing end and loss of a returned task cross the root just once", () => {
    const source = `
async function pause(): Task<int32> { return 1; }
export function run(): Task<void> {
    let n: int32 = 4;
    let f = move(async (): Task<void> => { n += 1; await pause(); });
    return f();
}`;
    assert.equal(observed(source, api.rootLoss), true);
});

test("a failed input end runs the completed receiver's drop exactly once", () => {
    const source = `
class C {
    n: int32;
    constructor(x: owned<Task<int32>>) { this.n = 1; }
    @drop end(this: mut<C>): void { this.n = 0; }
}
export function f(x: owned<Task<int32>>): void { new C(move(x)); }`;
    assert.equal(observed(source, api.receiverEnd), true);
});

test("the receiver ends before suspension and only the outstanding task closes", () => {
    const source = `
class Calls { async async(): Task<int32> { return 2; } }
export async function run(): Task<int32> { return await new Calls().async(); }`;
    assert.equal(observed(source, api.closesOutstanding), true);
});

test("a local error crosses an inner finalizer without ending the active close", () => {
    const nested = 'try { throw new Error("oops"); } finally { marker(); }';
    for (const first of [
        "export function* f(): Sequence<int32> { try { yield 1; }",
        "async function start(): Task<int32> { return 1; } export async function f(): Task<int32> { try { return await start(); }",
    ]) {
        const head = "function marker(): void {} " + first;
        const caught = head + " finally { try { " + nested + " } catch { marker(); } } }";
        const escaping = head + " finally { " + nested + " } }";
        assert.equal(
            observed(caught, program => api.nestedFailure(program, 1)),
            "handler",
        );
        assert.equal(
            observed(escaping, program => api.nestedFailure(program, 1)),
            "closer",
        );
        const deeper = "try { try { " + nested + " } finally { marker(); } } finally { marker(); }";
        assert.equal(
            observed(caught.replace(nested, deeper), program => api.nestedFailure(program, 3)),
            "handler",
        );
        assert.equal(
            observed(escaping.replace(nested, deeper), program => api.nestedFailure(program, 3)),
            "closer",
        );
    }
});

test("a conditional move keeps the proof that the remaining arm owes no end", () => {
    const head = `
class Tx { @finish end(this: owned<Tx>): void {} }
class K { @drop close(this: mut<K>): void {} }
type U = Tx | K | null;
export function f(c: boolean): void {
    let a: U = new Tx();
    if (is<Tx>(a)) move(a).end();
`;
    // The first move needs a presence flag. After the next store the
    // flag still distinguishes present from absent on the last two paths.
    for (const tail of [
        "a = null; if (c) move(a);",
        'a = null; try { if (c) throw new Error("e"); move(a); } catch {}',
        "a = null; if (c) move(a); a = new K();",
        "a = new K(); if (c) move(a);",
    ]) {
        assert.equal(
            observed(head + tail + "}", () => true),
            true,
            tail,
        );
    }
});

test("a failed iterator end on a resumed throw has no displaced return", () => {
    const text = `
function* items(): Sequence<int32> {
    try { yield 1; } finally { throw new Error("close"); }
}
function check(n: int32): void { if (n > 9) throw new Error("check"); }
export function run(n: int32): int32 {
    try {
        for (const item of items()) {
            try { try { return item; } finally { check(n); } }
            finally { check(4); }
        }
    } catch {}
    return 3;
}`;
    assert.equal(observed(text, api.resumedFailure), true);
});

test("a stored task owes its pending close or unread value, never a stored execution error", () => {
    const pending = `
async function tick(): Task<void> {}
async function pending(): Task<void> { try { await tick(); } finally { throw new Error("close"); } }
class Item { constructor() {} @drop end(this: mut<Item>): void { const t = pending(); } }
`;
    function result(type, body) {
        return observed(
            pending +
                `
async function make(): Task<${type}> { ${body} }
export function run(): void { const t = make(); }`,
        );
    }
    assert.equal(result("int32", 'throw new Error("execution");'), "quiet");
    assert.equal(result("int32", "return 1;"), "quiet");
    assert.equal(result("Item", "return new Item();"), "fails");
    assert.equal(result("Item[]", "return [new Item()];"), "fails");
    assert.equal(result("Task<void>", "return pending();"), "fails");
    assert.equal(observed(pending + "export function run(): void { const t = pending(); }"), "fails");
});

test("an inner close failure ends earlier root owners before losing a return", () => {
    for (const code of [
        "{ const it = start(); try { return new K(); } finally {} }",
        "try {} finally { const it = start(); return new K(); }",
    ]) {
        assert.equal(
            observed(
                `
class K { constructor() {} @drop end(this: mut<K>): void {} }
export function run(start: () => Sequence<int32>): K {
    const first = new K();
    ${code}
}`,
                api.orderedLoss,
            ),
            true,
            code,
        );
    }
});

test("installing a whole owner sets a nested field flag before a conditional move", () => {
    assert.equal(
        observed(
            `
class K { constructor() {} @drop end(this: mut<K>): void {} }
class Has { k: K; constructor(k: owned<K>) { this.k = move(k); } }
class Outer { h: Has; constructor(h: owned<Has>) { this.h = move(h); } }
function take(k: owned<K>): void {}
function look(k: K): void {}
export function run(c: boolean): void {
    let o = new Outer(new Has(new K()));
    if (c) take(move(o.h.k));
    o.h.k = new K();
    if (!c) look(o.h.k);
}`,
            api.nestedInstall,
        ),
        true,
    );
});

test("a producer's failing finally follows the pending transfer at the consumer end", () => {
    const producer = `
class Ticket { constructor() {} @drop end(this: mut<Ticket>): void {} }
function* items(): Sequence<int32> { try { yield 1; } finally { throw new Error("close"); } }
`;
    const loop = "for (const item of items())";
    assert.equal(
        observed(
            producer +
                `export function run(): Ticket {
        ${loop} return new Ticket();
        return new Ticket();
    }`,
            api.rootLoss,
        ),
        true,
    );
    assert.equal(observed(producer + `export function run(): void { ${loop} throw new Error("body"); }`), "fails");
    assert.equal(
        observed(
            producer +
                `export function run(): void {
        outer: ${loop} for (const other of items()) break outer;
    }`,
            api.uniqueEnds,
        ),
        true,
    );
});
