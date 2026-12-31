import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { compile, exercise, run, text, write } from "../support/project.mjs";

const args = [
    fileURLToPath(import.meta.resolve("typescript/bin/tsc")),
    "--ignoreConfig",
    "--strict",
    "--noEmit",
    "--module",
    "nodenext",
    "--target",
    "esnext",
    "--pretty",
    "false",
];

const main = `import { Bag, File } from "./native";
import { Sequence, AsyncSequence } from "lang:sequences";
export { twice as double } from "./other";
/** Private source comment. */
export type Row = { grams: uint32, name: string | null };
export function grams(row: Row): uint32 { return row.grams; }
export function bits(a: uint64, b: float32): boolean { return b > 0; }
export function fixed(a: int32[2]): void {}
export function list(a: int32[]): void {}
export function bytes(a: uint8[], b: uint8[2]): void {}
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
export function release(a: owned<Reader>): void {}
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

const expected = `export type Row = { grams: number; name: string | null; };
export declare function double(a: bigint): bigint;
export declare function grams(row: Row): number;
export declare function bits(a: bigint, b: number): boolean;
export declare function fixed(a: globalThis.Array<number> & { readonly length: 2 }): void;
export declare function list(a: globalThis.Array<number>): void;
export declare function bytes(a: { data: globalThis.Uint8Array; count: number }, b: globalThis.Uint8Array & { readonly length: 2 }): void;
export declare function consume(f: ((argument: number) => string)): string;
export declare function choose(a: number | string | null): void;
export declare function update<Key extends string | number>(n: globalThis.Record<Key, number>, key: Key): void;
export declare function later(): globalThis.Promise<number>;
export declare function values(): globalThis.Omit<globalThis.Generator<number, void, undefined>, "throw">;
export declare function lines(): globalThis.AsyncIterable<string>;
export declare function box(): { size: number; };
export declare function reader(a: import("../handles.js").Reader): number;
export declare function release(a: import("../handles.js").Reader): void;
export declare function lower<Key_1 extends string | number, Key_2 extends string | number>(a: globalThis.Record<Key_1, number>, key_1: Key_1, b: globalThis.Record<Key_2, number>, key_2: Key_2, keys: (string | number | null)[]): object;
export declare function maybe(x: string | null): string | null;
export declare function returned(): import("../handles.js").Reader;
export declare function shifted<Key extends string | number>(f: (<Key extends string | number>(argument: globalThis.Record<Key, number>, key: Key) => void), n: globalThis.Record<Key, number>, key: Key): void;
export declare function record(a: { name: string; size: number; }): void;
export declare function slice(a: { data: globalThis.Array<number>; start: number; count: number }): void;
export declare function bag(): import("../handles.js").Bag;
export declare function file(): import("../handles.js").File;
export declare function useBag(a: import("../handles.js").Bag): void;
export declare function force<Key_1 extends string | number, Key_2 extends string | number>(a: globalThis.Record<Key_1, number>, key_1: Key_1, b: globalThis.Record<Key_2, number>, key_2: Key_2): void;
`;

const client = module => `import * as api from "example";
import { double, type Row } from "./out/${module}";
const row: Row = { grams: 5, name: null };
const total: number = api.grams(row);
const twice: bigint = double(3n);
const price: Promise<number> = api.later();
const names: AsyncIterable<string> = api.lines();
const values: Iterable<number> = api.values();
function* native() { yield 1; }
const accept = (items: ReturnType<typeof api.values>) => items;
accept(native()).return();
for (const item of api.values()) { const n: number = item; }
// @ts-expect-error A sequence has no throw request.
api.values().throw(new Error());
const size: number = api.box().size;
const view = api.returned();
api.reader(view);
api.release(view);
api.useBag(api.bag());
api.consume(x => x.toString());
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
    const classes = ["Bag", "File"].map(
        name => `import { ${name} as Native${name} } from "./provided.js";
attr(native({ binds: Native${name}, category: "handle", identity: true }),
    { constructor: native({ fails: true, reenters: false, thread: "any", requires: "nothing" }) });
export declare class ${name} implements Copy { constructor(); }`,
    );
    const names = [
        "double",
        "grams",
        "bits",
        "fixed",
        "list",
        "bytes",
        "consume",
        "choose",
        "update",
        "later",
        "values",
        "lines",
        "box",
        "reader",
        "release",
        "lower",
        "maybe",
        "returned",
        "shifted",
        "record",
        "slice",
        "bag",
        "file",
        "useBag",
        "force",
    ];
    const output = compile(
        {
            "main.ts": main,
            "other.ts": "export function twice(a: int64): int64 { return a * 2; }",
            "native.ts": [
                'import { attr, native } from "lang:attributes";',
                'import { Copy } from "lang:capabilities";',
                ...classes,
            ].join("\n"),
            "provided.js": "export class Bag {} export class File {}",
        },
        { names },
    );
    const { cwd, manifest } = output;
    assert.deepEqual(
        manifest.exports.map(row => row.name),
        names,
    );
    const entry = manifest.exports[0];
    const types = text(output, entry.types);
    assert.equal(types, expected);
    assert.equal(readFileSync(join(cwd, "package.json"), "utf8"), '{"type":"module","private":true}');
    exercise(
        output,
        `
        assert.equal(api.double(4n), 8n);
        const view = api.returned();
        assert.equal(api.reader(view), 1);
        api.release(view);
        assert.equal(api.box().read, undefined);
        const a = [3], b = { n: 1 }, key = [];
        const base = api.lower(a, 0, b, "n", key);
        api.update(base, key[0]);
        assert.equal(b.n, 2);
    `,
    );
    const root = { types: "./out/" + entry.types, import: "./out/" + entry.module };
    writeFileSync(
        join(cwd, "package.json"),
        JSON.stringify({ name: "example", type: "module", exports: { ".": root } }),
    );
    write(cwd, "client.mts", client(entry.module));
    run(cwd, [...args, "client.mts"]);
    write(cwd, "wrong.mts", wrong);
    const errors = run(cwd, [...args, "wrong.mts"], { status: 2 }).stdout;
    assert.deepEqual(
        [...errors.matchAll(/^wrong.mts\((\d+),/gm)].map(m => Number(m[1])),
        [2, 3, 4, 5, 6, 7],
    );
});

