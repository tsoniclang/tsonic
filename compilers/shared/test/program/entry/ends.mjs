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
        const assembly = compile({ "entry.ts": text });
        const program = assembly.program;
        const entries = [...api.programEntries(program)].map(row => row.name);
        const ids = selected.map(name => entries.indexOf(name));
        const selection = ids.length === 1 ? api.reachOf(assembly, ids[0]) : api.reachBoth(assembly, ...ids);
        assert.deepEqual(
            ids.map((_, i) => api.resultDuty(program, selection, i)),
            expected,
        );
    }

    interfaceEnds(client, compile, types, range);
    environmentEnds(client, compile, range);
    captureEnds(client, compile, range);
    callableDuties(client, compile, checkDuties, closures);
    ownedEnds(client, compile, types, range);
    exportedEnds(client, compile, range);
}

function interfaceEnds(client, compile, types, range) {
    test("private interface ends follow selected owned implementations, foreign inputs stay dynamic", () => {
        const api = client();
        const assembly = compile({
            "entry.ts": `
            interface Shape { area(): int32; }
            class Square implements Shape {
                n: int32;
                constructor(n: int32) { this.n = n; }
                area(): int32 { return this.n * this.n; }
            }
            class File implements Shape {
                constructor() {}
                area(): int32 { return 1; }
                @drop close(this: mut<File>): void {}
            }
            class Broken implements Shape {
                task: Task<void>;
                constructor(task: owned<Task<void>>) { this.task = move(task); }
                area(): int32 { return 2; }
            }
            function value(x: Shape): int32 { return x.area(); }
            function consume(x: owned<Shape>): int32 { return x.area(); }
            export function measure(n: int32): int32 { const s = new Square(n); return value(s); }
            export function read(): int32 { const f = new File(); return value(f); }
            export function plain(): int32 { return consume(new Square(3)); }
            export function held(): int32 { return consume(new File()); }
            export function failed(task: owned<Task<void>>): int32 { return consume(new Broken(move(task))); }
            export function given(x: owned<Shape>): int32 { return consume(move(x)); }
            export function unrelated(): int32 { return 0; }
            `,
        });
        const { program } = assembly;
        const ids = types(program);
        const entries = [...api.programEntries(program)].map(row => row.name);
        const consumer = range(api.instanceCount(program)).find(i => api.instanceText(program, i) === "consume");
        assert.notEqual(consumer, undefined);
        function selected(...names) {
            const choices = names.map(name => entries.indexOf(name));
            assert.ok(choices.every(i => i >= 0));
            return choices.length === 1 ? api.reachOf(assembly, choices[0]) : api.reachBoth(assembly, ...choices);
        }
        function release(chosen, type, retain = null) {
            assert.ok(ids.has(type), type);
            assert.ok(retain === null || ids.has(retain), retain);
            return [...api.releaseFacts(program, chosen, ids.get(type), retain === null ? null : ids.get(retain))];
        }
        // Observable work, physical work including writer retention, failure.
        const silent = [false, false, false];
        const total = [true, true, false];
        const fallible = [true, true, true];
        const measured = selected("measure");
        assert.deepEqual(release(measured, "Shape"), silent);
        assert.deepEqual(release(measured, "Square"), silent);
        const borrowed = selected("read");
        assert.deepEqual(release(borrowed, "File"), total);
        assert.deepEqual(release(borrowed, "Shape"), silent);
        const plain = selected("plain");
        assert.deepEqual(release(plain, "Shape"), silent);
        assert.deepEqual(release(plain, "Shape", "Square"), [false, true, false]);
        assert.deepEqual(release(plain, "Shape", "File"), silent);
        assert.deepEqual(release(selected("unrelated"), "Shape"), fallible);
        for (const names of [["held"], ["plain", "held"], ["held", "plain"]]) {
            assert.deepEqual(release(selected(...names), "Shape"), total, names.join(", "));
        }
        for (const names of [["failed"], ["held", "failed"], ["given"], ["given", "plain"]]) {
            assert.deepEqual(release(selected(...names), "Shape"), fallible, names.join(", "));
        }
        // The whole-program end remains visible. Only the selected action is reduced.
        assert.deepEqual(
            [...api.selectedEnd(program, plain, consumer, false)],
            [false, false, false, true, false, false],
        );
        assert.deepEqual([...api.selectedEnd(program, plain, consumer, true)], [false, true, false, true, true, false]);
        assert.deepEqual(
            [...api.selectedEnd(program, selected("held"), consumer, false)],
            [false, true, false, true, true, false],
        );
    });
}

