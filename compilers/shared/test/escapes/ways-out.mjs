import { items, owner } from "../support/owners.mjs";

// Programs that put a value into a container and let the container out of its function, by every way that leads out. If the value has
// a loan of a local, the program is wrong. With a loan of a constant, or without one, the same program is right.

// The type `X` of the value, a value with a loan of the local `n` or `all`, and one that can be there after the function. `named` says
// that a result with an `X` names the parameter that the loan comes from.
const held = [
    {
        id: "class",
        named: true,
        lines: ["class X { n: borrow<int32>; constructor(n: int32) { this.n = n; } }"],
        lent: "new X(n)",
        free: "new X(one)",
    },
    { id: "function", named: false, lines: ["type X = () => int32;"], lent: "() => n", free: "() => 1" },
    {
        id: "interface",
        named: false,
        lines: [
            "interface X { run(): int32; }",
            "class By implements X { n: borrow<int32>; constructor(n: int32) { this.n = n; } run(): int32 { return this.n; } }",
        ],
        lent: "new By(n)",
        free: "new By(one)",
    },
    {
        id: "slice",
        named: true,
        lines: ["class X { part: borrow<Slice<int32>>; constructor(part: Slice<int32>) { this.part = part; } }"],
        lent: "new X(all)",
        free: "new X(ones)",
    },
];

const tree = "class Tree<T> { t: T; kids: Tree<T>[]; constructor(t: owned<T>) { this.t = move(t); this.kids = []; } }";
const plain = (id, type, value, ...lines) => ({ id, type, before: () => "", value, lines });
// The type of each container of `T`, how it gets a value, and what it needs.
const containers = [
    plain(
        "value",
        t => t,
        x => x,
    ),
    plain(
        "list",
        t => `${t}[]`,
        x => `[${x}]`,
    ),
    plain(
        "fixed-array",
        t => `${t}[1]`,
        x => `[${x}]`,
    ),
    plain(
        "record",
        t => `{ a: ${t}, b: int32 }`,
        x => `{ a: ${x}, b: 1 }`,
    ),
    plain(
        "union",
        t => `${t} | boolean`,
        x => x,
    ),
    plain(
        "optional",
        t => `${t} | null`,
        x => x,
    ),
    plain(
        "generic-class",
        t => `Box<${t}>`,
        (x, t) => `new Box<${t}>(${x})`,
        "class Box<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } }",
    ),
    plain(
        "class-that-contains-itself",
        t => `Tree<${t}>`,
        (x, t) => `new Tree<${t}>(${x})`,
        tree,
    ),
    {
        id: "inner-object-of-the-same-class",
        type: t => `Tree<${t}>`,
        value: (x, t) => `move(tree${t})`,
        lines: [tree],
        before: (x, t, other) => `let tree${t} = new Tree<${t}>(${other}); tree${t}.kids.push(new Tree<${t}>(${x}));`,
    },
    plain(
        "interface-value",
        () => "Shown",
        (x, t) => `new Hidden<${t}>(${x})`,
        "interface Shown { go(): int32; }",
        "class Hidden<T> implements Shown { t: T; constructor(t: owned<T>) { this.t = move(t); } go(): int32 { return 1; } }",
    ),
    {
        id: "items",
        type: t => `Items<${t}>`,
        before: (x, t) => `let items${t} = new Items<${t}>(); items${t}.values.push(${x});`,
        value: (x, t) => `move(items${t})`,
        lines: [],
    },
    {
        id: "list-that-is-filled",
        type: t => `${t}[]`,
        before: (x, t) => `let list${t}: ${t}[] = []; list${t}.push(${x});`,
        value: (x, t) => `move(list${t})`,
        lines: [],
    },
    {
        id: "function",
        type: () => "() => int32",
        before: (x, t) => `const inner${t}: ${t} = ${x};`,
        value: (x, t) => `move(() => see(inner${t}))`,
        lines: ["function see<T>(t: T): int32 { return 1; }"],
    },
];

