import assert from "node:assert/strict";
import { test } from "node:test";
import { run } from "../../../support/source.mjs";

const pixel = "type Pixel = { red: int32, blue: int32 };";
const next = "type Next = () => int32;";

test("a variable, a field and an input are changed in place", async () => {
    const { api, text } = await run(`${pixel}
        type Box = { inside: Pixel, last: int32 };
        export function count(n: int32): int32 { let sum = n; sum += 1; sum += n; return sum; }
        export function deep(it: mut<Box>): void { it.inside.blue += 5; }
        function by(n: mut<int32>): void { n += 7; }
        export function outer(it: mut<Box>): void { by(it.last); }`);
    const given = { inside: { red: 1, blue: 2 }, last: 3 };
    assert.equal(api.count(4), 9);
    api.deep([given], 0);
    api.outer([given], 0);
    assert.deepEqual(given, { inside: { red: 1, blue: 7 }, last: 10 });
    assert.match(text, /(\S+) = \1 \+ 1 \| 0;/);
    assert.match(text, /(\S+)\.inside\.blue = \1\.inside\.blue \+ 5 \| 0;/);
    assert.doesNotMatch(text, /= \[|\[0\]/);
});

test("the index and the beginning of the place are computed once and before the value", async () => {
    const { api } = await run(`${next}
        type Find = (row: mut<int32[3]>) => mut<int32[3]>;
        export function change(xs: mut<int32[3]>, at: () => uint32, value: Next, find: Find): void {
            find(xs)[at()] += value();
        }`);
    const numbers = [1, 2, 3],
        seen = [];
    api.change(
        [numbers],
        0,
        () => {
            seen.push("index");
            return 1;
        },
        () => {
            seen.push("value");
            return 10;
        },
        (base, key, keys) => {
            seen.push("list");
            keys[0] = key;
            return base;
        },
    );
    assert.deepEqual(
        [numbers, seen],
        [
            [1, 12, 3],
            ["list", "index", "value"],
        ],
    );
});

test("a loan that a function returns has an address if the number is replaced through it", async () => {
    const { api } = await run(`${pixel}
        function blue(it: mut<Pixel>): mut<int32> { return it.blue; }
        export function change(it: mut<Pixel>): void { let n: mut<int32> = blue(it); n += 3; }`);
    const one = { red: 1, blue: 2 };
    api.change([one], 0);
    assert.deepEqual(one, { red: 1, blue: 5 });
});

test("a closure changes a captured variable in place, also from a closure inside it", async () => {
    const { api, text } = await run(`
        export function count(first: int32): int32 {
            let n = first;
            {
                let outer = (): void => {
                    n += 10;
                    let inner = (): void => { n += 1; };
                    inner();
                };
                outer();
                outer();
            }
            return n;
        }`);
    assert.equal(api.count(1), 23);
    // Both mutable captures must use the same cell.
    assert.equal((text.match(/= \[\w+\];/g) ?? []).length, 1, text);
});

async function withFile(source) {
    const { api, locate } = await run(
        `
        declare function done(): void;
        class File { @drop close(this: mut<File>): void { done(); } }
        ${source}`,
        {
            rules: { done: { fails: false, reenters: false, requires: "nothing", thread: "any", inputs: [] } },
            provided: "export let ends = 0; export function done() { ends += 1; }",
        },
    );
    return { api, log: await import(locate("../provided.mjs")) };
}

test("the place is known after a try that contains the loan", async () => {
    const { api, log } = await withFile(`
        export function change(xs: mut<int32[3]>, at: () => uint32, value: () => int32, given: owned<File>): void {
            const own = move(given);
            xs[at()] += value();
        }`);
    const numbers = [1, 2, 3];
    const change = (at, value) => api.change([numbers], 0, at, value, {});
    const fail = () => {
        throw new Error("no");
    };
    change(
        () => 2,
        () => 2,
    );
    assert.deepEqual([numbers, log.ends], [[1, 2, 5], 1]);
    assert.throws(() => change(fail, () => 4), /no/);
    assert.throws(() => change(() => 1, fail), /no/);
    assert.deepEqual([numbers, log.ends], [[1, 2, 5], 3]);
});

test("the arm of a union is changed in place", async () => {
    const { api } = await run(`
        function plain(x: owned<int32 | string | null>): int32 {
            if (is<int32>(x)) { x += 1; return x; }
            return -1;
        }
        function marked(x: owned<int32 | float64>): int32 {
            if (is<int32>(x)) { x += 1; return x; }
            return -1;
        }
        export function testBoth(n: int32): int32[2] { return [plain(n), marked(n)]; }`);
    assert.deepEqual(api.testBoth(4), [5, 5]);
});

test("a union becomes a larger one, from some of its arms and through a loan for reading", async () => {
    const { api, text } = await run(`${pixel}
        type Few = int32 | float64;
        type More = int32 | float64 | string | null;
        type Plain = int32 | string;
        type Box = { inside: Pixel, last: int32 };
        function tagged(x: owned<Few>): More { return move(x); }
        function lent(x: Few): borrow<More> { return x; }
        function each(x: owned<Plain>): More { return move(x); }
        function eachLent(x: Plain): borrow<More> { return x; }
        function classes(x: Pixel | Box): borrow<Pixel | Box | null> { return x; }
        function without(x: owned<More>): Few {
            if (x === null || is<string>(x)) return 0;
            return move(x);
        }
        function integer(x: Plain): Few { if (is<int32>(x)) return x; return 0; }
        function see(x: More): int32 {
            if (is<int32>(x)) return x;
            if (is<string>(x)) return 99;
            return -1;
        }
        export function check(n: int32, s: string): int32[] {
            return [see(tagged(n)), see(lent(n)), see(each(s)), see(eachLent(s)), see(each(n)), see(without(n)), see(integer(n))];
        }
        export function point(x: Pixel): int32 { const v = classes(x); if (is<Pixel>(v)) return v.red; return 0; }`);
    assert.deepEqual(api.check(4, "a"), [4, 4, 99, 99, 4, 4, 4]);
    assert.equal(api.point({ red: 7, blue: 3 }), 7);
    // Widening with an unchanged representation must preserve identity.
    for (const name of ["tagged", "lent", "classes"]) {
        assert.match(text, new RegExp("function " + name + "\\((\\w+)\\) \\{\\s+return \\1;"));
    }
});

test("nothing is written for a held place", async () => {
    const { api, text } = await run(`${pixel}
        export function change(it: mut<Pixel>, list: int32[3], value: () => uint32): int32 {
            it.blue = int32(value());
            return list[value()];
        }`);
    const one = { red: 1, blue: 2 };
    let count = 0;
    assert.equal(
        api.change([one], 0, [4, 5, 6], () => (count += 1)),
        6,
    );
    assert.deepEqual(one, { red: 1, blue: 1 });
    assert.ok((text.match(/^ +(const|let) /gm) ?? []).length <= 2, text);
});

test("a nullable projection of a tagged field reads its containing value once", async () => {
    const { api } = await run(`
        class Boxed { value: int32 | float64 | null; constructor(n: int32 | null) { this.value = n; } }
        export function make(n: int32 | null): Boxed { return new Boxed(n); }
        export function read(it: Boxed): int32 | null {
            const v = it.value;
            if (is<float64>(v)) return null;
            return v;
        }`);
    let reads = 0;
    const get = n => {
        const box = api.make(n);
        return api.read({
            get value() {
                reads += 1;
                return box.value;
            },
        });
    };
    assert.deepEqual([get(null), get(8), reads], [null, 8, 2]);
});

test("a single return after two assignments uses the stored key of the result", async () => {
    const { api } = await run(`${pixel}
        function select(it: mut<Pixel>, red: boolean): mut<int32> {
            let part: mut<int32> = red ? it.red : it.blue;
            return part;
        }
        export function change(it: mut<Pixel>, red: boolean): void {
            let v: mut<int32> = select(it, red);
            v += 3;
        }`);
    const one = { red: 1, blue: 2 };
    api.change([one], 0, true);
    assert.deepEqual(one, { red: 4, blue: 2 });
    api.change([one], 0, false);
    assert.deepEqual(one, { red: 4, blue: 5 });
});

test("a settled input and a computed value cross the same cleanup", async () => {
    const { api, log } = await withFile(`${next}
        export function sum(n: int32, at: Next, given: owned<File>): int32 {
            const own = move(given);
            at();
            return n + at();
        }`);
    let calls = 0;
    const owner = () => ({});
    assert.equal(
        api.sum(7, () => ++calls, owner()),
        9,
    );
    assert.deepEqual([calls, log.ends], [2, 1]);
    assert.throws(
        () =>
            api.sum(
                8,
                () => {
                    if (++calls === 4) {
                        throw new Error("no");
                    }
                    return 1;
                },
                owner(),
            ),
        /no/,
    );
    assert.deepEqual([calls, log.ends], [4, 2]);
});

test("a nonreturning operand never supplies an argument location", async () => {
    const { api } = await run(`
        function stop(): never { throw new Error("stop"); }
        function change(value: mut<int32 | null>): int32 { value = 0; return 1; }
        export function read(): int32 {
            try { return change(true ? stop() : stop()); }
            catch (error) { return error.message === "stop" ? 9 : 0; }
        }
    `);
    assert.equal(api.read(), 9);
});

test("a keyed field keeps the contents of its caller's direct object", async () => {
    const { api } = await run(`
        class Count {
            n: int32;
            constructor() { this.n = 5; }
        }
        class Log {
            count: mut<Count>;
            constructor(count: mut<Count>) { this.count = count; }
            @drop add(this: mut<Log>): void { this.count.n += 2; }
        }
        export function read(): int32 {
            let count = new Count();
            { const log = new Log(count); }
            return count.n;
        }
    `);
    assert.equal(api.read(), 7);
});

test("a word and an inline cell retain changes through their native addresses", async () => {
    const { api } = await run(`
        import { enclose, exclusive, open } from "lang:cell";
        import { init, load, compareExchange } from "lang:atomic";
        function change(value: mut<int32>, next: int32): void { value = next; }
        export function update(n: int32): int32 {
            let cell = enclose<int32>(n);
            const old = exclusive(cell) + 1;
            change(exclusive(cell), old);
            return open(move(cell));
        }
        export function atomic(expected: uint32): uint32 {
            const word = init<uint32>(3);
            const old = compareExchange<uint32, 4, 1>(word, expected, 8);
            return old * 10 + load<uint32, 1>(word);
        }
    `);
    assert.equal(api.update(7), 8);
    assert.equal(api.atomic(3), 38);
    assert.equal(api.atomic(4), 33);
});

test("a direct private input preserves the value of an exclusive nullable loan", async () => {
    const { api } = await run(`
        function stop(x: mut<int32 | null>): never { throw new Error("stop"); }
        function inspect(x: mut<int32 | null>): int32 { x ?? stop(x); return 1; }
        export function read(n: int32 | null): int32 {
            let x = n;
            try { return inspect(x); } catch { return 2; }
        }
    `);
    assert.equal(api.read(1), 1);
    assert.equal(api.read(null), 2);
});