test("each root keeps its own aliases, including records used only in declarations", () => {
    const names = ["show", "raise"];
    const result = compile(
        {
            "a.ts": `export type Units = { value: int32 };
            export type Unused = { note: string };
            export function show(x: Units): int32 { return x.value; }
            export function raise($key0: mut<int32>): void { $key0 += 1; }`,
            "b.ts": `export { show as display, type Units as Cost } from "./a";`,
        },
        { names, settings: { targets: { js: { exports: { "a.ts": names, "b.ts": ["display"] } } } } },
    );
    assert.match(text(result, "project/a.d.ts"), /export type Unused = \{ note: string; \};/);
    // P24 publishes the first selected alias for the signature. The
    // second root retains its own spelling for imports by the client.
    assert.match(text(result, "project/b.d.ts"), /export type Cost = /);
    assert.match(text(result, "project/b.d.ts"), /display\(x: import\("\.\/a\.js"\)\.Units\): number;/);
    write(
        result.cwd,
        "both.mts",
        `import { show, raise, type Units, type Unused } from "./out/project/a.mjs";
        import { display, type Cost } from "./out/project/b.mjs";
        const amount: Cost = { value: 3 };
        const units: Units = amount;
        const note = (a: Unused): string => a.note;
        raise(units, "value");
        display(units);
        show(amount);`,
    );
    run(result.cwd, [...args, "both.mts"]);
});

