import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";

const grammar = [
    'import { uint32 } from "lang:numbers";',
    "type Failure = { flags: boolean, offset: uint32, reason: string };",
    "type Parsed = { value: string, error: null } | { value: null, error: Failure };",
    "export function parse(text: string, flags: string): Parsed { return { value: text, error: null }; }",
].join("\n");
const root = { main: "src/main.ts", targets: ["x"] };
const slash = { module: "./grammar", export: "parse" };

export function profiles(command, folder, write) {
    test("slash works with default, explicit and empty automatic imports", async () => {
        const at = join(folder, "literal");
        await write(at, {
            "src/main.ts": "export function main(): void { const text = /yes/; }",
            "src/grammar.ts": grammar,
        });
        for (const autoImport of [undefined, ["lang:defaults"], []]) {
            await write(at, { "tsonic.json": JSON.stringify({ ...root, slash, autoImport }) });
            const result = await command(at, ["check"]);
            assert.equal(result.code, 0, result.errors);
        }
    });

    test("an installed package needs its own factory, including through two imported files", async () => {
        const at = join(folder, "literal-owner");
        const dependency = { name: "words:", targets: ["x"] };
        await write(at, {
            "tsonic.json": JSON.stringify({ ...root, slash }),
            "src/main.ts": 'import { word } from "words:first"; export function main(): void { word(); }',
            "src/grammar.ts": grammar,
            installed: "words@1 words\n",
            "words/tsonic.json": JSON.stringify(dependency),
            "words/src/first.ts": 'export { word } from "./second";',
            "words/src/second.ts": "export function word(): string { return /yes/; }",
            "words/src/grammar.ts": grammar,
        });
        const missing = await command(at, ["check"]);
        assert.equal(missing.code, 1, missing.errors);
        assert.match(missing.errors, /second\.ts.*LINK07/);
        await write(at, { "words/tsonic.json": JSON.stringify({ ...dependency, slash }) });
        const valid = await command(at, ["check"]);
        assert.equal(valid.code, 0, valid.errors);
        await write(at, {
            "words/tsonic.json": JSON.stringify({ ...dependency, slash: { ...slash, export: "missing" } }),
        });
        const wrong = await command(at, ["check"]);
        assert.equal(wrong.code, 1, wrong.errors);
        assert.match(wrong.errors, /words\/tsonic\.json.*LINK03/);
    });

    test("reject malformed settings before collecting and distinguish the two value spans", async () => {
        const at = join(folder, "literal-errors");
        await write(at, { "src/main.ts": "export function main(): void {}", "src/grammar.ts": grammar });
        for (const [value, diagnostic] of [
            [{ module: "./grammar" }, /SET03.*slash\.export/],
            [{ export: "parse" }, /SET03.*slash\.module/],
            [{ ...slash, module: 0 }, /SET03.*slash\.module/],
            [{ ...slash, export: "" }, /SET03.*slash\.export/],
            [{ ...slash, extra: true }, /SET02.*slash\.extra/],
            [[], /SET03.*slash/],
        ]) {
            await write(at, { "tsonic.json": JSON.stringify({ ...root, slash: value }) });
            const result = await command(at, ["check"]);
            assert.equal(result.code, 1, result.errors);
            assert.match(result.errors, diagnostic);
        }
        for (const key of ["module", "export"]) {
            const value = key === "module" ? "./missing" : "missing";
            const settings = JSON.stringify({ ...root, slash: { ...slash, [key]: value } }, null, 4);
            const line = settings.split("\n").findIndex(row => row.includes(JSON.stringify(value))) + 1;
            await write(at, { "tsonic.json": settings });
            const result = await command(at, ["check"]);
            assert.equal(result.code, 1, result.errors);
            assert.ok(result.errors.includes("tsonic.json:" + line + ":"), result.errors);
        }
    });
}
