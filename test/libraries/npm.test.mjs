import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { build, exercise, execute, text } from "../support/project.mjs";
import { built, project } from "../support/packages.mjs";

// Programs that call functions of Node and of packages. The real compiler checks and writes them, and Node runs them.

test("a program uses functions of Node", () => {
    const output = built({}, `
        import { existsSync, readFileSync, writeFileSync } from "fs";
        import * as paths from "path";
        export function copy(folder: string, from: string, to: string): string {
            const path = paths.join(folder, from);
            const target = paths.join(folder, to);
            if (!existsSync(path)) return paths.basename(path);
            writeFileSync(target, readFileSync(path, "utf8"));
            return readFileSync(target, "utf8");
        }
        export function read(path: string): string { return readFileSync(path, "utf8"); }
        export function readable(path: string): boolean { try { readFileSync(path, "utf8"); return true; } catch { return false; } }
    `, ["copy", "read", "readable"]);
    writeFileSync(join(output.cwd, "a.txt"), "text");
    exercise(output, `
        assert.equal(api.copy(process.cwd(), "a.txt", "b.txt"), "text");
        assert.equal(api.copy(process.cwd(), "c.txt", "b.txt"), "c.txt");
        assert.throws(() => api.read("none"), error => error instanceof Error && error.message.startsWith("ENOENT: no such file"));
        assert.deepEqual([api.readable("a.txt"), api.readable("none")], [true, false]);
    `);
    assert.deepEqual([...new Set(output.manifest.bindings.map(row => row.specifier))].sort(), ["node:fs", "node:path"]);
});

const words = {
    types: `export declare function pick(list: string, at?: number): string | undefined;
        export declare function show(value: string | null): string | null;
        export declare function kind(value: string | number | boolean): string;
        export declare function either(yes: boolean): string | number;
        export declare function run(call: (text: string | undefined, count: number) => string | number): string;
        export declare function next(): () => string;
        export declare function broken(kind: "error" | "text" | "nothing"): void;
        export declare const version: string; export declare function half(): string;
        declare const all: { limit: number; name?: string; size(text: string): number };
        export default all;`,
    code: `export const seen = [];
        export const pick = (...inputs) => { seen.push(["pick", ...inputs]); return inputs[0][inputs[1] ?? 0]; };
        export const show = value => { seen.push(["show", value]); return value; };
        export const kind = value => typeof value;
        export const either = yes => yes ? "word" : 4;
        export const run = call => { const made = call("a", 1), other = call(undefined, 2); return typeof made + made + typeof other + other; };
        export const next = () => { let count = 0; return () => { count += 1; if (count === 2) throw "again"; return "!"; }; };
        export const broken = kind => { throw kind === "error" ? new TypeError("an error") : kind === "text" ? "a text" : undefined; };
        export const version = "1.2", half = () => "\\ud800";
        const all = { limit: 1, size(text) { return text.length * this.limit; } };
        export default all;`,
};

test("options, objects, lists and bytes of Node", () => {
    const output = built({}, `
        import { existsSync, lstatSync, MakeDirectoryOptions, mkdirSync, readdirSync, readFileSync, rmSync, RmOptions, Stats, statSync, writeFileSync } from "fs";
        import { createHash, randomBytes } from "crypto";
        import { argv } from "process";
        export function make(path: string): boolean {
            let options = new MakeDirectoryOptions();
            options.recursive = true;
            mkdirSync(path, options);
            return statSync(path).isDirectory();
        }
        export function plain(path: string): boolean { try { mkdirSync(path, new MakeDirectoryOptions()); return true; } catch { return false; } }
        function sizeOf(found: Stats): float64 { return found.isFile() ? found.size() : -1; }
        export function size(path: string): float64 { const found = lstatSync(path); return sizeOf(found); }
        export function names(path: string): string { let found = readdirSync(path); found.add("more"); return found.join(","); }
        export function copy(from: string, to: string): float64 {
            let bytes = readFileSync(from);
            bytes.add(33);
            writeFileSync(to, bytes);
            const whole = size(to);
            writeFileSync(to, bytes.slice(1, 3));
            return whole;
        }
        export function digest(text: string): string { const bytes = text.toBytes(); return createHash("sha256").update(bytes).digest("hex"); }
        export function random(): uint32 { return randomBytes(12).count; }
        export function inputs(): boolean { return argv().count > 1; }
        export function remove(path: string): boolean {
            let options = new RmOptions();
            options.force = true;
            options.recursive = true;
            rmSync(path, options);
            return existsSync(path);
        }
    `, ["make", "plain", "size", "names", "copy", "digest", "random", "inputs", "remove"]);
    exercise(output, `
        import { createHash } from "node:crypto"; import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
        assert.equal(api.make("one/two/three"), true); assert.equal(api.plain("four/five"), false); assert.equal(api.plain("four"), true);
        writeFileSync("one/a.txt", "text");
        assert.equal(api.size("one/a.txt"), 4); assert.equal(api.size("one"), -1);
        assert.equal(api.names("one"), "a.txt,two,more");
        assert.equal(api.copy("one/a.txt", "one/b.txt"), 5); assert.equal(readFileSync("one/b.txt", "utf8"), "ex");
        assert.equal(api.digest("é"), createHash("sha256").update("é").digest("hex"));
        assert.equal(api.random(), 12); assert.equal(api.inputs(), true);
        assert.equal(api.remove("one"), false);
    `);
    const file = text(output, output.manifest.exports[0].module);
    assert.equal(file.match(/^function give/gm).length, 2);
});

