import assert from "node:assert/strict";
import { test } from "node:test";
import { checked, run } from "../../support/source.mjs";
import { resizeList } from "../../../dist/runtime/array.mjs";
import { compile, exercise, text } from "../../support/project.mjs";
import { foreign, lent } from "../../support/foreign.mjs";

test("an invalid insertion throws a native Error with the Bounds category", async () => {
    const { api } = await run(`
        class Token {
            id: int32;
            constructor(n: int32) { this.id = n; }
            @drop end(this: mut<Token>): void { this.id = 0; }
        }
        export function inserted(at: uint32): uint32 {
            let list: Token[] = [new Token(1), new Token(2)];
            list.insert(at, new Token(3));
            return list.len();
        }
    `);
    assert.throws(
        () => api.inserted(3),
        error => error instanceof Error && error.name === "Error" && error.category === "Bounds",
    );
});

test("a list of bytes shows only what it contains, and a part of a part counts from its own start", () => {
    const output = foreign(
        `
        import { sum } from "./foreign.js";
        export function reserved(): float64 { let list: uint8[] = [1, 2, 3]; list.reserve(8); list.push(4); list.pop(); return sum(list); }
        export function part(from: uint32, to: uint32): float64 { const list: uint8[] = [1, 2, 4, 8, 16, 32]; return sum(list.slice(1, 5).slice(from, to)); }
        export function change(): string { let list: int32[] = [1, 2, 3, 4, 5]; { let part: mut<Slice<int32>> = list.slice(1); let inner: mut<Slice<int32>> = part.slice(1, 3); inner[0] = 9; } return \`\${list[1]}\${list[2]}\${list[3]}\`; }
    `,
        ["reserved", "part", "change"],
        [{ declaration: "sum(bytes: Slice<uint8>): float64", parameters: { bytes: lent } }],
        {
            native: `
        export const seen = [];
        export function sum(bytes) { seen.push(bytes.constructor.name, bytes.length); return bytes.reduce((sum, value) => sum + value, 0); }
    `,
        },
    );
    exercise(
        output,
        `
        import { seen } from "./provided.js";
        assert.equal(api.reserved(), 6);
        assert.deepEqual(seen.splice(0), ["Uint8Array", 3]);
        assert.deepEqual([api.part(0, 4), api.part(1, 3), api.part(2, 2), api.change()], [30, 12, 0, "294"]);
        assert.throws(() => api.part(1, 5), error => error.category === "Bounds");
    `,
    );
});

test("resize fills just the added range, keeps completed copies and releases from the end", () => {
    const list = [];
    resizeList(list, 3, 0, null, null);
    assert.deepEqual(list, [0, 0, 0]);
    resizeList(list, 5, 7, null, null);
    resizeList(list, 5, 9, null, null);
    assert.deepEqual(list, [0, 0, 0, 7, 7]);
    let copies = 0;
    assert.throws(
        () =>
            resizeList(
                list,
                8,
                10,
                value => {
                    if (++copies === 3) {
                        throw new Error("copy");
                    }
                    return value + copies;
                },
                null,
            ),
        /copy/,
    );
    assert.deepEqual(list, [0, 0, 0, 7, 7, 11, 12]);
    const released = [];
    resizeList(list, 4, null, null, value => released.push(value));
    assert.deepEqual(released, [12, 11, 7]);
    assert.deepEqual(list, [0, 0, 0, 7]);
});

