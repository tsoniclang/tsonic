import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import ts from "typescript";
import { describe, find } from "../../libraries/describe.mjs";
import { settings } from "../../libraries/find.mjs";
import { fields, host, installed, members, needed, one, outside, packages, project, sample, wanted } from "./projects.mjs";

const texts = answer => answer.items.map(row => row.members === undefined ? row.text : row.text + " { " + row.members.map(one => one.text).join(" ") + " }");
const short = answer => texts(answer).map(text => text.replace(/^export declare /, "").replace(" implements ImplicitlyCopyable", ""));
const reasons = answer => answer.omitted.map(row => [row.name, row.inputs?.length ?? null, row.reason]);

test("a name that is not installed, or has no types, says so", context => {
    const at = outside(context);
    for (const [name, own] of [["other", "other"], ["other/part", "other"], ["@a/b/c", "@a/b"], ["js:globals", "js:"], ["node:fs", "node:"], ["acme:net/http", "acme:"], ["@a/b:net", "@a/b:"], ["acme/part:tool", "acme/part:"]]) {
        assert.deepEqual(find(name, at), { found: false, reason: `No installed package provides the name ${name}. ` +
            `A package does with the name ${own} in its package.json, or in its tsonic.json if it is written in Tsonic.` });
    }
    assert.match(find("fs", at).reason, /node-types\/fs\.d\.ts/);
});

test("a Node description is local to each importing package", context => {
    const parent = host(context), child = join(parent, "nested");
    mkdirSync(join(child, "node-types"), { recursive: true });
    writeFileSync(join(child, "package.json"), '{"type":"module","private":true}');
    assert.equal(find("fs", child).found, false);
    writeFileSync(join(child, "node-types/fs.d.ts"), "export function existsSync(path: string): true;");
    const uses = [parent, child].map(folder => ({ library: find("fs", folder), names: ["existsSync"] }));
    const rows = describe(parent, uses, []);
    assert.equal(rows.length, 2);
    assert.notEqual(rows[0].instance, rows[1].instance);
    assert.notEqual(rows[0].content, rows[1].content);
    for (const row of rows) assert.equal(row.module, "node:fs");
});

test("two packages with one name are two libraries, also with one version", context => {
    for (const version of ["2.0.0", "1.0.0"]) {
        const at = project(context, { ...one("export interface Box { open(): number } export declare function f(): Box;"),
            "node_modules/user": { name: "user", version: "1.0.0", types: "export {};" },
            "node_modules/user/node_modules/sample": { name: "sample", version, types: "export interface Box { open(): string } export declare function f(): Box;" } });
        const uses = [at, join(at, "node_modules/user")].map(from => ({ library: find("sample", from), names: ["f"] }));
        const answer = describe(at, uses, ["open"]), [a, b] = answer;
        assert.equal(answer.length, 2);
        assert.deepEqual([short(a)[1], short(b)[1]], ["class Box { open(): float64; }", "class Box { open(): string; }"]);
        assert.deepEqual([a.instance, b.instance], ["sample@1.0.0:node_modules/sample", `sample@${version}:node_modules/user/node_modules/sample`]);
        assert.notEqual(a.content, b.content);
        assert.equal(new Set([...a.items, ...b.items].map(row => row.id)).size, 4);
    }
});

test("inputs that can be left out, and any number of inputs", context => {
    const answer = sample(context, "export declare function f(a: string, b?: number): void; export declare function g(...all: string[]): string;", ["f", "g"]);
    assert.deepEqual(short(answer), ["function f(a: string): void;", "function f(a: string, b: float64): void;", "function g(...all: Slice<string>): string;"]);
});

