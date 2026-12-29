import assert from "node:assert/strict";
import { test } from "node:test";
import * as host from "@tsonic/host";
import { build } from "../../cases/current.mjs";

const wide = {
    modules: 64,
    bytes: 1000000,
    nodes: 1000000,
    diagnostics: 100,
    depth: 128,
    work: 100000000,
    instances: 10000,
    evaluationSteps: 1000000,
    evaluationFrames: 1000,
    evaluationBytes: 10000000,
};

function check(files, limits = {}) {
    const modules = Object.entries(files).map(([name, text]) => ({
        instance: "app",
        module: name,
        logical: name + ".ts",
        path: name + ".ts",
        bytes: new TextEncoder().encode(text),
        text,
    }));
    return host.checkSource(
        build(host, {
            modules,
            roots: [["app", "entry"]],
            library: true,
            maps: [],
            ambients: [{ instance: "app", specifier: "lang:all", path: "tsonic.json", start: 0, end: 8 }],
            limits: { ...wide, ...limits },
        }),
    );
}

// Everything that is reachable from a program, with a number for each object. `rename` is applied to each text.
function rowsOf(root, rename) {
    const known = new Map(),
        lines = [],
        waiting = [root];
    const name = value => {
        if (value === null || typeof value !== "object") {
            return typeof value === "string" ? JSON.stringify(rename(value)) : String(value);
        }
        if (!known.has(value)) {
            known.set(value, known.size);
            waiting.push(value);
        }
        return "#" + known.get(value);
    };
    name(root);
    waiting.shift();
    for (const value of waiting) {
        if (value instanceof Uint8Array) {
            lines.push(rename(new TextDecoder().decode(value)));
            continue;
        }
        lines.push(
            value.constructor.name +
                " " +
                Object.entries(value)
                    .map(([key, part]) => key + ":" + name(part))
                    .join(" "),
        );
    }
    return lines;
}

// The least limit with which the check has a result.
function least(files, dimension) {
    let low = 0,
        high = 1000000;
    while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (check(files, { [dimension]: middle }).limit === null) {
            high = middle;
        } else {
            low = middle + 1;
        }
    }
    return low;
}

const collection = `import { operators } from "lang:arithmetic";
class Walk {
    values: borrow<int32[], values>;
    i: uint32;
    constructor(values: int32[]) { this.values = values; this.i = 0; }
    [operators.next](this: mut<Walk>): borrow<int32 | null, values> {
        if (this.i === this.values.len()) return null;
        const position = this.i;
        this.i += 1;
        return this.values[position];
    }
}
class Bag {
    items: int32[];
    constructor() { this.items = [3, 4]; }
    [operators.iterate](this: Bag): origins<Walk, this> { return new Walk(this.items); }
}
`;
const total =
    collection +
    `export function run(items: Bag): int32 {
    let all: int32 = 0;
    for (const item of items) all += item;
    return all;
}`;

test("a program that only spells the word is the same as with another word", () => {
    const text = word => `class ${word} { size: uint32; constructor() { this.size = 3; } }
        export function run(${word === "Picture" ? "picture" : "pictura"}: uint32): uint32 { return new ${word}().size; }`;
    const one = { entry: text("Picture") },
        two = { entry: text("Pictura") };
    const rename = value => value.replaceAll("icture", "ictura");
    const [first, second] = [check(one), check(two)];
    assert.ok(first.assembly !== null && second.assembly !== null);
    const rows = rowsOf(first.assembly?.program, rename);
    assert.ok(rows.length > 100, rows.length + " rows");
    assert.equal(rows.join("\n") === rowsOf(second.assembly?.program, rename).join("\n"), true);
    for (const dimension of ["work", "nodes", "bytes", "modules"]) {
        assert.equal(least(one, dimension), least(two, dimension), dimension);
    }
});