// Includes strict bindings, primitive types, type operators and contextual words.
// Tsonic rejects the default export in the frontend.
const words = `arguments eval globalThis constructor break case catch class const continue debugger delete do else
enum export extends false finally for function if import in instanceof new null return super switch this throw true try
typeof var void while with implements interface let package private protected public static yield abstract accessor as asserts
assert any async await boolean declare get infer intrinsic is keyof module namespace never out readonly require number object
satisfies set string symbol type unique unknown using from global bigint override of defer`.split(/\s+/);

test("a keyword can name both a type and a function, including in references", () => {
    const other = words.map((word, i) =>
        word === "as" ? words.indexOf("from") : word === "from" ? words.indexOf("as") : i,
    );
    const files = { "default.ts": words.map((_, i) => `export type T${i} = { field${i}: boolean };`).join("\n") };
    files["default.ts"] += "\nexport function keep(x: T0): T0 { return x; }";
    for (const [i, word] of words.entries()) {
        const type = "T" + other[i];
        if (i === 0) {
            files[word + ".ts"] =
                'import { type T0, keep } from "./default"; export function fn0(x: T0): T0 { return keep(x); }';
            continue;
        }
        files[word + ".ts"] = `import type { ${type} } from "./default";
            export function fn${i}(x: ${type}): ${type} { return x; }`;
    }
    files["main.ts"] = words
        .map(
            (word, i) =>
                `export { type T${i} as ${word} } from "./default";\nexport { fn${i} as ${word} } from "./${word}";`,
        )
        .join("\n");
    const output = compile(files, { names: words });
    for (const word of [...words, "default"]) {
        assert.ok(output.modules.includes("project/" + word + ".mjs"), word);
    }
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
    const output = compile(
        {
            "main.ts":
                'export { type type as as } from "./words.js"; export { type as from } from "./words.js"; export function main(): void {}',
            "words.ts":
                "export type type = boolean; export type as = boolean; export function from(): type { return true; } export function type(): type { return true; } export function as(): as { return true; }",
        },
        { names: ["main"] },
    );
    const entry = output.manifest.exports[0];
    write(
        output.cwd,
        "use.mts",
        `import type * as api from "./out/${entry.module}";
        const a: api.as = true;
        const b: api.from = a;`,
    );
    run(output.cwd, [...args, "use.mts"]);
});

test("an earlier export preserves a class brand and the same strict client", () => {
    const source = `
        class Box { x: int32 | float64; constructor(n: int32) { this.x = n; } }
        export function box(): Box { return new Box(3); }
        export function use(b: Box): void {}
    `;
    const earlier = `
        class Added { x: int32 | float64; constructor(n: int32) { this.x = n; } }
        export function first(): Added { return new Added(1); }
    `;
    let client, name;
    for (const add of [false, true]) {
        const output = compile(
            { "main.ts": (add ? earlier : "") + source },
            { names: add ? ["first", "box", "use"] : ["box", "use"] },
        );
        const entry = output.manifest.exports.find(row => row.name === "box");
        const definitions = text(output, entry.types);
        const brand = /\bBox\b/.exec(definitions)?.[0];
        assert.ok(brand, definitions);
        if (!add) {
            name = brand;
            client = `import { box, use } from "./out/${entry.module}";
                import type { ${brand} } from "./out/handles.js";
                const item: ${brand} = box();
                use(item);
                // @ts-expect-error A native caller cannot inspect an internal union tag.
                item.x;
                // @ts-expect-error An object literal is not a branded Box.
                use({x:3});`;
        }
        assert.equal(brand, name);
        write(output.cwd, "stable.mts", client);
        run(output.cwd, [...args, "stable.mts"]);
    }
});