test("one input for any number of values, beside other signatures", context => {
    const answer = sample(context, `
        export declare class Left { left(): void } export declare class Right { right(): void }
        export declare function mixed(...all: (string | number | null)[]): void;
        export declare function run(first: string, ...calls: ((text: string) => void)[]): void;
        export declare function first<T>(...all: T[]): T;
        export declare function two(...all: string[]): string; export declare function two(...all: number[]): number;
        export declare function short(a: number): string; export declare function short(...all: number[]): number;
        export declare function long(...all: string[]): string; export declare function long(a: string, b: string): number; export declare function long(a: number): number;
        export declare function word(a: "end"): [number]; export declare function word(...all: string[]): string;
        export declare function sides(...all: (Left | Right)[]): void;
        export declare function none(a: string, ...all: symbol[]): void;`, ["mixed", "run", "first", "two", "short", "long", "word", "sides", "none", "Left", "Right"], ["left", "right"]), all = short(answer);
    const of = name => all.filter(text => new RegExp("^function " + name + "\\W").test(text)).map(text => text.slice(9));
    assert.deepEqual(of("mixed"), ["mixed(...all: Slice<(string | float64) | null>): void;"]);
    assert.deepEqual(of("run"), ["run(first: string, ...calls: owned<((text: string) => void)[]>): void;"]);
    assert.deepEqual(of("first"), ["first(): Unknown;", "first<T>(...all: Slice<T>): T;"]);
    assert.deepEqual(of("two"), ["two(): string;", "two(...all: Slice<string>): string;", "two(...all: Slice<float64>): float64;"]);
    assert.deepEqual(of("short"), ["short(a: float64): string;", "short(...all: Slice<float64>): float64;"]);
    assert.deepEqual(of("long"), ["long(...all: Slice<string>): string;", "long(a: float64): float64;"]);
    assert.deepEqual(of("word"), ["word(...all: Slice<string>): string;"]);
    assert.deepEqual([of("sides").length, of("sides")[1]], [127, "sides(all0: Left): void;"]);
    assert.deepEqual(of("none"), ["none(a: string): void;"]);
    assert.deepEqual(reasons(answer).filter(([name]) => name === "word"), [["word", 1, "the result is a tuple"]]);
});

test("a rest with a tuple has the places of the tuple", context => {
    const answer = sample(context, `
        export declare function join(...parts: [string, string]): string;
        export declare function named(a: number, ...rest: [first: string, second?: boolean]): void;
        export declare function both(...x: [string] | [number, string]): void;
        export declare function tail(...x: [boolean, ...string[]]): void;
        export declare function late(a?: string, ...x: [number]): void;
        export declare function same(a1: string, ...a: string[]): void;
        export declare function any(...x: any): void;`, ["join", "named", "both", "tail", "late", "same", "any"]), all = short(answer);
    const of = name => all.filter(text => text.startsWith("function " + name + "("));
    assert.deepEqual(of("join"), ["function join(parts0: string, parts1: string): string;"]);
    assert.deepEqual(of("named"), ["function named(a: float64, first: string): void;", "function named(a: float64, first: string, second: boolean): void;"]);
    assert.deepEqual(of("both"), ["function both(x0: string): void;", "function both(x0: float64, x1: string): void;"]);
    assert.deepEqual(of("tail"), ["function tail(x0: boolean, ...x: Slice<string>): void;"]);
    assert.deepEqual(of("late"), ["function late(a: string | null, x0: float64): void;"]);
    assert.deepEqual(of("same"), ["function same(a1: string, ...a: Slice<string>): void;"]);
    assert.deepEqual(of("any"), ["function any(...x: Slice<Unknown>): void;"]);
    assert.deepEqual(answer.omitted, []);
});

