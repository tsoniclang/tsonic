import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { build, exercise, execute, text } from "../support/project.mjs";
import { built, project } from "../support/packages.mjs";

// Programs that call functions of Node and of packages. The real compiler checks and writes them, and Node runs them.

test("a program uses functions of Node", () => {
    const output = built(
        {},
        `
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
    `,
        ["copy", "read", "readable"],
    );
    writeFileSync(join(output.cwd, "a.txt"), "text");
    exercise(
        output,
        `
        assert.equal(api.copy(process.cwd(), "a.txt", "b.txt"), "text");
        assert.equal(api.copy(process.cwd(), "c.txt", "b.txt"), "c.txt");
        assert.throws(() => api.read("none"), error => error instanceof Error && error.message.startsWith("ENOENT: no such file"));
        assert.deepEqual([api.readable("a.txt"), api.readable("none")], [true, false]);
    `,
    );
    assert.deepEqual([...new Set(output.manifest.bindings.map(row => row.specifier))].sort(), ["node:fs", "node:path"]);
});

const words = {
    types: `export declare function pick(list: string, at?: number): string | undefined;
        export declare function show(value: string | null): string | null;
        export declare function kind(value: string | number | boolean): string;
        export declare function either(yes: boolean): string | number;
        export declare function run(call: (text: string | undefined, count: number) => string | number): string;
        export declare function next(): () => string;
        export declare function broken(kind: string): void;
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

const shapes = {
    types: `export interface Style { readonly mode: string; color?: string; width?: number; label: string | null;  }
        export interface Note { text: string; tags?: string[] }
        export declare class Shape { constructor(name: string, sides?: number); static square(name: string): Shape; name: string; readonly sides: number;
            area: number; parts(): Shape[]; grow(by: number): this; owner(): Shape | undefined; }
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
    const output = built(
        { shapes },
        `
        import { Circle, draw, Shape, Style } from "shapes";
        export function name(text: string): string { return new Shape(text).name(); }
        export function sides(): float64 { return Shape.square("a").sides() * 10 + new Shape("b", 5).sides(); }
        export function area(): float64 { const shape = new Shape("a"); shape.area(4); shape.grow(2).grow(3); return shape.area(); }
        export function same(): boolean { const shape = new Shape("a"); const copy = shape; copy.name("b"); return shape.name() === "b" && shape.parts()[0].name() === "b"; }
        export function owner(square: boolean): boolean { const shape = square ? Shape.square("a") : new Shape("a"); return shape.owner() !== null; }
        export function base(): float64 { const circle = new Circle(); return circle.round() ? circle.sides() : 1; }
        export function drawn(all: boolean): string {
            let style = new Style("wide", all ? "label" : null);
            if (all) style.width = 2;
            const other = style;
            style.width = null;
            return draw(new Shape("a"), other);
        }
    `,
        ["name", "sides", "area", "same", "owner", "base", "drawn"],
    );
    exercise(
        output,
        `
        import { seen } from "shapes";
        assert.equal(api.name("a"), "a"); assert.throws(() => api.name(""), /^Error: a name is needed$/);
        assert.equal(api.sides(), 45); assert.equal(api.area(), 24); assert.equal(api.same(), true);
        assert.deepEqual([api.owner(true), api.owner(false), api.base()], [true, false, 0]);
        assert.equal(api.drawn(true), "awide"); assert.equal(api.drawn(false), "awide");
        assert.deepEqual(seen, [{ mode: "wide", label: "label", width: 2 }, { mode: "wide", label: null }]);
    `,
    );
});

