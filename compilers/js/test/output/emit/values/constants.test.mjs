import assert from "node:assert/strict";
import { test } from "node:test";
import { engine, generated } from "../../../support/generated.mjs";
import { run } from "../../../support/source.mjs";
import { compile, exercise, installed, text } from "../../../support/project.mjs";

test("an object that never changes is one constant of the module, any other is new at each use", async () => {
    const { text, api } = await run(`
        class Pixel implements Clone {
            readonly red: int32; readonly blue: int32;
            constructor() { this.red = 1; this.blue = -2; }
        }
        type Other = { from: Pixel, count: int32 };
        function pixel(): Pixel { return new Pixel(); }
        function other(): Other { return { from: pixel(), count: 3 }; }
        export function fixed(): Pixel { return comptime(pixel()); }
        export function changed(): Other { return comptime(other()); }
        export function change(it: mut<Other>): void { it.count = 2; }`);
    assert.deepEqual(
        [api.fixed(), api.changed()],
        [
            { red: 1, blue: -2 },
            { from: { red: 1, blue: -2 }, count: 3 },
        ],
    );
    assert.equal(api.fixed(), api.fixed());
    assert.notEqual(api.changed(), api.changed());
    const object = api.changed();
    api.change([object], 0);
    assert.deepEqual([object.count, api.changed().count], [2, 3]);
    assert.match(text, /const \w+ = \{ (?:red: 1, blue: -2|blue: -2, red: 1) \};/);
});

test("constants of every kind", async () => {
    const { text, api } = await run(
        `
        type Wide = int32 | float64 | string | null;
        type Action = (n: int32) => int32;
        function increment(n: int32): int32 { return n + 1; }
        declare function double(n: int32): int32;
        class All implements Copy {
            readonly wide: Wide; readonly word: Wide; readonly none: Wide; readonly plain: int32 | string | null;
            readonly truth: boolean;
            constructor() {
                this.wide = 1; this.word = "a\\"b\\n";
                this.none = null; this.plain = 1; this.truth = true;
            }
        }
        const table = new All();
        const data: int32[3] = [1, -1, 1];
        export function row(): int32[3] { return comptime(data); }
        export function call(): Action { return increment; }
        export function other(): Action { return double; }
        export function get(): All { return table; }
        export function apply(): int32 { const f: Action = increment; return f(1); }`,
        {
            rules: { double: { fails: false, reenters: false, requires: "nothing", thread: "any", inputs: [{}] } },
            provided: "export function double(value) { return value * 2; }",
        },
    );
    const it = api.get();
    assert.deepEqual(
        [api.row(), it.wide.value, it.word.value, it.none, it.plain, it.truth],
        [[1, -1, 1], 1, 'a"b\n', null, 1, true],
    );
    assert.notEqual(it.wide.tag, it.word.tag);
    assert.deepEqual([api.call()(4), api.other()(4), api.apply()], [5, 8, 2]);
    assert.equal(api.get(), it);
    assert.match(text, /const table = \{/);
});

test("an array that is mostly zero is written with its changes only", async () => {
    const { text, api } = await run(`
        function fill(): int32[100000] {
            let a = new int32[100000](); a[5] = 1; a[99999] = -2; return move(a);
        }
        function bit(): boolean[40] { let a = new boolean[40](); a[39] = true; return move(a); }
        function word(): (string | null)[40] { let a = new (string | null)[40](); a[3] = "three"; return move(a); }
        const zeros = new int32[100000](); const numbers = fill(); const flags = bit(); const names = word();
        export function zerosOf(): int32[100000] { return comptime(zeros); }
        export function numbersOf(): int32[100000] { return comptime(numbers); }
        export function flagsOf(): boolean[40] { return comptime(flags); }
        export function namesOf(): (string | null)[40] { return comptime(names); }`);
    const expected = (length, zero, changes) => Object.assign(Array(length).fill(zero), changes);
    assert.deepEqual(api.zerosOf(), expected(100000, 0, {}));
    assert.deepEqual(api.numbersOf(), expected(100000, 0, { 5: 1, 99999: -2 }));
    assert.deepEqual(api.flagsOf(), expected(40, false, { 39: true }));
    assert.deepEqual(api.namesOf(), expected(40, null, { 3: "three" }));
    assert.match(text, /change\(new Array\(100000\)\.fill\(0\), \[5, 99999\], \[1, -2\]\)/);
    assert.ok(text.length < 2000);
});

test("a module imports functions and constants of another one", async () => {
    const output = compile(
        {
            "first.ts": "export const base: int32 = 5; export function get(): int32 { return base; }",
            "main.ts": `
            import { get as read, base } from "./first.ts";
            export function get(): int32 { return read() + base; }
            export function last(): int32 { return get(); }`,
        },
        { names: ["get", "last"] },
    );
    exercise(output, "assert.deepEqual([api.get(), api.last()], [10, 10]);");
    const code = output.modules.map(file => text(output, file)).join("\n");
    assert.match(code, /export const base = 5;/);
    assert.match(code, /get as read/);
    assert.match(code, /return read\(\)/);
    assert.doesNotMatch(code, /export \{ (?:get|base|last) \}/);
    assert.match(
        output.modules.map(file => text(output, file)).join(""),
        /import \{ [^}]*\bbase\b[^}]* \} from "\.\/first\.mjs";/,
    );
});

