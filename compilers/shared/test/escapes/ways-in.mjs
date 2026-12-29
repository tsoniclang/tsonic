import { guard, items } from "../support/owners.mjs";

// Programs that put a value into an object, by every way that leads into it. If the value has a loan of a local, the program is wrong,
// because the object is there after the local. With a value that has no loan the same program is right.

// The type of the value, a value with a loan of `n`, and one without a loan.
const held = [
    { id: "function", lines: ["type X = () => int32;"], lent: "() => n.value", free: "() => 1" },
    {
        id: "interface",
        lines: [
            "interface X { run(): int32; }",
            "class One implements X { run(): int32 { return 1; } }",
            "class By implements X { n: borrow<NumberBox>; constructor(n: NumberBox) { this.n = n; } run(): int32 { return this.n.value; } }",
        ],
        lent: "new By(n)",
        free: "new One()",
    },
    { id: "record", lines: ["type X = { f: () => int32 };"], lent: "{ f: () => n.value }", free: "{ f: () => 1 }" },
    { id: "union", lines: ["type X = (() => int32) | string;"], lent: "() => n.value", free: '"a"' },
];

// What stores the value in a place with an `In`.
const stores = [
    ["field", (place, value) => `${place}.f = ${value};`],
    ["list", (place, value) => `${place}.l.push(${value});`],
    ["element", (place, value) => `${place}.l[0] = ${value};`],
    ["container", (place, value) => `${place}.m.set(1, ${value});`],
];

const lender =
    "class Lender { h: mut<H>; constructor(h: mut<H>) { this.h = h; } at(this: mut<Lender>): mut<In> { return this.h.i; } }";
const at = "function at(h: mut<H>): mut<In> { return h.i; }";
// Each way: its name, what it does with the object `o`, and what it needs. `store` writes the statement for a place.
const ways = [
    ["field", (o, store) => store(`${o}.i`)],
    ["loan", (o, store) => `{ let e: mut<In> = ${o}.i; ${store("e")} }`],
    ["two-loans", (o, store) => `{ let d: mut<H> = ${o}; let e: mut<In> = d.i; ${store("e")} }`],
    [
        "three-loans",
        (o, store) => `{ let c: mut<H> = ${o}; let d: mut<H> = c; let e: mut<In> = at(d); ${store("e")} }`,
        at,
    ],
    ["function", (o, store) => store(`at(${o})`), at],
    ["two-functions", (o, store) => store(`at(same(${o}))`), at, "function same(h: mut<H>): mut<H> { return h; }"],
    ["method", (o, store) => store(`${o}.at()`)],
    ["closure", (o, store) => `{ const go = (h: mut<H>): mut<In> => h.i; ${store(`go(${o})`)} }`],
    ["generic", (o, store) => store(`through<H>(${o}).i`), "function through<T>(t: mut<T>): mut<T> { return t; }"],
    ["bound", (o, store) => store(`by(${o})`), "function by<T extends Lend>(t: mut<T>): mut<In> { return t.at(); }"],
    ["view", (o, store) => `{ let v = new Lender(${o}); ${store("v.h.i")} }`, lender],
    ["method-of-a-view", (o, store) => `{ let v = new Lender(${o}); ${store("v.at()")} }`, lender],
    [
        "function-that-makes-a-view",
        (o, store) => `{ let v = view(${o}); ${store("v.h.i")} }`,
        lender,
        "function view(h: mut<H>): Lender { return new Lender(h); }",
    ],
    [
        "view-of-a-view",
        (o, store) => `{ let v = new Lender(${o}); let w = new Outer(v); ${store("deep(w)")} }`,
        lender,
        "class Outer { v: mut<Lender>; constructor(v: mut<Lender>) { this.v = v; } }",
        "function deep(w: mut<Outer>): mut<In> { return w.v.h.i; }",
    ],
    [
        "interface-value",
        (o, store) => `{ let v: Lend = new Shown(${o}); ${store("v.at()")} }`,
        "class Shown implements Lend { h: mut<H>; constructor(h: mut<H>) { this.h = h; } at(this: mut<Shown>): mut<In> { return this.h.i; } }",
    ],
    ["not-null", (o, store) => `if (${o}.o !== null) { ${store(`${o}.o`)} }`],
    ["is", (o, store) => `if (is<In>(${o}.u)) { ${store(`${o}.u`)} }`],
    ["is-not", (o, store) => `if (!is<Other>(${o}.u)) { ${store(`${o}.u`)} }`],
    ["has", (o, store) => `if (has<{ f: X }>(${o}.u)) { ${store(`${o}.u`)} }`],
    ["switch", (o, store) => `switch (${o}.u) { case is<In>: ${store(`${o}.u`)} case is<Other>: ${o}.n = 2; }`],
    ["loan-of-a-member", (o, store) => `if (is<In>(${o}.u)) { let e: mut<In> = ${o}.u; ${store("e")} }`],
    [
        "function-for-a-member",
        (o, store) => `{ let e: mut<In | null> = maybe(${o}); if (e !== null) { ${store("e")} } }`,
        "function maybe(h: mut<H>): mut<In | null> { return h.o; }",
    ],
    ["element", (o, store) => store(`${o}.all[0]`)],
    [
        "function-for-an-element",
        (o, store) => store(`one(${o})`),
        "function one(h: mut<H>): mut<In> { return h.all[0]; }",
    ],
    ["value-of-a-container", (o, store) => store(`${o}.by.values[1]`)],
    ["slice", (o, store) => `{ let s: mut<Slice<In>> = ${o}.all; ${store("s[0]")} }`],
    [
        "function-for-a-slice",
        (o, store) => store(`some(${o})[0]`),
        "function some(h: mut<H>): mut<Slice<In>> { return h.all; }",
    ],
    ["split", (o, store) => `{ let [a, b]: mut<Slice<In>> = ${o}.all.split(1); ${store("a[0]")} }`],
    [
        "split-of-a-function",
        (o, store) => `{ let [a, b]: mut<Slice<In>> = some(${o}).split(1); ${store("a[0]")} }`,
        "function some(h: mut<H>): mut<Slice<In>> { return h.all; }",
    ],
    ["held-place", (o, store) => store(`${o}.all[zero()]`), "function zero(): uint32 { return 0; }"],
    ["choice", (o, store) => `{ let e: mut<In> = first ? ${o}.i : ${o}.all[0]; ${store("e")} }`],
    [
        "function-that-stores",
        (o, store, value) => `put(${o}, ${value});`,
        null,
        store => `function put(h: mut<H>, x: owned<X>): void { ${store("h.i", "move(x)")} }`,
    ],
    [
        "function-that-gives-it-on",
        (o, store, value) => `put(${o}, ${value});`,
        null,
        store =>
            `function put(h: mut<H>, x: owned<X>): void { putat(h, move(x)); } function putat(h: mut<H>, x: owned<X>): void { ${store("h.i", "move(x)")} }`,
    ],
];

