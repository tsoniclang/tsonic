import assert from "node:assert/strict";
import { test } from "node:test";
import { traced } from "../../support/trace.mjs";

const handles = `
    class Item {
        count: Atomic<int32>;
        constructor(n: int32) { this.count = new Atomic<int32>(n); }
        @drop close(this: mut<Item>): void { note(this.count.load()); }
    }
    export function create(n: int32): Shared<Item> { return new Shared<Item>(new Item(n)); }
    export function duplicate(s: Shared<Item>): Shared<Item> { return copy(s); }
    export function transfer(s: owned<Shared<Item>>): Shared<Item> { return move(s); }
    export function release(s: owned<Shared<Item>>): void {}
    export function observe(s: Shared<Item>): Weak<Item> { return s.weak(); }
    export function acquire(w: Weak<Item>): Shared<Item> | null { return w.upgrade(); }
    export function read(s: Shared<Item>): int32 { return s.value.count.load(); }
    export function write(s: Shared<Item>, value: int32): void { s.value.count.store(value); }
`;
const names = ["create", "duplicate", "transfer", "release", "observe", "acquire", "read", "write"];

test("strong copies, transfer, live upgrade and final release refer to a single payload", () => {
    const output = traced(handles, names, `
        const first = api.create(41);
        const weak = api.observe(first);
        const moved = api.transfer(api.duplicate(first));
        api.write(moved, 42);
        assert.equal(api.read(first), 42);
        const rescued = api.acquire(weak);
        assert.notEqual(rescued, null);
        api.release(first);
        api.release(moved);
        events();
        assert.equal(api.read(rescued), 42);
        const other = api.create(7);
        api.release(rescued);
        events(42);
        assert.equal(api.acquire(weak), null);
        api.release(other);
        events(7);
        assert.equal(api.acquire(weak), null);
    `);
    // One thread needs no shared memory.
    assert.deepEqual(output.runtime, ["shared.mjs"]);
});

// Hold the final hook open in one round. The weak observer can then
// distinguish closing upgrades before the hook from closing them afterward.
const recorder = `
    import { workerData } from "node:worker_threads";
    export const log = [];
    export function note(code) {
        log.push(code);
        if (code === 99 && workerData) {
            const signal = workerData.signal;
            Atomics.store(signal, 0, 1);
            Atomics.notify(signal, 0);
            if (Atomics.wait(signal, 1, 0, 5000) === "timed-out") throw new Error("missing observer");
        }
    }
`;

const workerRaceProgram = `
        import { Worker, workerData, parentPort, threadId } from "node:worker_threads";
        import { once } from "node:events";
        function advance(cell, index) {
            Atomics.add(cell, index, 1);
            Atomics.notify(cell, index);
        }
        function wait(cell, index, target) {
            for (;;) {
                const current = Atomics.load(cell, index);
                if (current >= target) return;
                assert.notEqual(Atomics.wait(cell, index, current, 5000), "timed-out");
            }
        }
        if (workerData) {
            parentPort.on("message", ({mode, strong, weak, gate}) => {
                if (mode === "stop") { parentPort.close(); return; }
                advance(gate, 0); wait(gate, 0, 2);
                if (strong) {
                    if (mode === "upgrade") wait(gate, 1, 1);
                    api.release(strong);
                    advance(gate, 2);
                    parentPort.postMessage([threadId, log.splice(0)]);
                } else {
                    if (mode === "release") wait(gate, 2, 1);
                    if (mode === "during") wait(workerData.signal, 0, 1);
                    const result = api.acquire(weak);
                    advance(gate, 1);
                    if (mode === "during") advance(workerData.signal, 1);
                    wait(gate, 2, 1);
                    if (result !== null) {
                        assert.equal(api.read(result), 42);
                        api.write(result, 43);
                        api.release(result);
                    }
                    assert.equal(api.acquire(weak), null);
                    parentPort.postMessage([threadId, log.splice(0), result !== null]);
                }
            });
        } else {
            const signal = new Int32Array(new SharedArrayBuffer(8));
            const open = () => new Worker(new URL(import.meta.url), {workerData:{signal}});
            const a = open(), b = open();
            const exits = Promise.all([once(a,"exit"),once(b,"exit")]);
            const outcomes = new Set();
            try {
                for (let i = 0; i < 1027 && (i < 67 || outcomes.size < 2); i++) {
                    const mode = ["upgrade","release","during"][i] ?? "race";
                    const owner = api.create(41);
                    const posted = api.duplicate(owner);
                    const weak = api.observe(owner);
                    api.write(owner, mode === "during" ? 99 : 42);
                    api.release(owner);
                    const gate = new Int32Array(new SharedArrayBuffer(12));
                    const [sender, observer] = i%2 ? [a,b] : [b,a];
                    const responses = Promise.all([once(sender,"message"),once(observer,"message")]);
                    sender.postMessage({mode,strong:posted,gate});
                    observer.postMessage({mode,weak,gate});
                    const [[[x,first]],[[y,second,won]]] = await responses;
                    assert.notEqual(x,y);
                    assert.equal(x,sender.threadId);
                    assert.equal(y,observer.threadId);
                    if (mode !== "race") assert.equal(won, mode === "upgrade");
                    assert.deepEqual(first, won ? [] : [mode === "during" ? 99 : 42]);
                    assert.deepEqual(second, won ? [43] : []);
                    assert.equal(api.acquire(weak), null);
                    if (mode === "race") outcomes.add(won);
                }
                assert.equal(outcomes.size,2);
            } finally {
                for (const worker of [a,b]) worker.postMessage({mode:"stop"});
                assert.deepEqual(await exits, [[0],[0]]);
            }
        }
    `;

