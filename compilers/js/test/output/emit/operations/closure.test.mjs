import { installed, exercise } from "../../../support/project.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { run } from "../../../support/source.mjs";

const pixel = "type Pixel = { red: int32, blue: int32 };";

test("a mutable capture and read loan share one cell", async () => {
    const { text, api } = await run(`
        export function sum(first: int32): int32 {
            let n = first;
            { let count = (delta: int32): void => { n += delta; }; count(2); count(3); }
            const look = (): int32 => n + 1;
            return look() + n;
        }`);
    assert.equal(api.sum(10), 31);
    // The Change capture requires a cell. The later read reuses it.
    assert.equal((text.match(/= \[\w+\];/g) ?? []).length, 1);
});

test("an input that a closure assigns keeps its variable", async () => {
    const { api } = await run(`
        export function both(n: owned<int32>): int32 {
            const before = n;
            { let count = (delta: int32): void => { n += delta; }; count(5); }
            return before + n;
        }`);
    assert.equal(api.both(1), 7);
});

test("the place of a loan keeps its base and its index", async () => {
    const { text, api } = await run(`
        type Rows = { inside: int32[3] };
        export function change(it: mut<Rows>): void {
            let index: uint32 = 1;
            {
                let kept: mut<int32> = it.inside[index];
                let add = (delta: int32): void => { kept += delta; };
                index = 2;
                add(5);
                add(5);
            }
            it.inside[index] = 2;
        }`);
    const given = { inside: [1, 1, 1] };
    api.change([given], 0);
    assert.deepEqual(given.inside, [1, 11, 2]);
    assert.doesNotMatch(text, /\.slice\(|\.splice\(/);
});

test("an index that is computed for the loan gets a constant", async () => {
    const { api } = await run(`
        export function change(it: mut<int32[3]>, n: uint32): void {
            let kept: mut<int32> = it[n + 1];
            let add = (delta: int32): void => { kept += delta; };
            add(5);
        }`);
    const given = [1, 1, 1];
    api.change([given], 0, 1);
    assert.deepEqual(given, [1, 1, 6]);
});

test("a copy that nobody changes uses the variable", async () => {
    const { api, text } = await run(
        "export function later(n: int32): () => int32 { return move((): int32 => n + 1); }",
    );
    assert.equal(api.later(4)(), 5);
    assert.doesNotMatch(text, /\[|\b(?:let|const) \S+ = n;/);
});

test("a copy of a variable that changes later is a value of its own", async () => {
    const { api } = await run(`
        export function sum(from: int32): int32 {
            let n = from;
            const read = move((): int32 => n + 1);
            n = 100;
            return read() + n;
        }`);
    assert.equal(api.sum(4), 105);
});

test("a closure that changes its own copy does not change the original", async () => {
    const { api } = await run(`
        export function row(from: int32): int32[3] {
            let n = from;
            let step = move((): int32 => { n += 1; return n; });
            return [step(), step(), n];
        }`);
    assert.deepEqual([...api.row(7)], [8, 9, 7]);
});

test("every round of a loop has its own variable", async () => {
    const { api } = await run(`
        type Read = () => int32;
        export function rows(): Read[] {
            let all: Read[] = [];
            for (let n: int32 = 0; n < 3; n += 1) all.push(move((): int32 => n + 1));
            return move(all);
        }`);
    assert.deepEqual(
        api.rows().map(read => read()),
        [1, 2, 3],
    );
});

test("a copy of an object that changes is another object, a moved one is the same", async () => {
    const { api } = await run(`
        class Pixel implements Clone {
            red: int32;
            blue: int32;
            constructor() { this.red = 1; this.blue = 2; }
        }
        export function copied(it: owned<Pixel>): int32 {
            const kept = it.clone();
            const read = move((): int32 => kept.red + 1);
            it.red = 50;
            return read() + it.red;
        }
        function read(it: Pixel): int32 { return it.red + 1; }
        export function moved(it: owned<Pixel>): () => int32 { return move((): int32 => read(it)); }`);
    const one = { red: 1, blue: 2 };
    assert.equal(api.copied(one), 52);
    assert.equal(one.red, 50);
    const read = api.moved(one);
    assert.equal(read(), 51);
    one.red = 80;
    assert.equal(read(), 81);
});

test("a closure that lends its place to a function that replaces it", async () => {
    const { text, api } = await run(`
        function set(it: mut<int32>, n: int32): void { it = n; }
        export function variable(): int32 {
            let sum: int32 = 1;
            { let assign = (n: int32): void => { set(sum, n); }; assign(8); }
            return sum;
        }
        export function element(row: mut<int32[2]>, index: uint32): void {
            let assign = (n: int32): void => { set(row[index], n); };
            assign(8);
        }
        export function own(from: int32): int32[2] {
            let sum = from;
            let add = move((delta: int32): int32 => { const next = sum + delta; set(sum, next); return sum; });
            return [add(2), add(2)];
        }`);
    const given = [0, 0];
    assert.equal(api.variable(), 8);
    api.element([given], 0, 1);
    assert.deepEqual(given, [0, 8]);
    assert.deepEqual([...api.own(3)], [5, 7]);
    assert.match(text, /= \[\S+\];/);
});

test("a closure in a closure uses the same place", async () => {
    const { api } = await run(`
        export function variable(): int32 {
            let x: int32 = 1;
            {
                let outer = (d: int32): void => { let add = (): void => { x += d; }; add(); add(); };
                outer(5);
            }
            return x;
        }
        export function element(row: mut<int32[2]>, i: uint32): void {
            let outer = (d: int32): void => { let add = (): void => { row[i] += d; }; add(); add(); };
            outer(3);
        }`);
    const given = [1, 1];
    assert.equal(api.variable(), 11);
    api.element([given], 0, 1);
    assert.deepEqual(given, [1, 7]);
});

test("a loan that a variable holds goes into a closure", async () => {
    const { api } = await run(`${pixel}
        class Part { n: mut<int32>; constructor(n: mut<int32>) { this.n = n; } }
        export function change(it: mut<Pixel>): void {
            let kept = new Part(it.red);
            let add = move((n: int32): void => { let v: mut<Part> = kept; v.n += n; });
            kept = new Part(it.blue);
            add(3);
            kept.n += 100;
        }`);
    const given = { red: 1, blue: 2 };
    api.change([given], 0);
    assert.deepEqual(given, { red: 4, blue: 102 });
});

test("a closure keeps the object of a variable that gets another one", async () => {
    const { api } = await run(`${pixel}
        class View { p: mut<Pixel>; constructor(p: mut<Pixel>) { this.p = p; } }
        export function change(a: mut<Pixel>, b: mut<Pixel>): void {
            let kept = new View(a);
            let add = move((n: int32): void => { let v: mut<View> = kept; v.p.red += n; });
            kept = new View(b);
            add(3);
            kept.p.red += 100;
        }`);
    const first = { red: 1, blue: 0 },
        second = { red: 1, blue: 0 };
    api.change([first], 0, [second], 0);
    assert.deepEqual([first.red, second.red], [4, 101]);
});

test("a closure in a closure keeps its place if the outer one goes on", async () => {
    const { api } = await run(`
        type Rows = { first: int32[2], second: int32[2] };
        class View { row: mut<int32[2]>; constructor(row: mut<int32[2]>) { this.row = row; } }
        export function change(all: mut<Rows>, more: mut<Rows>): void {
            let outer = (): void => {
                let i: uint32 = 1;
                let it = new View(all.first);
                let add = move((n: int32): void => { let v: mut<View> = it; v.row[i] += n; });
                i = 0;
                add(5);
                it = new View(more.second);
                add(5);
                it.row[i] = 0;
            };
            outer();
        }`);
    const given = { first: [1, 1], second: [1, 1] },
        next = { first: [1, 1], second: [1, 1] };
    api.change([given], 0, [next], 0);
    assert.deepEqual(
        [given, next],
        [
            { first: [1, 11], second: [1, 1] },
            { first: [1, 1], second: [0, 1] },
        ],
    );
});

test("a closure in a closure keeps an object if the index or the variable changes", async () => {
    const { api } = await run(`${pixel}
        class View { p: mut<Pixel>; constructor(p: mut<Pixel>) { this.p = p; } }
        export function turn(all: mut<Pixel[2]>): void {
            let outer = (): void => {
                let index: uint32 = 1;
                let v = new View(all[index]);
                let add = move((): void => { let kept: mut<View> = v; kept.p.red += 5; });
                index = 0;
                add();
                all[index].red = 0;
            };
            outer();
        }
        export function switchInput(first: mut<Pixel>, second: mut<Pixel>): void {
            let outer = (): void => {
                let v = new View(first);
                let add = move((): void => { let kept: mut<View> = v; kept.p.red += 5; });
                v = new View(second);
                add();
                v.p.red += 100;
            };
            outer();
        }`);
    const one = () => ({ red: 1, blue: 0 }),
        pixels = [one(), one()];
    api.turn([pixels], 0);
    assert.deepEqual(
        pixels.map(it => it.red),
        [0, 6],
    );
    const from = one(),
        more = one();
    api.switchInput([from], 0, [more], 0);
    assert.deepEqual([from.red, more.red], [6, 101]);
});

test("a closure uses an object that is only in a temporary", async () => {
    const { api } = await run(`${pixel}
        export function change(make: () => Pixel): void {
            let it = make();
            let add = (n: int32): void => { it.red += n; };
            add(5);
            add(5);
        }`);
    const all = [];
    api.change(() => {
        all.push({ red: 1, blue: 0 });
        return all.at(-1);
    });
    assert.deepEqual(all, [{ red: 11, blue: 0 }]);
});

test("a closure can put another loan into its variable", async () => {
    const { api } = await run(`${pixel}
        class Part { n: mut<int32>; constructor(n: mut<int32>) { this.n = n; } }
        export function change(first: mut<Pixel>, second: mut<Pixel>): void {
            let next = (): void => {
                let it = new Part(first.red);
                it.n += 1;
                it = new Part(second.blue);
                it.n += 10;
                it.n += 1;
                it = new Part(first.blue);
                it.n += 10;
            };
            next();
        }`);
    const first = { red: 0, blue: 0 },
        second = { red: 0, blue: 0 };
    api.change([first], 0, [second], 0);
    assert.deepEqual(
        [first, second],
        [
            { red: 1, blue: 10 },
            { red: 0, blue: 11 },
        ],
    );
});

test("a closure returns a loan with a key", async () => {
    const { api } = await run(`
        function set(it: mut<int32>, n: int32): void { it = n; }
        export function change(row: mut<int32[2]>): void {
            const find = (q: mut<int32[2]>, i: uint32): mut<int32, q> => q[i];
            set(find(row, 1), 9);
        }`);
    const given = [1, 1];
    api.change([given], 0);
    assert.deepEqual(given, [1, 9]);
});

test("an async closure keeps its own copy of a capture while waiting", () => {
    const output = installed(
        `
        import { Arc } from "common:arc";
        import { Atomic } from "common:atomic";
        type Count = Arc<Atomic<int32>>;
        export function create(n: int32): Count { return new Arc<Atomic<int32>>(new Atomic<int32>(n)); }
        export function read(row: Count): int32 { return row.value.load(); }
        export function end(row: owned<Count>): void {}
        export function begin(row: Count, given: owned<Task<int32>>): Task<int32> {
            const work = async (other: owned<Task<int32>>): Task<int32> => {
                const own = row.clone();
                const got = await move(other);
                own.value.store(own.value.load() + got);
                return own.value.load();
            };
            return work(move(given));
        }`,
        ["create", "read", "end", "begin"],
    );
    exercise(
        output,
        `
    const counts = api.create(5);
    const delivery = Promise.withResolvers();
    const running = api.begin(counts, delivery.promise);
    assert.equal(api.read(counts), 5);
    delivery.resolve(7);
    assert.equal(await running, 12);
    assert.equal(api.read(counts), 12);
    api.end(counts);
    `,
    );
});