const fields = "n: int32; i: In; o: In | null; u: In | Other; all: In[]; by: Items<In>;";
const filled =
    "this.n = 1; this.i = new In(); this.o = new In(); this.u = new In(); this.all = [new In()]; this.by = new Items<In>();";
const holder = mark =>
    `${mark}class H implements Lend { ${fields} constructor() { ${filled} } at(this: mut<H>): mut<In> { return this.i; } }`;
// What has the object, and how the function gets and keeps it.
const owners = [
    {
        id: "result",
        mark: "",
        inputs: "",
        result: "H",
        first: "let h = new H();",
        object: "h",
        last: "return move(h);",
    },
    {
        id: "optional-result",
        mark: "",
        inputs: "",
        result: "H | null",
        first: "let h: H | null = new H(); if (h === null) return null;",
        object: "h",
        last: "return move(h);",
    },
    {
        id: "list-of-the-caller",
        mark: "",
        inputs: "to: mut<H[]>, ",
        result: "void",
        first: "let h = new H();",
        object: "h",
        last: "to.push(move(h));",
    },
    { id: "object-of-the-caller", mark: "", inputs: "h: mut<H>, ", result: "void", first: "", object: "h", last: "" },
    {
        id: "object-with-identity",
        mark: "@reference ",
        inputs: "",
        result: "H",
        first: "let h = new H();",
        object: "h",
        last: "return move(h);",
    },
    {
        id: "maybe-an-object-with-identity",
        mark: "@reference ",
        inputs: "h: mut<H | null>, ",
        result: "void",
        first: "if (h === null) return;",
        object: "h",
        last: "",
    },
    {
        id: "object-with-identity-of-the-caller",
        mark: "@reference ",
        inputs: "h: mut<H>, ",
        result: "void",
        first: "",
        object: "h",
        last: "",
    },
    {
        id: "scoped-guard",
        mark: "",
        inputs: "m: mut<H>, ",
        result: "void",
        first: "let g = new Guard<H>(m);",
        object: "g.value",
        last: "",
    },
];

function program(value, make, [, fill], [, go, ...needs], owner) {
    const store = (place, what = make) => fill(place, what);
    const starts = { function: "() => 0", interface: "new One()", record: "{ f: () => 0 }", union: '""' }[value.id];
    return [
        'import { reference, drop } from "lang:classes";',
        'import { MustNotSuspend } from "lang:capabilities";',
        'import { Slice } from "lang:collections";',
        'import { has } from "lang:comptime";',
        "class NumberBox { value: int32; constructor(value: int32) { this.value = value; } }",
        items,
        guard,
        ...value.lines,
        `class In { f: X; l: X[]; m: Items<X>; constructor() { this.f = ${starts}; this.l = [${starts}]; this.m = new Items<X>(); } }`,
        "class Other { z: int32; constructor() { this.z = 1; } }",
        "interface Lend { at(this: mut<this>): mut<In>; }",
        holder(owner.mark),
        ...needs.filter(row => row !== null).map(row => (typeof row === "string" ? row : row(store))),
        `export function run(${owner.inputs}first: boolean): ${owner.result} { ${owner.first} const n = new NumberBox(1); ${go(owner.object, store, make)} ${owner.last} }`,
    ].join("\n");
}

// A function that gets the object and the value apart cannot say that the object keeps the value. Only for an object with identity
// it does not have to, because nothing lent can stay there. So the function itself is refused for every value.
const apart = (way, owner) =>
    way[0].startsWith("function-that-stores") || way[0] === "function-that-gives-it-on" ? owner.mark === "" : false;

// Every way with every owner and every store, for a function. The other values take turns with the stores.
export function* programs() {
    for (const [first, value] of held.entries()) {
        for (const [second, store] of stores.entries()) {
            for (const [third, way] of ways.entries()) {
                for (const [last, owner] of owners.entries()) {
                    if (first !== 0 && (first + second + third + last) % stores.length !== 0) {
                        continue;
                    }
                    const name = [value.id, store[0], way[0], owner.id].join(" / ");
                    yield {
                        name,
                        code: "ORIGIN02",
                        wrong: program(value, value.lent, store, way, owner),
                        right: apart(way, owner) ? null : program(value, value.free, store, way, owner),
                    };
                }
            }
        }
    }
}
