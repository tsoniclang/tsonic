import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { build, run, sandbox, write } from "../support/project.mjs";

test("explicit JavaScript sources keep their declarations and location across aliases and a nested output", () => {
    const cwd = sandbox({
        "main.ts": `import { Box, plus } from "./entry";
import { adjust as minus } from "./right/tool.js";
export function main(): void {
    const box = new Box(plus(8.0));
    if (minus(box.read()) !== 5.0) throw new Error("wrong file");
}`,
        "entry.ts": 'export { Box, adjust as plus } from "./left/tool.js";',
    });
    for (const [folder, value] of [
        ["left", 1],
        ["right", -4],
    ]) {
        const at = join(cwd, folder);
        mkdirSync(at);
        write(
            at,
            "tool.d.ts",
            `export declare function adjust(value: number): number;
export declare class Box { constructor(value: number); read(): number; }`,
        );
        write(
            at,
            "tool.js",
            `export function adjust(value) { return value + ${value}; }
export class Box { constructor(value) { this.value = value; } read() { return this.value; } }`,
        );
    }
    build(cwd, { output: "nested/js" });
    run(cwd, ["nested/js/start.mjs"]);
});

test("a source without declarations exposes native bindings only and malformed files fail at the import", () => {
    for (const [code, declaration, problem] of [
        ["export const n = 1;", null, /LINK03 "n"/],
        ["export const n = ;", "export const n: number;", /tool\.js/],
        ["export const n = 1;", "export const n: ;", /tool\.d\.ts/],
    ]) {
        const cwd = sandbox({
            "main.ts":
                'import { n } from "./tool.js"; export function main(): void { if (n === 0.0) throw new Error("zero"); }',
            "tool.js": code,
        });
        if (declaration !== null) {
            write(cwd, "tool.d.ts", declaration);
        }
        const { stderr } = build(cwd, {}, 1);
        assert.match(stderr, /main\.ts/);
        assert.match(stderr, problem);
    }
});

test("explicit JavaScript sources protect a consulted declaration in the output folder", () => {
    const cwd = sandbox({
        "main.ts": 'import { value } from "./tool.js"; export function main(): void { value(); }',
        "tool.js": "export function value() { return 42; }",
        "tool.d.ts": 'export { value } from "./out/decl.js";',
    });
    mkdirSync(join(cwd, "out"));
    const declaration = "export function value(): number;";
    write(cwd, "out/decl.d.ts", declaration);
    const { stderr } = build(cwd, {}, 1);
    assert.match(stderr, /FILE04/);
    assert.equal(readFileSync(join(cwd, "out/decl.d.ts"), "utf8"), declaration);
});

test("explicit JavaScript sources belong to the reader inside an installed Tsonic package", () => {
    const cwd = sandbox({
        "main.ts":
            'import { twice } from "widget:math"; export function main(): void { if (twice(3.0) !== 6.0) throw new Error("result"); }',
    });
    writeFileSync(join(cwd, "package.json"), JSON.stringify({ type: "module", dependencies: { widget: "1.0.0" } }));
    const pkg = join(cwd, "node_modules/widget");
    mkdirSync(join(pkg, "src"), { recursive: true });
    write(pkg, "package.json", JSON.stringify({ name: "widget", version: "1.0.0", type: "module" }));
    write(pkg, "tsonic.json", JSON.stringify({ name: "widget:", targets: ["js"] }));
    write(pkg, "src/math.ts", 'export { twice } from "./codec.js";');
    write(pkg, "src/codec.js", "export function twice(n) { return n * 2; }");
    write(pkg, "src/codec.d.ts", "export function twice(n: number): number;");
    build(cwd);
    run(cwd, ["out/start.mjs"]);
});

test("explicit JavaScript sources in the first command distinguish a relative alias and an installed file", async () => {
    const { installedSources } = await import("../../build/first-command.mjs");
    const pkg = sandbox();
    mkdirSync(join(pkg, "src"));
    write(pkg, "tsonic.json", JSON.stringify({ name: "widget:", targets: ["js"] }));
    write(pkg, "src/math.ts", 'export { twice } from "./codec.js";');
    write(pkg, "src/codec.js", "export function twice(n) { return n * 2; }");
    write(pkg, "src/codec.d.ts", "export function twice(n: number): number;");
    const { library, requests } = installedSources(new Map([["widget", pkg]]));
    assert.equal(library("project", "widget:math"), library("widget", "./math.js"));
    assert.equal(library("widget", "./codec.js"), null);
    const [row] = requests([{ instance: "widget", specifier: "./codec.js", names: ["twice"] }]);
    assert.equal(row.source, join(pkg, "src/codec.js"));
    write(pkg, "src/math.js", "export const n = 1;");
    assert.throws(() => library("widget", "./math.js"), /Ambiguous/);
});

test("the first command takes one installed implementation and preserves its portability", async () => {
    const { installedSources } = await import("../../build/first-command.mjs");
    const pkg = sandbox();
    mkdirSync(join(pkg, "src"));
    write(pkg, "tsonic.json", JSON.stringify({ name: "widget:", targets: ["js", "rust"], internal: ["hidden"] }));
    const body = "export function one(): int32 { return 1; }";
    write(pkg, "src/pair.ts", 'import { other } from "./not-on-js"; export function one(): int32 { return other(); }');
    for (const path of ["pair.js.ts", "only.js.ts", "portable.ts", "hidden.ts"]) {
        write(pkg, "src/" + path, body);
    }
    const { source, library } = installedSources(new Map([["widget", pkg]]));
    const pair = library("project", "widget:pair");
    assert.equal(pair, source("widget", "pair.ts"));
    assert.equal(pair.bytes.toString(), body);
    assert.deepEqual(pair.targets, ["js", "rust"]);
    assert.equal(pair.shared, false);
    assert.deepEqual(library("project", "widget:only").targets, ["js"]);
    assert.equal(library("project", "widget:portable").shared, true);
    assert.equal(source("widget", "hidden.ts").shared, false);
});