function environmentEnds(client, compile, range) {
    test("selected environment work follows owned inputs and containers without weakening other ends", () => {
        const api = client();
        const assembly = compile({
            "entry.ts": `
            type Callback = () => int32;
            type Box = { callback: Callback };
            class Hook {
                readonly f: Callback;
                constructor(f: owned<Callback>) { this.f = move(f); }
                @drop release(this: mut<Hook>): void {}
            }
            function one(): int32 { return 1; }
            function apply(f: owned<Callback>): int32 { return f(); }
            function keep(box: owned<Box>): void {}
            function other(value: owned<Hook>): void {}
            export function plain(): int32 { return apply(one); }
            export function empty(): int32 { return apply((): int32 => 2); }
            export function real(n: int32): int32 { return apply(move((): int32 => n)); }
            export function given(f: owned<Callback>): int32 { return apply(move(f)); }
            export function boxed(): void { keep({ callback: one }); }
            export function hook(): void { other(new Hook(one)); }
        `,
        });
        const program = assembly.program;
        const entries = [...api.programEntries(program)].map(row => row.name);
        const all = range(api.instanceCount(program)).map(i => api.instanceText(program, i));
        function answer(names, owner = "apply", retain = false) {
            const ids = names.map(name => entries.indexOf(name));
            const selection = ids.length === 1 ? api.reachOf(assembly, ids[0]) : api.reachBoth(assembly, ...ids);
            return [...api.selectedEnd(program, selection, all.indexOf(owner), retain)];
        }
        // Environment-free, work and failure for the type, whole-program work, selected work and failure.
        for (const name of ["plain", "empty"]) {
            assert.deepEqual(answer([name]), [true, false, false, true, false, false], name);
            assert.deepEqual(answer([name], "apply", true), [true, true, false, true, true, false], name);
        }
        for (const group of [["real"], ["real", "plain"], ["plain", "real"]]) {
            assert.deepEqual(answer(group), [false, false, false, true, false, false], group.join(", "));
            assert.deepEqual(answer(group, "apply", true), [false, true, false, true, true, false], group.join(", "));
        }
        for (const group of [["given"], ["given", "empty"]]) {
            assert.deepEqual(answer(group), [false, true, true, true, true, true], group.join(", "));
        }
        assert.deepEqual(answer(["boxed"], "keep"), [false, false, false, true, false, false]);
        assert.deepEqual(answer(["boxed", "real"], "keep"), [false, false, false, true, false, false]);
        assert.deepEqual(answer(["hook"], "other"), [false, true, false, true, true, false]);
    });

    test("a drop that replaces a callback depends on the selected release of the old value", () => {
        const api = client();
        const assembly = compile({
            "entry.ts": `
            type Handler = () => int32;
            class Saved {
                handler: Handler | null;
                constructor(handler: owned<Handler>) { this.handler = move(handler); }
                @drop clear(this: mut<Saved>): void { this.handler = null; }
            }
            function end(saved: owned<Saved>): void {}
            function one(): int32 { return 1; }
            export function plain(): void { end(new Saved(one)); }
            export function external(handler: owned<Handler>): void { end(new Saved(move(handler))); }
        `,
        });
        const program = assembly.program;
        const entries = [...api.programEntries(program)].map(row => row.name);
        const all = range(api.instanceCount(program)).map(i => api.instanceText(program, i));
        const end = all.indexOf("end");
        for (const [name, fails] of [
            ["plain", false],
            ["external", true],
        ]) {
            const selection = api.reachOf(assembly, entries.indexOf(name));
            assert.equal(api.selectedFailure(program, selection, end, "original"), true);
            assert.equal(api.selectedFailure(program, selection, end, "entry"), fails, name);
            assert.deepEqual(
                [...api.selectedEnd(program, selection, end, false)],
                [false, true, fails, true, true, fails],
                name,
            );
            assert.equal(api.selectedHook(program, selection, end), fails, name);
        }
    });
}

