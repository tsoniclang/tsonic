import * as api from "@tsonic/host";
import assert from "node:assert/strict";
import { test } from "node:test";

function check(source) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 100000, 10000, 100);
    api.limitAnalysis(project, 128, 1000000, 100);
    api.limitEvaluation(project, 1000, 64, 10000);
    api.addRoot(project, "app", "a.ts");
    api.addModule(project, "app", "a.ts", Buffer.from(source));
    api.nameModule(project, "a.ts", "src/a.ts");
    const { diagnostics, program } = api.checkSource(project);
    return { program, found: diagnostics?.map(row => [row.code, source.slice(row.site.start, row.site.end)]) };
}

// Part 20, section 11. The change that builds a form removes its row here and in names/unbuilt.
const forms = [
    ["export function run(p: { a: int32 }): void {}", "{ a: int32 }"],
    ["export function run(): void { const p = { a: 1 }; }", "{ a: 1 }"],
    ["export function run(p: int32[2]): void { const [a, b] = p; }", "[a, b]"],
    ["export function run(p: int32 | null): void { switch (p) { case has<int32>: ; default: ; } }", "has<int32>"],
    ["function run() { return 1; }", "run"],
    ["export function run(p: int32): boolean { return has<int32>(p); }", "has"],
];

test("a form without types is refused where it stands", () => {
    for (const [source, at] of forms) assert.deepEqual(check(source), { program: null, found: [["SYN06", at]] }, source);
});

test("a declaration of the program with the name `has` is no such form", () => {
    assert.deepEqual(check("function has<T>(x: int32): int32 { return x; } export function run(): int32 { return has<int32>(1); }").found, []);
});
