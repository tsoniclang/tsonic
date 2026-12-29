import { items } from "../../support/owners.mjs";

// Programs that put a loan of a local into a place inside of a value whose type is open, and use the value later. The same program
// with a class in place of the type parameter says what is right. A third form adds an instance with this class.

// The type of what is stored, a value with a loan of `n`, one without a loan, and the way to read the number. A definition may drop
// a value of an open type only if it can be copied. The last three cannot, so they are only put into an object of the caller.
const values = [
    {
        id: "view",
        copied: true,
        lines: [
            "class View implements Clone { n: borrow<NumberBox>; constructor(n: NumberBox) { this.n = n; } }",
            "type X = View | null;",
            "function read(x: X): int32 { return x === null ? 0 : x.n.value; }",
        ],
        lent: "new View(n)",
        free: "null",
        read: x => `read(${x})`,
    },
    {
        id: "function",
        copied: false,
        lines: ["type X = () => int32;"],
        lent: "() => n.value",
        free: "() => 1",
        read: x => `${x}()`,
    },
    {
        id: "interface",
        copied: false,
        lines: [
            "interface X { run(): int32; }",
            "class One implements X { run(): int32 { return 1; } }",
            "class By implements X { n: borrow<NumberBox>; constructor(n: NumberBox) { this.n = n; } run(): int32 { return this.n.value; } }",
        ],
        lent: "new By(n)",
        free: "new One()",
        read: x => `${x}.run()`,
    },
    {
        id: "record",
        copied: false,
        lines: ["type X = { f: () => int32 };"],
        lent: "{ f: () => n.value }",
        free: "{ f: () => 1 }",
        read: x => `${x}.f()`,
    },
];

// What has the open type, and the place of the type parameter in it.
const shapes = [
    { id: "alone", of: x => x, at: o => o },
    { id: "record", of: x => `{ t: ${x}, n: int32 }`, at: o => `${o}.t` },
    { id: "class", of: x => `Box<${x}>`, at: o => `${o}.t` },
    { id: "class-with-a-loan", of: x => `Holds<${x}>`, at: o => `${o}.t` },
    { id: "class-in-a-class", of: x => `Box<Box<${x}>>`, at: o => `${o}.t.t` },
    { id: "class-with-identity", of: x => `Own<${x}>`, at: o => `${o}.t`, stays: true },
    { id: "list", of: x => `${x}[]`, at: o => `${o}[0]` },
    { id: "list-in-a-class", of: x => `Box<${x}[]>`, at: o => `${o}.t[0]` },
    { id: "items", of: x => `Items<${x}>`, at: o => `${o}.values[1]` },
    { id: "union", of: x => `${x} | null` },
    { id: "two-parameters", of: x => `Two<int32, ${x}>`, at: o => `${o}.b` },
];
const generic = [
    "class Box<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } }",
    "class Holds<T> { t: T; h: X; constructor(t: owned<T>) { this.t = move(t); this.h = FREE; } }",
    "@reference class Own<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } }",
    "class Two<S, T> { n: int32; b: T; constructor(b: owned<T>) { this.n = 1; this.b = move(b); } }",
];

