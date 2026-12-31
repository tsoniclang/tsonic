import assert from "node:assert/strict";
import { run } from "../../../support/source.mjs";
import { test } from "node:test";
import { foreign, lent } from "../../../support/foreign.mjs";
import { exercise } from "../../../support/project.mjs";
import { traced } from "../../../support/trace.mjs";

const tokens = `
    class Token {
        id: int32;
        constructor(n: int32) { this.id = n; }
        @drop dispose(this: mut<Token>): void { note(this.id); }
    }
    export function make(n: int32): Token { return new Token(n); }
    export function end(owner: owned<Token>): void {}
`;

test("a generator consumes its input before entry and releases it on every close path", () => {
    traced(
        tokens +
            `
        export function* stream(t: owned<Token>, n: owned<int32>): Sequence<int32 | null> {
            note(1);
            const inner = new Token(2);
            try {
                yield t.id;
                yield null;
                yield 42 / n;
            } finally { note(3); }
        }
    `,
        ["make", "stream", "end"],
        `
        const unopened = api.stream(api.make(5), 1);
        events();
        assert.deepEqual(unopened.return(), {done:true, value:undefined});
        unopened.return();
        events(5);
        const short = api.stream(api.make(6), 1);
        assert.deepEqual(short.next(), {done:false, value:6});
        events(1);
        short.return(); short.return(); events(3,2,6);
        for (const n of [1,0]) {
            const iterator = api.stream(api.make(7), n);
            events();
            assert.deepEqual(iterator.next(), {done:false,value:7});
            events(1);
            assert.deepEqual(iterator.next(), {done:false,value:null});
            if (n === 0) assert.throws(() => iterator.next(), {category:"ZeroDivisor", operation:"Divide"});
            else assert.deepEqual(iterator.next(), {done:false,value:42});
            assert.deepEqual(iterator.next(), {done:true,value:undefined});
            iterator.return(); events(3,2,7);
        }
    `,
    );
});

test("a native task awaits the child before its own finalizer and cleanup", () => {
    traced(
        tokens +
            `
        async function child(t: owned<Token>): Task<Token> {
            note(1);
            return move(t);
        }
        export async function outer(v: owned<Token>): Task<int32> {
            const local = new Token(3);
            try {
                const result = await child(move(v));
                note(4);
                return result.id;
            } finally { note(2); }
        }
        export async function take(v: owned<Token>): Task<Token> { return move(v); }
    `,
        ["make", "outer", "take", "end"],
        `
        const pending = api.outer(api.make(7));
        events(1);
        assert.ok(pending instanceof Promise);
        assert.equal(await pending, 7);
        events(4,7,2,3);
        const result = await api.take(api.make(10));
        events();
        api.end(result); events(10);
    `,
    );
});

test("synchronous borrowed prefix, movable state and task failures survive nested await", () => {
    traced(
        tokens +
            `
        async function compute(n: owned<int32>): Task<int32> { return 42 / n; }
        export async function read(t: Token, n: owned<int32>): Task<int32> {
            const id = t.id;
            const held = new Token(2);
            const part = await compute(n);
            return id + part + held.id;
        }
    `,
        ["make", "read", "end"],
        `
        for (const n of [1,0]) {
            const input = api.make(3);
            const task = api.read(input,n);
            api.end(input); events(3);
            if (n === 1) assert.equal(await task,47);
            else await assert.rejects(task, {category:"ZeroDivisor", operation:"Divide", source:"main.ts"});
            events(2);
        }
    `,
    );
});

test("a closed guard can precede a yield and the next advance can reacquire", () => {
    traced(
        tokens +
            `
        import { Mutex } from "common:mutex";
        export function* sequence():Sequence<int32> {
            const m = new Mutex<int32>(41);
            { let g = m.lock(); g.value += 1; }
            yield 1;
            let n: int32;
            { let g = m.lock(); n = g.value; }
            yield n;
        }
    `,
        ["sequence"],
        `
        assert.deepEqual(Array.from(api.sequence()), [1,42]);
    `,
        { worker: true, dependencies: { "@tsonic/common": "*" } },
    );
});

test("a moved closure carries transferable state in an async function until delivery", () => {
    traced(
        tokens +
            `
        function read(t:Token):int32 { return t.id; }
        async function step():Task<int32> { return 2; }
        export async function run(t:owned<Token>):Task<int32> {
            const cb = move(():int32 => read(t));
            const n = await step();
            return cb()+n;
        }
    `,
        ["make", "run", "end"],
        `
        const first=api.run(api.make(40));
        events();
        assert.equal(await first,42);
        events(40);
        assert.equal(await api.run(api.make(9)),11);
        events(9);
    `,
    );
});

