import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import * as api from "@tsonic/javascript";
import { accepted, collect, emitted, position, prepared, write } from "../../../../scripts/project.mjs";
import { built } from "../../../support/packages.mjs";
import { exercise, sandbox } from "../../../support/project.mjs";
import { lent, quiet } from "../../../support/foreign.mjs";
import { Carrier } from "../../../libraries/carry.mjs";
import { fields, folder, host, installed, members, needed, packages, wanted } from "../../../libraries/projects.mjs";

const settle = async task => {
    try { return { ok: true, value: await task }; }
    catch (reason) { return { ok: false, value: reason instanceof Error ? reason : new Error(String(reason)) }; }
};

test("the links of packages do on Node what a direct call does", async context => {
    const at = installed(context), answer = wanted(at, packages, fields);
    const load = name => import(pathToFileURL(createRequire(join(at, "main.js")).resolve(name)).href), carrier = new Carrier(answer, load);
    const texts = (text, ...inputs) => carrier.call("index.d.ts", text, inputs), page = (text, ...inputs) => carrier.call("lib/index.d.ts", text, inputs);
    const tree = (text, ...inputs) => carrier.call("made/index.d.ts", text, inputs), node = (text, ...inputs) => carrier.call("made/types.d.ts", text, inputs);
    const make = "export declare function ";
    // A live export is read each time.
    assert.equal(await texts(make + "count(): float64;"), 0);
    await texts(make + "increase(by: float64): void;", 3);
    assert.equal(await texts(make + "count(): float64;"), 3);
    assert.equal(await texts(make + "version(): string;"), "2.1.0");
    // Generic functions, functions as inputs and results, absence.
    assert.deepEqual(await texts(make + "map<T, U>(list: Slice<T>, call: owned<(item: T, index: float64) => origins<U, item | index>>): origins<U[], call>;", ["a", "b"], (item, index) => item + index), ["a0", "b1"]);
    assert.equal(await texts(make + "longest(list: Slice<string>): string | null;", ["a", "bcd", "ef"]), "bcd");
    assert.equal(await texts(make + "longest(list: Slice<string>): string | null;", []), null);
    assert.equal((await texts(make + "compile(pattern: owned<string>): (text: string) => boolean;", "b"))("abc"), true);
    // Tasks in both directions, and an error that is no error.
    const own = {};
    assert.deepEqual(await settle(texts(make + "later<T>(milliseconds: float64, value: T): Task<T>;", 1, own)), { ok: true, value: own });
    assert.deepEqual(await settle(texts(make + "waiting(work: owned<() => Task<float64>>): Task<float64>;", async () => 4)), { ok: true, value: 5 });
    const failed = await settle(texts(make + "failing(value: Unknown): Task<string>;", "bad"));
    assert.deepEqual([failed.ok, failed.value instanceof Error, failed.value.message], [false, true, "bad"]);
    // Bytes, and results that a field of the options decides.
    assert.deepEqual(await settle(texts(make + "sum(bytes: Slice<uint8>): Task<float64>;", { data: new Uint8Array([1, 2, 3, 9]), count: 3 })), { ok: true, value: 6 });
    const buffer = await texts(make + "read(text: string, options: read_options): uint8[];", "hé", {});
    assert.deepEqual([buffer.data.constructor, buffer.count, [...buffer.data]], [Uint8Array, 3, [104, 195, 169]]);
    assert.equal(await texts(make + "read(text: string, options: read_options_2): string;", "a", { upper: true }), "A");
    assert.equal((await texts(make + "read(text: string, options: read_options_3): string | uint8[];", "ab", { as: "bytes", upper: null })).count, 2);
    // An object that the program makes, without the fields that are empty, and one of the library.
    const show = kind => make + `show(token: ${kind}, settings: Settings): string;`, set = { upper: true, limit: null };
    assert.equal(await texts(show("Token"), { kind: "word", text: "ab", at: null }, set), "AB");
    const [, , second] = await texts(make + "split(text: string): Token_Object[];", "ab cd");
    assert.equal(await texts(show("Token_Object"), second, { upper: true, limit: 3 }), "CD@");
    assert.deepEqual([await texts("Token_Object.at(): float64 | null;", second), await texts("Token_Object.kind(): string;", second)], [3, "word"]);
    // A class with type parameters, whose member gives the object itself.
    const store = await texts("Store.constructor(first: Unknown);", 1), seen = [];
    assert.equal(await texts("Store.set(key: Unknown, value: Unknown): Store;", store, "b", 2), store);
    await texts("Store.each(call: owned<(value: Unknown, key: Unknown) => void>): void;", store, (value, key) => { seen.push([key, value]); });
    assert.deepEqual([await texts("Store.get(key: Unknown): Unknown;", store, "b"), await texts("Store.get(key: Unknown): Unknown;", store, "c")], [2, null]);
    assert.deepEqual([seen, await texts("Store.size(): float64;", store), await texts("Store.label(): string | null;", store)], [[["first", 1], ["b", 2]], 2, null]);
    await texts("Store.label(value: string | null): void;", store, "x");
    assert.equal(await texts("Store.label(): string | null;", store), "x");
    assert.equal((await texts("Store.static named(name: string): Store_string_string;", "n")).get("first"), "n");
    // CommonJS: the module is the class.
    const options = { html: true, highlight: (text, language) => language + ":" + text }, made = await page("Page.constructor(options: owned<Options>);", options);
    assert.equal(await page("Page.render(source: string): string;", made, "<a>"), "<p>text:<a></p>");
    const plain = await page("Page.constructor(mode: string, options: owned<Options>);", "plain", { html: null, highlight: null });
    let used = null;
    assert.equal(await page("Page.use(plugin: owned<(page: Page) => void>): Page;", plain, page => { used = page; }), plain);
    assert.deepEqual([used, await page("Page.render(source: string): string;", plain, "<a>")], [plain, "&lt;a>"]);
    assert.deepEqual(await page("Rules_Object.names(): string[];", await page("Page.rules(): Rules_Object;", plain)), ["code"]);
    // A default export, data that contains itself, and a function in a field.
    const top = await tree(make + "grow(depth: float64): Node_Object;", 2), [left, right] = await node("Node_Object.children(): Node_Object[];", top);
    assert.deepEqual([await node("Node_Object.parent(): Node_Object | null;", left), await node("Node_Object.parent(): Node_Object | null;", top)], [top, null]);
    assert.equal(await tree(make + "same(a: Node_Object, b: Node_Object): boolean;", left, right), false);
    assert.equal(await tree(make + "walk(node: Node_Object, walk: owned<Walk>): float64;", top, { order: "before", enter: node => node !== left && null }), 1 + 3);
});