test("a cursor requires no compiler-owned collection module", () => {
    const one = { entry: total },
        two = { entry: total.replaceAll("Bag", "Box") };
    for (const dimension of ["nodes", "bytes", "modules"]) {
        assert.equal(least(one, dimension), least(two, dimension), dimension);
    }
    const program = check(one).assembly?.program;
    assert.deepEqual(
        host.programModules(program).map(row => [row.instance ?? row.key?.instance, row.module ?? row.key?.module]),
        [["app", "entry"]],
    );
    assert.deepEqual(
        host.programEntries(program).map(row => row.name),
        ["run"],
    );
});

test("no name of the program or of the project leads to the source", () => {
    for (const name of ["language", "Picture", "names/declarations/language"]) {
        const files = {
            [name]: "export interface Picture<T> { size(): T; }",
            entry: `import * as other from "./${name}.ts";
            export function run(items: other.Picture<int32>, more: Slice<int32>): uint32 { return uint32(items.size()) + more.len(); }`,
        };
        const result = check(files);
        assert.deepEqual(
            result.diagnostics.map(row => row.code),
            [],
            name,
        );
        assert.equal(host.programModules(result.assembly?.program).length, 2, name);
    }
});

// The text and the module of each place that a result shows.
function placesOf(result) {
    const rows = [];
    const visit = value => {
        if (value === null || typeof value !== "object" || value instanceof Uint8Array) {
            return;
        }
        if (typeof value.start === "number" && typeof value.module === "string") {
            rows.push(value);
        }
        for (const part of Object.values(value)) {
            visit(part);
        }
    };
    visit(result.limit);
    for (const row of result.diagnostics ?? []) {
        visit(row);
    }
    return rows;
}

test("a limit that is reached in the source is reported at a place of the program", () => {
    const text =
        collection +
        `function made(): int32 {
        let sum: int32 = 0;
        for (const item of new Bag()) sum += item;
        return sum;
    }
    const all: int32 = made();
    export function run(): int32 { return all; }`;
    const files = { entry: text };
    for (const dimension of ["work", "instances", "evaluationSteps", "evaluationFrames", "evaluationBytes"]) {
        const limit = least(files, dimension) - 1;
        const result = check(files, { [dimension]: limit });
        assert.equal(result.limit?.dimension, dimension);
        const places = placesOf(result);
        assert.ok(places.length > 0, dimension);
        for (const place of places) {
            assert.equal(place.module, "entry", dimension);
            assert.ok(place.start <= place.end && place.end <= text.length, dimension);
        }
    }
});

function accepted(name, entry) {
    test(name, () => {
        const out = check({ entry });
        assert.ok(out.assembly?.program, JSON.stringify([out.issue, out.limit, out.diagnostics]));
    });
}

function refused(name, code, marked) {
    test(name, () => {
        const [prefix, at, suffix] = marked.split("~");
        const result = check({ entry: prefix + at + suffix });
        const start = Buffer.byteLength(prefix);
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, d.site.start, d.site.end]),
            [[code, start, start + Buffer.byteLength(at)]],
            JSON.stringify(result.diagnostics),
        );
        assert.equal(result.assembly, null);
    });
}

refused(
    "an input and a receiver loan field cannot supply the same source name",
    "ORIGIN01",
    `
class View {
    values: borrow<int32[], values>;
    constructor(values: int32[]) { this.values = values; }
    get(this: View, values: int32[]): borrow<int32[], ~values~> { return this.values; }
}
export function use(): void {}
`,
);

