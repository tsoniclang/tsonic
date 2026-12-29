import { counterLog, items, owner } from "../../../support/owners.mjs";
// The classes and functions that every program of this folder has, and the types that a program chooses from, each with a
// value of it. Every object counts itself in `Log` when it is made and when it is released. A `Bad` also fails then.
export const sequences = {
    boundary: true,
    start: `import { started } from "./boundary";
function* start(): Sequence<int32> { try { yield 1; } finally { throw new Error("x"); } }`,
    close: "const t = started(start());",
    await: name => ` const ${name}Result = await move(${name}); note(log, ${name}Result);`,
};

export const prelude = fixture => `
import { later as none } from "./turn";
${counterLog("int32", ["n", "live", "made"])}
${items}
${fixture.handles?.source ?? owner + `
class MakerView<T> {
    readonly value: borrow<Maker<T>, value>;
    constructor(value: Maker<T>) { this.value = value; }
}
type Held = Logs;
function holdValue(log: Logs): Held { return log.clone(); }`}
function note(log: Logs, k: int32): void { recordCount(log.value.n, (countOf(log.value.n) * 31 + k) % 1000003); }
function flip(log: Logs): boolean { note(log, 1); return countOf(log.value.n) % 2 === 0; }
function guard(log: Logs): boolean { return countOf(log.value.live) === -77777; }
function born(log: Logs): int32 {
    recordCount(log.value.live, countOf(log.value.live) + 1); recordCount(log.value.made, countOf(log.value.made) + 1); return countOf(log.value.made);
}
function dies(log: Logs, id: int32): void { recordCount(log.value.live, countOf(log.value.live) - 1); note(log, id); }
async function fails(bad: owned<boolean>): Task<void> { await none(); if (bad) throw new Error("f"); }
${fixture.start}
class Loud {
    log: Logs; id: int32;
    constructor(log: Logs) { this.id = born(log); this.log = log.clone(); }
    @drop end(this: mut<Loud>): void { dies(this.log, this.id); }
}
class Bad {
    log: Logs; id: int32;
    constructor(log: Logs) { this.id = born(log); this.log = log.clone(); }
    @drop end(this: mut<Bad>): void { dies(this.log, this.id); if (this.id % 3 !== 0) { ${fixture.close} } }
}
class Nest { a: Bad; b: Loud; c: Bad; constructor(log: Logs) { this.a = new Bad(log); this.b = new Loud(log); this.c = new Bad(log); } }
interface Thing { size(): int32; }
class Item implements Thing { b: Bad; constructor(log: Logs) { this.b = new Bad(log); } size(): int32 { return 1; } }
class Circle {
    b: Bad; next: Circle[];
    constructor(log: Logs, deep: int32) { this.b = new Bad(log); this.next = []; if (deep > 0) this.next.push(new Circle(log, deep - 1)); }
}
class Box<T extends Clone> implements Clone { v: T; constructor(v: owned<T>) { this.v = move(v); } }
class Maker<T> { f: (input: Logs) => T; constructor(f: owned<(input: Logs) => T>) { this.f = move(f); } }
function produce<T>(maker: MakerView<T>, input: Logs): origins<T, input> { return maker.value.f(input); }
@reference class Cell<T extends Clone> { v: T; constructor(v: owned<T>) { this.v = move(v); } }
function idOf(b: Bad): int32 { return b.id; }
function thing(b: owned<Item>): Thing { return move(b); }
${fixture.boundary ? "function* hold(b: owned<Bad>): Sequence<int32> { yield b.id; }"
    : "async function hold(b: owned<Bad>): Task<int32> { try { await none(); return b.id; } finally { } }"}
function closure(b: owned<Bad>): () => int32 { const c = move(b); return move((): int32 => idOf(c)); }
function maybe(log: Logs): Bad | null { if (flip(log)) return new Bad(log); return null; }
function either(log: Logs): Loud | Bad { if (flip(log)) return new Bad(log); return new Loud(log); }
function maybeShared(log: Logs): Held | null { if (flip(log)) return holdValue(log); return null; }
function eitherShared(log: Logs): Held | string { if (flip(log)) return holdValue(log); return "s"; }
function mixedShared(log: Logs): int32 | { id: int32, b: Held } {
    if (flip(log)) return { id: 4, b: holdValue(log) }; return 6;
}
function mixed(log: Logs): int32 | { id: int32, b: Bad } { if (flip(log)) return { id: 4, b: new Bad(log) }; return 6; }
`;

// Types whose values can be copied. Copies share the object that is counted.
const shared = "Held", make = "holdValue(log)";
export const copied = fixture => ({
    int32: "5",
    string: '"ab"',
    [shared]: make,
    ...(fixture.handles?.copied ?? {
        "Box<Held>": "new Box<Held>(holdValue(log))",
        "{ a: Held }": "({ a: holdValue(log) })",
        "{ a: Held, b: Held }": "({ a: holdValue(log), b: holdValue(log) })",
        "{ more: Held }": "({ more: holdValue(log) })",
    }),
    [`{ a: ${shared}, id: int32 }`]: `({ a: ${make}, id: 7 })`,
    [`(${shared} | null)`]: "maybeShared(log)",
    [`(int32 | { id: int32, b: ${shared} })`]: "mixedShared(log)",
    [`(${shared} | string)`]: "eitherShared(log)",
});

// Types whose values have one owner.
export const owned = fixture => ({
    int32: "5",
    string: '"ab"',
    Loud: "new Loud(log)",
    Bad: "new Bad(log)",
    Nest: "new Nest(log)",
    "(Bad | null)": "maybe(log)",
    "(Loud | Bad)": "either(log)",
    "{ a: Bad, id: int32 }": "({ a: new Bad(log), id: 7 })",
    Circle: "new Circle(log, 2)",
    "Owner<Bad>": "new Owner<Bad>(new Bad(log))",
    Thing: "thing(new Item(log))",
    ...fixture.boundary ? { "Sequence<int32>": "started(hold(new Bad(log)))" } : { "Task<int32>": "hold(new Bad(log))" },
    "(() => int32)": "closure(new Bad(log))",
    "(int32 | { id: int32, b: Bad })": "mixed(log)",
    "Bad[]": "[new Bad(log), new Bad(log), new Bad(log)]",
});

// The questions of a generic body, and the types for which the answer is yes, or for which the value decides (null).
export const questions = {
    id: { text: "has<{ id: int32 }>", answers: new Map([[`{ a: ${shared}, id: int32 }`, true], [`(int32 | { id: int32, b: ${shared} })`, null]]) },
    bad: { text: "is<Held>", answers: new Map([[shared, true], [`(${shared} | null)`, null], [`(${shared} | string)`, null]]) },
};

export function answer(question, type) {
    const { answers } = questions[question], optional = /^\((.*) \| null\)$/.exec(type);
    if (type.startsWith("Box<")) return false;
    if (answers.has(type)) return answers.get(type);
    return optional !== null && answer(question, optional[1]) !== false ? null : false;
}

// What `probe` finds in an owned value: whether it has an `id`, and the arm of the `switch`, in closed code.
const none = "note(log, 14);", scalar = "note(log, 16);", bad = "note(log, 13);", id = "note(log, 17);";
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
