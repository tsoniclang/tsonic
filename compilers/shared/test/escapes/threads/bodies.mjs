import { items, owner } from "../../support/owners.mjs";

// Programs in which a method of an object that goes to another thread does something. `tied()` has to stay on the thread of the program.
// The right program has `free()` in the same place.

// The callback may be unknown to the caller or known in the same body.
const rewrite = "function rewrite(t: string, f: (s: string) => string): string { return f(t); }";
const lines = [
    'import { drop } from "lang:classes";',
    'import { Send } from "lang:capabilities";',
    'import { Sequence } from "lang:sequences";',
    'import { replace } from "lang:storage";',
    items,
    owner,
    rewrite,
    'import { apply, free, keep, tied } from "native";',
    "class K { n: int32; constructor() { this.n = 1; } look(): void {} @drop close(this: mut<K>): void { act(); } }",
    "interface Shown { go(): void; }",
    "class Real implements Shown { constructor() {} go(): void { act(); } }",
];
// Each way to run `act()`: the inputs of the function, its statements, and declarations.
const bodies = [
    ["call", "", "act();"],
    ["function", "", "one();", "function one(): void { two(); }", "function two(): void { act(); }"],
    [
        "functions in a cycle",
        "",
        "even(3);",
        "function even(n: int32): void { if (n > 0) odd(n - 1); }",
        "function odd(n: int32): void { if (n > 0) even(n - 1); act(); }",
    ],
    ["static method", "", "Help.go();", "class Help { static go(): void { act(); } }"],
    ["constructor", "", "const h = new Help();", "class Help { n: int32; constructor() { this.n = 1; act(); } }"],
    ["branch", "c: boolean", "if (c) act();"],
    ["finally", "", "try { look(); } finally { act(); }", "function look(): void {}"],
    ["catch", "", "try { fails(); } catch { act(); }", 'function fails(): void { throw new Error("a"); }'],
    ["arrow that is called", "", "const f = () => { act(); }; f();"],
    ["function as a value", "", "const f = act; f();"],
    ["arrow for the library", "", "apply(() => { act(); });"],
    ["arrow in a variable for the library", "", "const f = () => { act(); }; apply(f);"],
    ["function for the library", "", "apply(act);"],
    ["library in a variable", "", "const f = apply; f(() => { act(); });"],
    ["library in a variable that is lent", "", "const f = apply; const g = () => { f(() => { act(); }); }; g();"],
    ["arrow that the library keeps", "", "keep(move(() => { act(); }));"],
    ["arrow for the library that owns a value", "", "const k = new K(); keep(move(() => { k.look(); }));"],
    ["replaced text with an arrow", "t: string", "rewrite(t, m => { act(); return m; });"],
    ["generic function", "", "each<int32>(1);", "function each<T>(t: T): void { act(); }"],
    ["generic function with a hook", "", "const k = new K(); each<K>([]);", "function each<T>(t: T[]): void {}"],
    ["bound", "r: Real", "begin(r);", "function begin<T extends Shown>(t: T): void { t.go(); }"],
    ["sequence", "", "for (const x of steps()) {}", "function* steps(): Sequence<int32> { yield 1; act(); }"],
    [
        "sequence that is not read",
        "",
        "steps();",
        "function* steps(): Sequence<int32> { try { yield 1; } finally { act(); } }",
    ],
    ["end of a local", "", "const k = new K(); k.look();"],
    ["temporary", "", "new K().look();"],
    ["result that nobody wants", "", "make();", "function make(): K { return new K(); }"],
    ["end of an input", "k: owned<K>", ""],
    ["overwritten local", "k: mut<K>", "k = new K();"],
    ["field", "h: mut<Has>", "h.k = new K();", "class Has { k: K; constructor() { this.k = new K(); } }"],
    ["element", "l: mut<K[]>", "l[0] = new K();"],
    ["value of a container", "m: mut<Items<K>>", "m.set(1, new K());"],
    ["cleared list", "l: mut<K[]>", "l.clear();"],
    ["cleared container", "m: mut<Items<K>>", "m.clear();"],
    ["cleared list of owners", "l: mut<Owner<K>[]>", "l.clear();"],
    ["cleared list of lists", "l: mut<K[][]>", "l.clear();"],
    ["last element", "l: mut<K[]>", "l.pop();"],
    ["removed element", "l: mut<K[]>", "l.remove(0);"],
    ["removed entry", "m: mut<Items<K>>", "m.remove(1);"],
    ["replaced entry", "m: mut<Items<K>>", "replace(m.values[1], new K());"],
    ["loop that takes", "l: owned<K[]>", "for (const k of move(l)) { return; }"],
    ["end of a list", "l: owned<K[]>", ""],
    ["end of a record", "r: owned<{ a: K, b: int32 }>", ""],
    ["end of a union", "r: owned<K | string>", ""],
    ["end of an owner", "s: owned<Owner<K>>", ""],
    ["end of a nested owner", "s: owned<Owner<K[]>>", ""],
    ["optional owner that is taken", "w: mut<Owner<K> | null>", "replace(w, null);"],
    ["end of a captured value", "", "const k = new K(); const f = move(() => { k.look(); });"],
    ["pattern", "r: owned<{ a: K, b: int32 }>", "const { b } = r;"],
    ["error on the way", "", 'const k = new K(); throw new Error("a");'],
];
// A caller's value is judged where it is made. Calling or releasing it
// introduces no thread edge. The two choices naming tied do have that edge.
const unknown = [
    ["function of the caller", "f: () => void", "f();", "", "free();"],
    ["function of the caller for the library", "f: () => void", "apply(f);", "", "apply(free);"],
    [
        "function of the caller for the library in a variable",
        "f: () => void",
        "const g = apply; g(f);",
        "",
        "const g = apply; g(free);",
    ],
    [
        "function of the caller for a replaced text",
        "f: (s: string) => string",
        'rewrite("a", f);',
        "",
        'rewrite("a", m => { free(); return m; });',
    ],
    ["function of the caller that the library keeps", "f: owned<() => void>", "keep(move(f));", "", "keep(free);"],
    [
        "one of two functions",
        "c: boolean",
        "const f: () => void = c ? free : tied; f();",
        "c: boolean",
        "const f: () => void = free; f();",
        true,
    ],
    [
        "function that changes",
        "",
        "let f: () => void = free; f = tied; f();",
        "",
        "let f: () => void = free; f();",
        true,
    ],
    ["function in a record", "r: { f: () => void }", "r.f();", "r: { f: () => void }", "free();"],
    ["function in a list", "r: (() => void)[]", "r[0]();", "r: (() => void)[]", "free();"],
    ["interface value", "s: Shown", "s.go();", "s: Real", "free();"],
    ["end of a function", "f: owned<() => void>", "", "f: () => void", ""],
    ["end of an interface value", "s: owned<Shown>", "", "s: Shown", ""],
    ["cleared list of functions", "l: mut<(() => void)[]>", "l.clear();", "l: mut<string[]>", "l.clear();"],
    ["cleared list of interface values", "l: mut<Shown[]>", "l.clear();", "l: mut<string[]>", "l.clear();"],
    ["overwritten function", "f: mut<() => void>", "f = free;", "f: mut<string>", 'f = "a";'],
    ["overwritten interface value", "f: mut<Shown>", "f = new Real();", "f: mut<string>", 'f = "a";'],
    ["set of functions", "m: mut<Items<() => void>>", "m.set(1, free);", "m: mut<Items<string>>", 'm.set(1, "a");'],
];

