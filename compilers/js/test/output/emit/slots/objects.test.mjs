import assert from "node:assert/strict";
import { test } from "node:test";
import { checked, run } from "../../../support/source.mjs";

const pixel = "type Pixel = { red: int32, blue: int32 };";
const next = "declare function next(): int32;";
const rules = inputs => ({ fails: false, reenters: false, requires: "nothing", thread: "any", inputs });
const count = {
    rules: { next: rules([]) },
    provided: "let count = 0; export function next() { return count += 1; }",
};

test("an object whose fields are written in order is one literal", async () => {
    const { text, api } = await run(
        next +
            pixel +
            `
        type Line = { from: Pixel, length: int32, to: Pixel };
        export function make(): Line {
            return { from: { red: next(), blue: next() }, length: next(), to: { red: next(), blue: next() } };
        }`,
        count,
    );
    assert.deepEqual(api.make(), { from: { red: 1, blue: 2 }, length: 3, to: { red: 4, blue: 5 } });
    assert.deepEqual(Object.keys(api.make()), ["from", "length", "to"]);
    assert.doesNotMatch(text, /void 0/);
    assert.doesNotMatch(text, /\w\.(red|from|length|to) =/);
});

test("a statement between the fields of a literal keeps their order", async () => {
    const { text, api } = await run(
        next +
            pixel +
            `
        function blue(): int32 { next(); return next() + 1; }
        export function make(): Pixel { return { red: next(), blue: blue() }; }`,
        count,
    );
    assert.deepEqual(api.make(), { red: 1, blue: 4 });
    assert.doesNotMatch(text, /void 0/);
});

function constructor(body) {
    return `
        class Pixel {
            red: int32; blue: int32;
            constructor(a: int32, b: int32) { ${body} }
        }
        export function make(a: int32, b: int32): Pixel { return new Pixel(a, b); }`;
}

