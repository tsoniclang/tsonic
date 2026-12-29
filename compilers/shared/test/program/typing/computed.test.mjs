import assert from "node:assert/strict";
import { test } from "node:test";
import { checkTexts } from "./computed.mjs";

const place = "export function place(): void {} ";
const user =
    "export class User { readonly age: int32; readonly name: string; constructor(age: int32, name: string) { this.age = age; this.name = name; } } ";
const numbers = place + "type Form = (x: int32) => int32; ";

// Each row is a text, or a list of texts, and the findings: a code and what stands at its place.
function check(files, rows) {
    for (const [text, ...found] of rows) {
        const result = checkTexts(files, ...[text].flat());
        assert.deepEqual([result.found, result.stopped], [found, false], String(text));
        assert.equal(result.instances === null, found.length !== 0, String(text));
    }
}

test("a text is one arrow, and nothing else", () => {
    check(numbers, [
        ["x => x"],
        ["(x) => { return x + 1; }"],
        ["(x: int32): int32 => x"],
        ["x /* äö😀 */ => x // end"],
        ["  x =>\n x\n"],
        ["x\n=> x", ["SYN06", "=>"]],
        ["", ["CODE02", ""]],
        ["x", ["CODE02", "x"]],
        ["(x => x)", ["CODE02", "(x => x)"]],
        ["x => x;", ["CODE02", ";"]],
        ["x => x }", ["CODE02", "}"]],
        ["x => x, 1", ["CODE02", ","]],
        ["x => (y => 1)(2)", ["CODE02", "y => 1"]],
        ["x => { const f = () => 1; return f(); }", ["CODE02", "() => 1"]],
        ["async x => 1", ["CODE02", "async"]],
        ["function (x) { return x; }", ["SYN06", "function"]],
        ["x => { return x; ", ["SYN03", ""]],
        ["x => 'ä€😀' + nope", ["BIND04", "nope"]],
        ["x => { const f = 1; const g = f; let h = 2; h = 3; return h + g; }"],
    ]);
});

test("the names in the brackets stand for the types of the list", () => {
    const files =
        user +
        "class Holder<T> { place<U>(x: U): void {} } " +
        "type Form = (x: User) => borrow<string, x>; type Own1 = User; type Around1 = int32; type Around2 = string;";
    check(files, [
        ["<A>(x) => x.name"],
        ["<A>(x: A): borrow<string> => x.name"],
        ["<A>(x: A): borrow<U, x> => x.name"],
        ["<A>(x) => { const y: T = 3; const z: U = x.name; return x.name; }"],
        ["x => x.name", ["CODE05", "x => x.name"]],
        ["<A, B>(x) => x.name", ["CODE05", "<A, B>"]],
        ["<A, A>(x) => x.name", ["CODE05", "<A, A>"]],
        ["<T>(x) => x.name", ["CODE05", "T"]],
        ["<U>(x) => x.name", ["CODE05", "U"]],
        ["<User>(x) => x.name", ["CODE05", "User"]],
        ["<int32>(x) => x.name", ["CODE05", "int32"]],
        ["<string>(x) => x.name", ["CODE05", "string"]],
        ["<Task>(x) => x.name", ["CODE05", "Task"]],
        ["<Index>(x) => x.name"],
        ["<A>x => x.name", ["CODE02", "x"]],
        ["<A>{ age } => 'a'", ["CODE02", "{"]],
        ["<A> => 'a'", ["CODE02", "=>"]],
        ["<A,>(x) => x.name", ["CODE02", ">"]],
        ["<A extends User>(x) => x.name", ["CODE02", "extends"]],
        ["<A extends int32 | float64>(x) => x.name", ["CODE02", "extends"]],
    ]);
    const two = numbers + "type Own1 = int32; type Own2 = string;";
    check(two, [["<A, B>(x) => { const y: A = x; const z: B = 'z'; return y; }"], ["<A, A>(x) => x", ["CODE05", "A"]]]);
});