// Who lends the place: its input, the call, and what it needs. `w` is the type of the value for the type parameter `T`.
const lenders = [
    { id: "function-value", input: (x, w) => `g: (w: mut<${w(x)}>) => mut<V, w>`, call: o => `g(${o})` },
    { id: "owned-function-value", input: (x, w) => `g: owned<(w: mut<${w(x)}>) => mut<V, w>>`, call: o => `g(${o})` },
    {
        id: "generic-function",
        input: (x, w) => `g: (w: mut<${w(x)}>) => mut<V, w>`,
        call: (o, x) => `pick<${x}>(${o}, g)`,
        needs: w =>
            `function pick<T>(w: mut<${w("T")}>, g: (w: mut<${w("T")}>) => mut<V, w>): mut<V, w> { return g(w); }`,
    },
    {
        id: "method",
        input: x => `g: Lens<${x}>`,
        call: o => `g.at(${o})`,
        needs: w =>
            `class Lens<T> { g: (w: mut<${w("T")}>) => mut<V, w>; constructor(g: owned<(w: mut<${w("T")}>) => mut<V, w>>) { this.g = move(g); } at(w: mut<${w("T")}>): mut<V, w> { return this.g(w); } }`,
    },
    {
        id: "interface-method",
        input: x => `g: Pick<${x}>`,
        call: o => `g.at(${o})`,
        needs: w => `interface Pick<T> { at(w: mut<${w("T")}>): mut<V, w>; }`,
    },
    { id: "bound", bound: true, input: () => "", call: (o, x, shape) => `${shape.at(o)}.at()` },
    {
        id: "function-with-a-bound",
        bound: true,
        input: () => "",
        call: (o, x, shape) => `by<${x}>(${shape.at(o)})`,
        needs: () => "function by<T extends Lend>(t: mut<T>): mut<V> { return t.at(); }",
    },
];

const stores = [
    { id: "field", write: (p, x) => `${p}.f = ${x};`, read: (p, read) => read(`${p}.f`) },
    { id: "list", copied: false, write: (p, x) => `${p}.l.push(${x});`, read: (p, read) => read(`${p}.l[0]`) },
    {
        id: "whole",
        copied: true,
        write: (p, x) => `{ let v: mut<V> = ${p}; v = new V(${x}); }`,
        read: (p, read) => read(`${p}.f`),
    },
    { id: "loan", write: (p, x) => `{ let v: mut<V> = ${p}; v.f = ${x}; }`, read: (p, read) => read(`${p}.f`) },
];

const count = "const n = new NumberBox(1);";
// What happens to the value. `o` is the place, `p` the place that is lent, `w` the type.
const uses = [
    {
        id: "object-of-the-caller",
        first: w => `o: mut<${w}>`,
        result: "void",
        body: (store, read) => `${count} ${store("o")}`,
    },
    {
        id: "read-later",
        first: w => `i: owned<${w}>`,
        result: "int32",
        body: (store, read) => `let o = move(i); { ${count} ${store("o")} } return ${read("o")};`,
    },
    {
        id: "read-through-a-loan",
        first: w => `i: owned<${w}>`,
        result: "int32",
        body: (store, read, w) =>
            `let o = move(i); let e: mut<${w}> = o; { ${count} ${store("e")} } return ${read("e")};`,
    },
    {
        id: "moved-and-read",
        first: w => `i: owned<${w}>`,
        result: "int32",
        body: (store, read) => `let o = move(i); { ${count} ${store("o")} } let e = move(o); return ${read("e")};`,
    },
    {
        id: "given-to-a-function",
        first: w => `i: owned<${w}>`,
        result: "void",
        body: (store, read, w) => `let o = move(i); { ${count} ${store("o")} } const all = eat<${w}>(move(o));`,
    },
    {
        id: "lent-to-a-function",
        first: w => `i: owned<${w}>`,
        result: "void",
        body: (store, read, w) => `let o = move(i); { ${count} ${store("o")} } look<${w}>(o);`,
    },
    {
        id: "through-a-function",
        first: w => `i: owned<${w}>`,
        result: "int32",
        body: (store, read, w) =>
            `let o = move(i); { ${count} ${store("o")} let e = same<${w}>(move(o)); o = move(e); } return ${read("o")};`,
    },
    {
        id: "in-a-longer-object",
        first: w => `i: owned<${w}>`,
        result: "int32",
        body: (store, read, w) => `let b = new Box<${w}>(move(i)); { ${count} ${store("b.t")} } return ${read("b.t")};`,
    },
    {
        id: "read-while-it-is-there",
        right: true,
        first: w => `i: owned<${w}>`,
        result: "int32",
        body: (store, read) => `${count} let o = move(i); ${store("o")} return ${read("o")};`,
    },
];