test("recursive and shared public fields retain the leaf type beyond depth 128", () => {
    const depth = 132;
    let source = `
        class Folder { children: Folder[]; constructor() { this.children = []; } }
        export function root(): Folder { return new Folder(); }
        class Leaf { value: int32; constructor() { this.value = 1; } }
    `;
    for (let i = 1; i <= depth; ++i) {
        const child = i === 1 ? "Leaf" : "Node" + (i - 1);
        source += `class Node${i} {
            left: ${child}; right: ${child};
            constructor(a: owned<${child}>, b: owned<${child}>) { this.left = move(a); this.right = move(b); }
        }\n`;
    }
    source += `export function use(x: Node${depth}): void {}`;
    const output = compile({ "main.ts": source }, { names: ["root", "use"] });
    const entry = output.manifest.exports[0];
    const declarations = text(output, entry.types);
    assert.doesNotMatch(declarations, /\bunknown\b|\bany\b/);
    assert.ok(declarations.length < depth * 240, "each shared node needs one declaration");
    write(
        output.cwd,
        "deep.mts",
        `import { root, use } from "./out/${entry.module}";
        const f: ReturnType<typeof root> = root().children[0].children[0];
        declare const n: Parameters<typeof use>[0];
        const a: number = n${".left".repeat(depth)}.value;
        const b: number = n${".right".repeat(depth)}.value;
        // @ts-expect-error The leaf is a number.
        const c: string = n${".right".repeat(depth)}.value;`,
    );
    run(output.cwd, [...args, "deep.mts"]);
});

test("a visible result needs a selected owner input for the whole value or its exposed parts", () => {
    const ticket =
        'import { drop } from "lang:classes"; import { Sequence, AsyncSequence } from "lang:sequences"; ' +
        "class Ticket { @drop drop(this: mut<Ticket>): void {} close(): void {} }\n";
    const finish = "export function finish(t: owned<Ticket>): void {}";
    const reject = /main\.ts:2:\d+ JS_EXPORT No selected export takes back an owned Ticket/;
    const paths = [[], ["delivery"], ["item"], ["item"], ["element"], ["field:item"]];
    for (const [index, signature] of [
        "function open(): Ticket { return new Ticket(); }",
        "async function open(): Task<Ticket> { return new Ticket(); }",
        "function* open(): Sequence<Ticket> { yield new Ticket(); }",
        "async function* open(): AsyncSequence<Ticket> { yield new Ticket(); }",
        "function open(): Ticket[] { return [new Ticket()]; }",
        "function open(): { item: Ticket } { return { item: new Ticket() }; }",
    ].entries()) {
        const files = { "main.ts": ticket + "export " + signature + "\n" + finish };
        compile(files, { names: ["open"], reject });
        const result = compile(files, { names: ["open", "finish"] });
        assert.deepEqual(
            result.manifest.exports.map(row => row.name),
            ["open", "finish"],
        );
        assert.deepEqual(result.manifest.exports[0].takeBack, [{ entry: 1, parameter: 0, path: paths[index] }]);
        assert.deepEqual(result.manifest.exports[1].takeBack, []);
    }
    const aliases = {
        "main.ts": 'export { open as acquire, finish as consume } from "./other.js";',
        "other.ts": ticket + "export function open(): Ticket { return new Ticket(); }\n" + finish,
    };
    compile(aliases, {
        names: ["acquire"],
        reject: /main\.ts:1:\d+ JS_EXPORT No selected export takes back an owned Ticket/,
    });
    exercise(compile(aliases, { names: ["acquire", "consume"] }), "api.consume(api.acquire());");
    for (const loan of ["Ticket", "mut<Ticket>"]) {
        const source =
            ticket +
            "export function open(): Ticket { return new Ticket(); }\n" +
            finish.replace("owned<Ticket>", loan);
        compile({ "main.ts": source }, { names: ["open", "finish"], reject });
    }
    const list =
        ticket +
        "export function open(): Ticket[] { return [new Ticket()]; }\n" +
        finish.replace("owned<Ticket>", "owned<Ticket[]>");
    const group = compile({ "main.ts": list }, { names: ["open", "finish"] });
    assert.deepEqual(group.manifest.exports[0].takeBack, [{ entry: 1, parameter: 0, path: [] }]);
    exercise(group, "api.finish(api.open());");
});