test("the links of Node's modules work on Node", async context => {
    const at = folder(context), answer = wanted(host(context), Object.entries(needed).map(([name, calls]) => [name, Object.keys(calls)]), members), carrier = new Carrier(answer, name => import(name));
    const call = (module, text, ...inputs) => carrier.call("node:" + module, "export declare function " + text, inputs), file = join(at, "a.txt"), data = { data: new Uint8Array([104, 105, 0]), count: 2 };
    await call("fs", "writeFileSync(file: string, data: Slice<uint8>): void;", file, data);
    assert.equal(await call("fs", "readFileSync(path: string, options: string): string;", file, "utf8"), "hi");
    const read = await call("fs", "readFileSync(path: string): uint8[];", file);
    assert.deepEqual([read.data.constructor, [...read.data]], [Uint8Array, [104, 105]]);
    const { ok, value: stats } = await settle(call("fs/promises", "stat(path: string): Task<Stats>;", file));
    assert.deepEqual([ok, await carrier.call("node:fs", "Stats.size(): float64;", [stats]), await carrier.call("node:fs", "Stats.isDirectory(): boolean;", [stats])], [true, 2, false]);
    const missing = await settle(call("fs/promises", "readFile(path: string): Task<uint8[]>;", join(at, "none")));
    assert.deepEqual([missing.ok, missing.value.code], [false, "ENOENT"]);
    await call("fs", "mkdirSync(path: string, options: mkdirSync_options): string | null;", join(at, "x/y"), {});
    await call("fs", "rmSync(path: string, options: RmOptions): void;", join(at, "x"), { recursive: true, force: null });
    assert.deepEqual(await call("fs", "readdirSync(path: string): string[];", at), ["a.txt"]);
    assert.equal(await call("path", "join(...paths: Slice<string>): string;", ["a", "../b"]), "b");
    assert.equal(await call("process", "cwd(): string;"), process.cwd());
    assert.equal((await call("process", "argv(): string[];")).length, process.argv.length);
    assert.equal(await call("crypto", "hash(algorithm: string, data: Slice<uint8>): string;", "md5", data), "49f68a5c8493ec2c0bf489821c21fc3b");
    assert.equal((await call("crypto", "randomBytes(size: float64): uint8[];", 5)).count, 5);
    assert.deepEqual(await settle(call("timers/promises", "setTimeout(delay: float64): Task<void>;", 1)), { ok: true, value: undefined });
    const run = await call("child_process", "spawnSync(command: string, args: Slice<string>, options: SpawnSyncOptionsWithStringEncoding): SpawnSyncReturns_string_Object;",
        process.execPath, ["-p", "1 + 1"], { encoding: "utf8" });
    assert.deepEqual([await carrier.call("node:child_process", "SpawnSyncReturns_string_Object.stdout(): string;", [run]), await carrier.call("node:child_process", "SpawnSyncReturns_string_Object.status(): float64 | null;", [run])], ["2\n", 0]);
});