test("a rest whose number of places is not known is left out, and later signatures cannot pass over it", context => {
    const answer = sample(context, `
        export declare function f(...x: [...string[], number]): string;
        export declare function f(x: number): number;
        export declare function g<T extends unknown[]>(name: string, ...x: [...T, number]): T;
        export declare function g(x: number): number;
        export declare function g(x: string): number;
        export declare function h(...parts: [string, bigint]): void;
        export declare function h(a: string, b: string): void;`, ["f", "g", "h"]);
    assert.deepEqual(short(answer), ["function g(x: float64): float64;", "function h(a: string, b: string): void;"]);
    const number = [{ text: "float64", kind: "number", values: null }], text = [{ text: "string", kind: "text", values: null }];
    assert.deepEqual(answer.omitted.map(row => [row.name, row.inputs, row.reason]), [
        ["f", null, "the number of inputs in x is not known"],
        ["f", [number], "an earlier signature can take the same inputs"],
        ["g", null, "the number of inputs in x is not known"],
        ["g", [text], "an earlier signature can take the same inputs"],
        ["h", [text, [{ kinds: [], native: "bigint" }]], "the input parts1 can be bigint"]]);
});

test("an input named this has to fit the object that the output calls with", context => {
    const answer = sample(context, `
        export declare function prefix(this: { label: string }, x: string): string;
        export declare function prefix(x: string): number;
        export declare function free(this: void, x: string): string;
        export declare function loose(this: unknown): string;
        export declare function value(): (this: { label: string }) => void;
        export declare function open(): (this: void) => void;
        export declare function pair(): (...x: [string, number]) => void;
        export declare function many(): (...x: [...string[], number]) => void;
        export declare function on(call: (this: { label: string }, x: string) => void): void;
        export declare function each(call: (...x: [string, number?]) => void): void;
        export declare class Box { constructor(); own(this: Box): void; self(this: this): void; other(this: { label: string }): void;
            free(this: void): void; maybe?(): void; static make(this: typeof Box): Box; static bad(this: { label: string }): void }`,
    ["prefix", "free", "loose", "value", "open", "pair", "many", "on", "each", "Box"], ["own", "self", "other", "free", "maybe", "make", "bad"]);
    assert.deepEqual(short(answer), ["function free(x: string): string;", "function loose(): string;", "function open(): () => void;",
        "function pair(): (x0: string, x1: float64) => void;", "function on(call: owned<(x: string) => void>): void;",
        "function each(call: owned<(x0: string, x1: float64 | null) => void>): void;",
        "class Box { constructor(); static make(): Box; own(): void; self(): void; free(): void; maybe(value: owned<(() => void) | null>): void; }"]);
    const receiver = "it needs an object of the type { label: string; }", text = [{ text: "string", kind: "text", values: null }];
    assert.deepEqual(answer.omitted.map(row => [row.name, row.inputs, row.reason]), [
        ["prefix", [text], receiver], ["value", [], "the result is a function that needs an object of the type { label: string; }"],
        ["many", [], "the result is a function whose number of inputs is not known"], ["bad", [], receiver], ["other", [], receiver],
        ["maybe", [], "it is a method that the object can lack"]]);
});

test("an earlier signature takes its calls", context => {
    const answer = sample(context, `
        export declare function f(kind: "a"): number;
        export declare function f(kind: "a" | "b"): string;
        export declare function f(kind: string): boolean;
        export declare function g(x: { deep: { value: [string] } }): void;
        export declare function g(x: string): string;
        export declare function h(x: any): number;
        export declare function h(x: string): string;
        export declare function i<T>(x: T): T;
        export declare function i(x: string): number;`, ["f", "g", "h", "i"]);
    // The second f is left with "b", and has the same inputs as the first one.
    assert.deepEqual(short(answer), ["function f(kind: string): float64;", "function g(x: string): string;", "function h(x: Unknown): float64;", "function i<T>(x: T): T;"]);
    assert.deepEqual(answer.facts.filter(row => row[0] === "stateText").map(row => row.slice(2)), [[0, "a"]]);
    assert.deepEqual(answer.omitted.map(row => [row.name, row.inputs, row.reason]), [
        ["f", [[{ text: "string", kind: "text", values: ["b"] }]], "another signature has the same inputs in Tsonic"],
        ["g", [[{ kinds: ["object"], native: "{ deep: { value: [string]; }; }" }]], "the input x can be { deep: { value: [string]; }; }"],
        ["i", [[{ text: "string", kind: "text", values: null }]], "an earlier signature can take the same inputs"]]);
});

