import { items, owner } from "../../../support/owners.mjs";
// The classes and functions that every program of this folder has, and the types that a program chooses from, each with a
// value of it. Every object records its number when it is made and when it is released. A `Bad` also fails then.
export const sequences = {
    boundary: true,
    start: `import { started } from "./boundary";
function* start(): Sequence<int32> { try { yield 1; } finally { throw new Error("x"); } }`,
    close: "const t = started(start());",
    await: name => ` const ${name}Result = await move(${name}); note(${name}Result);`,
};

// A nested producer has to outlive its caller's loan. Repeating the recipe makes
// a fresh producer without constructing any of the values it will later make.
function adapter(name, parameter, result, value) {
    return `class ${name}<${parameter}> implements MakerView<${result}> {
    inner: MakerView<T>;
    constructor(inner: owned<MakerView<T>>) { this.inner = move(inner); }
    f(): origins<${result}, never> { return ${value}; }
    fresh(): origins<MakerView<${result}>, never> { return new ${name}<T>(this.inner.fresh()); }
}`;
}

export function makers(program) {
    if (program.kind === "plain" || program.fixture.handles) {
        return "";
    }
    const adapters = program.copyable
        ? [
              adapter("OptionalMaker", "T extends Clone", "T | null", "this.inner.f()"),
              adapter("BoxMaker", "T extends Clone", "Box<T>", "new Box<T>(this.inner.f())"),
          ]
        : [adapter("ListMaker", "T", "T[]", "[this.inner.f()]")];
    const roots = program.types.map((type, i) => {
        const shape = program.shape(type);
        return `class Make${i} implements MakerView<${shape}> {
    constructor() {}
    f(): origins<${shape}, never> { return ${program.value(type)}; }
    fresh(): origins<MakerView<${shape}>, never> { return new Make${i}(); }
}`;
    });
    return [
        "interface MakerView<T> { f(): origins<T, never>; fresh(): origins<MakerView<T>, never>; }",
        ...adapters,
        ...roots,
    ].join("\n");
}

export const prelude = fixture => `
import { later as none } from "./turn";
import { record, notes } from "./boundary";
import { Clone } from "lang:capabilities";
import { reference, drop } from "lang:classes";
import { Sequence } from "lang:sequences";
import { operators } from "lang:arithmetic";
${items}
${
    fixture.handles?.source ??
    owner +
        `
class Held implements Clone {
    n: int32;
    constructor() { this.n = born(); }
    [operators.clone](this: Held): Held { return new Held(); }
    @drop end(this: mut<Held>): void { dies(this.n); }
}
function holdValue(): Held { const original = new Held(); return original.clone(); }`
}
// notes takes the log. Intermediate reads put the events back in the same order.
function history(): int32[] {
    const entries = notes();
    for (const event of entries) record(event);
    return move(entries);
}
function note(k: int32): void { record(2 * k); }
function born(): int32 {
    let id: int32 = 1;
    for (const event of history()) if (event < 0) id += 1;
    record(0 - id);
    return id;
}
function dies(id: int32): void { record(2 * id + 1); }
function fold(entries: int32[]): int32 {
    let hash: int32 = 0;
    for (const event of entries) {
        if (event >= 0) hash = (hash * 31 + (event >> 1)) % 1000003;
    }
    return hash;
}
function live(entries: int32[]): int32 {
    let count: int32 = 0;
    for (const event of entries) {
        if (event < 0) count += 1;
        else if (event % 2 !== 0) count -= 1;
    }
    return count;
}
function flip(): boolean { note(1); return fold(history()) % 2 === 0; }
function guard(): boolean { return live(history()) < 0; }
function result(out: string): string {
    const entries = notes();
    let events = "";
    for (const event of entries) events += \`\${event},\`;
    return \`\${out}[\${events}] \${fold(entries)} live \${live(entries)}\`;
}
async function fails(bad: owned<boolean>): Task<void> { await none(); if (bad) throw new Error("f"); }
${fixture.start}
class Loud {
    id: int32;
    constructor() { this.id = born(); }
    @drop end(this: mut<Loud>): void { dies(this.id); }
}
class Bad {
    id: int32;
    constructor() { this.id = born(); }
    @drop end(this: mut<Bad>): void { dies(this.id); if (this.id % 3 !== 0) { ${fixture.close} } }
}
class Nest { a: Bad; b: Loud; c: Bad; constructor() { this.a = new Bad(); this.b = new Loud(); this.c = new Bad(); } }
interface Thing { size(): int32; }
class Item implements Thing { b: Bad; constructor() { this.b = new Bad(); } size(): int32 { return 1; } }
class Circle {
    b: Bad; next: Circle[];
    constructor(deep: int32) { this.b = new Bad(); this.next = []; if (deep > 0) this.next.push(new Circle(deep - 1)); }
}
class Box<T extends Clone> implements Clone { v: T; constructor(v: owned<T>) { this.v = move(v); } }
@reference class Cell<T extends Clone> { v: T; constructor(v: owned<T>) { this.v = move(v); } }
function idOf(b: Bad): int32 { return b.id; }
function thing(b: owned<Item>): origins<Thing, never> { return move(b); }
${
    fixture.boundary
        ? "function* hold(b: owned<Bad>): Sequence<int32> { yield b.id; }"
        : "async function hold(b: owned<Bad>): Task<int32> { try { await none(); return b.id; } finally { } }"
}
function closure(b: owned<Bad>): origins<() => int32, never> { const c = move(b); return move((): int32 => idOf(c)); }
function maybe(): Bad | null { if (flip()) return new Bad(); return null; }
function either(): Loud | Bad { if (flip()) return new Bad(); return new Loud(); }
function maybeShared(): Held | null { if (flip()) return holdValue(); return null; }
function eitherShared(): Held | string { if (flip()) return holdValue(); return "s"; }
function mixedShared(): int32 | { id: int32, b: Held } {
    if (flip()) return { id: 4, b: holdValue() }; return 6;
}
function mixed(): int32 | { id: int32, b: Bad } { if (flip()) return { id: 4, b: new Bad() }; return 6; }
`;

