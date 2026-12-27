import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import test from "node:test";
import { compile, exercise, run, text, write } from "../support/project.mjs";

const args = [resolve("node_modules/typescript/bin/tsc"), "--ignoreConfig", "--strict", "--noEmit", "--module", "nodenext", "--target", "esnext", "--pretty", "false"];

const main = `import { Bag, File } from "./native";
export { twice as double } from "./other";
/** Private source comment. */
export type Row = { grams: uint32, name: string | null };
export function grams(row: Row): uint32 { return row.grams; }
export function bits(a: uint64, b: float32): boolean { return b > 0; }
export function fixed(a: int32[2]): void {}
export function list(a: int32[]): void {}
export function bytes(a: uint8[], b: uint8[2]): void {}
export function maps(a: Map<string, int32>, b: Set<int32>): void {}
export function consume(f: (a: int32) => string): string { return f(1); }
export function choose(a: string | int32 | null): void {}
export function update(n: mut<int32>): void { n += 1; }
export async function later(): Task<int32> { return 3; }
export function* values(): Sequence<int32> { yield 1; }
export async function* lines(): AsyncSequence<string> { yield "a"; }
class Box implements Reader {
    size: int32;
    constructor() { this.size = 1; }
    read(): int32 { return this.size; }
}
export function box(): Box { return new Box(); }
interface Reader { read(): int32; }
export function reader(a: Reader): int32 { return a.read(); }
export function lower(a: mut<int32>, b: mut<int32>): mut<int32, a | b> {
    if (a < b) return a;
    return b;
}
export function maybe(x: string | null): string | null { return x; }
export function returned(): Reader { return new Box(); }
export function shifted(f: (a: mut<int32>) => void, n: mut<int32>): void { f(n); }
export function record(a: { name: string, size: int32 }): void {}
export function slice(a: Slice<int32>): void {}
export function bag(): Bag { return new Bag(); }
export function file(): File { return new File(); }
export function useBag(a: Bag): void {}
export function force(a: mut<int32>, b: mut<int32>): void { let p: mut<int32> = lower(a, b); p += 1; }
export function ignored(): void {}
`;

const expected = `export type Row = { grams: number; name: null | string; };
export declare function double(a: bigint): bigint;
export declare function grams(row: Row): number;
export declare function bits(a: bigint, b: number): boolean;
export declare function fixed(a: globalThis.Array<number> & { readonly length: 2 }): void;
export declare function list(a: globalThis.Array<number>): void;
export declare function bytes(a: { data: globalThis.Uint8Array; count: number }, b: globalThis.Uint8Array & { readonly length: 2 }): void;
export declare function maps(a: globalThis.Map<string, { key: string; value: number }>, b: globalThis.Set<number>): void;
export declare function consume(f: ((arg0: number) => string)): string;
export declare function choose(a: null | string | number): void;
export declare function update<$Key0 extends string | number>(n: globalThis.Record<$Key0, number>, $key0: $Key0): void;
export declare function later(): globalThis.Promise<number>;
export declare function values(): globalThis.Generator<number, void, unknown>;
export declare function lines(): globalThis.AsyncIterable<string>;
export declare function box(): { size: number; };
export declare function reader(a: /* Obtain from the library. The caller cannot build the dispatch table. */ import("./handles.js").Reader$2 & { readonly value: unknown; read: unknown /* dispatch requires the concrete receiver */; }): number;
export declare function lower<$Key0 extends string | number, $Key1 extends string | number>(a: globalThis.Record<$Key0, number>, $key0: $Key0, b: globalThis.Record<$Key1, number>, $key1: $Key1, $keys: (string | number | null)[]): object;
export declare function maybe(x: null | string): null | string;
export declare function returned(): /* Obtain from the library. The caller cannot build the dispatch table. */ import("./handles.js").Reader$2 & { readonly value: unknown; read: unknown /* dispatch requires the concrete receiver */; };
export declare function shifted<$Key1 extends string | number>(f: (<$Key0 extends string | number>(arg0: globalThis.Record<$Key0, number>, $key0: $Key0) => void), n: globalThis.Record<$Key1, number>, $key1: $Key1): void;
export declare function record(a: { name: string; size: number; }): void;
export declare function slice(a: { data: globalThis.Array<number>; start: number; count: number }): void;
export declare function bag(): import("./handles.js").Bag$3;
export declare function file(): import("./handles.js").File$4;
export declare function useBag(a: import("./handles.js").Bag$3): void;
export declare function force<$Key0 extends string | number, $Key1 extends string | number>(a: globalThis.Record<$Key0, number>, $key0: $Key0, b: globalThis.Record<$Key1, number>, $key1: $Key1): void;
`;

const client = `import * as api from "example";
import { double, type Row } from "./out/module0.mjs";
const row: Row = { grams: 5, name: null };
const total: number = api.grams(row);
const twice: bigint = double(3n);
const price: Promise<number> = api.later();
const names: AsyncIterable<string> = api.lines();
const values: Iterable<number> = api.values();
const size: number = api.box().size;
api.reader(api.returned());
api.useBag(api.bag());
api.consume(x => x.toString());
api.maps(new Map([["one", { key: "one", value: 1 }]]), new Set([1]));
api.list([1, 2]);
api.fixed([1, 2]);
api.lower([1], 0, { size: 3 }, "size", []);
api.update({ value: 5 }, "value");
api.shifted((cell, key) => { cell[key] += 1; }, [1], 0);
api.choose(null);
`;

const wrong = `import * as api from "example";
api.double(3);
api.grams({ grams: false, name: null });
api.useBag(api.file());
api.update({ n: "no" }, "n");
api.ignored();
api.box().read();
`;