test("a caller returns a delivered owner through a selected entry with the exact owned input", () => {
    const files = {
        "main.ts": `
        import { finish } from "lang:classes";
        class Closable { @finish close(this: owned<Closable>): void {} }
        export async function open(): Task<Closable> { return new Closable(); }
        export function close(code: int32, c: owned<Closable>): void { move(c).close(); }
    `,
    };
    compile(files, { names: ["open"], reject: /JS_EXPORT No selected export takes back an owned Closable/ });
    const output = compile(files, { names: ["close", "open"] });
    const entry = output.manifest.exports[1];
    assert.deepEqual(entry.takeBack, [{ entry: 0, parameter: 1, path: ["delivery"] }]);
    write(output.cwd, "close.mts", `import { open, close } from "./out/${entry.module}"; close(5, await open());`);
    run(output.cwd, [...args, "close.mts"]);
    exercise(output, "api.close(5, await api.open());");
});

test("an owned result names all its receivers in selection order at the path of the duty", () => {
    const files = {
        "main.ts": `
        import { drop } from "lang:classes";
        class Ticket { @drop drop(this: mut<Ticket>): void {} }
        export function group(): { tickets: Ticket[] } { return { tickets: [new Ticket()] }; }
        export function hand(a: owned<Ticket>, b: owned<Ticket>): void {}
        export function give(code: int32, b: owned<Ticket>): void {}
        export function all(items: owned<Ticket[]>): void {}
    `,
    };
    const rows = names => compile(files, { names }).manifest.exports[0].takeBack;
    const path = ["field:tickets", "element"];
    assert.deepEqual(rows(["group", "give", "hand"]), [
        { entry: 1, parameter: 1, path },
        { entry: 2, parameter: 0, path },
        { entry: 2, parameter: 1, path },
    ]);
    assert.deepEqual(rows(["group", "hand", "all"]), [{ entry: 2, parameter: 0, path: ["field:tickets"] }]);
});

test("an owner in a nullable result uses its member name unless the entire result is taken back", () => {
    const files = {
        "main.ts": `
        import { drop } from "lang:classes";
        class Ticket { @drop drop(this: mut<Ticket>): void {} }
        export function get(on: boolean): Ticket | null { if (on) return new Ticket(); return null; }
        export function one(t: owned<Ticket>): void {}
        export function maybe(t: owned<Ticket | null>): void {}
    `,
    };
    const rows = names => compile(files, { names }).manifest.exports[0].takeBack;
    assert.deepEqual(rows(["get", "one"]), [{ entry: 1, parameter: 0, path: ["Ticket"] }]);
    assert.deepEqual(rows(["get", "one", "maybe"]), [{ entry: 2, parameter: 0, path: [] }]);
});

test("a callable result has a duty only for a selected closure with a visible end", () => {
    const files = {
        "main.ts": `
        import { drop } from "lang:classes";
        class Ticket { @drop drop(this: mut<Ticket>): void {} number(): int32 { return 2; } }
        type Read = () => int32;
        export function plain(): Read { return (): int32 => 1; }
        function read(t: Ticket): int32 { return t.number(); }
        export function held(): Read { const t = new Ticket(); return move((): int32 => read(t)); }
        export function end(f: owned<Read>): void {}
    `,
    };
    exercise(compile(files, { names: ["plain"] }), "assert.equal(api.plain()(), 1);");
    compile(files, { names: ["held"], reject: /JS_EXPORT No selected export takes back/ });
    const result = compile(files, { names: ["held", "end"] });
    assert.deepEqual(result.manifest.exports[0].takeBack, [{ entry: 1, parameter: 0, path: [] }]);
    exercise(result, "const f = api.held(); assert.equal(f(), 2); api.end(f);");
});