const out = "class Out<T> { t: T | null; constructor() { this.t = null; } }";
// Each way: its name, the program for the value of the container, and what it needs. The container has the type `C`. `first` are the
// statements before, and `from` writes the type of something that names the origin of its loans.
const ways = [
    ["result", (v, first, from) => `export function run(given: int32): ${from("C")} { ${first} return ${v}; }`],
    [
        "variable",
        (v, first, from) =>
            `export function run(given: int32): ${from("C")} { ${first} const v: C = ${v}; return move(v); }`,
    ],
    [
        "result-of-a-block",
        (v, first, from) =>
            `export function run(given: int32): ${from("C")} { try { ${first} return ${v}; } finally { look(1); } }`,
        "function look(n: int32): void {}",
    ],
    [
        "through-a-function",
        (v, first, from) => `export function run(given: int32): ${from("C")} { ${first} return through<C>(${v}); }`,
        "function through<T>(t: owned<T>): T { return move(t); }",
    ],
    [
        "pattern-of-positions",
        (v, first, from) =>
            `export function run(given: int32): ${from("C")} { ${first} const row: Row = [${v}]; const [a] = move(row); return move(a); }`,
        "type Row = Array1<C>; type Array1<T> = T[1];",
    ],
    [
        "pattern-of-names",
        (v, first, from) =>
            `export function run(given: int32): ${from("C")} { ${first} const row: { a: C, b: int32 } = { a: ${v}, b: 1 }; const { a } = move(row); return move(a); }`,
    ],
    ["field", (v, first) => `export function run(o: mut<Out<C>>): void { ${first} o.t = ${v}; }`, out],
    [
        "field-of-a-new-object",
        (v, first, from) =>
            `export function run(given: int32): ${from("Out<C>")} { ${first} let o = new Out<C>(); o.t = ${v}; return move(o); }`,
        out,
    ],
    ["element", (v, first) => `export function run(o: mut<Out<C>[]>): void { ${first} o[0].t = ${v}; }`, out],
    ["added", (v, first) => `export function run(o: mut<C[]>): void { ${first} o.push(${v}); }`],
    ["set", (v, first) => `export function run(o: mut<Items<C>>): void { ${first} o.set(1, ${v}); }`],
    ["assignment", (v, first) => `export function run(o: mut<C>): void { ${first} o = ${v}; }`],
    [
        "constructor",
        (v, first, from) =>
            `export class Run { t: ${from("C")}; constructor(given: int32) { ${first} this.t = ${v}; } }`,
    ],
    [
        "constructor-that-fills",
        (v, first, from) =>
            `export class Run { all: ${from("C[]")}; constructor(given: int32) { this.all = []; ${first} this.all.push(${v}); } }`,
    ],
    [
        "capture",
        (v, first) => `export function run(): () => int32 { ${first} const v: C = ${v}; return move(() => look(v)); }`,
        "function look(c: C): int32 { return 1; }",
    ],
    ["function-value", (v, first) => `export function run(to: (c: owned<C>) => void): void { ${first} to(${v}); }`],
    [
        "function-of-an-interface",
        (v, first) => `export function run(to: mut<Sink>): void { ${first} to.push(${v}); }`,
        "interface Sink { push(this: mut<this>, c: owned<C>): void; }",
    ],
    [
        "function-that-keeps-it",
        (v, first) => `export function run(to: mut<Owner<C>[]>): void { ${first} keep<C>(to, ${v}); }`,
        "function keep<T>(to: mut<Owner<T>[]>, t: owned<T>): void { to.push(new Owner<T>(move(t))); }",
    ],
    ["yield", (v, first) => `export function* run(): Sequence<C> { ${first} yield ${v}; }`],
    ["result-of-a-task", (v, first) => `export async function run(): Task<C> { ${first} return ${v}; }`],
    [
        "owner",
        (v, first, from) =>
            `export function run(given: int32): ${from("Owner<C>")} { ${first} return new Owner<C>(${v}); }`,
    ],
    [
        "optional-owner",
        (v, first, from) =>
            `export function run(given: int32): ${from("Owner<C> | null")} { ${first} return new Owner<C>(${v}); }`,
    ],
    [
        "owner-of-a-list",
        (v, first, from) =>
            `export function run(given: int32): ${from("Owner<C[]>")} { ${first} return new Owner<C[]>([${v}]); }`,
    ],
    [
        "object-with-identity",
        (v, first) => `export function run(): Own<C> { ${first} return new Own<C>(${v}); }`,
        "@reference class Own<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } }",
    ],
    [
        "input-of-a-task",
        (v, first) => `export function run(): Task<void> { ${first} return later(${v}); }`,
        "async function wait(): Task<void> {}",
        "async function later(t: owned<C>): Task<void> { await wait(); const c = move(t); }",
    ],
    [
        "input-of-a-sequence",
        (v, first) => `export function run(): Sequence<int32> { ${first} return each(${v}); }`,
        "function* each(t: owned<C>): Sequence<int32> { yield 1; }",
    ],
    [
        "block",
        (v, first) => `export function run(): void { let o: Out<C> = new Out<C>(); { ${first} o.t = ${v}; } look(o); }`,
        out,
        "function look(o: Out<C>): void {}",
    ],
];