const shapes = {
    types: `export interface Style { readonly mode: "thin" | "wide"; color?: "red" | "blue"; width?: number; label: string | null; fixed: true; rate: 0.5; }
        export interface Note { text: string; tags?: string[] }
        export declare class Shape { constructor(name: string, sides?: number); static square(name: string): Shape; name: string; readonly sides: number;
            get area(): number; set area(value: number); parts(): Shape[]; grow(by: number): this; owner(): Shape | undefined; }
        export declare class Circle extends Shape { constructor(); round(): boolean; }
        export declare function draw(shape: Shape, style: Style): string;
        export declare function note(value: Note): void;
        export declare function rows(list: string[][]): string[][];
        export declare function maybe(list: string[] | null): number;
        export declare function either(which: number): string | string[] | null;
        export declare function mixed(which: number): Shape | string | Uint8Array | undefined;
        export declare function double(which: number): Shape[] | Shape;
        export declare function later(ms: number, value: string): Promise<string>;
        export declare function never(ms: number): Promise<void>;
        export declare function many(ms: number): Promise<string[] | undefined>;
        export declare function finish(work: Promise<string>): void;
        export declare const result: string;
        export declare function failure(text: string): Error;
        export declare function shown(error: Error): string;`,
    code: `export const seen = [];
        export class Shape { constructor(name, sides = 3) { if (name === "") throw "a name is needed"; this.name = name; this.sides = sides; this.area = 1; }
            static square(name) { return new this(name, 4); } parts() { return [this, new Shape("part")]; } grow(by) { this.area *= by; return this; }
            owner() { return this.sides === 3 ? undefined : this; } }
        export class Circle extends Shape { constructor() { super("circle", 0); } round() { return true; } }
        export const draw = (shape, style) => { seen.push(style); return shape.name + style.mode; };
        export const note = () => {};
        const kept = [["kept"]];
        export const rows = list => { seen.push(list); list[0][0] = "changed"; list.push(["new"]); return kept; };
        export const maybe = list => list.length;
        export const either = which => [null, "text", ["a", "b"]][which] ?? undefined;
        export const mixed = which => [new Shape("mixed"), "text", Buffer.from("abc"), undefined][which];
        export const double = which => which === 0 ? [new Shape("a"), new Shape("b")] : new Shape("one");
        export const later = (ms, value) => new Promise((resolve, reject) => setTimeout(() => value === "bad" ? reject("late") : resolve(value), ms));
        export const never = async () => 5;
        export const many = async ms => ms === 0 ? undefined : ["a", "b"];
        export let result = ""; export const finish = work => { work.then(value => { result = value; }, error => { result = error.message; }); };
        export let supplied;
        export const failure = text => supplied = new TypeError(text);
        export const shown = error => {
            if (error.cause === supplied) supplied.message = "changed";
            return error.name + error.message;
        };`,
};