test("null is a value of its own for the first signature that takes it", context => {
    const answer = sample(context, `
        export declare function f(x: null): [number, number];
        export declare function f(x: string | null): string;
        export declare function g(x: null): number;
        export declare function g(x: undefined): string;
        export declare function g(x: void): string;
        export declare function h(x: number | null): number;
        export declare function h(x: string | null): string;
        export declare function i(x: string | null): string;
        export declare function i(x: null, y?: number): [number];
        export declare function j(x: "a" | null, y: null): number;
        export declare function j(x: "a" | "b" | null, y: string | null): string;
        export declare function k(x?: null): number;
        export declare function l(x: null): number;
        export declare function l(x: "a" | null): string;`, ["f", "g", "h", "i", "j", "k", "l"]);
    assert.deepEqual(short(answer), ["function f(x: string): string;", "function h(x: float64 | null): float64;", "function h(x: string): string;",
        "function i(x: string): string;", "function k(): float64;", "function l(x: string): string;"]);
    const none = [{ kinds: ["null"], native: "null" }], can = "the input x can be null";
    assert.deepEqual(answer.omitted.map(row => [row.name, row.inputs, row.reason]), [
        ["f", [none], can], ["g", [none], can], ["i", [none], can], ["i", [none, [{ text: "float64", kind: "number", values: null }]], can],
        ["j", [[{ text: "string | null", kind: "text", values: ["a"] }], none], "the input y can be null"],
        // The first j receives some pairs of these values. That is no part of one input.
        ["j", [[{ text: "string | null", kind: "text", values: ["a", "b"] }], [{ text: "string | null", kind: "text", values: null }]], "an earlier signature can take the same inputs"],
        ["k", [none], can], ["l", [none], can]]);
});

test("a signature with the same inputs in Tsonic is left out with its own values", context => {
    const answer = sample(context, `
        export declare function f(x: "a"): string;
        export declare function f(x: "b"): [number, number];
        export declare function f(x: "c"): number;
        export declare function g(event: "end", call: () => void): string;
        export declare function g(event: "data", call: (text: string) => void): string;
        export declare function g(event: string, call: () => void): number;
        export declare function h(call: (error: Error) => void): string;
        export declare function h(call: (error: TypeError & { code: number }) => void): number;`, ["f", "g", "h"]);
    assert.deepEqual(short(answer), ["function f(x: string): string;", "function g(event: string, call: owned<() => void>): string;",
        "function g(event: string, call: owned<(text: string) => void>): string;", "function h(call: owned<(error: Error) => void>): string;"]);
    const text = value => [[{ text: "string", kind: "text", values: [value] }]];
    // A call of g with another text is refused, because the texts of the first signature are known. The second h would refuse the calls of the first.
    assert.deepEqual(answer.omitted.map(row => [row.name, row.inputs, row.reason]), [
        ["f", text("b"), "the result is a tuple"], ["f", text("c"), "another signature has the same inputs in Tsonic"]]);
});