const send = "function send<T extends Send>(t: T): void {}";
const run = "export function run(a: A): void { send(a); }";
const generic = "class A<T> { t: T; constructor(t: owned<T>) { this.t = move(t); }";
const head = "class A { n: int32; constructor() { this.n = 1; }";
// Where the statements are. `i` are the inputs.
const places = [
    ["method", (i, s) => [`${head} go(${i}): void { ${s} } }`, run]],
    [
        "function of a method",
        (i, s, names) => [`function work(${i}): void { ${s} }`, `${head} go(${i}): void { work(${names}); } }`, run],
    ],
    [
        "method of a part",
        (i, s) => [
            `class Part { constructor() {} go(${i}): void { ${s} } }`,
            "class A { all: Items<Part[]>; constructor() { this.all = new Items<Part[]>(); } }",
            run,
        ],
    ],
    [
        "method of a generic class",
        (i, s) => [`${generic} go(${i}): void { ${s} } }`, "export function run(a: A<string>): void { send(a); }"],
    ],
    [
        "definition of a generic class",
        (i, s) => [
            `${generic} go(${i}): void { ${s} } }`,
            "function pass<T extends Send>(a: A<T>): void { send(a); }",
            "export function run(a: A<string>): void { pass(a); }",
        ],
    ],
    ["generic method", (i, s) => [`${head} go<U>(${i}): void { ${s} } }`, run]],
    [
        "bound of a class",
        (i, s) => [
            `${head} go(${i}): void { ${s} } }`,
            "class Channel<T extends Send> { all: T[]; constructor() { this.all = []; } }",
            "export function run(c: Channel<A>): void {}",
        ],
    ],
];

const names = inputs =>
    inputs === ""
        ? ""
        : `${inputs.includes("owned<") ? "move(" : ""}${inputs.slice(0, inputs.indexOf(":"))}${inputs.includes("owned<") ? ")" : ""}`;
const text = (act, needs, parts) =>
    [...lines, `function act(): void { ${act}(); }`, ...needs, send, ...parts].join("\n");

export function* programs() {
    for (const [place, make] of places) {
        for (const [id, inputs, statements, ...needs] of bodies) {
            const parts = make(inputs, statements, names(inputs));
            yield {
                name: `${id} / ${place}`,
                code: "SEND01",
                wrong: text("tied", needs, parts),
                right: text("free", needs, parts),
            };
        }
        for (const [id, inputs, statements, others, known, tied] of unknown) {
            const first = text("free", [], make(inputs, statements, names(inputs)));
            const right = text("free", [], make(others, known, names(others)));
            yield {
                name: `${id} / ${place}`,
                right,
                ...(tied ? { code: "SEND01", wrong: first } : { control: first }),
            };
        }
    }
}