test("classes of a package with their members", () => {
    const output = built({ shapes }, `
        import { Circle, draw, Shape, Style } from "shapes";
        export function name(text: string): string { return new Shape(text).name(); }
        export function sides(): float64 { return Shape.square("a").sides() * 10 + new Shape("b", 5).sides(); }
        export function area(): float64 { const shape = new Shape("a"); shape.area(4); shape.grow(2).grow(3); return shape.area(); }
        export function same(): boolean { const shape = new Shape("a"); const copy = shape; copy.name("b"); return shape.name() === "b" && shape.parts()[0].name() === "b"; }
        export function owner(square: boolean): boolean { const shape = square ? Shape.square("a") : new Shape("a"); return shape.owner() !== null; }
        export function base(): float64 { const circle = new Circle(); return circle.round() ? circle.asBase().sides() : 1; }
        export function drawn(all: boolean): string {
            let style = new Style("wide", all ? "label" : null);
            if (all) style.width = 2;
            const other = style;
            style.width = null;
            return draw(new Shape("a"), other);
        }
    `, ["name", "sides", "area", "same", "owner", "base", "drawn"]);
    exercise(output, `
        import { seen } from "shapes";
        assert.equal(api.name("a"), "a"); assert.throws(() => api.name(""), /^Error: a name is needed$/);
        assert.equal(api.sides(), 45); assert.equal(api.area(), 24); assert.equal(api.same(), true);
        assert.deepEqual([api.owner(true), api.owner(false), api.base()], [true, false, 0]);
        assert.equal(api.drawn(true), "awide"); assert.equal(api.drawn(false), "awide");
        assert.deepEqual(seen, [{ mode: "wide", label: "label", fixed: true, rate: 0.5, width: 2 }, { mode: "wide", label: null, fixed: true, rate: 0.5 }]);
    `);
});

test("lists, unions and errors are converted on both ways", () => {
    const output = built({ shapes }, `
        import { double, either, failure, maybe, mixed, rows, Shape, shown } from "shapes";
        export function nested(): string {
            let own: string[][] = [["a", "b"], ["c"]];
            let got = rows(own);
            got[0].add("mine");
            const again = rows(own.slice(1));
            return \`\${own[0].join("+")}\${own.count},\${got[0].join("+")},\${again[0].join("+")}\`;
        }
        export function count(): float64 { const list = ["a"]; return maybe(list); }
        export function one(which: float64): string { const value = either(which); return value === null ? "none" : is<string>(value) ? value : value.join("+"); }
        export function kind(which: float64): string {
            const value = mixed(which);
            if (value === null) return "none";
            if (is<string>(value)) return value;
            return is<Shape>(value) ? value.name() : string.fromBytes(value) ?? "broken";
        }
        export function two(which: float64): string { const value = double(which); return is<Shape>(value) ? value.name() : value[1].name(); }
        export function error(): string { const found = failure("a"); return found.message + shown(found) + shown(new Error("b")); }
    `, ["nested", "count", "one", "kind", "two", "error"]);
    exercise(output, `
        import { seen, supplied } from "shapes";
        assert.equal(api.nested(), "a+b2,kept+mine,kept"); assert.deepEqual(seen, [[["changed", "b"], ["c"], ["new"]], [["changed"], ["new"]]]);
        assert.equal(api.count(), 1);
        assert.deepEqual([0, 1, 2].map(api.one), ["none", "text", "a+b"]);
        assert.deepEqual([0, 1, 2, 3].map(api.kind), ["mixed", "text", "abc", "none"]);
        assert.deepEqual([0, 1].map(api.two), ["b", "one"]);
        // P6 passes back the delivered failure. Its cause still identifies the provider error.
        assert.equal(api.error(), "aErroraErrorb");
        assert.ok(supplied instanceof TypeError);
        assert.equal(supplied.message, "changed");
    `);
});

test("a program waits for a promise of a library, and a library for a task", () => {
    const output = built({ shapes }, `
        import { finish, later, many, never } from "shapes";
        export async function twice(value: owned<string>): Task<string> { return (await later(1, value)) + (await later(1, value)); }
        export async function caught(): Task<string> { try { return await later(1, "bad"); } catch (error) { return error.message; } }
        export async function count(ms: owned<float64>): Task<uint32> { await never(1); const found = await many(ms); return found === null ? 0 : found.count; }
        export function given(value: string): void { const own = value; finish(twice(own)); }
        export function dropped(): void { const work = later(1, "bad"); throw new Error("caller"); }
    `, ["twice", "caught", "count", "given", "dropped"]);
    exercise(output, `
        import * as shapes from "shapes";
        assert.equal(await api.twice("a"), "aa"); await assert.rejects(api.twice("bad"), /^Error: late$/);
        assert.equal(await api.caught(), "late"); assert.deepEqual([await api.count(0), await api.count(1)], [0, 2]);
        assert.throws(() => api.dropped(), /caller/); api.given("b"); await new Promise(resolve => setTimeout(resolve, 30)); assert.equal(shapes.result, "bb");
        api.given("bad"); await new Promise(resolve => setTimeout(resolve, 30)); assert.equal(shapes.result, "late");
    `);
});

