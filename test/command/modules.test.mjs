import assert from "node:assert/strict";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { build, run, sandbox, write } from "../support/project.mjs";
import { Reader } from "../../command/reader.mjs";

const types = `export function twice(value: number): number;
export function first<T>(a: T, b: T): T;
export function bytes(input: Uint8Array): Uint8Array;
export function optional(value: string): string | undefined;
export function text(value: string): string;
export function text(value: number): number;
export const version: number;
`;
function install(cwd, source = types) {
    const module = join(cwd, "node_modules", "sample");
    mkdirSync(module, { recursive: true });
    write(module, "package.json", JSON.stringify({ name: "sample", version: "1.0.0", type: "module",
        exports: { ".": { types: "./index.d.ts", import: "./index.mjs" } } }));
    write(module, "index.d.ts", source);
    write(module, "index.mjs", `export const twice = value => value * 2, first = a => a, text = value => value;
export const bytes = input => input, optional = () => undefined, version = 1;`);
}

const rule = (name, inputs = [{}], module = "sample") => ({
    foreign: { module, name }, inputs, thread: "program", requires: "nothing", fails: false, reenters: false,
});

function project(source, rules, main = "export function main(): void {}") {
    const cwd = sandbox({ "main.ts": main, "api.ts": source, "api.rules.json": JSON.stringify(rules) });
    install(cwd);
    return cwd;
}

test("a written module uses its own id and the reader's conversions beside an ordinary import", () => {
    const cwd = project(`export declare function scale(value: float64): float64;
export declare function number(value: float64): float64;
export declare function maybe(value: string): string | null;
export declare function bytes(input: Slice<uint8>): uint8[];`, {
        scale: rule("twice"), number: rule("text"), maybe: rule("optional"), bytes: rule("bytes", [{ escapes: "no" }]),
    }, `import { scale, number, maybe, bytes } from "./api";
import { twice } from "sample";
export function main(): void {
    const data: uint8[] = [3, 9];
    if (number(scale(4.0)) !== twice(4.0)) throw new Error("wrong function");
    if (maybe("missing") !== null) throw new Error("wrong absence");
    if (bytes(data.slice(1))[0] !== 9) throw new Error("wrong range");
}`);
    build(cwd);
    run(cwd, ["out/start.mjs"]);
});

test("every admitted request is checked without requiring a companion file or adding an unused import", () => {
    const source = "export declare function check(x: float64): float64;";
    const main = 'import { check } from "./api"; export function main(): void {}';
    const cwd = project(source, { check: rule("twice") }, main);
    build(cwd);
    for (const name of readdirSync(join(cwd, "out")).filter(file => file.endsWith(".mjs"))) {
        assert.doesNotMatch(readFileSync(join(cwd, "out", name), "utf8"), /["']sample["']/);
    }
    for (const [type, row] of [
        [source, rule("missing")], [source, rule("version")], [source, rule("twice", [{}], "absent")],
        [source.replace("x: float64", "x: int32"), rule("twice")],
        [source.replace("x: float64", "x: owned<float64>"), rule("twice")],
        [source.replace("): float64", "): string"), rule("twice")],
    ]) {
        const wrong = project(type, { check: row }, main);
        write(wrong, "api.mjs", "export function check(x) { return x; }");
        assert.match(build(wrong, {}, 1).stderr, /api\.ts.*JS_PROVIDER/);
    }
});

test("one platform parameter has one meaning across all inputs and the result", () => {
    const source = "export declare function choose(a: string, b: string): string;";
    const main = `import { choose } from "./api";
export function main(): void { if (choose("a", "b") !== "a") throw new Error("choice"); }`;
    const rules = { choose: rule("first", [{}, {}]) };
    const cwd = project(source, rules, main);
    build(cwd);
    run(cwd, ["out/start.mjs"]);
    const changed = project(source.replace("b: string", "b: float64"), rules, 'import { choose } from "./api"; export function main(): void {}');
    assert.match(build(changed, {}, 1).stderr, /JS_PROVIDER/);
});

test("a different installation beside the output cannot supply a checked link", () => {
    const folder = sandbox(), child = join(folder, "child");
    install(folder);
    install(child);
    const reader = new Reader();
    reader.bind("f", folder, child, "sample", "twice", JSON.stringify([0, ["call", [["read", "float64"]], "float64", []], [null]]));
    reader.site("f", "app", "a.ts", "f");
    reader.link(folder);
    assert.match(reader.steps()[0][1], /copy.*cannot load/);
});
