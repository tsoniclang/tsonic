import assert from "node:assert/strict";
import { test } from "node:test";
import { run } from "../../../support/source.mjs";

// The two ages have different positions. Keep the tag inside an opaque class.
const people = `
    class Cat implements Clone {
        name: string; age: int32;
        constructor(age: int32) { this.name = "a"; this.age = age; }
    }
    class Person implements Clone {
        age: int32; other: int32;
        constructor(age: int32) { this.age = age; this.other = 5; }
    }
    type Either = Cat | Person;
    class Box { it: Either; constructor(it: owned<Either>) { this.it = move(it); } }
    export function cat(): Box { return new Box(new Cat(3)); }
    export function person(): Box { return new Box(new Person(4)); }`;

test("a field that several members have is read by its name", async () => {
    const { api, text } = await run(people + "export function age(b: Box): int32 { return b.it.age; }");
    assert.deepEqual([api.age(api.cat()), api.age(api.person())], [3, 4]);
    assert.match(text, /return \S+\.value\.age;/);
});

test("a union without tags has the field itself", async () => {
    const { api, text } = await run(`
        type One = { x: int32 };
        export function set(it: mut<One | null>): int32 {
            if (it === null) return 0;
            it.x = 8;
            return it.x;
        }`);
    const object = { x: 1 };
    assert.equal(api.set([object], 0), 8);
    assert.equal(api.set([null], 0), 0);
    assert.equal(object.x, 8);
    assert.doesNotMatch(text, /value\.x\.value/);
});

test("a change through a loan of the field reaches the member, and a copy from before keeps its own", async () => {
    const { api } = await run(
        people +
            `
        function grow(n: mut<int32>): void { n += 1; }
        export function both(b: Box): int32 {
            let first = b.it.clone(); let other = first.clone();
            if (is<Cat>(first)) grow(first.age); else grow(first.age);
            if (is<Cat>(other)) other.age = 50; else other.age = 50;
            return first.age * 100 + other.age;
        }`,
    );
    for (const given of [api.cat(), api.person()]) {
        const age = given.it.value.age;
        assert.equal(api.both(given), (age + 1) * 100 + 50);
        assert.equal(given.it.value.age, age);
    }
});

test("an object gives its fields, and what is not used is not read", async () => {
    const { api } = await run(`
        type Triple = { a: int32, b: int32, c: int32 };
        export function one(it: owned<Triple>): int32 { const { b } = move(it); return b; }
        export function two(it: owned<Triple>): int32 { const { c, a } = move(it); return c + a; }
        export function none(it: owned<Triple>): int32 { return 0; }`);
    const seen = [];
    const value = () =>
        new Proxy(
            { a: 1, b: 20, c: 300 },
            {
                get(o, name) {
                    seen.push(name);
                    return o[name];
                },
            },
        );
    assert.deepEqual([api.one(value()), api.two(value()), api.none(value())], [20, 301, 0]);
    assert.deepEqual(seen.sort(), ["a", "b", "c"]);
});

const patterns = [
    [2, [0, 1]],
    [3, [0, 2]],
    [3, [1]],
    [1, []],
    [0, []],
];
const forms = ["int32", "uint8"].flatMap(kind =>
    [true, false].flatMap(grows => [true, false].map(changes => ({ kind, grows, changes }))),
);

function pattern(width, named, rest, fallback) {
    if (width === 0 && !rest) {
        return "unused";
    }
    const items = Array.from({ length: width }, (_, i) => (named.includes(i) ? "x" + i + fallback : ""));
    if (rest) {
        items.push("...tail");
    } else if (items.at(-1) === "") {
        items.push("");
    }
    return "[" + items.join(", ") + "]";
}

function example({ kind, grows, changes, count, width, named, rest }, id) {
    const type = kind + "[" + (grows ? "" : count) + "]";
    const array = Array.from({ length: count }, (_, i) => i + 1);
    const unpack = pattern(width, named, rest, grows ? " = 100" : "");
    const words = named.map(i => "int32(x" + i + ")");
    const wanted = named.map(i => array[i] ?? 100);
    if (grows) {
        words.push("size");
        wanted.push(count);
    }
    if (rest) {
        for (let i = 0; i < 5; i++) {
            words.push(i + width < count ? "int32(tail[" + i + "])" : "100");
            wanted.push(array[width + i] ?? 100);
        }
    }
    while (words.length < 12) {
        words.push("100");
        wanted.push(100);
    }
    const source = `
        export function parts${id}(): int32[12] {
            const a: ${type} = [${array}];
            ${grows ? "const size = int32(a.len());" : ""}
            const ${unpack} = move(a);
            return [${words}];
        }
        export function folded${id}(): int32[12] { return comptime(parts${id}()); }
        ${changes ? "export function touch" + id + "(a: mut<" + type + ">): void { a[0] = 9; }" : ""}`;
    return { source, wanted, id };
}