test("a whole list exchanges named positions after both bounds checks", () => {
    const output = compile(
        {
            "main.ts": `
        export function swap(i:uint32,j:uint32):int32 {
            let items:int32[] = [2,7];
            try { items.swap(i,j); }
            catch (e) { return -(items[0]*10+items[1]); }
            return items[0]*10+items[1];
        }
    `,
        },
        { names: ["swap"] },
    );
    const code = text(output, output.manifest.exports[0].module);
    assert.doesNotMatch(code, /\bexchange\(/);
    assert.match(code, /\|\|[^\n]*>=/);
    assert.match(code, /bounds\("Swap"/);
    exercise(
        output,
        `
        assert.equal(api.swap(0, 1), 72);
        assert.equal(api.swap(1, 1), 27);
        assert.equal(api.swap(0, 2), -27);
        assert.equal(api.swap(2, 0), -27);
    `,
    );
});

test("a giving prefix never rereads old elements and growing bytes copy a linear total", async () => {
    const { api } = await run(`
        export function items(input: owned<int32[]>, n: int32): int32[] {
            let xs = move(input);
            for (let i: int32 = 0; i < n; i += 1) xs = [...xs, int32(xs.len())];
            return move(xs);
        }
        export function bytes(input: owned<uint8[]>, n: int32): uint8[] {
            let xs = move(input);
            for (let i: int32 = 0; i < n; i += 1) xs = [...xs, 17];
            return move(xs);
        }
        export function copyBytes(input: uint8[]): uint8[] { return [...input, 2, 3]; }
        export function words(n: int32): string {
            let s = "";
            for (let i: int32 = 0; i < n; i += 1) s = s + (i === 0 ? "!" : ".");
            return s;
        }
    `);
    let reads = 0;
    const items = new Proxy([0], {
        get(target, name) {
            if (typeof name === "string" && /^\d+$/.test(name)) {
                reads++;
            }
            return target[name];
        },
    });
    const n = 4096;
    assert.equal(api.items(items, n), items);
    assert.equal(reads, 0);
    assert.deepEqual(
        items,
        Array.from({ length: n + 1 }, (_, i) => i),
    );
    let copied = 0,
        data = Uint8Array.of(4);
    const bytes = {
        count: 1,
        get data() {
            return data;
        },
        set data(next) {
            copied += this.count;
            data = next;
        },
    };
    assert.equal(api.bytes(bytes, n), bytes);
    assert.equal(bytes.count, n + 1);
    assert.equal(data[0], 4);
    assert.ok(data.subarray(1, n + 1).every(value => value === 17));
    assert.ok(copied >= n && copied <= 2 * n);
    const fresh = api.copyBytes({ count: 1, data: Uint8Array.of(1) });
    assert.deepEqual(fresh, { count: 3, data: Uint8Array.of(1, 2, 3) });
    assert.equal(api.words(n), "!" + ".".repeat(n - 1));
});

test("an ordinary list name, an explicit copy or a surviving view cannot provide two owners", async () => {
    for (const [expression, reason] of [
        ["xs", /BODY04/],
        ["xs.clone()", /CAP04/],
        ["xs.slice(0)", /LOAN02/],
    ]) {
        await assert.rejects(
            checked(`export function example(): uint32 {
            let xs: int32[] = [1];
            const ys = ${expression};
            xs = [...xs, 2];
            return ys.len();
        }`),
            reason,
        );
    }
});

test("a selected append installs once, including on fields, after a wait and in either arm", async () => {
    const { api } = await run(`
        class Bag {
            items: int32[];
            constructor() { this.items = [7]; }
        }
        async function part(): Task<int32> { return 8; }
        export async function fields(n: int32): Task<int32[]> {
            let bag = new Bag();
            for (let i: int32 = 0; i < n; i += 1) bag.items = [...bag.items, await part()];
            return [...bag.items];
        }
        export function either(first: boolean, second: boolean): int32[] {
            let xs: int32[] = [1];
            xs = first ? [...xs, 2] : [...xs, ...xs];
            xs = second ? [3, ...xs] : [...xs, 4];
            return move(xs);
        }
        export function maybe(): uint32 {
            let xs: int32[] | null = [1];
            if (xs !== null) { xs = [...xs, 2]; return xs.len(); }
            return 0;
        }
        export function snapshot(): int32[] {
            let xs: int32[] = [1];
            const original: int32[] = [...xs];
            xs = [...xs, 2, ...original, 3];
            return [...original, ...xs];
        }
    `);
    assert.deepEqual(await api.fields(3), [7, 8, 8, 8]);
    assert.deepEqual(api.either(true, true), [3, 1, 2]);
    assert.deepEqual(api.either(true, false), [1, 2, 4]);
    assert.deepEqual(api.either(false, true), [3, 1, 1]);
    assert.deepEqual(api.either(false, false), [1, 1, 4]);
    assert.equal(api.maybe(), 2);
    assert.deepEqual(api.snapshot(), [1, 1, 2, 1, 3]);
});

test("failure before Replace preserves the old prefix and failure after sees the new one, with one end each", async () => {
    const { api, locate } = await run(
        `
        declare function record(n: int32): void;
        class Held {
            n: int32;
            constructor(n: int32) { this.n = n; }
            @drop end(this: mut<Held>): void { record(this.n); }
        }
        function part(fail: boolean): int32 {
            const item = new Held(1);
            if (fail) throw new Error("before");
            return 7;
        }
        export function grow(which: int32): int32[] {
            let xs: int32[] = [2];
            try {
                const owner = new Held(2);
                xs = [...xs, 3, part(which === 0)];
                if (which === 1) throw new Error("after");
            } catch (e) { record(int32(xs.len())); }
            return move(xs);
        }
    `,
        {
            rules: { record: { fails: false, reenters: false, requires: "nothing", thread: "any", inputs: [{}] } },
            provided: "export const ends = []; export function record(n) { ends.push(n); }",
        },
    );
    const { ends } = await import(locate("../provided.mjs"));
    assert.deepEqual(api.grow(0), [2]);
    assert.deepEqual(ends.splice(0), [1, 2, 1]);
    assert.deepEqual(api.grow(1), [2, 3, 7]);
    assert.deepEqual(ends.splice(0), [1, 2, 3]);
    assert.deepEqual(api.grow(2), [2, 3, 7]);
    assert.deepEqual(ends, [1, 2]);
});

test("a second read of the prefix and a different destination retain all ordinary copies", async () => {
    const { api } = await run(`
        export function twice(input: owned<int32[]>): int32[] {
            let xs = move(input);
            xs = [...xs, ...xs];
            return move(xs);
        }
        export function different(xs: int32[]): int32[] { return [...xs, 7]; }
        export function selected(input: owned<int32[]>, which: int32): int32[] {
            let xs = move(input);
            xs = which === 0 ? [...xs, 5] : which === 1 ? [...xs, ...xs] : [...xs, 6];
            return move(xs);
        }
    `);
    let reads = 0;
    const observed = () =>
        new Proxy([2, 3], {
            get(target, name) {
                if (name === "0" || name === "1") {
                    reads++;
                }
                return target[name];
            },
        });
    assert.deepEqual(api.twice(observed()), [2, 3, 2, 3]);
    assert.equal(reads, 4);
    assert.deepEqual(api.different(observed()), [2, 3, 7]);
    assert.equal(reads, 6);
    for (const which of [0, 1, 2]) {
        const input = observed();
        reads = 0;
        const result = api.selected(input, which);
        assert.equal(reads, which === 1 ? 4 : 0);
        assert.equal(result === input, which !== 1);
        assert.deepEqual(result, which === 1 ? [2, 3, 2, 3] : [2, 3, which === 0 ? 5 : 6]);
    }
});

test("pop checks length before removal and preserves a present record containing null", async () => {
    const { api } = await run(`
        export function last(input: owned<int32[]>): int32 | null {
            let xs = move(input);
            return xs.pop();
        }
        class Record {
            value: int32 | null;
            constructor() { this.value = null; }
        }
        export function present(): boolean {
            let xs: Record[] = [new Record()];
            const first = xs.pop();
            return first !== null && first.value === null && xs.pop() === null;
        }
    `);
    let removals = 0;
    const watch = list =>
        new Proxy(list, {
            get(target, name) {
                if (name === "pop") {
                    removals++;
                }
                return target[name];
            },
        });
    assert.equal(api.last(watch([])), null);
    assert.equal(removals, 0);
    assert.equal(api.last(watch([0])), 0);
    assert.equal(removals, 1);
    assert.equal(api.present(), true);
});