function program(value, make, container, [way, write, ...needs]) {
    const first = `const n: int32 = 1; const all: int32[] = [1]; ${container.before(make, "X", value.free)}`;
    const from = type => (value.named ? `origins<${type}, given>` : type);
    return [
        'import { reference } from "lang:classes";',
        'import { Slice } from "lang:collections";',
        'import { Sequence } from "lang:sequences";',
        ...(container.id.includes("items") || way === "set" ? [items] : []),
        ...(way.includes("owner") || way === "function-that-keeps-it" ? [owner] : []),
        "const one: int32 = 1;",
        "const ones: int32[1] = [1];",
        ...value.lines,
        ...container.lines,
        `type C = ${container.type("X")};`,
        ...needs,
        write(container.value(make, "X"), first, from),
    ].join("\n");
}

// A container in a container.
const inside = (outer, inner) => ({
    id: `${outer.id} of ${inner.id}`,
    lines: [...new Set([...inner.lines, ...outer.lines]), `type Of = ${inner.type("X")};`],
    type: () => outer.type("Of"),
    before: (x, t, other) => `${inner.before(x, t, other)} ${outer.before(inner.value(x, t), "Of", null)}`,
    value: (x, t) => outer.value(inner.value(x, t), "Of"),
});
// The object around the inner one needs a second value, which a container that is filled by statements does not have.
const outers = containers.filter(row => row.id !== "value" && row.id !== "inner-object-of-the-same-class");
const pairs = outers.flatMap(outer => containers.filter(row => row.id !== "value").map(inner => inside(outer, inner)));

function row(value, container, way) {
    // What waits has no loan of its caller, whatever it is of. Behind an interface or a function the type does not say it.
    const waits = value.named && way[0].startsWith("input-of-a-") && !/interface-value|function/.test(container.id);
    return {
        name: [value.id, container.id, way[0]].join(" / "),
        wrong: program(value, value.lent, container, way),
        right: waits ? null : program(value, value.free, container, way),
        code: way[0] === "block" ? "LOAN02" : "ORIGIN02",
    };
}

// Every value in every container by every way. Of the pairs of containers, each has some of the values and ways.
export function* programs() {
    for (const value of held) {
        for (const container of containers) {
            for (const way of ways) {
                yield row(value, container, way);
            }
        }
    }
    for (const [first, container] of pairs.entries()) {
        for (const [second, way] of ways.entries()) {
            if ((first + second) % 4 === 0) {
                yield row(held[(first + (second >> 2)) % held.length], container, way);
            }
        }
    }
}