const generic = {
    types: `export declare function first<T>(list: T[]): T | undefined;
        export declare function same<T>(value: T): T;
        export declare function groups<T>(list: T[], size: number): T[][];
        export declare function after<T>(ms: number, value: T): Promise<T>;
        export declare function either<T>(list: T[], whole: boolean): T[] | string;`,
    code: `export const seen = [];
        export const first = list => list[0];
        export const same = value => { seen.push(value); return value; };
        export const groups = (list, size) => { const made = []; while (list.length > 0) made.push(list.splice(0, size)); return made; };
        export const after = (ms, value) => new Promise(resolve => setTimeout(resolve, ms, value));
        export const either = (list, whole) => whole ? list : "none";`,
};

test("a program chooses the types of a function of a library", () => {
    const output = built({ generic }, `
        import { after, either, first, groups, same } from "generic";
        export function wide(): string { let list: int64[] = [1, 2, 3]; const all = groups(list, 2); list.add(4); return \`\${all.count}\${all[1][0]}\`; }
        export function one(empty: boolean): string { let list: string[] = []; if (!empty) list.add("x"); return first(list) ?? "none"; }
        export function whole(): string { const big: int64 = 5; const flag: boolean = same(true); return \`\${same(big)}\${flag}\${same("text")}\`; }
        export function bytes(): string {
            const list: uint8[] = [1, 2, 3, 4, 5];
            const all = groups(list, 2);
            const part = groups(list.slice(1, 3), 2);
            const back = either(list, true);
            const size: uint32 = is<string>(back) ? 0 : back.count;
            return \`\${all.count}\${all[0].count}\${all[2][0]} \${part[0].count}\${part[0][1]} \${size}\${first(list) ?? 9}\`;
        }
        export function text(): string { const list: uint8[] = [1]; const back = either(list, false); return is<string>(back) ? back : "list"; }
        export async function later(): Task<int32> { const seven: int32 = 7; return (await after(1, seven)) + 1; }
    `, ["wide", "one", "whole", "bytes", "text", "later"]);
    exercise(output, `
        import { seen } from "generic";
        assert.equal(api.wide(), "23");
        assert.deepEqual([api.one(false), api.one(true)], ["x", "none"]);
        assert.equal(api.whole(), "5truetext"); assert.deepEqual(seen, [true, 5n, "text"]);
        assert.equal(api.bytes(), "325 23 51"); assert.equal(api.text(), "none");
        assert.deepEqual(await api.later(), 8);
    `);
    // The types do not say whether the library calls a function that is a T.
    built({ generic }, 'import { same } from "generic"; export function main(): void { const call = same<() => void>(() => { }); }', null, { reject: /LINK10 "same"/ });
});

test("what plain data and a slice cannot say is refused with its reason", () => {
    const refused = (source, reject) => built({ shapes }, source, null, { reject });
    refused('import { maybe } from "shapes"; export function main(): void { maybe(null); }', /LINK10 "maybe" .*can be null/);
    refused('import { Style } from "shapes"; export function main(): void { const style = new Style("high", null); }', /EXTERNAL03/);
    refused('import { Style } from "shapes"; export function main(): void { let style = new Style("thin", null); style.mode = "high"; }', /ACCESS|FIELD/);
    refused('import { Style } from "shapes"; export function main(): void { let style = new Style("thin", null); style.color = "red"; }', /a list of values for a field/);
    // The field with a list has no place in a value that is copied, so it is left out and the rest stays.
    refused('import { Note } from "shapes"; export function main(): void { let value = new Note("a"); value.tags = null; }', /not supported yet/);
});