// The constructor has no Complete. All returns and finalizers use one receiver.
function oneReceiver(text) {
    assert.equal(text.match(/\{ red: void 0, blue: void 0 \}/g)?.length, 1, text);
    assert.equal(text.match(/\{ red:/g)?.length, 1, text);
}

const separate = {
    "a field is read before the end": "this.red = a; this.blue = this.red + b;",
    "a field is written twice": "this.red = b; this.red = a; this.blue = a + b;",
    "the fields have another order": "this.blue = a + b; this.red = a;",
    "a branch writes a field": "this.red = a; if (a < b) this.blue = a + b; else this.blue = a;",
};
for (const [name, body] of Object.entries(separate)) {
    test(`an object is written field by field if ${name}`, async () => {
        const { text, api } = await run(constructor(body));
        assert.deepEqual(api.make(2, 3), { red: 2, blue: 5 });
        assert.deepEqual(Object.keys(api.make(2, 3)), ["red", "blue"]);
        oneReceiver(text);
    });
}

const file = `
    declare function note(n: int32): void;
    class File {
        handle: int32;
        constructor(n: int32) { this.handle = n; }
        @drop end(this: mut<File>): void { note(this.handle); }
    }`;
async function recorded(source) {
    const result = await run(file + source, {
        rules: { note: rules([{}]) },
        provided: "export const log = []; export function note(n) { log.push(n); }",
    });
    const { log } = await import(result.locate("../provided.mjs"));
    return { ...result, log };
}

const failures = [
    ["needs a field of it", "file: File;", "this.file = new File(1);", [1]],
    ["needs something else", "file: int32;", "const other = new File(2); this.file = 1;", [2]],
    [
        "needs something else, in a `try` that ends before the object",
        "file: int32;",
        "try { const other = new File(2); note(3); } finally { note(4); } this.file = 1;",
        [3, 2, 4],
    ],
];
for (const [name, field, start, before] of failures) {
    test("an object while a release " + name, async () => {
        const { api, log } = await recorded(`
        function size(fail: boolean): int32 { if (fail) throw new Error("size"); return 7; }
        class Pair {
            ${field} size: int32;
            constructor(fail: boolean) { ${start} this.size = size(fail); }
            @drop close(this: mut<Pair>): void { note(9); }
        }
        export function make(fail: boolean): int32 { const pair = new Pair(fail); return pair.size; }`);
        assert.throws(() => api.make(true), /size/);
        assert.deepEqual(log.splice(0), before);
        assert.equal(api.make(false), 7);
        assert.deepEqual(log, field === "file: File;" ? [9, 1] : [...before, 9]);
    });
}

test("two branches can complete the same object", async () => {
    const { api, text } = await run(
        constructor(`
        if (a < b) { this.red = a; this.blue = b; return; }
        this.red = b; this.blue = a;`),
    );
    assert.deepEqual(
        [api.make(1, 2), api.make(5, 2)],
        [
            { red: 1, blue: 2 },
            { red: 2, blue: 5 },
        ],
    );
    oneReceiver(text);
});

test("a branch can leave before all fields are written", async () => {
    const { api, text } = await run(
        constructor(`
        this.red = a;
        if (a >= 3) throw new Error("partial");
        this.blue = b;`) +
            `
        export function choose(a: int32, other: owned<Pixel>): Pixel {
            try { return make(a, a); } catch { return move(other); }
        }`,
    );
    const given = { red: 9, blue: 9 };
    assert.deepEqual(api.choose(1, given), { red: 1, blue: 1 });
    assert.equal(api.choose(3, given), given);
    oneReceiver(text);
});

test("two objects that are built at the same time are not mixed", async () => {
    const { api } = await run(`
        class Pair {
            a: Pixel; b: Pixel;
            constructor(x: int32, y: int32, z: int32, w: int32) {
                this.a = new Pixel(x, z);
                this.b = new Pixel(y, w);
            }
        }
        class Pixel {
            red: int32; blue: int32;
            constructor(a: int32, b: int32) { this.red = a; this.blue = b; }
        }
        export function make(x: int32, y: int32, z: int32, w: int32): Pair { return new Pair(x, y, z, w); }`);
    assert.deepEqual(api.make(1, 2, 3, 4), { a: { red: 1, blue: 3 }, b: { red: 2, blue: 4 } });
});

const constructors = {
    "all fields in order": ["this.red = a; this.blue = a + b;", 5],
    "each field in a scope of its own": ["{ this.red = a; } { this.blue = a + b; } { return; }", 5],
    "the last field in a finalizer": ["this.red = a; try { return; } finally { this.blue = b; }", 3],
    "a field that a finalizer writes again": [
        "try { this.red = a; this.blue = a; return; } finally { this.blue = b; }",
        3,
    ],
    "a return before a field is written again": ["this.red = a; this.blue = a; if (b < a) return; this.blue = b;", 3],
};
for (const [name, [body, blue]] of Object.entries(constructors)) {
    test("a constructor with " + name, async () => {
        const { api, text } = await run(constructor(body));
        assert.deepEqual(api.make(2, 3), { red: 2, blue });
        assert.deepEqual(Object.keys(api.make(2, 3)), ["red", "blue"]);
        if (body.includes("if (b < a)")) {
            assert.deepEqual(api.make(4, 1), { red: 4, blue: 4 });
        }
        oneReceiver(text);
    });
}

test("a constructor that releases a local before the return names its values first", async () => {
    const { text, api, log } = await recorded(`
        class Pixel {
            red: int32; blue: int32;
            constructor(one: owned<File>) { this.red = one.handle; this.blue = one.handle; }
        }
        export function make(file: owned<File>): Pixel { return new Pixel(move(file)); }`);
    assert.deepEqual(api.make({ handle: 4 }), { red: 4, blue: 4 });
    assert.deepEqual(log, [4]);
    oneReceiver(text);
});

test("an object without fields, and one that nothing uses", async () => {
    const { api } = await run(
        pixel +
            `
        class None {}
        export function make(red: int32): None {
            const empty = new None();
            const unused: Pixel = { red: red, blue: red };
            return move(empty);
        }`,
    );
    assert.deepEqual(api.make(1), {});
});

test("an array of bytes is a Uint8Array, any other one an ordinary array", async () => {
    const { api } = await run(
        pixel +
            `
        type All = {
            numbers: int32[2], names: string[2], zeros: float64[3], off: boolean[2],
            gone: (Pixel | null)[2], none: string[0], nothing: int32[0], bytes: uint8[2]
        };
        export function make(first: int32, word: string): All {
            return { numbers: [first, 7], names: [word, "b"], zeros: new float64[3](), off: new boolean[2](),
                gone: [null, null], none: new string[0](), nothing: [], bytes: [200, 0] };
        }`,
    );
    assert.deepEqual(api.make(3, "a"), {
        numbers: [3, 7],
        names: ["a", "b"],
        zeros: [0, 0, 0],
        off: [false, false],
        gone: [null, null],
        none: [],
        nothing: [],
        bytes: Uint8Array.of(200, 0),
    });
});

test("an array of a type without a zero value is not filled", async () => {
    await assert.rejects(checked("export function make(): string[2] { return new string[2](); }"), /CALL02/);
});

test("a value that is written in a scope and used after it is a constant", async () => {
    const { api, text } = await run(`
        export function twice(value: int32): int32 {
            let local: int32;
            { local = value + value; }
            return local + local;
        }`);
    assert.equal(api.twice(3), 12);
    assert.doesNotMatch(text, /let /);
});
