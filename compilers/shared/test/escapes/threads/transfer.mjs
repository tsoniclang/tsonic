import { items, owner } from "../../support/owners.mjs";

// Programs that ask whether a type can go to another thread. In a wrong one something that cannot go is in the value, or a method of
// the value does something that is tied to the thread of the program. The right one differs only in this.

const both = 'import { Both, Handle, Seen, Sent } from "native";';
const calls = 'import { apply, free, keep, tied } from "native";';
// A thread proof checks both the type and the methods it relies on.
const type = (id, wrong, right, ...lines) => ({ id, wrong, right, code: "SEND01", lines: [both, ...lines] });
const method = (id, tied, free, ...lines) => ({
    id,
    wrong: "X",
    right: "X",
    code: "SEND01",
    lines: [calls, ...lines],
    own: { wrong: tied, right: free },
});
// Only the promises are tested. A shared owner can be read and released on
// the other thread. A protected payload need only be transferred.
const shared = "class SharedOwner<T> implements Unsafe<Send, Send<T>, Sync<T>>, Unsafe<Sync, Send<T>, Sync<T>> {}";
const protectedOwner = "class Protected<T> implements Unsafe<Send, Send<T>>, Unsafe<Sync, Send<T>> {}";
const optional = "class OptionalOwner<T> { owner: SharedOwner<T> | null; constructor() { this.owner = null; } }";
const held = [
    type("handle", "Handle", "Both"),
    type("shared handle", "SharedOwner<Handle>", "SharedOwner<Both>", shared),
    type(
        "shared that cannot be read elsewhere",
        "SharedOwner<Sent>",
        "SharedOwner<Protected<Sent>>",
        shared,
        protectedOwner,
    ),
    type("shared that cannot be released elsewhere", "SharedOwner<Seen>", "SharedOwner<Both>", shared),
    type("optional shared owner", "OptionalOwner<Sent>", "OptionalOwner<Both>", shared, optional),
    type("lock", "SharedOwner<Protected<Handle>>", "SharedOwner<Protected<Sent>>", shared, protectedOwner),
    type(
        "object with identity",
        "Own<Handle>",
        "Own<Both>",
        "@reference class Own<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } }",
    ),
    type("function", "() => void", "string"),
    type(
        "function in a class",
        "Has<() => void>",
        "Has<string>",
        "class Has<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } }",
    ),
    type(
        "interface value",
        "Shown",
        "Real",
        "interface Shown { go(): void; }",
        "class Real implements Shown { constructor() {} go(): void {} }",
    ),
    type("task", "Task<void>", "boolean"),
    type("sequence", "Sequence<int32>", "int32"),
    type("sequence that waits", "AsyncSequence<int32>", "int32"),
    type("erased callback", "(() => void) | string", "string"),
    type(
        "class with a loan",
        "View",
        "Copy",
        "class View { n: borrow<int32>; constructor(n: int32) { this.n = n; } }",
        "class Copy { n: int32; constructor(n: int32) { this.n = n; } }",
    ),
    type(
        "class with a slice",
        "Part",
        "Whole",
        "class Part { n: borrow<Slice<int32>>; constructor(n: Slice<int32>) { this.n = n; } }",
        "class Whole { n: int32[]; constructor(n: owned<int32[]>) { this.n = move(n); } }",
    ),
    method("method", "go(): void { tied(); }", "go(): void { free(); }"),
    method("method that changes", "go(this: mut<X>): void { tied(); }", "go(this: mut<X>): void { free(); }"),
    method("release", "@drop close(this: mut<X>): void { tied(); }", "@drop close(this: mut<X>): void { free(); }"),
];

// The containers of a `T`. All of them can go if the `T` can.
const plain = (id, make, ...lines) => ({ id, make, lines });
const containers = [
    plain("value", t => t),
    plain("list", t => `${t}[]`),
    plain("fixed array", t => `${t}[3]`),
    plain("items", t => `Items<${t}>`, items),
    plain("record", t => `{ a: int32, b: ${t} }`),
    plain("union", t => `${t} | null`),
    plain("union of classes", t => `${t} | Other`, "class Other { n: int32; constructor() { this.n = 1; } }"),
    plain(
        "generic class",
        t => `Box<${t}>`,
        "class Box<T> { n: int32; t: T; constructor(t: owned<T>) { this.n = 1; this.t = move(t); } }",
    ),
    plain(
        "class with a method on it",
        t => `Stack<${t}>`,
        "class Stack<T> { all: T[]; constructor() { this.all = []; } clear(this: mut<Stack<T>>): void { this.all.clear(); } }",
    ),
    plain(
        "class that contains itself",
        t => `Tree<${t}>`,
        "class Tree<T> { t: T; kids: Tree<T>[]; constructor(t: owned<T>) { this.t = move(t); this.kids = []; } }",
    ),
    plain("owner", t => `Owner<${t}>`, owner),
    plain("nested owner", t => `Owner<${t}[]>`, owner),
    plain(
        "object with identity",
        t => `Kept<${t}>`,
        "@reference class Kept<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } }",
    ),
];