accepted(
    "successive loans survive replacement of the cursor field between advances",
    collection
        .replace("values: borrow<int32[], values>;", "state: State;")
        .replace("this.values = values", "this.state = new State(values)")
        .replace("values>", "state>")
        .replaceAll("this.values", "this.state.values")
        .replace("this.i += 1;", "this.i += 1; this.state = new State(this.state.values);") +
        `
    class State {
        values: borrow<int32[], values>;
        constructor(values: int32[]) { this.values = values; }
    }
    class Saved {
        n: borrow<int32, n>;
        constructor(n: int32) { this.n = n; }
    }
    export function run(source: Bag): int32 {
        let previous = new Saved(source.items[0]);
        let sum: int32 = 0;
        for (const item of source) {
            sum += previous.n + item;
            previous = new Saved(item);
        }
        return sum;
    }`,
);
accepted(
    "the final empty result terminates without another body",
    collection +
        `
    function sum(): int32 {
        let total: int32 = 0;
        for (const item of new Bag()) total = total * 10 + item;
        return total;
    }
    const answer: int32 = comptime(sum());
    export function run(): int32 { return answer; }`,
);
accepted(
    "an owned item can move out of the round",
    collection
        .replace("borrow<int32 | null, values>", "Token | null")
        .replace("return this.values[position];", "return new Token(this.values[position]);") +
        `
    class Token { n: int32; constructor(n: int32) { this.n = n; } }
    export function run(source: Bag): Token {
        for (const item of source) return move(item);
        throw new Error("empty");
    }`,
);
accepted(
    "a bound and an erased source select the same pair",
    collection.replace("class Bag {", "class Bag implements Rows {") +
        `
    interface Rows { [operators.iterate](): origins<Walk, this>; }
    function first<T extends Rows>(rows: T): int32 { for (const item of rows) return item; return 0; }
    function last(rows: Rows): int32 { let n: int32 = 0; for (const item of rows) n = item; return n; }
    export function run(): int32 { const rows = new Bag(); return first(rows) + last(rows); }`,
);
refused(
    "a stored loan cannot be replaced by scratch",
    "ORIGIN02",
    collection
        .replace("i: uint32;", "i: uint32; scratch: int32;")
        .replace("this.i = 0;", "this.i = 0; this.scratch = 2;")
        .replace("return this.values[position];", "return ~this.scratch~;") + "export function run(): void {}",
);
refused(
    "next cannot lend the cursor itself",
    "OP02",
    collection.replace("operators.next", "operators.~next~").replace("null, values", "null, this") +
        "export function run(): void {}",
);
refused(
    "a missing next method cannot start a traversal",
    "LOOP03",
    total.replace("[operators.next]", "advance").replace("of items", "of ~items~"),
);
refused(
    "a cursor cannot hold a caller loan over a wait",
    "SUSPEND03",
    collection +
        `
    async function pause(): Task<void> {}
    export async function run(bag: Bag): Task<int32> {
        let sum: int32 = 0;
        for (const item of bag) { ~await pause()~; sum += item; }
        return sum;
    }`,
);
const holder = `
    class T { n: int32; constructor() { this.n = 1; } }
    class H { t: mut<T, t>; constructor(t: mut<T>) { this.t = t; } }
`;
refused(
    "two exclusive results cannot overlap",
    "LOAN02",
    holder +
        `
    function get(h: mut<H>): mut<T, h> { return h.t; }
    export function run(h: mut<H>): int32 {
        let first: mut<T> = get(h);
        let second: mut<T> = get(h);
        second.n = 2;
        return ~first.n~;
    }`,
);
refused(
    "the way to a nested exclusive loan stays held",
    "LOAN02",
    holder +
        `
    class C { d: mut<T, d>; constructor(d: mut<T>) { this.d = d; } }
    class B { c: mut<C, c>; constructor(c: mut<C>) { this.c = c; } }
    function get(a: mut<B>): mut<T, a> { return a.c.d; }
    export function run(a: mut<B>): int32 {
        let first: mut<T> = get(a);
        a.c.d.n = 2;
        return ~first.n~;
    }`,
);
refused(
    "a read through an exclusive field conflicts with a write",
    "LOAN02",
    holder +
        `
    function look(h: H): borrow<T, h> { return h.t; }
    export function run(h: mut<H>): int32 {
        const first: borrow<T> = look(h);
        h.t.n = 2;
        return ~first.n~;
    }`,
);