test("a text and bytes mean their own part of a union, also if another part takes any list", () => {
    const list = "string | Uint8Array | Iterable<string | Uint8Array>", types = `export declare function write(data: ${list}): string;
        export declare function either(data: ${list}): string; export declare function either(data: string[]): number;`;
    const sample = { types, code: "export const write = data => typeof data === \"string\" ? data : Buffer.from(data).toString(); export const either = write;" };
    const refused = (source, reject) => built({ sample }, 'import { either, write } from "sample"; export function main(): void { ' + source + " }", null, { reject });
    exercise(built({ sample }, `import { either, write } from "sample"; export function text(): string { return write("a") + either("b"); }
        export function bytes(): string { const data = "c".toBytes(); return write(data); }`, ["text", "bytes"]), 'assert.deepEqual([api.text(), api.bytes()], ["ab", "c"]);');
    refused('const list: string[] = ["a"]; write(list);', /LINK10|CALL0\d/);
    // The second signature is not the one that TypeScript takes, so there is none for a list of texts.
    refused('const list: string[] = ["a"]; either(list);', /CALL03/);
});

test("a whole text belongs to the first signature that takes any text", () => {
    const made = types => ({ sample: { types, code: "export const f = value => value.length;" } });
    const [any, own] = ["export declare function f(x: string | Iterable<string>): number;", "export declare function f(x: string): string;"];
    const source = 'import { f } from "sample"; export function count(): float64 { return f("abc"); }';
    exercise(built(made(any + own), source, ["count"]), "assert.equal(api.count(), 3);");
    // A text is an `Iterable<string>` too. The second signature is not what TypeScript takes.
    for (const first of ["Iterable<string>", '"b" | Iterable<string>', "`a${string}` | Iterable<string>"]) {
        exercise(built(made("export declare function f(x: " + first + "): number;" + own), source, ["count"]), "assert.equal(api.count(), 3);");
    }
});

test("a function that never returns selects its own signature", () => {
    const never = "export declare function invoke(run: () => never): never;", other = "export declare function invoke(run: () => void): void;";
    const sample = types => ({ sample: { types, code: "export const invoke = run => run();" } });
    const source = input => 'import { invoke } from "sample"; function named(): void {} export function main(): void { invoke(' + input + "); named(); }";
    for (const input of ["named", "() => {}"]) {
        exercise(built(sample(never + other), source(input), ["main"]), "api.main();");
        built(sample(never), source(input), null, { reject: /BODY01|CALL0\d/ });
    }
});

test("values are converted on their way into a library and back", () => {
    const output = built({ words }, `
        import { either, kind, next, pick, show, version } from "words";
        export function first(list: string): string { return pick(list) ?? "none"; }
        export function at(list: string, position: float64): string { return pick(list, position) ?? "none"; }
        export function shown(value: string | null): string | null { return show(value); }
        export function kinds(which: int32): string { return which === 0 ? kind("a") : which === 1 ? kind(1) : kind(true); }
        export function made(yes: boolean): string { const value = either(yes); return is<string>(value) ? value : "number"; }
        export function called(): string { let call = next(); return call(); }
        export function known(): string { return version(); }
    `, ["first", "at", "shown", "kinds", "made", "called", "known"]);
    exercise(output, `
        import { seen } from "words";
        assert.equal(api.first("xyz"), "x"); assert.equal(api.first(""), "none");
        assert.equal(api.at("xyz", 2), "z"); assert.equal(api.at("xyz", 9), "none");
        assert.deepEqual(seen.splice(0), [["pick", "xyz"], ["pick", ""], ["pick", "xyz", 2], ["pick", "xyz", 9]]);
        assert.equal(api.shown("a"), "a"); assert.equal(api.shown(null), null);
        assert.deepEqual([0, 1, 2].map(api.kinds), ["string", "number", "boolean"]);
        assert.equal(api.made(true), "word"); assert.equal(api.made(false), "number");
        assert.equal(api.called(), "!");
        assert.equal(api.known(), "1.2");
    `);
});