function captureEnds(client, compile, range) {
    test("access at arrow construction is independent of moving its captures", () => {
        const api = client();
        const assembly = compile({
            "entry.ts": `
            export function share(n: owned<int32>): () => int32 { return move((): int32 => n); }
            export function change(): int32 {
                let n: int32 = 0;
                let next = move((): int32 => { n += 1; return n; });
                return next();
            }
            function use<T>(input: T): int32 {
                let n: int32 = 0;
                let next = (): int32 => { n += 1; return n; };
                return next();
            }
            export function call(): int32 { return use<int32>(1); }
        `,
        });
        const program = assembly.program;
        const all = range(api.instanceCount(program)).map(i => api.instanceText(program, i));
        for (const name of ["share", "change", "use"]) {
            const id = all.findIndex(text => text === name || text.startsWith(name + "<"));
            assert.ok(id >= 0, all.join(", "));
            assert.equal(api.arrowAccess(program, id), name === "share" ? "read" : "exclusive", name);
        }
    });

    test("zero captures end like a declared function, leaving real environments intact", () => {
        const api = client();
        const assembly = compile({
            "entry.ts": `
            function one(): int32 { return 1; }
            export function direct(): int32 { const f: () => int32 = one; return f(); }
            export function empty(): int32 { const f = (): int32 => 3; return f(); }
            export function captured(n: int32): int32 { const f = (): int32 => n; return f(); }
        `,
        });
        const program = assembly.program;
        const all = range(api.instanceCount(program)).map(i => api.instanceText(program, i));
        for (const name of ["direct", "empty", "captured"]) {
            assert.equal(
                api.suppliedEnvironment(program, all.indexOf(name)),
                name === "captured" ? name : "empty",
                name,
            );
        }
    });
}

function callableDuties(client, compile, checkDuties, closures) {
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
        const assembly = compile({
            "entry.ts":
                closures +
                `
export function received(f: owned<() => int32>): () => int32 { return move(f); }`,
        });
        const program = assembly.program;
        const names = [...api.programEntries(program)].map(row => row.name);
        const plain = names.indexOf("answer"),
            received = names.indexOf("received");
        assert.equal(api.receivedFunction(program, api.reachOf(assembly, plain)), false);
        assert.equal(api.receivedFunction(program, api.reachOf(assembly, received)), true);
        assert.equal(api.receivedFunction(program, api.reachBoth(assembly, plain, received)), true);
    });

    test("an owned field follows selected captures and a callable from outside counts as unknown", () => {
        const source =
            closures +
            `
type Box = { callback: () => int32 };
export function wrap(): Box { return { callback: answer() }; }
export function keep(): Box { return { callback: retained() }; }
export function received(f: owned<() => int32>): () => int32 { return move(f); }`;
        checkDuties(source, ["wrap"], [false]);
        checkDuties(source, ["keep"], [true]);
        checkDuties(source, ["received"], [true]);
    });
}

function ownedEnds(client, compile, types, range) {
    test("an owned end reaches invisible storage through an arm and a field, independently of hooks", () => {
        const api = client();
        const assembly = compile(
            {
                "edge.ts": "export declare class Key implements Copy {}",
                "entry.ts": `import { Key } from "./edge";
    export class Box { key: Key; constructor(key: Key) { this.key = key; } }
    class Holder { box: Box; constructor(box: owned<Box>) { this.box = move(box); } @drop close(this: mut<Holder>): void {} }
    export function run(box: owned<Box | null>): void {}
    export function view(box: Box): void {}
    export function close(holder: owned<Holder>): void {}
    export function inspect(boxes: Slice<Box>): void {}`,
            },
            ["entry.ts"],
            {},
            { "edge.ts": [{ id: "Key", name: "Key", facts: { category: "handle", identity: true } }] },
        );
        const program = assembly.program;
        const entries = [...api.programEntries(program)].map(row => row.name);
        const ids = types(program);
        const hook = range(api.instanceCount(program)).find(i => api.instanceText(program, i) === "Holder.close");
        assert.notEqual(hook, undefined);
        for (const name of ["run", "view", "close", "inspect"]) {
            const selection = api.reachOf(assembly, entries.indexOf(name));
            for (const part of ["Box", "Key"]) {
                assert.ok(ids.has(part), part);
                assert.equal(
                    api.demandsEnd(selection, ids.get(part)),
                    name === "run" || name === "close",
                    name + " " + part,
                );
            }
            assert.equal(api.reaches(selection, hook), name === "close", name);
        }
    });

    test("only a selected owned result needs the hooks of its parts", () => {
        const api = client();
        const assembly = compile(
            {
                "entry.ts": `
    async function none(): Task<void> {}
    async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }
    class Bad { constructor() {} @drop end(this: mut<Bad>): void { const t = start(); } }
    export function unused(): Bad[] { return [new Bad()]; }
    export function direct(): Bad { return new Bad(); }
    export function view(b: Bad): borrow<Bad, b> { return b; }
    export function run(): int32 { return 1; }
    `,
            },
            ["entry.ts"],
            {},
            {},
            { instances: 1000, application: false, executor: true },
        );
        const program = assembly.program;
        const all = range(api.instanceCount(program)).map(i => api.instanceText(program, i));
        const entries = [...api.programEntries(program)].map(row => row.name);
        const reached = name => api.reachOf(assembly, entries.indexOf(name));
        const hook = all.indexOf("Bad.end");
        assert.ok(hook >= 0);
        for (const name of ["run", "view"]) {
            assert.equal(api.reaches(reached(name), hook), false, name);
        }
        for (const name of ["unused", "direct"]) {
            assert.equal(api.reaches(reached(name), hook), true, name);
            assert.equal(api.localRelease(program, all.indexOf(name)), false, name);
            assert.equal(api.failing(program, all.indexOf(name)), false, name);
        }
        const both = api.reachBoth(assembly, entries.indexOf("run"), entries.indexOf("unused"));
        assert.equal(api.reaches(both, hook), true);
        assert.equal(api.reaches(both, all.indexOf("start")), true);
        assert.equal(api.reachedBodies(both), api.reachedBodies(reached("unused")) + 1);
    });
}