async function describedProgram(source, text, rules) {
    const main = { instance: "app", module: "main.ts", bytes: Buffer.from(source), named: null };
    return accepted(api, await collect(api, false, [main], {
        source: (instance, module) => ({ instance, module, bytes: Buffer.from(text), named: { text, rules } }),
    }));
}

function selected(program, names) {
    const choices = api.createChoices();
    for (const name of names) api.selectName(choices, position(api, program, "app", "main.ts"), name);
    return prepared(api, program, choices);
}

// A TypeScript reader can simplify a union with unknown before the link is made. Supply the two links explicitly.
test("the link distinguishes absence from a present Unknown holding null", async () => {
    const types = ["Unknown", "string[]"];
    const text = types.flatMap((type, i) => ["wide", "thin"].flatMap(name => [
        `export declare function ${name}${i}(take: boolean): ${type} | null;`,
        `export declare function see${name}${i}(v: ${type} | null): string;`,
    ])).join("\n");
    const names = [...text.matchAll(/function (\w+)\(/g)].map(match => match[1]);
    const rules = Object.fromEntries(names.map(name => [name, { ...quiet, inputs: [lent] }]));
    const source = `import { ${names.join(", ")} } from "./foreign.js";` + types.map((_, i) => `
        export function run${i}(take: boolean): string {
            return seewide${i}(wide${i}(take)) + "/" + seethin${i}(thin${i}(take));
        }`).join("\n");
    const program = await describedProgram(source, text, rules);
    const options = api.createOptions(false);
    const request = selected(program, ["run0", "run1"]);
    for (const { id } of api.externals(request)) {
        const name = id.split("#")[1], send = name.startsWith("see");
        api.linkFunction(options, id, "function", "./values.mjs", "named", name);
        if (!send) api.linkValue(options, "same", 0);
        api.linkValue(options, name.includes("wide") ? "undefined" : "null", 1);
        if (name.endsWith("1")) api.linkValue(options, "list", 1);
        api.linkValue(options, name.endsWith("1") ? "text" : "unknown", 0);
        if (send) api.linkValue(options, "text", 0);
    }
    const native = `
        export const wide0 = take => take ? null : undefined;
        export const thin0 = take => take ? "x" : null;
        export const wide1 = take => take ? ["x"] : undefined;
        export const thin1 = take => take ? ["y"] : null;
        function classify(v) { return v === undefined ? "undefined" : v === null ? "null" : Array.isArray(v) ? v.join("") : typeof v; }
        export { classify as seewide0, classify as seethin0, classify as seewide1, classify as seethin1 };
    `;
    const cwd = sandbox(), output = emitted(api, request, options);
    await write(join(cwd, "out"), output, { runtime: "dist/runtime", extra: new Map([["values.mjs", native]]) });
    exercise({ cwd, manifest: { exports: output.exports } }, `
        assert.equal(api.run0(false), "undefined/null");
        assert.equal(api.run0(true), "null/string");
        assert.equal(api.run1(false), "undefined/null");
        assert.equal(api.run1(true), "x/y");
    `);
});

test("a link must agree with the receiver, input and result it describes", async () => {
    async function check(parameter, argument, inputs, bad) {
        const source = 'import { take } from "./foreign.js"; export function run(): int32 { let x: int32 = 3; return take(' + argument + '); }';
        const program = await describedProgram(source, "export declare function take(" + parameter + "): int32;", {
            take: { ...quiet, inputs },
        });
        const request = selected(program, ["run"]);
        const [{ id }] = api.externals(request);
        for (const [form, access] of bad) {
            const options = api.createOptions(false);
            api.linkFunction(options, id, form, "./foreign.mjs", access, "take");
            for (const _ of inputs) api.linkValue(options, "same", 0);
            api.linkValue(options, "same", 0);
            const { project, diagnostic, internal } = api.emitJavaScript(request, options);
            assert.equal(project, null, form);
            assert.equal(internal, null, form);
            assert.equal(diagnostic.code, "JS_PROVIDER");
            assert.match(diagnostic.message, /has a link that does not fit its inputs/);
        }
    }
    await check("", "", [], [["function", "object"], ["make", "named"]]);
    await check("x: int32", "x", [lent], [["read", "named"], ["base", "named"], ["write", "named"]]);
    await check("x: mut<int32>", "x", [{ ...lent, writes: ["contents", "none"] }], [["function", "named"]]);
});

test("conversions of one union cannot nest unions or repeat a specific kind", async () => {
    const program = await describedProgram('import { accept } from "./foreign.js"; export function run(): int32 { return accept("yes"); }',
        "export declare function accept(value: string | boolean): int32;", { accept: { ...quiet, inputs: [lent] } });
    const request = selected(program, ["run"]);
    const [{ id }] = api.externals(request);
    for (const parts of [
        [["union", 2], ["text", 0], ["text", 0]],
        [["union", 2], ["union", 1], ["text", 0], ["same", 0]],
        [["union", 2], ["text", 0], ["same", 0]],
    ]) {
        const options = api.createOptions(false);
        api.linkFunction(options, id, "function", "./choice.mjs", "named", "accept");
        for (const [kind, count] of parts) api.linkValue(options, kind, count);
        api.linkValue(options, "same", 0);
        const result = api.emitJavaScript(request, options);
        assert.equal(result.internal, null);
        if (parts.length === 3 && parts[2][0] === "same") {
            assert.ok(result.project);
        } else {
            assert.equal(result.diagnostic.code, "JS_PROVIDER");
            assert.match(result.diagnostic.message, /has a link that does not fit its inputs/);
        }
    }
});

test("a package receives fixed fields of all four forms and the declared empty value", () => {
    const detail = {
        types: `export interface Options { title: string; no: null; unset: undefined; empty: void; either: null | undefined; count: 0; enabled: false; mode: "read"; }
            export declare function blank(value: Options, extra: string | undefined, index: number, ok: true): boolean;`,
        code: `export function blank(value, extra, index, ok) {
            return value.title === "A" && value.no === null && value.count === 0 && value.enabled === false
                && ["unset", "empty", "either"].every(key => value[key] === undefined && !(key in value))
                && value.mode === "read" && extra === undefined && index === 2 && ok === true;
        }`,
    };
    const output = built({ detail }, `
        import { blank, Options } from "detail";
        export function run(): boolean { return blank(new Options("A"), null, 2, true); }
    `, ["run"]);
    exercise(output, "assert.equal(api.run(), true);");
});