test("a text sees what its file sees, and no request to the compiler", () => {
    const files = {
        "entry.ts":
            'import { comptime } from "lang:comptime"; import { Ink, mix as blend } from "./lib.js"; import * as lib from "./lib.js"; ' +
            numbers +
            "type Mine = Ink; " +
            "function twice<T>(x: owned<T>): T { return move(x); } function sum(n: int32) { return n + 1; } const list: int32[3] = [1, 2, 3]; export const k = sum(3);",
        "lib.ts":
            "export class Ink { n: int32; constructor(n: int32) { this.n = n; } } export function mix(n: int32): int32 { return n; } " +
            "export function other(n: int32): int32 { return n; } function hidden(n: int32): int32 { return n; }",
    };
    check(files, [
        ["x => twice(x) + sum(x) + k"],
        ["x => twice<int32>(sum(x))"],
        ["x => list[1]"],
        ["x => list[x]", ["INDEX02", "x"]],
        ["x => blend(x)"],
        ["x => lib.other(x)"],
        ["x => new Ink(x).n"],
        ["x => new lib.Ink(x).n"],
        ["x => { const i: lib.Ink = new Ink(x); return i.n; }"],
        ["x => mix(x)", ["BIND04", "mix"]],
        ["x => lib.hidden(x)", ["LINK03", "hidden"]],
        ["x => lib.nope(x)", ["LINK03", "nope"]],
        ["x => { const i: lub.Ink = new Ink(x); return i.n; }", ["BIND02", "lub.Ink"]],
        ["x => { const i: lib.Inc = new Ink(x); return i.n; }", ["LINK03", "lib.Inc"]],
        ["x => mist(x)", ["BIND04", "mist"]],
        ["(x: Mist) => 1", ["BIND02", "Mist"]],
        ["x => this.x", ["FIELD03", "this"]],
        ["x => { const x = 1; return x; }", ["BIND01", "x"]],
        ["x => comptime(1)", ["CODE04", "comptime"]],
    ]);
});

test("a request to the compiler is found under every name", () => {
    const files = {
        "entry.ts":
            'import { quote, count } from "./p.js"; import * as p from "./p.js"; ' +
            place +
            "type Form = (x: int32) => int32; function ast<T>(x: int32): int32 { return x; }",
        "p.ts": 'export { ast as quote, ast } from "lang:ast"; export { comptime as count, code as make } from "lang:comptime";',
    };
    check(files, [
        ["x => { const t = quote<int32>(); return x; }", ["CODE04", "quote"]],
        ["x => { const t = p.ast<int32>(); return x; }", ["CODE04", "p.ast"]],
        ["x => { const t = p.quote<int32>(); return x; }", ["CODE04", "p.quote"]],
        ["x => count(1)", ["CODE04", "count"]],
        ["x => p.count(1)", ["CODE04", "p.count"]],
        ["x => p.make<() => int32>({ text: '', types: [] })()", ["CODE04", "p.make"]],
        ["x => ast<int32>(x)"],
    ]);
});

test("a name behind new in a text can be a type parameter or a name of the list", () => {
    const files =
        'import { comptime } from "lang:comptime"; ' +
        "class Point { x: int32; constructor(x: int32) { this.x = x; } } class Vec<N extends comptime<uint32>> { x: int32; constructor(x: int32) { this.x = x; } } " +
        "interface Adjust { size(): int32; } class Holder<T> { place(): void {} } type Own1 = Point; type Around1 = Vec<3>; type Form = (x: int32) => int32;";
    check(files, [
        ["<A>(x) => new A(x).x"],
        ["<A>(x) => new T(x).x"],
        ["<A>(x) => { const p: A = new Point(x); return p.x; }"],
        ["<A>(x) => new A().x", ["CALL02", "new A()"]],
        ["<A>(x) => new Adjust(x).size()", ["BIND04", "Adjust"]],
    ]);
});