test("signatures are tried in the order of TypeScript", context => {
    const answer = sample(context, `
        export declare function f(x: string): string;
        export declare function f(x: "end"): [number];
        export declare function g(x: string): string;
        export declare function g(x: "end"): number;
        export declare function h(x: "end" | null): number;
        export declare function h(x: string): string;
        export declare function i(x: "end", call: () => void): number;
        export declare function i(x: string, call: (part: string) => void): number;
        export declare function j(x: \`on\${string}\`): number;
        export declare function j(x: string): string;
        export declare function k(x: { name: string; size?: number }): number;
        export declare function k(x: { name: string }): string;`, ["f", "g", "h", "i", "j", "k"]);
    assert.deepEqual(short(answer).filter(text => text.startsWith("function")), ["function f(x: string): string;", "function g(x: string): float64;", "function h(x: string | null): float64;", "function h(x: string): string;",
        "function i(x: string, call: owned<() => void>): float64;", "function i(x: string, call: owned<(part: string) => void>): float64;", "function k(x: k_x): float64;"]);
    const text = values => [[{ text: "string", kind: "text", values }]];
    assert.deepEqual(answer.omitted.filter(row => row.name !== "k").map(row => [row.name, row.inputs, row.reason]), [["f", text(["end"]), "the result is a tuple"],
        ["h", text(["end"]), "an earlier signature takes these values"], ["j", [[{ kinds: ["text"], native: "`on${string}`" }]], "the input x can be `on${string}`"],
        ["j", text(null), "an earlier signature can take the same inputs"]]);
    assert.deepEqual(answer.omitted.filter(row => row.name === "k").map(row => row.reason), ["an earlier signature can take the same inputs"]);
    assert.deepEqual(answer.links.filter(row => ["f", "g"].includes(row.name)).map(row => row.signature), [0, 1]);
});

test("a function that never returns stays one", context => {
    const answer = sample(context, `
        export declare function f(run: () => never): never;
        export declare function f(run: () => void): void;
        export declare function g(run: () => never): string;
        export declare function h(run: () => string | never): void;`, ["f", "g", "h"]);
    assert.deepEqual(short(answer), ["function f(run: owned<() => never>): never;", "function f(run: owned<() => void>): void;", "function g(run: owned<() => never>): string;",
        "function h(run: owned<() => string>): void;"]);
    const [never, normal] = answer.items, ends = answer.facts.filter(row => row[4] === "ends");
    assert.deepEqual([ends.map(row => row[1]), ends.some(row => row[1] === normal.id)], [[never.id], false]);
});

test("what has no form is left out with its reason and its inputs", context => {
    const answer = sample(context, `
        export declare function f(a: string, call: { (x: string): void; (x: number): void }): void;
        export declare function g(): string | "a" | [number];
        export declare function h(): { [key: string]: number };
        export declare function i(x: bigint | string, y: number): void;
        export declare function j(): { a: string } | { b: string };
        export declare function k<T>(x: T): T | null;
        export declare enum E { A }
        export declare namespace N { const x: number }`, ["f", "g", "h", "i", "j", "k", "E", "N", "none"]);
    assert.deepEqual(short(answer), ["function i(x: string, y: float64): void;", "function k<T>(x: T): T | null;"]);
    assert.deepEqual(answer.omitted.map(({ id, ...row }) => row), [
        { owner: null, name: "f", reason: "the input call can be { (x: string): void; (x: number): void; }",
            inputs: [[{ text: "string", kind: "text", values: null }], [{ kinds: ["function"], native: "{ (x: string): void; (x: number): void; }" }]] },
        { owner: null, name: "g", reason: "the result is a tuple", inputs: [] },
        { owner: null, name: "h", reason: "the result is an object with any keys", inputs: [] },
        { owner: null, name: "i", reason: "the input x can be bigint", inputs: [[{ kinds: [], native: "bigint" }], [{ text: "float64", kind: "number", values: null }]] },
        { owner: null, name: "j", reason: "the result is a union of types that cannot be told apart", inputs: [] },
        { owner: null, name: "E", reason: "an enumeration", inputs: null }, { owner: null, name: "N", reason: "a namespace", inputs: null }]);
    assert.deepEqual(answer.absent, ["none"]);
});

