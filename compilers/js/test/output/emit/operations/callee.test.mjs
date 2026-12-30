import assert from "node:assert/strict";
import { test } from "node:test";
import { run } from "../../../support/source.mjs";

const maps = "type F = (n: int32) => int32;";

test("each closure has its own captured number", async () => {
    const { api } = await run(`${maps}
        function adder(a: int32): F { return move((b: int32): int32 => a + b); }
        export function f(n: int32): int32 {
            const x = adder(n);
            const y = adder(10);
            return x(1) * 100 + y(2);
        }`);
    assert.equal(api.f(3), 412);
});

test("a computed function is evaluated before its inputs", async () => {
    const { api, text } = await run(`${maps}
        export function f(pick: () => F, next: () => int32): int32 {
            return pick()(next());
        }`);
    const trace = [];
    const seen = api.f(
        () => {
            trace.push("pick");
            return n => {
                trace.push("call");
                return n * 2;
            };
        },
        () => {
            trace.push("next");
            return 4;
        },
    );
    assert.equal(seen, 8);
    assert.deepEqual(trace, ["pick", "next", "call"]);
    // The selected function can own captures. Retain it through evaluation of the argument.
    assert.equal((text.match(/\bpick\(\)/g) ?? []).length, 1);
    const events = [];
    const owned = Object.assign(n => n, {
        release() {
            events.push("end");
        },
    });
    assert.throws(
        () =>
            api.f(
                () => owned,
                () => {
                    events.push("next");
                    throw new Error("next");
                },
            ),
        /next/,
    );
    assert.deepEqual(events, ["next", "end"]);
});

test("a function is chosen and then called", async () => {
    const { api } = await run(`${maps}
        function twice(n: int32): int32 { return n * 2; }
        export function f(which: boolean, a: int32): int32 {
            const k: F = which ? move((b: int32): int32 => a + b) : twice;
            return k(5);
        }`);
    assert.deepEqual([api.f(true, 3), api.f(false, 3)], [8, 10]);
});

test("a loan of a function is called, also if a function can replace it", async () => {
    for (const replaced of [false, true]) {
        const { api, text } = await run(`${maps}
            function twice(n: int32): int32 { return n * 2; }
            function swap(k: mut<F>): void { k = twice; }
            function use(k: mut<F>): int32 { k(1); ${replaced ? "swap(k);" : ""} return k(2); }
            export function f(start: int32): int32 {
                let sum = start;
                let k: F = move((n: int32): int32 => { sum += n; return sum; });
                const total = use(k);
                return total * 1000 + use(k);
            }`);
        assert.equal(api.f(5), replaced ? 4004 : 8011);
        assert.match(text, replaced ? /const (\S+) = k\[key\];\s+\1\(1\);/ : /\bk\(1\)/);
    }
});

test("a function in a field is called through a loan of its object", async () => {
    const { api } = await run(`${maps}
        type Row = { act: F, count: int32 };
        export function f(it: Row): int32 { return it.act(it.count); }`);
    assert.equal(api.f({ act: n => n * 2, count: 21 }), 42);
});

test("only the captured field is held, and the one beside it can change", async () => {
    const { api, text } = await run(`
        type Pair = { n: int32, m: int32 };
        export function f(p: mut<Pair>): int32 {
            let k = (n: int32): int32 => { p.n += n; return p.n; };
            p.m = 3;
            k(p.m);
            return k(1);
        }`);
    const row = { n: 10, m: 0 };
    assert.equal(api.f([row], 0), 14);
    assert.deepEqual(row, { n: 14, m: 3 });
    assert.doesNotMatch(text, /\[p\]|\[p\[p_key\]\.n\]/);
});

test("a captured object is moved out and replaced in each call", async () => {
    const { api } = await run(`
        class Box { n: int32; constructor(n: int32) { this.n = n; } }
        export function swaps(first: owned<Box>): Box[3] {
            let it = move(first);
            let swap = move((n: int32): Box => replace(it, new Box(n)));
            return [swap(2), swap(3), swap(4)];
        }`);
    const first = { n: 1 },
        seen = api.swaps(first);
    assert.equal(seen[0], first);
    assert.deepEqual(seen, [{ n: 1 }, { n: 2 }, { n: 3 }]);
});

test("a moving closure in a closure has its own number for each call of the outer one", async () => {
    const { api } = await run(`${maps}
        export function make(base: int32): (n: int32) => int32[2] {
            return move((n: int32): int32[2] => {
                let sum = base + n;
                let count = move((delta: int32): int32 => { sum += delta; return sum; });
                return [count(1), count(1)];
            });
        }`);
    const make = api.make(100);
    assert.deepEqual([...make(1), ...make(2), ...make(1)], [102, 103, 103, 104, 102, 103]);
});

test("one source of a closure in two instances has two closures", async () => {
    const { api } = await run(`${maps}
        function make<T>(factor: T, a: int32): F { return move((b: int32): int32 => a + b); }
        export function f(n: int32): int32 {
            const x = make<int32>(1, n);
            const y = make<boolean>(true, n * 2);
            return x(0) + y(0);
        }`);
    assert.equal(api.f(7), 21);
});