const others = [
    "function eat<T>(t: owned<T>): T[] { return [move(t)]; }",
    "function look<T>(t: T): void {}",
    "function same<T>(t: owned<T>): T { return move(t); }",
];

const named = (lines, text) =>
    lines.filter(line => new RegExp(`\\b${/(?:class|function) (\w+)/.exec(line)[1]}\\b`).test(text));

function program(form, { value, shape, lender, store, use }, make) {
    const open = form !== "class",
        x = open ? "T" : "A",
        w = shape.of;
    const input = lender.input(x, w),
        place = o => lender.call(o, x, shape);
    const body = use.body(
        o => store.write(place(o), make),
        o => store.read(place(o), value.read),
        w(x),
    );
    const bounds = [...(lender.bound ? ["Lend"] : []), ...(value.copied ? ["Clone"] : [])];
    const parameter = open ? `<T${bounds.length > 0 ? ` extends ${bounds.join(" & ")}` : ""}>` : "";
    const run = `export function run${parameter}(${[use.first(w(x)), input].filter(row => row !== "").join(", ")}): ${use.result} { ${body} }`;
    const handed = [
        use.first("").startsWith("o") ? "o" : "move(i)",
        ...(input === "" ? [] : [input.includes("owned") ? "move(g)" : "g"]),
    ].join(", ");
    const instance = `export function instance(${[use.first(w("A")), lender.input("A", w)].filter(row => row !== "").join(", ")}): ${use.result} { ${use.result === "void" ? "" : "return "}run<A>(${handed}); }`;
    const lines = [...(lender.needs ? [lender.needs(w)] : []), run, ...(form === "instance" ? [instance] : [])];
    const start = value.free,
        text = lines.join("\n") + w("A");
    return [
        'import { reference } from "lang:classes";',
        'import { Clone } from "lang:capabilities";',
        "class NumberBox { value: int32; constructor(value: int32) { this.value = value; } }",
        ...(text.includes("Items<") ? [items] : []),
        ...value.lines,
        value.copied
            ? "class V implements Clone { f: X; constructor(f: owned<X>) { this.f = move(f); } }"
            : `class V { f: X; l: X[]; constructor() { this.f = ${start}; this.l = [${start}]; } }`,
        "interface Lend { at(this: mut<this>): mut<V>; }",
        value.copied
            ? "class A implements Lend, Clone { v: V; constructor(f: owned<X>) { this.v = new V(move(f)); } at(this: mut<A>): mut<V> { return this.v; } }"
            : "class A implements Lend { v: V; constructor() { this.v = new V(); } at(this: mut<A>): mut<V> { return this.v; } }",
        ...named(generic, text),
        ...named(others, text),
        ...lines,
    ]
        .join("\n")
        .replaceAll("FREE", start);
}

// The stores take turns, unless `every` is set.
export function* programs(every = false) {
    let turn = 0;
    for (const shape of shapes) {
        for (const lender of lenders) {
            for (const use of uses) {
                if (lender.bound && shape.at === undefined) {
                    continue;
                }
                turn += 1;
                for (const value of values) {
                    for (const [position, store] of stores
                        .filter(row => row.copied === undefined || row.copied === value.copied)
                        .entries()) {
                        if (!value.copied && use.id !== "object-of-the-caller") {
                            continue;
                        }
                        if (!every && position !== turn % 3) {
                            continue;
                        }
                        const row = { value, shape, lender, store, use };
                        const name = [shape.id, lender.id, use.id, value.id, store.id].join(" / ");
                        for (const lent of [true, false]) {
                            const make = lent ? value.lent : value.free;
                            yield {
                                name: `${name} / ${lent ? "lent" : "free"}`,
                                wrong: lent && (!use.right || shape.stays === true),
                                closed: program("class", row, make),
                                open: program("open", row, make),
                                instance: program("instance", row, make),
                            };
                        }
                    }
                }
            }
        }
    }
}
