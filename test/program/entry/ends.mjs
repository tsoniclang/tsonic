import assert from "node:assert/strict";
import { test } from "node:test";

export function endTests(client, compile, types, range) {
    test("an owned end reaches invisible storage through an arm and a field, independently of hooks", () => {
        const api = client();
        const program = compile({
            "edge.ts": "export declare class Key implements ImplicitlyCopyable {}",
            "entry.ts": `import { Key } from "./edge";
    export class Box { key: Key; constructor(key: Key) { this.key = key; } }
    class Holder { box: Box; constructor(box: owned<Box>) { this.box = move(box); } @drop close(this: mut<Holder>): void {} }
    export function run(box: owned<Box | null>): void {}
    export function view(box: Box): void {}
    export function close(holder: owned<Holder>): void {}
    export function inspect(boxes: Slice<Box>): void {}`
        }, ["entry.ts"], {}, { "edge.ts": [{ id: "Key", name: "Key", facts: { category: "handle", identity: true } }] });
        const entries = [...api.programEntries(program)].map(row => row.name);
        const ids = types(program);
        const hook = range(api.instanceCount(program)).find(i => api.instanceText(program, i) === "Holder.close");
        assert.notEqual(hook, undefined);
        for (const name of ["run", "view", "close", "inspect"]) {
            const selection = api.reachOf(program, entries.indexOf(name));
            for (const part of ["Box", "Key"]) {
                assert.ok(ids.has(part), part);
                assert.equal(api.demandsEnd(selection, ids.get(part)), name === "run" || name === "close", name + " " + part);
            }
            assert.equal(api.reaches(selection, hook), name === "close", name);
        }
    });

    test("only a selected owned result needs the hooks of its parts", () => {
        const api = client();
        const program = compile({ "entry.ts": `
    async function none(): Task<void> {}
    async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }
    class Bad { constructor() {} @drop end(this: mut<Bad>): void { const t = start(); } }
    export function unused(): Shared<Bad> { return new Shared<Bad>(new Bad()); }
    export function direct(): Bad { return new Bad(); }
    export function view(b: Bad): borrow<Bad, b> { return b; }
    export function run(): int32 { return 1; }
    ` });
        const all = range(api.instanceCount(program)).map(i => api.instanceText(program, i));
        const entries = [...api.programEntries(program)].map(row => row.name);
        const reached = name => api.reachOf(program, entries.indexOf(name));
        const hook = all.indexOf("Bad.end");
        assert.ok(hook >= 0);
        for (const name of ["run", "view"]) assert.equal(api.reaches(reached(name), hook), false, name);
        for (const name of ["unused", "direct"]) {
            assert.equal(api.reaches(reached(name), hook), true, name);
            assert.equal(api.localRelease(program, all.indexOf(name)), false, name);
            assert.equal(api.failing(program, all.indexOf(name)), false, name);
        }
        const both = api.reachBoth(program, entries.indexOf("run"), entries.indexOf("unused"));
        assert.equal(api.reaches(both, hook), true);
        assert.equal(api.reaches(both, all.indexOf("start")), true);
        assert.equal(api.reachedBodies(both), api.reachedBodies(reached("unused")) + 1);
    });

    test("two exports of one factory link its hook once and include its external call", () => {
        const api = client();
        const program = compile({
            "native.ts": "export declare function record(): void;",
            "lib.ts": `import { record } from "./native.js";
    class Item { constructor() {} @drop close(this: mut<Item>): void { record(); } }
    export function make(): Item { return new Item(); }`,
            "entry.ts": 'export { make as other } from "./lib.js";'
        }, ["lib.ts", "entry.ts"], {}, { "native.ts": [{ name: "record", id: "write",
            facts: { fails: false, reenters: false, thread: "any", requires: "nothing", inputs: [] } }] });
        const entries = [...api.programEntries(program)].map(row => row.name);
        const hook = range(api.instanceCount(program)).find(i => api.instanceText(program, i) === "Item.close");
        assert.ok(hook !== undefined);
        const own = entries.indexOf("make"), other = entries.indexOf("other");
        assert.equal(api.linked(api.reachOf(program, own), hook), false);
        assert.equal(api.linked(api.reachOf(program, other), hook), true);
        for (const reach of [api.reachBoth(program, own, other), api.reachBoth(program, other, own)]) {
            assert.equal(api.linked(reach, hook), true);
            assert.equal(api.reachedExternals(reach), 1);
            assert.equal(api.reachedBodies(reach), 3);
        }
    });
}