test("shared count serializes final release and upgrade in separate workers", () => {
    traced(handles, names, workerRaceProgram, {worker:true, recorder});
});

test("posting nested handles moves the record once, failed cloning leaves local owners intact", () => {
    traced(handles + `
        class Group {
            a: Shared<Item>;
            b: Shared<Item>;
            constructor(a: owned<Shared<Item>>, b: owned<Shared<Item>>) { this.a = move(a); this.b = move(b); }
            @drop release(this:mut<Group>):void { note(3); }
        }
        @reference class Identity {}
        class Ref {
            marker: Identity;
            constructor() { this.marker = new Identity(); }
            @drop release(this:mut<Ref>):void { note(5); }
        }
        export function ref():Shared<Ref> { return new Shared<Ref>(new Ref()); }
        export function consume(s:owned<Shared<Ref>>):void {}
        export function group(): Group { return new Group(create(1),create(2)); }
        export function nested(): Shared<Group> { return new Shared<Group>(group()); }
        export function dropGroup(g:owned<Group>):void {}
        export function dropNested(g:owned<Shared<Group>>):void {}
    `, [...names,"group","nested","dropGroup","dropNested","ref","consume"], `
        import { Worker, workerData, parentPort } from "node:worker_threads";
        import { once } from "node:events";
        if (workerData) {
            parentPort.once("message", ({group, nested}) => {
                api.dropGroup(group); events(3,2,1);
                api.dropNested(nested); events(3,2,1);
                parentPort.postMessage("released");
            });
        } else {
            const worker = new Worker(new URL(import.meta.url),{workerData:true});
            const exit = once(worker, "exit");
            const local = api.ref();
            assert.throws(() => structuredClone(local), {name:"DataCloneError"});
            assert.throws(() => worker.postMessage({nested:[local]}), {name:"DataCloneError"});
            events();
            api.consume(local); events(5);
            const group = api.group();
            const weak = api.observe(group.a);
            const nested = api.nested();
            const inner = api.observe(nested.value.a);
            const message = once(worker,"message");
            worker.postMessage({group,nested});
            assert.deepEqual(await message,["released"]);
            assert.deepEqual(await exit,[0]);
            assert.equal(api.acquire(weak), null);
            assert.equal(api.acquire(inner), null);
        }
    `, {worker:true});
});

test("generic construction, copy, upgrade and drop agree on a closed worker layout", () => {
    traced(handles + `
        class Box<T> { value:T; constructor(v:owned<T>) { this.value=move(v); } }
        function make<T>(v:owned<T>):Shared<T> { return new Shared<T>(move(v)); }
        function dup<T>(s:Shared<T>):Shared<T> { return copy(s); }
        function up<T>(w:Weak<T>):Shared<T>|null { return w.upgrade(); }
        function finish<T>(s:owned<Shared<T>>):void {}
        export function wrap():Shared<Box<Item>> { return make(new Box<Item>(new Item(5))); }
        export function retain(s:Shared<Box<Item>>):Shared<Box<Item>> { return dup(s); }
        export function weak(s:Shared<Box<Item>>):Weak<Box<Item>> { return s.weak(); }
        export function get(w:Weak<Box<Item>>):Shared<Box<Item>>|null { return up(w); }
        export function close(s:owned<Shared<Box<Item>>>):void { finish(move(s)); }
    `, ["wrap","retain","weak","get","close"], `
        const s=api.wrap();
        const count=s.owners;
        const weak=structuredClone(api.weak(s));
        const second=structuredClone(api.retain(s));
        assert.equal(Atomics.load(count,0),2n);
        const last=api.get(weak);
        assert.equal(Atomics.load(count,0),3n);
        api.close(s);
        api.close(second);
        events();
        api.close(last);
        assert.equal(Atomics.load(count,0),0n);
        assert.equal(api.get(weak),null);
        events(5);
    `,{worker:true});
});
