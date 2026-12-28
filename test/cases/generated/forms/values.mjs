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
class Log {
    n: Atomic<int32>; live: Atomic<int32>; made: Atomic<int32>;
    constructor() { this.n = new Atomic<int32>(0); this.live = new Atomic<int32>(0); this.made = new Atomic<int32>(0); }
}
function note(log: Shared<Log>, k: int32): void { log.value.n.store((log.value.n.load() * 31 + k) % 1000003); }
function flip(log: Shared<Log>): boolean { note(log, 1); return log.value.n.load() % 2 === 0; }
function guard(log: Shared<Log>): boolean { return log.value.live.load() === -77777; }
function born(log: Shared<Log>): int32 {
    log.value.live.store(log.value.live.load() + 1); log.value.made.store(log.value.made.load() + 1); return log.value.made.load();
}
function dies(log: Shared<Log>, id: int32): void { log.value.live.store(log.value.live.load() - 1); note(log, id); }
async function fails(bad: owned<boolean>): Task<void> { await none(); if (bad) throw new Error("f"); }
${fixture.start}
class Loud {
    log: Shared<Log>; id: int32;
    constructor(log: Shared<Log>) { this.id = born(log); this.log = copy(log); }
    @drop end(this: mut<Loud>): void { dies(this.log, this.id); }
}
class Bad {
    log: Shared<Log>; id: int32;
    constructor(log: Shared<Log>) { this.id = born(log); this.log = copy(log); }
    @drop end(this: mut<Bad>): void { dies(this.log, this.id); if (this.id % 3 !== 0) { ${fixture.close} } }
}
class Nest { a: Bad; b: Loud; c: Bad; constructor(log: Shared<Log>) { this.a = new Bad(log); this.b = new Loud(log); this.c = new Bad(log); } }
interface Thing { size(): int32; }
class Item implements Thing { b: Bad; constructor(log: Shared<Log>) { this.b = new Bad(log); } size(): int32 { return 1; } }
class Circle {
    b: Bad; next: Circle[];
    constructor(log: Shared<Log>, deep: int32) { this.b = new Bad(log); this.next = []; if (deep > 0) this.next.push(new Circle(log, deep - 1)); }
}
class Box<T extends Copyable> implements Copyable { v: T; constructor(v: owned<T>) { this.v = move(v); } }
class Maker<T> { f: () => T; constructor(f: owned<() => T>) { this.f = move(f); } }
@reference class Cell<T extends Copyable> { v: T; constructor(v: owned<T>) { this.v = move(v); } }
function idOf(b: Bad): int32 { return b.id; }
function thing(b: owned<Item>): Thing { return move(b); }
${fixture.boundary ? "function* hold(b: owned<Bad>): Sequence<int32> { yield b.id; }"
    : "async function hold(b: owned<Bad>): Task<int32> { try { await none(); return b.id; } finally { } }"}
function closure(b: owned<Bad>): () => int32 { const c = move(b); return move((): int32 => idOf(c)); }
function maybe(log: Shared<Log>): Bad | null { if (flip(log)) return new Bad(log); return null; }
function either(log: Shared<Log>): Loud | Bad { if (flip(log)) return new Bad(log); return new Loud(log); }
function maybeShared(log: Shared<Log>): Shared<Bad> | null { if (flip(log)) return new Shared<Bad>(new Bad(log)); return null; }
function eitherShared(log: Shared<Log>): Shared<Bad> | string { if (flip(log)) return new Shared<Bad>(new Bad(log)); return "s"; }
function mixedShared(log: Shared<Log>): int32 | { id: int32, b: Shared<Bad> } {
    if (flip(log)) return { id: 4, b: new Shared<Bad>(new Bad(log)) }; return 6;
}
function mixed(log: Shared<Log>): int32 | { id: int32, b: Bad } { if (flip(log)) return { id: 4, b: new Bad(log) }; return 6; }
`;

// Types whose values can be copied. Copies share the object that is counted.
const shared = "Shared<Bad>", make = "new Shared<Bad>(new Bad(log))";
export const copied = {
    int32: "5",
    string: '"ab"',
    [shared]: make,
    "Shared<Loud>": "new Shared<Loud>(new Loud(log))",
    "Shared<Nest>": "new Shared<Nest>(new Nest(log))",
    "Shared<Circle>": "new Shared<Circle>(new Circle(log, 2))",
    [`{ a: ${shared}, id: int32 }`]: `({ a: ${make}, id: 7 })`,
    [`(${shared} | null)`]: "maybeShared(log)",
    [`(int32 | { id: int32, b: ${shared} })`]: "mixedShared(log)",
    [`(${shared} | string)`]: "eitherShared(log)",
    "Shared<Bad[]>": "new Shared<Bad[]>([new Bad(log), new Bad(log), new Bad(log)])",
};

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
    "Shared<Bad>": make,
    Thing: "thing(new Item(log))",
    ...fixture.boundary ? { "Sequence<int32>": "started(hold(new Bad(log)))" } : { "Task<int32>": "hold(new Bad(log))" },
    "(() => int32)": "closure(new Bad(log))",
    "(int32 | { id: int32, b: Bad })": "mixed(log)",
    "Bad[]": "[new Bad(log), new Bad(log), new Bad(log)]",
});

// The questions of a generic body, and the types for which the answer is yes, or for which the value decides (null).
export const questions = {
    id: { text: "has<{ id: int32 }>", answers: new Map([[`{ a: ${shared}, id: int32 }`, true], [`(int32 | { id: int32, b: ${shared} })`, null]]) },
    bad: { text: "is<Shared<Bad>>", answers: new Map([[shared, true], [`(${shared} | null)`, null], [`(${shared} | string)`, null]]) },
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