const send = "function send<T extends Send>(t: T): void {}";
// The ways to another thread. `V` is the type of the value.
const ways = [
    ["input", send, "export function run(v: V): void { send(v); }"],
    ["written type", send, "export function run(v: V): void { send<V>(v); }"],
    [
        "input that is given",
        "function start<T extends Send>(t: owned<T>): Box1<T> { return new Box1<T>(move(t)); }",
        "class Box1<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } }",
        "export function run(v: owned<V>): Box1<V> { return start(move(v)); }",
    ],
    [
        "through a function",
        send,
        "function pass<T extends Send>(t: T): void { send(t); }",
        "export function run(v: V): void { pass(v); }",
    ],
    [
        "through a container in a function",
        send,
        "class Inner<T> { t: borrow<T>; constructor(t: T) { this.t = t; } }",
        "function pass<T extends Send>(t: T[]): void { send(t); }",
        "export function run(v: V[]): void { pass(v); }",
    ],
    [
        "with a second bound",
        "interface Job { start(): void; }",
        "function begin<J extends Job & Send>(j: J): void { j.start(); }",
        "class Work implements Job { v: V; constructor(v: owned<V>) { this.v = move(v); } start(): void {} }",
        "export function run(w: Work): void { begin(w); }",
    ],
    [
        "class of a library",
        "class Channel<T extends Send> { all: T[]; constructor() { this.all = []; } }",
        "export function run(c: Channel<V>): void {}",
    ],
    ["name of a type", "type Checked<T extends Send> = T;", "export function run(c: Checked<V>): void {}"],
    [
        "method",
        "class Pool { size: int32; constructor() { this.size = 1; } give<T extends Send>(t: T): void {} }",
        "export function run(p: Pool, v: V): void { p.give(v); }",
    ],
    [
        "slice",
        "function each<T extends Send>(t: Slice<T>): void {}",
        "export function run(v: V[]): void { each(v.slice(0)); }",
    ],
    [
        "bound for reading",
        "function read<T extends Sync>(t: T): void {}",
        "export function run(v: V): void { read(v); }",
    ],
    [
        "result of a function",
        "function fork<R extends Send>(work: () => R): void {}",
        "export function run(work: () => V): void { fork(work); }",
    ],
];

function program(value, side, container, [, ...needs]) {
    const own =
        value.own === undefined ? [] : [`class X { n: int32; constructor() { this.n = 1; } ${value.own[side]} }`];
    return [
        'import { Send, Sync } from "lang:capabilities";',
        'import { Unsafe } from "lang:unsafe";',
        'import { drop, reference } from "lang:classes";',
        'import { Slice } from "lang:collections";',
        'import { Sequence, AsyncSequence } from "lang:sequences";',
        ...value.lines,
        ...own,
        ...container.lines,
        `type V = ${container.make(value[side].includes("=>") ? `(${value[side]})` : value[side])};`,
        ...needs,
    ].join("\n");
}

const inside = (outer, inner) => ({
    id: `${outer.id} of ${inner.id}`,
    lines: [...new Set([...inner.lines, ...outer.lines]), `type Of<T> = ${inner.make("T")};`],
    make: t => outer.make(`Of<${t}>`),
});
const pairs = containers
    .flatMap(outer => containers.map(inner => inside(outer, inner)))
    .filter(row => !row.id.includes("value"));
const row = (value, container, way) => ({
    name: [value.id, container.id, way[0]].join(" / "),
    code: value.code,
    wrong: program(value, "wrong", container, way),
    right: program(value, "right", container, way),
});

// Whether there is such a program. A function type whose result has a loan names what it comes from, and a caller does not know that.
// To read a value elsewhere it need not be possible to change or to release it there.
const there = (value, way) =>
    way[0] === "result of a function"
        ? !value.id.startsWith("class with a ")
        : way[0] !== "bound for reading" || !["method that changes", "release"].includes(value.id);

// Every value in every container by every way. Of the pairs of containers, each has some of the values and ways.
export function* programs() {
    for (const value of held) {
        for (const container of containers) {
            for (const way of ways) {
                if (there(value, way)) {
                    yield row(value, container, way);
                }
            }
        }
    }
    for (const [first, container] of pairs.entries()) {
        for (const [second, value] of held.entries()) {
            const way = ways[(first + second * 5) % ways.length];
            if ((first + second) % 3 === 0 && there(value, way)) {
                yield row(value, container, way);
            }
        }
    }
}