test("a value of any type is an Unknown, and the program asks what it is", () => {
    const values = {
        types: `export declare function get(name: string): any;
            export declare function kind(value: unknown): string;
            export declare function maker(): (value: any) => unknown;`,
        code: `const values = { text: "a", half: "\\ud800", number: 3, big: 12n, none: undefined, empty: null, list: [1], yes: true, tagged: { tag: 2, value: "x" } };
            export const get = name => values[name];
            export const kind = value => value === null ? "null" : typeof value;
            export const maker = () => value => value === null ? undefined : value;`,
    };
    const output = built({ values }, `
        import { get, kind, maker } from "values";
        export function text(name: string): string | null { return get(name).asString(); }
        export function number(name: string): int32 | null { return get(name).asNumber<int32>(); }
        export function truth(name: string): boolean | null { return get(name).asBoolean(); }
        export function absent(name: string): boolean { return get(name).isAbsent(); }
        export function kinds(): string { return \`\${kind(Unknown.from("a"))} \${kind(Unknown.from(1))} \${kind(Unknown.from(null))} \${kind(get("none"))} \${kind(get("list"))}\`; }
        export function through(): boolean { const call = maker(); return call(Unknown.from(null)).isAbsent(); }
    `, ["text", "number", "truth", "absent", "kinds", "through"]);
    exercise(output, `
        assert.deepEqual(["text", "half", "number", "none", "list"].map(api.text), ["a", null, null, null, null]);
        assert.deepEqual(["number", "big", "text"].map(api.number), [3, 12, null]);
        assert.deepEqual([api.truth("yes"), api.truth("text")], [true, null]);
        assert.deepEqual(["none", "empty", "text", "list"].map(api.absent), [true, true, false, false]);
        assert.equal(api.kinds(), "string number null null object");
        assert.equal(api.through(), true);
    `);
});

test("everything that a library throws is an error of the program", () => {
    const output = built({ words }, `
        import { broken, half, next } from "words";
        export function error(): void { broken("error"); }
        export function text(): void { broken("text"); }
        export function nothing(): void { broken("nothing"); }
        export function unfit(): string { return half(); }
        export function handled(): boolean { try { broken("nothing"); return false; } catch { return true; } }
        export function later(): void { let call = next(); call(); call(); }
    `, ["error", "text", "nothing", "handled", "later", "unfit"]);
    exercise(output, `
        for (const [name, message] of [["error", /^an error$/], ["text", /^a text$/], ["nothing", /./], ["later", /^again$/], ["unfit", /half of a surrogate pair/]]) {
            assert.throws(api[name], error => error instanceof Error && message.test(error.message), name);
        }
        assert.equal(api.handled(), true);
    `);
});

test("a function is a value, and the function that calls the library is written once in a module", () => {
    const output = built({ words }, `
        import { show } from "words";
        function use(call: (value: string | null) => string | null, value: string): string { return call(value) ?? "none"; }
        export function twice(value: string): string { return use(show, show(value) ?? "none"); }
    `, ["twice"]);
    exercise(output, 'assert.equal(api.twice("a"), "a");');
    const file = text(output, output.manifest.exports[0].module);
    assert.equal(file.match(/^function show/gm).length, 1);
    assert.equal(file.match(/^import .*"words"/gm).length, 1);
});

test("a call that could mean something left out, and a name that is not there, are refused", () => {
    const types = "export declare function f(value: string): void; export declare function f(value: Map<string, string>): void; export declare class Box<T> { size: T }"
        + " export interface Need { list: string[] } export declare function need(value: Need): void;";
    const packages = { sample: { types, code: "export const f = () => {};" } };
    const refused = (source, reject) => built(packages, source, null, { reject });
    refused('import { g } from "sample"; export function main(): void { g(); }', /LINK03/);
    refused('import { Box } from "sample"; export function main(): void { const box = new Box<string>(); }', /SIG03 expected 0 found 1/);
    refused('import { need } from "sample"; export function main(): void { need(null); }', /LINK10.*not supported yet: Need/);
    refused('import { f } from "none"; export function main(): void { f(); }', /LINK07 .*No installed package provides the name none\./);
    const output = built(packages, 'import { f } from "sample"; export function main(): void { f("a"); }', null);
    assert.deepEqual(output.manifest.bindings.map(row => [row.name, row.specifier]), [["f", "sample"]]);
});

test("the output has to load the package that was described", () => {
    const cwd = project({ words });
    writeFileSync(join(cwd, "main.ts"), 'import { version } from "words"; export function main(): void { if (version() !== "1.2") throw new Error("other"); }');
    // Another copy of the package is nearer to this output.
    const at = join(cwd, "inner/node_modules/words");
    mkdirSync(at, { recursive: true });
    for (const [name, content] of [["package.json", JSON.stringify({ name: "words", version: "2.0.0", type: "module", exports: { types: "./index.d.ts", default: "./index.js" } })], ["index.d.ts", words.types], ["index.js", words.code]]) {
        writeFileSync(join(at, name), content);
    }
    const { stderr } = build(cwd, { output: "inner/out" }, 1);
    assert.match(stderr, /^main\.ts:1:69 JS_PROVIDER version of \S+ is in a copy of words that the output cannot load\.\n$/);
    build(cwd, { output: "outer/deep/out" });
    assert.equal(execute(cwd, 'await import("./outer/deep/out/start.mjs");').stdout, "");
});

