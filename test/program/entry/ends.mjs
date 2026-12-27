import assert from "node:assert/strict";
import { test } from "node:test";

export function endTests(client, compile, types, range) {
    const closures = `
class Ticket { number: int32; constructor() { this.number = 1; } @drop close(this: mut<Ticket>): void {} }
export function answer(): () => int32 { return (): int32 => 1; }
function read(t: Ticket): int32 { return t.number; }
export function projected(): () => int32 { const t = new Ticket(); return move((): int32 => t.number); }
export function retained(): () => int32 { const t = new Ticket(); return move((): int32 => read(t)); }`;

    function checkDuties(text, selected, expected) {
        const api = client();
        const program = compile({ "entry.ts": text });
        const entries = [...api.programEntries(program)].map(row => row.name);
        const ids = selected.map(name => entries.indexOf(name));
        const selection = ids.length === 1 ? api.reachOf(program, ids[0]) : api.reachBoth(program, ...ids);
        assert.deepEqual(ids.map((_, i) => api.resultDuty(program, selection, i)), expected);
    }

    test("a plain exported closure has no duty even with another closure of the same type unselected", () => {
        checkDuties(closures, ["answer"], [false]);
        checkDuties(closures, ["projected"], [false]);
    });

    test("a selected capture of an owner gives the callable a duty", () => {
        checkDuties(closures, ["retained"], [true]);
    });

    test("selected results of the same callable type share one duty", () => {
        checkDuties(closures, ["answer", "retained"], [true, true]);
    });

    test("an interface follows the selected owned implementations", () => {
        const source = `
interface Shown { show(): int32; }
class Plain implements Shown { constructor() {} show(): int32 { return 1; } }
class File implements Shown { constructor() {} show(): int32 { return 2; } @drop close(this: mut<File>): void {} }
export function bare(): Shown { return new Plain(); }
export function held(): Shown { return new File(); }`;
        checkDuties(source, ["bare"], [false]);
        checkDuties(source, ["held"], [true]);
        checkDuties(source, ["held", "bare"], [true, true]);
    });

    test("only the selected boundary determines which callable values can come from outside", () => {
        const api = client();
        const program = compile({ "entry.ts": closures + `
export function received(f: owned<() => int32>): () => int32 { return move(f); }` });
        const names = [...api.programEntries(program)].map(row => row.name);
        const plain = names.indexOf("answer"), received = names.indexOf("received");
        assert.equal(api.receivedFunction(program, api.reachOf(program, plain)), false);
        assert.equal(api.receivedFunction(program, api.reachOf(program, received)), true);
        assert.equal(api.receivedFunction(program, api.reachBoth(program, plain, received)), true);
    });

    test("an owned field follows selected captures and a callable from outside counts as unknown", () => {
        const source = closures + `
type Box = { callback: () => int32 };
export function wrap(): Box { return { callback: answer() }; }
export function keep(): Box { return { callback: retained() }; }
export function received(f: owned<() => int32>): () => int32 { return move(f); }`;
        checkDuties(source, ["wrap"], [false]);
        checkDuties(source, ["keep"], [true]);
        checkDuties(source, ["received"], [true]);
    });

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