test("generator close unwinds only entered scopes, in order, at every yield", () => {
    traced(
        tokens +
            `
        export function* rows(n: owned<int32>): Sequence<int32> {
            const outer = new Token(90);
            try {
                for (let i: int32 = 0; i < n; i += 1) {
                    const inner = new Token(20 + i);
                    try {
                        note(i);
                        yield i * i;
                    } finally { note(10 + i); }
                }
            } finally { note(80); }
        }
    `,
        ["rows"],
        `
        for (let n = 0; n <= 8; n++) {
            for (let stop = 0; stop <= n; stop++) {
                const rows = api.rows(n);
                events();
                for (let i = 0; i < stop; i++) {
                    assert.deepEqual(rows.next(), {done: false, value: i * i});
                    if (i === 0) events(0);
                    else events(9 + i, 19 + i, i);
                }
                if (stop === n) assert.equal(rows.next().done, true);
                rows.return();
                rows.return();
                assert.equal(rows.next().done, true);
                if (stop > 0) events(9 + stop, 19 + stop, 80, 90);
                else if (n === 0) events(80, 90);
                else events();
            }
        }
    `,
    );
});

test("an awaited failure unwinds the current iteration and every enclosing scope once", () => {
    traced(
        tokens +
            `
        async function quotient(divisor: owned<int32>): Task<int32> { return 12 / divisor; }
        export async function sum(n: owned<int32>, fail: owned<int32>): Task<int32> {
            const outer = new Token(90);
            let total: int32 = 0;
            try {
                for (let i: int32 = 0; i < n; i += 1) {
                    const inner = new Token(20 + i);
                    try {
                        note(i);
                        const value = await quotient(i === fail ? 0 : 2);
                        total += value;
                    } finally { note(10 + i); }
                }
                return total;
            } finally { note(80); }
        }
    `,
        ["sum"],
        `
        for (let n = 0; n <= 8; n++) {
            for (let fail = 0; fail <= n; fail++) {
                const task = api.sum(n, fail);
                if (fail === n) assert.equal(await task, 6 * n);
                else await assert.rejects(task, {category:"ZeroDivisor", operation:"Divide"});
                const entered = Math.min(n, fail + 1);
                const trace = Array.from({ length: entered }, (_, i) => [i, i + 10, i + 20]);
                events(...trace.flat(), 80, 90);
            }
        }
    `,
    );
});

test("waiting for a sequence item preserves the finalizer and handler even without reading the item", () => {
    traced(
        `
        async function* stream(): AsyncSequence<int32> { yield 5; yield 6; }
        export async function count(): Task<int32> {
            let n: int32 = 0;
            try {
                try {
                    for await (const item of stream()) { n += 1; }
                } finally { note(n); throw new Error("after"); }
            } catch (error) { note(8); }
            return n;
        }
    `,
        ["count"],
        `
        assert.equal(await api.count(), 2);
        events(2, 8);
    `,
    );
});

// A native promise has no caller close. Async iterator return is serialized with next,
// including the await that precedes its next yield.
test("Ticket ends once on return at yield and on return queued during await", () => {
    traced(
        `
        class Ticket {
            id: int32;
            constructor(id: int32) { this.id = id; }
            @drop end(this: mut<Ticket>): void { note(this.id); }
        }
        async function pause(): Task<void> { note(2); }
        export async function* items(id: owned<int32>): AsyncSequence<int32> {
            const ticket = new Ticket(id);
            try {
                yield 1;
                await pause();
                note(3);
                yield ticket.id;
            } finally { note(4); }
        }
    `,
        ["items"],
        `
        const first = api.items(10);
        assert.deepEqual(await first.next(), { value: 1, done: false });
        events();
        assert.equal((await first.return()).done, true);
        assert.equal((await first.return()).done, true);
        events(4, 10);

        const waiting = api.items(20);
        assert.deepEqual(await waiting.next(), { value: 1, done: false });
        const pending = waiting.next();
        const closing = waiting.return();
        events(2);
        assert.deepEqual(await pending, { value: 20, done: false });
        assert.equal((await closing).done, true);
        assert.equal((await waiting.next()).done, true);
        events(3, 4, 20);
    `,
    );
});

for (const asynchronous of [false, true]) {
    test((asynchronous ? "async" : "sync") + " yield distinguishes return and next in a failing finally", () => {
        traced(
            tokens +
                `
            export ${asynchronous ? "async " : ""}function* stream(n: owned<int32>): ${asynchronous ? "AsyncSequence" : "Sequence"}<int32> {
                const owner = new Token(1);
                try {
                    try { yield 10; } finally {
                        note(2);
                        if (n === 0) throw new Error("end");
                    }
                } catch (error) { note(3); }
                note(4);
            }
        `,
            ["stream"],
            `
            for (const mode of ["return", "next"]) {
                const stream = api.stream(0);
                assert.deepEqual(await stream.next(), {value:10, done:false});
                events();
                if (mode === "return") {
                    await assert.rejects(async () => stream.return(), {message:"end"});
                    events(2,1);
                } else {
                    assert.equal((await stream.next()).done, true);
                    events(2,3,4,1);
                }
                assert.equal((await stream.return()).done, true);
                events();
            }
        `,
        );
    });
}