test("a package result distinguishes errors, arrays and bytes", () => {
    const packet = {
        types: `export declare function read(mode: number): Error | string[] | Uint8Array;
            export declare function pass(value: string[] | Uint8Array): string;`,
        code: `export const read = n => n === 1 ? new Error("fail") : n === 2 ? ["ok"] : Uint8Array.of(12);
            export const pass = v => Array.isArray(v) ? "array" : "view";`,
    };
    const output = built({ packet }, `
        import { read, pass } from "packet";
        export function run(n: float64): string {
            const x = read(n);
            if (is<Error>(x)) return x.message;
            if (is<string[]>(x)) return pass(x);
            return pass(x);
        }
    `, ["run"]);
    exercise(output, 'assert.deepEqual([api.run(1), api.run(2), api.run(3)], ["fail", "array", "view"]);');
});

test("a reserved export keeps the surviving overload or the reason for its omission", () => {
    for (const name of ["erase", "delete"]) {
        const packages = other => ({ detail: {
            types: `export interface Need { list: string[] }
                declare function erase(opts: Need): void;
                ${other}
                export { erase as ${name} };`,
            code: `function erase(value) { if (value !== "ok") throw new Error("wrong value"); } export { erase as ${name} };`,
        } });
        const source = value => `import { ${name} as remove } from "detail"; export function run(): void { remove(${value}); }`;
        built(packages(""), source("null"), null, { reject: /LINK10.*not supported yet: Need/ });
        const output = built(packages("declare function erase(opts: string): void;"), source('"ok"'), ["run"]);
        exercise(output, "api.run();");
    }
});

test("a package sees the actual alternatives inside a list and returns a callable or text", () => {
    const nested = {
        types: "export declare function choose(rows: (string[] | Uint8Array)[]): string | (() => string);",
        code: `export function choose(rows) {
            if (rows.length === 0) return "empty";
            const [text, bytes] = rows;
            if (!Array.isArray(text) || !(bytes instanceof Uint8Array)) throw new Error("wrong form");
            return () => text[0] + bytes[0];
        }`,
    };
    const output = built({ nested }, `
        import { choose } from "nested";
        export function run(full: boolean): string {
            const words: string[] = ["ok"];
            const bytes: uint8[] = [4];
            const rows: (string[] | uint8[])[] = [move(words), move(bytes)];
            const answer = choose(rows.slice(0, full ? 2 : 0));
            if (is<string>(answer)) return answer;
            return answer();
        }
    `, ["run"]);
    exercise(output, 'assert.deepEqual([api.run(false), api.run(true)], ["empty", "ok4"]);');
});

test("a package's listed number and truth inputs are checked before the call", () => {
    const limited = {
        types: "export declare function pick(index: 1 | 2, yes: true): number;",
        code: 'export function pick(index, yes) { if (yes !== true) throw new Error("wrong truth"); return index; }',
    };
    const using = 'import { pick } from "limited"; ';
    const output = built({ limited }, using + `
        export function first(): float64 { return pick(1, true); }
        export function second(): float64 { return pick(2, true); }
    `, ["first", "second"]);
    exercise(output, "assert.deepEqual([api.first(), api.second()], [1, 2]);");
    for (const inputs of ["3, true", "1, false", "n, true", "2, flag"]) {
        const source = using + `export function value(n: float64, flag: boolean): float64 { return pick(${inputs}); }`;
        built({ limited }, source, ["value"], { reject: /EXTERNAL03/ });
    }
});

test("an imported Camera and its copy have one identity, unlike a second Camera", () => {
    const output = built({ sample: {
        types: "export declare class Camera { focus(): void; }",
        code: "export class Camera { focus() {} }",
    } }, `
        import { Camera } from "sample";
        export function same(): boolean {
            const first = new Camera();
            const second = first;
            const other = new Camera();
            return first === second && first !== other;
        }
    `, ["same"]);
    exercise(output, "assert.equal(api.same(), true);");
});