test("a call through a private prototype needs no method export across modules", () => {
    const output = compile(
        {
            "counter.ts": `export class Counter {
                count: int32;
                constructor(n: int32) { this.count = n; }
                add(this: mut<Counter>, n: int32): void { this.count += n; }
                twice(this: mut<Counter>, n: int32): int32 { this.add(n); this.add(n); return this.count; }
            }`,
            "main.ts": `import { Counter as Tally } from "./counter.ts";
            export function run(n: int32): int32 {
                let counter = new Tally(n);
                counter.add(2);
                return counter.twice(3);
            }`,
        },
        { names: ["run"] },
    );
    const code = output.modules.map(file => text(output, file)).join("\n");
    assert.match(code, /export class Counter \{/);
    assert.match(code, /import \{ Counter as Tally \}/);
    assert.match(code, /new Tally\(n\)/);
    assert.match(code, /this\.add\(n\)/);
    assert.match(code, /counter\.twice\(3\)/);
    assert.doesNotMatch(code, /function (?:twice|add)\(|export \{ (?:twice|add) \}/);
    exercise(output, "assert.equal(api.run(4), 12);");
});

test("a long import group wraps without a second import and permits unused names to be shadowed", () => {
    const names = [
        "size",
        "numberOfCharacters",
        "numberOfLines",
        "numberOfWords",
        "numberOfColumns",
        "numberOfSpaces",
        "numberOfBlankLines",
    ];
    const output = compile(
        {
            "counts.ts": names.map(name => "export function " + name + "(): int32 { return 1; }").join("\n"),
            "main.ts":
                "import { " +
                names.join(", ") +
                ' } from "./counts.ts";\n' +
                "export function read(): int32 { return " +
                names.map(name => name + "()").join(" + ") +
                "; }\n" +
                "export function total(size: int32): int32 { return size + read() + numberOfWords(); }\n" +
                "export function both(readValue: int32): int32 { return readValue + size(); }",
        },
        { names: ["read", "total", "both"] },
    );
    const code = text(output, output.manifest.exports[0].module);
    assert.equal(code.match(/from "\.\/counts\.mjs";/g)?.length, 1);
    assert.match(code, /import \{\n    size,/);
    assert.match(code, /\n    numberOfBlankLines,\n\} from "\.\/counts\.mjs";/);
    exercise(output, "assert.deepEqual([api.read(), api.total(2), api.both(3)], [7, 10, 4]);");
});

test("only used module names constrain authored locals and imports yield to them", () => {
    const output = compile(
        {
            "source.ts": "export function size(): int32 { return 5; }",
            "main.ts": `import { size as measure } from "./source.ts";
            export function items(): int32 { return 7; }
            export function sum(items: int32, size: int32): int32 { return items + size + measure(); }
            export function through(): int32 { return items(); }`,
        },
        { names: ["items", "sum", "through"] },
    );
    const code = text(output, output.manifest.exports[0].module);
    assert.match(code, /import \{ size as measure \} from "\.\/source\.mjs";/);
    assert.match(code, / \+ measure\(\)/);
    assert.match(code, /function sum\(items, size\)/);
    assert.match(code, /function through\(\) \{\n    return items\(\);/);
    exercise(output, "assert.deepEqual([api.sum(2, 3), api.through()], [10, 7]);");
});

// Calls and loans.

test("a constant without parts is written in place, and a name of the module needs no second one", async () => {
    const { text, api } = await run(
        `
        const base: int32 = 5;
        declare function take(left: int32, right: int32): int32;
        export function plain(): int32 | string { return 7; }
        export function sum(a: int32): int32 { return take(base, a + 1); }`,
        {
            rules: { take: { fails: false, reenters: false, requires: "nothing", thread: "any", inputs: [{}, {}] } },
            provided: "export function take(left, right) { return left + right; }",
        },
    );
    assert.deepEqual([api.plain(), api.sum(2)], [7, 8]);
    assert.match(text, /return 7;/);
    assert.match(text, /return take\(base, /);
});

test("a constant of a class has the name of the class in front", () => {
    const output = compile(
        {
            "sizes.ts": `
            export class Packet { static readonly size: int32 = 4; private static readonly half: int32 = Packet.size / 2; static middle(): int32 { return Packet.half; } }
            export class Box<T> { static readonly size: int32 = 8; static readonly names: string[2] = ["a", "b"]; value: T; constructor(value: owned<T>) { this.value = move(value); } }
        `,
            "main.ts": `
            import { Box, Packet } from "./sizes.ts";
            const size: int32 = 1;
            class Limits { static readonly names: string[2] = ["c", "d"]; }
            export function sum(): int32 { return size + Packet.size + Packet.middle() + Box.size; }
            export function name(at: uint32): string { return Box.names[at] + Limits.names[at]; }
        `,
        },
        { names: ["sum", "name"] },
    );
    exercise(output, `assert.equal(api.sum(), 15); assert.equal(api.name(1), "bd");`);
    const all = output.modules.map(file => text(output, file)).join("");
    assert.match(all, /const Limits_names = /);
    assert.match(all, /const Box_names = /);
});

test("choices of constants survive another call and a wait", async context => {
    const { compareConstants } = await generated("constants");
    context.diagnostic(JSON.stringify(await compareConstants(engine)));
});

test("a filled array and a callable keep their distinct arms when a constant is returned directly", async () => {
    const { api } = await run(`
        type Action = (n: int32) => int32;
        type Either = int32[8] | int32[2] | Action;
        class Box { v: Either; constructor(v: owned<Either>) { this.v = move(v); } }
        function plus(n: int32): int32 { return n + 3; }
        function fill(): int32[8] { let a = new int32[8](); a[5] = 7; return move(a); }
        function numbers(): Either { return comptime(fill()); }
        function action(): Either { return plus; }
        export function getNumbers(): Box { return new Box(numbers()); }
        export function getAction(): Box { return new Box(action()); }
        export function direct(): int32[8] { return comptime(fill()); }
        export function empty(): null[3] { return new null[3](); }`);
    assert.deepEqual(api.empty(), [null, null, null]);
    assert.deepEqual(api.direct(), [0, 0, 0, 0, 0, 7, 0, 0]);
    // A mutable array that leaves the project needs its own storage (part 2, section 10).
    const exposed = api.direct();
    exposed[5] = 8;
    assert.equal(api.direct()[5], 7);
    assert.deepEqual(api.getNumbers().v.value, api.direct());
    assert.notEqual(api.getAction().v.tag, api.getNumbers().v.tag);
    assert.equal(api.getAction().v.value(4), 7);
});

test("an unused loan from either of two places does not consume either input", async () => {
    for (const content of ["borrow", "mut"]) {
        const { api } = await run(`
            export function sum(x: int32, y: int32, flag: boolean): int32 {
                let left = x; let right = y;
                const unused: ${content}<int32> = flag ? left : right;
                return left + right;
            }`);
        assert.deepEqual([api.sum(2, 3, true), api.sum(2, 3, false)], [5, 5]);
    }
});

test("an optional regular expression constant still tests the caller's text", () => {
    const source = `
        import { RegExp, literal } from "common:pattern";
        const pattern: RegExp | null = /a/;
        function matches(p: RegExp | null, text: string): boolean {
            if (p === null) return false;
            return p.test(text);
        }
        export function find(text: string): boolean { return matches(pattern, text); }
    `;
    const output = installed(source, ["find"], { slash: { module: "common:pattern", export: "literal" } });
    exercise(
        output,
        'assert.deepEqual([api.find("cat"), api.find("cat"), api.find("dog"), api.find("cat")], [true, true, false, true]);',
    );
});