// Types whose values can be copied. The library variants count the shared payload once.
const shared = "Held",
    make = "holdValue()";
export const copied = fixture => ({
    int32: "5",
    string: '"ab"',
    [shared]: make,
    ...(fixture.handles?.copied ?? {
        "Box<Held>": "new Box<Held>(holdValue())",
        "{ a: Held }": "({ a: holdValue() })",
        "{ a: Held, b: Held }": "({ a: holdValue(), b: holdValue() })",
        "{ more: Held }": "({ more: holdValue() })",
    }),
    [`{ a: ${shared}, id: int32 }`]: `({ a: ${make}, id: 7 })`,
    [`(${shared} | null)`]: "maybeShared()",
    [`(int32 | { id: int32, b: ${shared} })`]: "mixedShared()",
    [`(${shared} | string)`]: "eitherShared()",
});

// Types whose values have one owner.
export const owned = fixture => ({
    int32: "5",
    string: '"ab"',
    Loud: "new Loud()",
    Bad: "new Bad()",
    Nest: "new Nest()",
    "(Bad | null)": "maybe()",
    "(Loud | Bad)": "either()",
    "{ a: Bad, id: int32 }": "({ a: new Bad(), id: 7 })",
    Circle: "new Circle(2)",
    "Owner<Bad>": "new Owner<Bad>(new Bad())",
    Thing: "thing(new Item())",
    ...(fixture.boundary ? { "Sequence<int32>": "started(hold(new Bad()))" } : { "Task<int32>": "hold(new Bad())" }),
    "(() => int32)": "closure(new Bad())",
    "(int32 | { id: int32, b: Bad })": "mixed()",
    "Bad[]": "[new Bad(), new Bad(), new Bad()]",
});

// The questions of a generic body, and the types for which the answer is yes, or for which the value decides (null).
export const questions = {
    id: {
        text: "has<{ id: int32 }>",
        answers: new Map([
            [`{ a: ${shared}, id: int32 }`, true],
            [`(int32 | { id: int32, b: ${shared} })`, null],
        ]),
    },
    bad: {
        text: "is<Held>",
        answers: new Map([
            [shared, true],
            [`(${shared} | null)`, null],
            [`(${shared} | string)`, null],
        ]),
    },
};

export function answer(question, type) {
    const { answers } = questions[question],
        optional = /^\((.*) \| null\)$/.exec(type);
    if (type.startsWith("Box<")) {
        return false;
    }
    if (answers.has(type)) {
        return answers.get(type);
    }
    return optional !== null && answer(question, optional[1]) !== false ? null : false;
}

// What `probe` finds in an owned value: whether it has an `id`, and the arm of the `switch`, in closed code.
const none = "note(14);",
    scalar = "note(16);",
    bad = "note(13);",
    id = "note(17);";
const choose = (test, yes, no) => `if (${test}) { ${yes} } else { ${no} }`;
export const probes = {
    int32: { id: null, arm: scalar },
    string: { id: null, arm: scalar },
    Loud: { id: "yes()", arm: id },
    Bad: { id: "yes()", arm: bad },
    "{ a: Bad, id: int32 }": { id: "yes()", arm: id },
    "(Bad | null)": { id: "v !== null", arm: choose("v === null", none, bad) },
    "(Loud | Bad)": { id: "yes()", arm: choose("is<Bad>(v)", bad, id) },
    "(int32 | { id: int32, b: Bad })": { id: "!is<int32>(v)", arm: choose("is<int32>(v)", scalar, id) },
};
export const unprobed = { id: null, arm: none };
