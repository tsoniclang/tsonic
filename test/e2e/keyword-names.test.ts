import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, checkSource, ModuleKey, ProjectRoot, Rejected, SourceInput, SourceProject } from "../reader/client.mjs";
import { generous, good } from "../fixtures/consumer.ts";
import { accepted } from "../fixtures/marked.ts";

const words = "export type type = boolean; export type as = boolean; export function from(): type { return true; } " +
    "export function type(): type { return true; } export function as(): as { return true; }";

function linked(line: string) {
    const encoder = new TextEncoder();
    const files = { main: line + "\n" + good, words };
    const inputs = Object.entries(files).map(([name, text]) =>
        new SourceInput(new ModuleKey("app", name), name + ".ts", "src/" + name + ".ts", encoder.encode(text)));
    return checkSource(new SourceProject(ProjectRoot.application(new ModuleKey("app", "main")), inputs, [], generous));
}

test("type and as are ordinary names of types, functions and parameters", () => {
    accepted("type type = boolean; function f(type: type): type { return type; }");
    accepted("function as(as: boolean): boolean { return as; }");
});

// The use after each import shows which name it introduced, and whether it is a type or a function.
for (const [names, use] of [
    ["type", "function f(): boolean { return type(); }"],
    ["type type", "function f(): type { return true; }"],
    ["type as", "function f(): as { return true; }"],
    ["type as as", "function f(): boolean { return as(); }"],
    ["type as T", "function f(): boolean { return T(); }"],
    ["type as as T", "function f(): T { return true; }"],
    ["type as as as", "function f(): as { return true; }"],
    ["type type as T", "function f(): T { return true; }"],
    ["as as as", "function f(): boolean { return as(); }"],
    ["from", "function f(): boolean { return from(); }"],
]) {
    test("import { " + names + " } names what its position says", () => {
        assert.equal(linked("import { " + names + ' } from "./words.js"; ' + use).kind(), Accepted);
    });
}

test("words can be exported again under other words", () => {
    assert.equal(linked('export { type type as as } from "./words.js"; export { type as from } from "./words.js";').kind(), Accepted);
});

test("a second alias is refused at its keyword", () => {
    const result = linked('import { type as as as as } from "./words.js";');
    assert.equal(result.kind(), Rejected);
    const first = result.diagnostics().at(0);
    assert.deepEqual([first.code(), first.span().start(), first.span().end()], ["SYN03", 23, 25]);
});