test("a class is a handle with the members that a program names", context => {
    const types = `export declare class Base { id(): number }
        export declare class Box extends Base { private constructor(x: number); private hidden: string; protected own: string; size: number;
            readonly label: string | undefined; get far(): number; open(): Box; close(force?: boolean): void; other(): string; parent(): Base; maybe?(): void }
        export declare function make(): Box; export declare function use(x: Box, y: Base): void;`;
    const members = ["size", "label", "open", "close", "hidden", "own", "far", "parent", "maybe", "id"], answer = sample(context, types, ["make", "use", "Box"], members);
    assert.deepEqual(short(answer), ["function make(): Box;", "function use(x: Box, y: Base): void;", "class Box { size(): float64; size(value: float64): void; "
        + "label(): string | null; far(): float64; open(): Box; close(): void; close(force: boolean): void; parent(): Base; "
        + "maybe(value: owned<(() => void) | null>): void; id(): float64; }", "class Base { id(): float64; }"]);
    assert.deepEqual(reasons(answer), [["constructor", null, "no constructor that a program can call"], ["maybe", 0, "it is a method that the object can lack"]]);
    const more = sample(context, types, ["make", "use", "Box"], [...members, "other"]), ids = answer => answer.items[2].members.map(row => row.id);
    assert.ok(ids(answer).every(id => ids(more).includes(id)));
    assert.equal(ids(more).length, ids(answer).length + 1);
});

test("a type parameter with a bound stands for the bound", context => {
    const answer = sample(context, `
        export declare function f<T extends string | number>(x: T): T;
        export declare function g<T extends { size: number }>(x: T): T;
        export declare class Store<K extends string, V extends {}> { constructor(); set(key: K, value: V): this; keys(): K[]; get(key: string): V | undefined }`,
    ["f", "g", "Store"], ["set", "keys", "get"]);
    assert.deepEqual(short(answer), ["function f(x: string): string | float64;", "function f(x: float64): string | float64;", "function g(x: g_x): g_result;",
        "class g_x { size: float64; constructor(size: float64); }", "class g_result {  }", "class Store { constructor(); set(key: string, value: Unknown): Store; keys(): string[]; get(key: string): Unknown; }"]);
    assert.deepEqual(reasons(answer), []);
    const bounded = sample(context, `export declare class Moment<K extends string> { set(key: K): this; keys(): K[]; same(): Moment<"a"> }`, ["Moment"], ["set", "keys", "same"]);
    assert.deepEqual(short(bounded), ["class Moment { constructor(); keys(): string[]; same(): Moment; }"]);
    assert.deepEqual(reasons(bounded), [["set", 1, "the input key can be K"]]);
});

test("options are plain data, and only the fields that are set are passed", context => {
    const answer = sample(context, `
        export interface Options { recursive?: boolean; mode?: "fast" | "slow"; count: number; kind: "fixed"; done?: () => void; name?: string | null; big?: bigint; nothing?: undefined }
        export interface Bad { call: { deep: bigint } }
        export interface Reader { read(): string; size?: number }
        export declare function run(options?: Options): void;
        export declare function bad(x: Bad): void;
        export declare function use(x: Reader): void;`, ["run", "bad", "use"], ["recursive", "mode", "done", "name", "big", "nothing"]);
    assert.deepEqual(short(answer), ["function run(): void;", "function run(options: owned<Options>): void;",
        "class Options { recursive: boolean | null; mode: string | null; count: float64; done: (() => void) | null; name: string | null; constructor(count: float64); }"]);
    const field = answer.items.at(-1).members.find(row => row.name === "mode");
    assert.deepEqual(answer.facts.filter(row => row[0] === "stateText"), [["stateText", field.id, 0, "fast"], ["stateText", field.id, 0, "slow"]]);
    assert.deepEqual(reasons(answer), [["bad", 1, "the input x can be Bad"], ["use", 1, "the input x can be Reader"], ["big", null, "bigint"], ["nothing", null, "a field that is always empty"]]);
    assert.deepEqual(answer.links.find(row => row.kind === "data").fields.map(row => [row.name, row.optional, row.fixed]), [["recursive", true, undefined],
        ["mode", true, undefined], ["count", false, undefined], ["kind", false, "fixed"], ["done", true, undefined], ["name", true, undefined]]);
});