test("a JavaScript caller hands off a rejected task before a later await or first request", () => {
    traced(
        `
        export async function both(a: owned<Task<int32>>, b: owned<Task<int32>>): Task<int32> {
            await move(b);
            return await move(a);
        }
        export async function* stream(value: owned<Task<int32>>): AsyncSequence<int32> {
            yield await move(value);
        }
    `,
        ["both", "stream"],
        `
        const eventsSeen = [];
        process.on("unhandledRejection", () => eventsSeen.push("unhandled"));
        process.on("rejectionHandled", () => eventsSeen.push("late handler"));
        const turn = () => new Promise(resolve => setImmediate(resolve));
        for (const producer of [false, true]) {
            const cause = new Error("early");
            const first = Promise.reject(cause);
            let resume;
            const second = new Promise(resolve => { resume = resolve; });
            const stream = producer ? api.stream(first) : null;
            const result = producer ? null : api.both(first, second);
            const caught = result?.catch(error => error);
            await turn();
            cause.message = "delivered";
            resume(1);
            const error = await (producer ? stream.next().catch(error => error) : caught);
            assert.equal(error.message, "delivered");
            await assert.rejects(first, reason => reason === cause);
            await turn();
            assert.deepEqual(eventsSeen, []);
        }
    `,
    );
});

test("a native callback transfers a rejected promise before the callback waits on its other input", () => {
    const output = foreign(
        `
        import { use } from "./foreign.js";
        async function both(a: owned<Task<int32>>, b: owned<Task<int32>>): Task<int32> {
            await move(b);
            return await move(a);
        }
        export async function run(): Task<int32> { return await use(both); }
    `,
        ["run"],
        [
            {
                declaration:
                    "use(run: owned<(a: owned<Task<int32>>, b: owned<Task<int32>>) => Task<int32>>): Task<int32>",
                rules: { fails: true, reenters: true },
                parameters: { run: { ...lent, keeps: true, calls: ["later", "repeated"], accepts: "native" } },
            },
        ],
        {
            native: `
        export function use(call) {
            const first = Promise.reject(new Error("first"));
            const second = new Promise(resolve => setImmediate(resolve, 2));
            return call(first, second);
        }
    `,
        },
    );
    exercise(output, `await assert.rejects(api.run(), { message: "first" });`);
});

test("task returns and offered items carry the union arm through forwarding", async () => {
    const { api } = await run(`
        class First { code: int32; constructor() { this.code = 1; } }
        class Second { code: int32; constructor() { this.code = 2; } }
        async function make(): Task<First | Second> { return new First(); }
        async function forward(): Task<First | Second> { return await make(); }
        function* items(): Sequence<First | Second> { yield new Second(); }
        export async function read(): Task<int32> {
            const item = await forward();
            if (!is<First>(item)) return 0;
            for (const other of items()) {
                if (is<Second>(other)) return item.code + other.code;
            }
            return -1;
        }
    `);
    assert.equal(await api.read(), 3);
});

test("an offered interface item belongs to the recipient, whether the sequence is closed or resumed", () => {
    traced(
        `
        interface Shape { area(): int32; }
        class Square implements Shape {
            area(): int32 { return 4; }
            @drop dispose(this: mut<Square>): void { note(1); }
        }
        export async function* rows(): AsyncSequence<Shape> { yield new Square(); }
        export function finish(item: owned<Shape>): int32 { return item.area(); }
        `,
        ["rows", "finish"],
        `
        const closed = api.rows();
        const offered = await closed.next();
        assert.equal(offered.done, false);
        events();
        await closed.return();
        await closed.return();
        events();
        assert.equal(api.finish(offered.value), 4);
        events(1);
        const resumed = api.rows();
        const result = await resumed.next();
        assert.equal(result.done, false);
        assert.equal((await resumed.next()).done, true);
        events();
        assert.equal(api.finish(result.value), 4);
        events(1);
        `,
    );
});

test("a discarded wait releases only the delivered owner, once, before the next statement", () => {
    traced(
        tokens +
            `
        async function child(fail: boolean): Task<Token> {
            note(1);
            if (fail) throw new Error("rejected");
            return new Token(2);
        }
        export async function discard(fail: boolean): Task<void> {
            const work = child(fail);
            try {
                await move(work);
                note(3);
            } catch (error) {
                if (error.message !== "rejected") throw move(error);
                note(4);
            }
        }`,
        ["discard"],
        `
        await api.discard(false);
        events(1,2,3);
        await api.discard(true);
        events(1,4);
        `,
    );
});