test("what a text writes in its header has to agree with the function type", () => {
    check(place + user + "type Form = (x: User) => int32;", [
        ["(x: User): int32 => x.age"],
        ["({ age }) => age"],
        ["({ age }: User) => age"],
        ["(x: int32) => 1", ["CODE07", "int32"]],
        ["(x: owned<User>) => 1", ["CODE07", "owned<User>"]],
        ["(x: User): string => x.name", ["CODE07", "string"]],
        ["() => 1", ["CODE07", "() => 1"]],
        ["(x, y) => 1", ["CODE07", "y"]],
        ["x => x.nam", ["FIELD04", "nam"]],
    ]);
    const call = "type Call = (n: int32) => int32; ";
    check(
        call +
            "class Holder<T> { place(): void {} } type Around1 = Call; type Own1 = Call; type Form = (a: owned<Call>, b: owned<Call>) => origins<Call, a>;",
        [
            ["<A>(a, b) => move(a)"],
            ["<A>(a: owned<A>, b): origins<A, a> => move(a)"],
            ["<A>(a, b) => move(b)", ["ORIGIN02", "move(b)"]],
            ["<A>(a: owned<T>, b): origins<T, b> => move(b)", ["CODE07", "origins<T, b>"]],
            ["<A>(a: A, b) => move(b)", ["CODE07", "A"]],
            ["<A>(a: owned<T>, b): T => move(a)", ["ORIGIN01", "T"]],
        ],
    );
    check(
        call +
            place +
            "type Own1 = { f: Call, g: Call[], n: int32 }; type Form = (a: owned<{ f: Call, g: Call[], n: int32 }>) => origins<{ f: Call, g: Call[], n: int32 }, a>;",
        [
            ["<A>(a: owned<A>): A => move(a)"],
            ["<A>(a): origins<A, { f: a, g: a }> => move(a)"],
            ["<A>(a: owned<{ f: Call, g: Call[], n: int32 }>): A => move(a)"],
            ["<A>(a): origins<A, { n: a }> => move(a)", ["ORIGIN01", "n"]],
        ],
    );
    const body = ["BODY02", "x"];
    check(place + "type Form = (x: int32) => void;", [
        ["x => {}"],
        ["(x: int32): void => { }"],
        ["x => { throw new Error('x'); }"],
        ["x => x", body],
    ]);
});

test("types that only a text writes are checked", () => {
    const holder =
        "interface Cat { purr(): int32; } class Tom implements Cat { purr(): int32 { return 1; } } class Dog { constructor() {} } " +
        "class Holder<T extends Cat> { constructor() {} } ";
    const right = "<A, B>(x) => { const h = new Holder<B>(); }";
    check(user + holder + place + "type Own1 = Dog; type Own2 = Tom; type Form = (x: int32) => void;", [
        [right],
        [[right, right]],
        [
            [right, right, "<B, A>(x) => { const h = new Holder<B>(); }"],
            ["BOUND01", "B"],
        ],
        ["<A, B>(x) => { const h = new Holder<A>(); }", ["BOUND01", "A"]],
        ["<A, B>(x) => { const h: Holder<A> | null = null; }", ["BOUND01", "A"]],
        ["<A, B>(x) => { const h: Holder<Dog>[] = []; }", ["BOUND01", "Dog"]],
        ["<A, B>(x) => { const y: { p: int32, p: int32 } | null = null; }", ["BIND01", "p"]],
        ["<A, B>(x) => { const y: { p: int32, q: string } = { p: 1, q: 'q' }; }"],
    ]);
    const box = "<T> { readonly value: T; constructor(value: owned<T>) { this.value = move(value); } } ";
    check(
        'import { typefn } from "lang:comptime"; class Around1' +
            box +
            place.replace("()", "<F extends typefn<1>>()") +
            "type Form = (x: Around1<int32>) => int32;",
        [["x => x.value"], ["(x: F<int32>) => x.value"], ["(x: F<string>) => 1", ["CODE07", "F<string>"]]],
    );
});

test("a size in a text is a constant of the program", () => {
    check("const size: uint32 = 2 + 1; " + place + "type Form = (x: uint8[3]) => uint32;", [
        ["(x: uint8[size]) => uint32(x[0])"],
        ["(x: uint8[size]): uint32 => { const y = new uint8[size](); return uint32(y[0]) + uint32(x[0]); }"],
        ["x => { const y = new uint8[size](); return uint32(y[3]); }", ["INDEX01", "3"]],
        ["(x: uint8[2]) => 1", ["CODE07", "uint8[2]"]],
        ["(x: uint8[siz]) => 1", ["BIND02", "siz"]],
    ]);
});