test("Node descriptions offer every fixture signature", context => {
    const answer = wanted(host(context), Object.entries(needed).map(([name, calls]) => [name, Object.keys(calls)]), members);
    for (const [name, calls] of Object.entries(needed)) {
        const row = answer.find(row => row.module === "node:" + name);
        for (const [called, all] of Object.entries(calls)) for (const inputs of all) {
            assert.ok(row.items.some(item => item.text.startsWith("export declare function " + called + "(" + inputs + ")")), name + " " + called + "(" + inputs + ")");
        }
    }
    const all = answer.flatMap(row => row.items), named = (module, name) => short(answer.find(row => row.module === module)).find(text => text.startsWith("class " + name + " "));
    assert.equal(all.length < 300, true, "the number of declarations: " + all.length);
    for (const part of ["size(): float64;", "mtimeMs(): float64;", "isFile(): boolean;", "isDirectory(): boolean;", "isSymbolicLink(): boolean;"]) assert.ok(named("node:fs", "Stats").includes(part), part);
    assert.ok(named("node:fs", "RmOptions").includes("force: boolean | null; ") && named("node:fs", "RmOptions").includes("recursive: boolean | null; "));
    assert.ok(named("node:child_process", "SpawnSyncReturns_string_Object").includes("stdout(): string;"));
    assert.ok(answer.find(row => row.module === "node:fs/promises").refers.some(row => row.name === "Stats"));
    const { facts, items } = answer.find(row => row.module === "node:process"), exit = items.find(row => row.name === "exit");
    assert.ok(facts.some(row => row[1] === exit.id && row[4] === "ends" && row[5] === "no"));
});

