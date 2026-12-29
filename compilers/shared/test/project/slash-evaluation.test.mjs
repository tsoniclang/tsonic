import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as api from "@tsonic/host";

const grammar = readFileSync(new URL("./grammar.tsonic.ts", import.meta.url), "utf8");
const withOffset = value => grammar.replace("offset: count,", `offset: ${value},`);
const problem = "type Problem = { flags: boolean, offset: uint32, reason: string };";
const record =
    problem +
    `
type Pair = { pattern: string, flags: string };
type Result = { value: Pair, error: null } | { value: null, error: Problem };
export function literal(pattern: string, flags: string): Result {
    return { value: { pattern, flags }, error: null };
}`;

function check(source, factory = grammar, error = null) {
    const project = api.createProject(false);
    api.limitSource(project, 32, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 10000000, 1000);
    api.limitEvaluation(project, 1000000, 128, 8000000);
    api.addModule(project, "app", "main.ts", Buffer.from(source));
    api.addRoot(project, "app", "main.ts");
    if (factory !== null) {
        api.addModule(project, "foreign", "grammar.ts", Buffer.from(factory));
        api.addModule(project, "foreign", "public.ts", Buffer.from('export { literal as parse } from "./grammar";'));
        api.mapModule(project, "app", "unusual", "foreign", "public.ts");
        api.useSlash(
            project,
            "app",
            "unusual",
            "parse",
            "config.json",
            api.settingsSpan(1, 8),
            api.settingsSpan(10, 15),
        );
    }
    const result = api.checkSource(project);
    const details = JSON.stringify([result.issue, result.limit, result.diagnostics]);
    assert.deepEqual(
        result.diagnostics.map(d => d.code),
        error ? [error] : [],
        details,
    );
    assert.equal(result.assembly !== null, !error, details);
    return result.diagnostics[0];
}

test("a re-exported function supplies the type and meaning of an unfamiliar grammar", () => {
    check(`function length<T>(): uint32 { return /+++/p; }
        function verify(): boolean {
            if (length<int32>() !== 3 || length<string>() !== 3 || /+/p !== 1) throw new Error("count");
            return true;
        }
        const result = verify();
        export function run(): boolean { return result; }`);
});

test("raw text and flags survive nested requests and repeated record results", () => {
    check(
        String.raw`function verify(): boolean {
        const a = /a\/b/xyz;
        const b = /a\/b/xyz;
        if (a.pattern !== "a\\/b" || b.flags !== "xyz") throw new Error("spelling");
        return true;
    }
    const result = verify();
    export function run(): boolean { return result; }`,
        record,
    );
});

test("even an unused function reports the original character and the factory reason", () => {
    for (const [type, literal, code, at, reason] of [
        ["", "/+😀+/p", "REG01", "😀", "Expected +"],
        ["<T>", "/+a+/p", "REG01", "a", "Expected +"],
        ["", "/++/ñ", "REG02", "ñ", "Expected p"],
    ]) {
        const source = `function unused${type}(): void { const item = ${literal}; } export function run(): void {}`;
        const row = check(source, grammar, code);
        assert.equal(source.slice(row.site.start, row.site.end), at);
        assert.equal(row.reason, reason);
    }
});

test("the setting is checked before use, absence only at the delimiter", () => {
    for (const factory of [
        grammar.replace("pattern: string", "pattern: owned<string>"),
        grammar.replace("literal(", "literal<T>("),
        withOffset(0).replace("offset: uint32", "offset: int32"),
        grammar.replace("value: uint32", "value: uint32 | null"),
        grammar + "export function literal(n: int32): int32 { return n; }",
    ]) {
        const { site } = check("export function run(): void {}", factory, "LINK07");
        assert.deepEqual([site.module, site.start, site.end], ["config.json", 10, 15]);
    }
    const source = "export function run(): void { const item = /++/p; }";
    const { site } = check(source, null, "LINK07");
    assert.equal(source.slice(site.start, site.end), "/");
});

test("a malformed offset belongs to the factory", () => {
    const factory = withOffset(1);
    const { site } = check("export function run(): uint32 { return /😀/p; }", factory, "LINK07");
    assert.equal(site.module, "grammar.ts");
});