test("selected library declarations agree with direct and package imports", () => {
    const handle = { category: "handle", identity: true };
    const ctor = { fails: true, reenters: false, thread: "any", requires: "nothing", inputs: [] };
    const names = ["double", "grams", "bits", "fixed", "list", "bytes", "maps", "consume", "choose", "update", "later",
        "values", "lines", "box", "reader", "lower", "maybe", "returned", "shifted", "record", "slice", "bag", "file", "useBag", "force"];
    const output = compile({
        "main.ts": main,
        "other.ts": "export function twice(a: int64): int64 { return a * 2; }",
        "native.ts": "export declare class Bag implements ImplicitlyCopyable { constructor(); } export declare class File implements ImplicitlyCopyable { constructor(); }",
        "native.rules.json": JSON.stringify({ Bag: handle, "Bag.constructor": ctor, File: handle, "File.constructor": ctor }),
        "native.mjs": "export class Bag {} export class File {}",
    }, { names });
    const { cwd, manifest } = output;
    assert.deepEqual(manifest.exports.map(row => row.name), names);
    assert.equal(text(output, "module0.d.ts"), expected);
    assert.equal(readFileSync(join(cwd, "package.json"), "utf8"), '{"type":"module","private":true}');
    exercise(output, `
        assert.equal(api.double(4n), 8n);
        assert.equal(api.reader(api.returned()), 1);
        assert.equal(api.box().read, undefined);
        const a = [3], b = { n: 1 }, key = [];
        const base = api.lower(a, 0, b, "n", key);
        api.update(base, key[0]);
        assert.equal(b.n, 2);
    `);
    const entry = manifest.exports[0];
    const root = { types: "./out/" + entry.types, import: "./out/" + entry.module };
    writeFileSync(join(cwd, "package.json"), JSON.stringify({ name: "example", type: "module", exports: { ".": root } }));
    write(cwd, "client.mts", client);
    run(cwd, [...args, "client.mts"]);
    write(cwd, "wrong.mts", wrong);
    const errors = run(cwd, [...args, "wrong.mts"], { status: 2 }).stdout;
    assert.deepEqual([...errors.matchAll(/^wrong.mts\((\d+),/gm)].map(m => Number(m[1])), [2, 3, 4, 5, 6, 7]);
});

test("each root keeps its own aliases, including records used only in declarations", () => {
    const names = ["show", "raise"];
    const result = compile({
        "a.ts": `export type Units = { value: int32 };
            export type Unused = { note: string };
            export function show(x: Units): int32 { return x.value; }
            export function raise($key0: mut<int32>): void { $key0 += 1; }`,
        "b.ts": `export { show as display, type Units as Cost } from "./a";
            export function raw(x: Unknown): void {}`,
    }, { names, settings: { targets: { js: { exports: { "a.ts": names, "b.ts": ["display", "raw"] } } } } });
    assert.match(text(result, "module0.d.ts"), /export type Unused = \{ note: string; \};/);
    assert.match(text(result, "module1.d.ts"), /display\(x: Cost\): number;/);
    assert.match(text(result, "module1.d.ts"), /raw\(x: unknown \/\* opaque JavaScript value \*\//);
    write(result.cwd, "both.mts", `import { show, raise, type Units, type Unused } from "./out/module0.mjs";
        import { display, type Cost } from "./out/module1.mjs";
        const amount: Cost = { value: 3 };
        const units: Units = amount;
        const note = (a: Unused): string => a.note;
        raise(units, "value");
        display(units);
        show(amount);`);
    run(result.cwd, [...args, "both.mts"]);
});

// Includes strict bindings, primitive types, type operators and contextual words.
// Tsonic rejects the default export in the frontend.
const words = `arguments eval globalThis undefined constructor break case catch class const continue debugger delete do else
enum export extends false finally for function if import in instanceof new null return super switch this throw true try
typeof var void while with implements interface let package private protected public static yield abstract accessor as asserts
assert any async await boolean declare get infer intrinsic is keyof module namespace never out readonly require number object
satisfies set string symbol type unique unknown using from global bigint override of defer`.split(/\s+/);

test("a keyword can name both a type and a function, including in references", () => {
    const other = words.map((word, i) => word === "as" ? words.indexOf("from") : word === "from" ? words.indexOf("as") : i);
    const library = words.map((_, i) => `export type T${i} = { field${i}: boolean };
        export function fn${i}(x: T${other[i]}): T${other[i]} { return x; }`).join("\n");
    const root = words.map((word, i) => `export { type T${i} as ${word}, fn${i} as ${word} } from "./lib";`).join("\n");
    const output = compile({ "main.ts": root, "lib.ts": library }, { names: words });
    const entry = output.manifest.exports[0];
    const calls = words.map((word, i) => {
        const name = words[other[i]];
        return `const v${i}: api.${name} = api.${word}({ field${other[i]}: true });
            const b${i}: boolean = v${i}.field${other[i]};`;
    });
    write(output.cwd, "words.mts", [`import * as api from "./out/${entry.module}";`, ...calls].join("\n"));
    run(output.cwd, [...args, "words.mts"]);
});

test("re-exported as and from aliases without a function of the same name", () => {
    const output = compile({
        "main.ts": 'export { type type as as } from "./words.js"; export { type as from } from "./words.js"; export function main(): void {}',
        "words.ts": "export type type = boolean; export type as = boolean; export function from(): type { return true; } export function type(): type { return true; } export function as(): as { return true; }",
    }, { names: ["main"] });
    const entry = output.manifest.exports[0];
    write(output.cwd, "use.mts", `import type * as api from "./out/${entry.module}";
        const a: api.as = true;
        const b: api.from = a;`);
    run(output.cwd, [...args, "use.mts"]);
});