// Skipped values have no source names. Give them hooks to observe which values
// end in the pattern, before any named element or tail goes out of scope.
async function skipped(seen) {
    const cases = [];
    for (const count of [1, 3, 5]) {
        for (const [width, named] of patterns) {
            for (const rest of [true, false]) {
                const values = Array.from({ length: count }, (_, i) => i + 1);
                const gap = values.filter(n => !named.includes(n - 1) && (n <= width || !rest));
                const name = "end" + cases.length;
                const source = `export function ${name}(): void {
            const a: Item[] = [${values.map(n => "new Item(" + n + ")")}];
            ${width === 0 && !rest ? "{ const unused = move(a); }" : "const " + pattern(width, named, rest, " = new Item(100)") + " = move(a);"}
            log(0);
        }`;
                cases.push({ source, name, gap, values });
            }
        }
    }
    const { api, text, locate } = await run(
        `
        declare function log(n: int32): void;
        class Item {
            n: int32;
            constructor(n: int32) { this.n = n; }
            @drop close(this: mut<Item>): void { log(this.n); }
        }
        ${cases.map(row => row.source).join("\n")}`,
        {
            provided: "export const trace = []; export function log(n) { trace.push(n); }",
            rules: { log: { fails: false, reenters: false, requires: "nothing", thread: "any", inputs: [{}] } },
        },
    );
    const { trace } = await import(locate("../provided.mjs"));
    for (const { name, gap, values, source } of cases) {
        trace.length = 0;
        api[name]();
        assert.deepEqual(trace.slice(0, trace.indexOf(0)), gap.reverse(), source);
        assert.deepEqual(trace.filter(n => n > 0 && n < 100).sort(), values, source);
    }
    observe(text, seen);
}

function observe(text, seen) {
    for (const [call] of text.matchAll(/\b(?:splice|slice|dropBytes|makeBytes|gaps|leaveOut)(?=\()/g)) {
        seen.add(call);
    }
}

test("names, a count, gaps and a rest are as in the evaluation", async () => {
    const seen = new Set();
    for (const form of forms) {
        const cases = [];
        for (const count of [1, 3, 5]) {
            for (const [width, named] of patterns) {
                for (const rest of [true, false]) {
                    if (!form.grows && (count < width || (!rest && count !== width))) {
                        continue;
                    }
                    cases.push(example({ ...form, count, width, named, rest }, cases.length));
                }
            }
        }
        const { api, text } = await run(cases.map(row => row.source).join("\n"));
        for (const { id, source, wanted } of cases) {
            const evaluated = api["folded" + id]();
            assert.deepEqual(evaluated, wanted, source);
            for (let i = 0; i < 2; i++) {
                assert.deepEqual(api["parts" + id](), evaluated, source);
            }
        }
        observe(text, seen);
    }
    await skipped(seen);
    assert.deepEqual([...seen].sort(), ["dropBytes", "gaps", "leaveOut", "makeBytes", "slice", "splice"]);
});

test("the value is made before its parts are used, and a list lives on in its rest", async () => {
    const { api, text } = await run(
        `
        declare function next(): int32;
        export function rest(): int32[] {
            const a: int32[] = [next(), next(), next()];
            let [first, ...tail] = move(a);
            tail[1] = next();
            return move(tail);
        }`,
        {
            provided: "let calls = 0; export const next = () => calls += 1;",
            rules: { next: { fails: false, reenters: false, requires: "nothing", thread: "any", inputs: [] } },
        },
    );
    assert.deepEqual(api.rest(), [2, 4]);
    assert.match(text, /splice\(0, 1\)/);
});

test("an implicit clone stages the object directly in its return home", async () => {
    const { api } = await run(`
        class Item implements Clone {
            n: int32;
            constructor(n: int32) { this.n = n; }
        }
        function take<T extends Clone>(x: owned<T>): T { return x.clone(); }
        export function copy(n: int32): int32 {
            let original = new Item(n);
            const saved = take(original.clone());
            original.n += 1;
            return saved.n * 10 + original.n;
        }
    `);
    assert.equal(api.copy(3), 34);
});