test("a program waits for a promise of a library, and a library for a task", () => {
    const output = built(
        { shapes },
        `
        import { finish, later, many, never } from "shapes";
        export async function twice(value: owned<string>): Task<string> { return (await later(1, value)) + (await later(1, value)); }
        export async function caught(): Task<string> { try { return await later(1, "bad"); } catch (error) { return error.message; } }
        export async function count(ms: owned<float64>): Task<uint32> { await never(1); const found = await many(ms); return found === null ? 0 : found.count; }
        export function given(value: string): void { const own = value; finish(twice(own)); }
        export function dropped(): void { const work = later(1, "bad"); throw new Error("caller"); }
    `,
        ["twice", "caught", "count", "given", "dropped"],
    );
    exercise(
        output,
        `
        import * as shapes from "shapes";
        assert.equal(await api.twice("a"), "aa"); await assert.rejects(api.twice("bad"), /^Error: late$/);
        assert.equal(await api.caught(), "late"); assert.deepEqual([await api.count(0), await api.count(1)], [0, 2]);
        assert.throws(() => api.dropped(), /caller/); api.given("b"); await new Promise(resolve => setTimeout(resolve, 30)); assert.equal(shapes.result, "bb");
        api.given("bad"); await new Promise(resolve => setTimeout(resolve, 30)); assert.equal(shapes.result, "late");
    `,
    );
});

test("everything that a library throws is an error of the program", () => {
    const output = built(
        { words },
        `
        import { broken, half, next } from "words";
        export function error(): void { broken("error"); }
        export function text(): void { broken("text"); }
        export function nothing(): void { broken("nothing"); }
        export function unfit(): string { return half(); }
        export function handled(): boolean { try { broken("nothing"); return false; } catch { return true; } }
        export function later(): void { let call = next(); call(); call(); }
    `,
        ["error", "text", "nothing", "handled", "later", "unfit"],
    );
    exercise(
        output,
        `
        for (const [name, message] of [["error", /^an error$/], ["text", /^a text$/], ["nothing", /./], ["later", /^again$/], ["unfit", /half of a surrogate pair/]]) {
            assert.throws(api[name], error => error instanceof Error && message.test(error.message), name);
        }
        assert.equal(api.handled(), true);
    `,
    );
});

test("a function is a value, and the function that calls the library is written once in a module", () => {
    const output = built(
        { words },
        `
        import { show } from "words";
        function use(call: (value: string | null) => string | null, value: string): string { return call(value) ?? "none"; }
        export function twice(value: string): string { return use(show, show(value) ?? "none"); }
    `,
        ["twice"],
    );
    exercise(output, 'assert.equal(api.twice("a"), "a");');
    const file = text(output, output.manifest.exports[0].module);
    assert.equal(file.match(/^function show/gm).length, 1);
    assert.equal(file.match(/^import .*"words"/gm).length, 1);
});

test("the output has to load the package that was described", () => {
    const cwd = project({ words });
    writeFileSync(
        join(cwd, "main.ts"),
        'import { version } from "words"; export function main(): void { if (version() !== "1.2") throw new Error("other"); }',
    );
    // Another copy of the package is nearer to this output.
    const at = join(cwd, "inner/node_modules/words");
    mkdirSync(at, { recursive: true });
    for (const [name, content] of [
        [
            "package.json",
            JSON.stringify({
                name: "words",
                version: "2.0.0",
                type: "module",
                exports: { types: "./index.d.ts", default: "./index.js" },
            }),
        ],
        ["index.d.ts", words.types],
        ["index.js", words.code],
    ]) {
        writeFileSync(join(at, name), content);
    }
    const { stderr } = build(cwd, { output: "inner/out" }, 1);
    assert.match(
        stderr,
        /^main\.ts:1:69 JS_PROVIDER version of \S+ is in a copy of words that the output cannot load\.\n$/,
    );
    build(cwd, { output: "outer/deep/out" });
    assert.equal(execute(cwd, 'await import("./outer/deep/out/start.mjs");').stdout, "");
});

test("an imported Camera and its copy have one identity, unlike a second Camera", () => {
    const output = built(
        {
            sample: {
                types: "export declare class Camera { focus(): void; }",
                code: "export class Camera { focus() {} }",
            },
        },
        `
        import { Camera } from "sample";
        export function same(): boolean {
            const first = new Camera();
            const second = first;
            const other = new Camera();
            return first === second && first !== other;
        }
    `,
        ["same"],
    );
    exercise(output, "assert.equal(api.same(), true);");
});
