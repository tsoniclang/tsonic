import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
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
    for (const [folder, value] of [["left", 1], ["right", -4]]) {
        const at = join(cwd, folder);
        mkdirSync(at);
        write(at, "tool.d.ts", `export declare function adjust(value: number): number;
export declare class Box { constructor(value: number); read(): number; }`);
        write(at, "tool.js", `export function adjust(value) { return value + ${value}; }
export class Box { constructor(value) { this.value = value; } read() { return this.value; } }`);
    }
    build(cwd, { output: "nested/js" });
    run(cwd, ["nested/js/start.mjs"]);
});

test("explicit JavaScript sources report missing or malformed files at the import", () => {
    for (const [code, declaration, problem] of [
        ["export const n = 1;", null, /tool\.d\.ts/],
        ["export const n = ;", "export const n: number;", /tool\.js/],
        ["export const n = 1;", "export const n: ;", /tool\.d\.ts/],
    ]) {
        const cwd = sandbox({ "main.ts": 'import { n } from "./tool.js"; export function main(): void { if (n === 0.0) throw new Error("zero"); }', "tool.js": code });
        if (declaration !== null) write(cwd, "tool.d.ts", declaration);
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