function exportedEnds(client, compile, range) {
    test("two exports of one factory link its hook once and include its external call", () => {
        const api = client();
        const assembly = compile(
            {
                "native.ts": "export declare function record(): void;",
                "lib.ts": `import { record } from "./native.js";
    class Item { constructor() {} @drop close(this: mut<Item>): void { record(); } }
    export function make(): Item { return new Item(); }`,
                "entry.ts": 'export { make as other } from "./lib.js";',
            },
            ["lib.ts", "entry.ts"],
            {},
            {
                "native.ts": [
                    {
                        name: "record",
                        id: "write",
                        facts: { fails: false, reenters: false, thread: "any", requires: "nothing", inputs: [] },
                    },
                ],
            },
        );
        const program = assembly.program;
        const entries = [...api.programEntries(program)].map(row => row.name);
        const hook = range(api.instanceCount(program)).find(i => api.instanceText(program, i) === "Item.close");
        assert.ok(hook !== undefined);
        const own = entries.indexOf("make"),
            other = entries.indexOf("other");
        assert.equal(api.linked(api.reachOf(assembly, own), hook), false);
        assert.equal(api.linked(api.reachOf(assembly, other), hook), true);
        for (const reach of [api.reachBoth(assembly, own, other), api.reachBoth(assembly, other, own)]) {
            assert.equal(api.linked(reach, hook), true);
            assert.equal(api.reachedExternals(reach), 1);
            assert.equal(api.reachedBodies(reach), 3);
        }
    });

    test("walking takes a synchronous sequence regardless of where it came from", () => {
        const api = client();
        const check = (body, expected) => {
            const assembly = compile({
                "entry.ts": `
function* items(): Sequence<int32> { yield 1; yield 2; }
function result(): Sequence<int32> { return items(); }
async function tick(): Task<void> {}
class Holder {
        items: Sequence<int32>;
        constructor(items: owned<Sequence<int32>>) { this.items = move(items); }
    }
export ${body}`,
            });
            const program = assembly.program;
            assert.deepEqual([...api.rounds(program)], expected, body);
        };
        const always = [true, true],
            never = [false, false],
            running = [false, true];
        check("function run(xs: owned<Sequence<int32>>): void { for (const n of move(xs)) {} }", always);
        check(
            "function run(): void { const box = new Holder(items()); const { items: xs } = move(box); for (const n of move(xs)) {} }",
            always,
        );
        check("function run(): void { for (const n of result()) { break; } }", always);
        check("function run(): void { for (const n of [1, 2]) {} }", never);
        check("async function run(): Task<void> { for (const n of items()) { await tick(); } }", never);
        check(
            "async function run(): Task<void> { for (const n of items()) { try {} finally { await tick(); } } }",
            never,
        );
        check("async function run(): Task<void> { for (const n of items()) {} await tick(); }", always);
        check("function* run(xs: owned<Sequence<int32>>): Sequence<int32> { yield* move(xs); }", running);
        check("function* run(): Sequence<int32> { try { yield* items(); } finally {} }", running);
        check("function* run(): Sequence<int32> { for (const n of result()) yield n + 1; }", running);
        check(
            "function* run(): Sequence<int32> { let count = 0; for (const n of items()) { yield n; count += 1; } }",
            running,
        );
        check("function* run(): Sequence<int32> { for (const n of items()) { try { yield n; } finally {} } }", running);
        check("function* run(): Sequence<int32> { for (const n of items()) { yield* items(); } }", [
            ...running,
            ...running,
        ]);
        check(
            "function* run(n: owned<int32>): Sequence<int32> { if (n > 0) yield* run(n - 1); else yield 0; }",
            running,
        );
        check("async function* run(): AsyncSequence<int32> { yield* items(); }", never);
    });
}