// Every described call is written in TypeScript with the types of its link, which has to take the signature that the link names.
function taken(at, uses, members) {
    const libraries = uses.map(([name, names]) => ({ library: find(name, at), names })), answer = describe(at, libraries, members), links = new Map(answer.flatMap(row => row.links).map(row => [row.id, row]));
    const lines = [], expected = [];
    for (const row of answer) for (const item of row.items.filter(item => item.members === undefined)) {
        const link = links.get(item.id), { access } = link;
        if (link.kind !== "function") continue;
        const target = access.how === "named" ? `(await import(${JSON.stringify(access.module)}))[${JSON.stringify(access.name)}]`
            : `(await import(${JSON.stringify(access.module)})).default${access.how === "member" ? `[${JSON.stringify(access.name)}]` : ""}`;
        // One call with everything that each input can be, one for each part of it, and one with a written text.
        const types = link.types.map(list => list.map(type => type.replace(/import\("(\/[^"]+)"/g, 'import("$1.js"'))), spread = index => link.inputs[index].kind === "spread";
        const value = (type, index) => spread(index) ? `...null! as (${type})` : `null! as (${type})`, whole = types.map((list, index) => value(list.join(" | "), index));
        const single = (type, index) => type === "null" || type === "undefined" ? type : value(type, index);
        const written = types.map((list, index) => list.includes("string") ? '"some text"' : whole[index]);
        for (const values of new Set([whole, written, ...types.flatMap((list, index) => list.map(type => whole.with(index, single(type, index))))].map(row => row.join(", ")))) {
            lines.push(`void ${target}(${values});`);
            expected.push([item.text + " with " + values, link.signature]);
        }
    }
    const file = join(at, "taken.mts"), options = { ...settings, paths: { "node:*": [join(at, "node-types", "*.d.ts")] } };
    const base = ts.createCompilerHost(options), source = `type T = string;\n` + lines.join("\n") + "\nexport {};\n";
    const program = ts.createProgram([file], options, { ...base, fileExists: path => path === file || base.fileExists(path),
        getSourceFile: (path, ...rest) => path === file ? ts.createSourceFile(path, source, options.target, true) : base.getSourceFile(path, ...rest) });
    const tree = program.getSourceFile(file), checker = program.getTypeChecker();
    assert.deepEqual(program.getSemanticDiagnostics(tree).map(row => source.slice(row.start, row.start + 150) + ": " + ts.flattenDiagnosticMessageText(row.messageText, "\n")), []);
    const calls = tree.statements.slice(1, -1).map(row => row.expression.expression);
    for (const [index, call] of calls.entries()) {
        const all = checker.getTypeAtLocation(call.expression).getCallSignatures().map(row => row.declaration);
        assert.equal(all.indexOf(checker.getResolvedSignature(call).declaration), expected[index][1], expected[index][0]);
    }
    return calls.length;
}

test("TypeScript takes the same signatures of Node's modules", context => {
    const more = { fs: ["openSync", "closeSync", "accessSync", "chmodSync", "readlinkSync", "truncateSync", "watch", "readFile", "stat"], crypto: ["getHashes", "createHmac", "scryptSync"],
        child_process: ["execFileSync", "spawn"] };
    const uses = Object.entries(needed).filter(([name]) => name !== "process").map(([name, calls]) => [name, [...Object.keys(calls), ...more[name] ?? []]]);
    assert.ok(taken(host(context), uses, members) > 150);
});

test("TypeScript takes the same signatures of packages", context => {
    const uses = [["texts", ["increase", "split", "show", "read", "sum", "waiting", "failing", "compile", "rule", "check", "longest"]], ["tree", ["grow", "walk", "same"]]];
    assert.equal(taken(installed(context), uses, ["enter", "upper", "as", "limit"]), 29);
});

test("a type is described in its module, and every name of a text is known there", context => {
    const answer = wanted(installed(context), packages, fields), known = new Set(["string", "float64", "boolean", "void", "never", "Unknown", "Slice", "uint8", "owned", "Task", "Error", "ImplicitlyCopyable"]);
    assert.deepEqual(answer.map(row => [row.native, row.refers.map(item => item.name), row.passes.map(item => item.name)]), [["texts/index.d.ts", [], []],
        ["page/lib/index.d.ts", ["Token_Object"], []], ["tree/made/index.d.ts", ["Node_Object", "Walk"], ["Node", "Walker"]], ["tree/made/types.d.ts", [], []]]);
    const ids = new Set(answer.flatMap(row => row.items).flatMap(row => [row, ...row.members ?? []]).map(row => row.id));
    assert.equal(ids.size, answer.flatMap(row => row.items).flatMap(row => [row, ...row.members ?? []]).length);
    const left = answer.flatMap(row => row.omitted.map(item => item.id));
    assert.equal(new Set([...ids, ...left]).size, ids.size + left.length);
    for (const row of answer) {
        for (const other of [...row.refers, ...row.passes]) assert.ok(ids.has(other.id), other.name);
        for (const fact of row.facts) assert.ok(ids.has(fact[1]), fact.join(" "));
        const source = row.items.map(item => item.members === undefined ? item.text : item.text + " {\n" + item.members.map(one => one.text).join("\n") + "\n}").join("\n");
        const tree = ts.createSourceFile("module.d.ts", source, ts.ScriptTarget.ESNext, true);
        assert.deepEqual(tree.parseDiagnostics.map(row => row.messageText), []);
        const names = new Set([...row.items.map(item => item.name), ...row.refers.map(item => item.name)]);
        (function visit(node, open) {
            const inner = node.typeParameters === undefined ? open : [...open, ...node.typeParameters.map(item => item.name.text)];
            // The names behind the type are inputs.
            if (ts.isTypeReferenceNode(node) && node.typeName.text === "origins") { visit(node.typeArguments[0], inner); return; }
            if (ts.isTypeReferenceNode(node)) assert.ok(known.has(node.typeName.text) || names.has(node.typeName.text) || inner.includes(node.typeName.text), node.typeName.text);
            node.forEachChild(child => visit(child, inner));
        })(tree, []);
    }
    assert.deepEqual(answer[0].absent, ["none"]);
});
