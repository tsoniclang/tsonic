import * as api from "@tsonic/host";
import assert from "node:assert/strict";
import { test } from "node:test";

function add(project, module, source, instance = "app") {
    api.addModule(project, instance, module, Buffer.from(source));
    api.nameModule(project, module, module, "src/" + module);
}

function begin(source) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 100000, 10000, 100);
    api.limitAnalysis(project, 128, 1000000, 100);
    api.limitEvaluation(project, 1000, 64, 10000);
    api.addRoot(project, "app", "a.ts");
    add(project, "a.ts", source);
    return project;
}

function check(project) {
    const { issue, diagnostics, assembly } = api.checkSource(project);
    const program = assembly?.program ?? null;
    return {
        program,
        issue: issue && [issue.code, issue.field],
        codes: diagnostics?.map(row => row.code),
        diagnostics,
    };
}

const use = "export function f(): int32 { return now(); }";
const names = rows => rows.map(row => [row.specifier, row.names]);
function openList(project, instance = "app", path = "tsonic.json") {
    api.beginAutoImports(project, instance, path, 0, 60);
    api.useAmbient(project, instance, "lang:defaults", path, 0, 1);
}

test("an ambient module is wanted with all names that a file does not explain", () => {
    const project = begin(
        [
            'import { a, type T } from "h"; import type { U } from "h"; export { b } from "h"; export { c };',
            "function own(x: Free): own { return x; } const n: int32 = 1; type A = int32; interface I {}",
            "export class C { m(): A { own(n); a(); later(x); new Other(); return this.member; } }",
            "export function f(p: C, t: T, u: U, i: I): A { return A; }",
        ].join("\n"),
    );
    openList(project);
    api.useAmbient(project, "app", "g", "tsonic.json", 12, 15);
    const { state, rows } = api.wantedModules(project);
    assert.equal(state, "open");
    assert.deepEqual(
        rows.map(row => [row.instance, row.specifier, row.path, row.module, row.start, row.end]),
        [
            ["app", "h", null, "a.ts", 26, 29],
            ["app", "g", null, "tsonic.json", 12, 15],
        ].sort((x, y) => (x[3] < y[3] ? -1 : 1)),
    );
    // `own` is a value of the file and not a type, and `A` is a type and not a value. `x` is an input.
    assert.deepEqual(rows.find(row => row.specifier === "g").names, [
        "A",
        "Free",
        "Other",
        "c",
        "int32",
        "later",
        "own",
        "x",
    ]);
    assert.ok(!rows.find(row => row.specifier === "g").names.includes("Map"));
    assert.deepEqual(rows.find(row => row.specifier === "h").names, ["T", "U", "a", "b"]);
});

test("the names of a package do not depend on the number of questions", () => {
    const project = begin('import { h } from "./b"; export function f(): int32 { return now() + h(); }');
    api.wantedModules(project);
    openList(project);
    api.useAmbient(project, "app", "g", "tsonic.json", 0, 3);
    add(project, "b.ts", "export function h(): int32 { return other(); }");
    api.answerMissing(project, "app", "b");
    const { rows } = api.wantedModules(project);
    assert.deepEqual(
        rows.map(row => row.specifier).filter(name => name === "g"),
        ["g"],
    );
});

test("each ambient module gets all names, and a library gives none", () => {
    const project = begin('import { h } from "l"; ' + use);
    add(project, "l.ts", "export function h(): int32 { return hidden(); }", "lib");
    api.mapModule(project, "app", "l", "lib", "l.ts");
    openList(project);
    api.useAmbient(project, "app", "g", "tsonic.json", 0, 3);
    api.useAmbient(project, "app", "k", "tsonic.json", 4, 7);
    const { rows } = api.wantedModules(project);
    assert.deepEqual(
        names(rows).map(([name]) => name),
        ["g", "k"],
    );
    for (const row of rows) {
        assert.deepEqual(row.names, ["int32", "now"]);
    }
});

test("a place in the settings has no line", () => {
    const project = begin(use);
    openList(project);
    api.useAmbient(project, "app", "g", "tsonic.json", 3, 6);
    api.answerUnknown(project, "app", "g", "no library has this name");
    const { diagnostics } = check(project);
    assert.deepEqual(
        diagnostics.map(({ code, site, reason }) => [
            code,
            site.instance,
            site.module,
            site.path,
            site.line,
            site.column,
            site.start,
            site.end,
            reason,
        ]),
        [["LINK07", "app", "tsonic.json", "tsonic.json", null, null, 3, 6, "no library has this name"]],
    );
});

test("automatic imports require coverage of every importing target", () => {
    const outcome = restricted => {
        const project = begin(use);
        add(project, "g.ts", "export function now(): int32 { return 1; }", "lib");
        api.mapModule(project, "app", "g", "lib", "g.ts");
        openList(project);
        api.useAmbient(project, "app", "g", "tsonic.json", 3, 6);
        api.offerTarget(project, "app", "g", true, "x");
        api.offerTarget(project, "app", "g", true, "y");
        api.useTarget(project, "app", "a.ts", "x");
        api.useTarget(project, "app", "a.ts", restricted ? "y" : "z");
        return check(project);
    };
    assert.notEqual(outcome(true).program, null);
    const { diagnostics } = outcome(false);
    assert.deepEqual(
        diagnostics.map(({ code, site, spelling, related }) => [code, site.start, spelling, related[0].module]),
        [["LINK09", 36, "g", "tsonic.json"]],
    );
});

test("an entry that is no entry is refused", () => {
    const outcome = (...entry) => {
        const project = begin(use);
        openList(project, entry[0], entry[2]);
        api.useAmbient(project, ...entry);
        return check(project).issue;
    };
    assert.deepEqual(outcome("other", "g", "tsonic.json", 0, 1), ["IN03", "ambient"]);
    assert.deepEqual(outcome("app", "g", "tsonic.json", 2, 1), ["IN03", "ambient"]);
    assert.deepEqual(outcome("app", "g", "tsonic.json", 0.5, 1), ["IN03", "ambient"]);
    assert.deepEqual(outcome("app", "", "tsonic.json", 0, 1), ["IN03", "ambient"]);
    assert.deepEqual(outcome("app", "g", "a.ts", 0, 1), ["IN04", "key"]);
    const project = begin(use);
    api.describeModule(project, "lib", "g", "g", "1");
    openList(project);
    api.useAmbient(project, "app", "g", "tsonic.json", 0, 1);
    assert.deepEqual(check(project).issue, ["IN10", "ambient"]);
});

test("a path in the ambient list has just its settings finding, confined to its package", () => {
    const project = begin('import { h } from "l"; ' + use);
    add(project, "l.ts", "export function h(): int32 { return unknown(); }", "lib");
    api.mapModule(project, "app", "l", "lib", "l.ts");
    openList(project);
    api.useAmbient(project, "app", "./own", "tsonic.json", 3, 10);
    const { diagnostics } = check(project);
    assert.deepEqual(
        diagnostics.map(({ code, site, spelling }) => [code, site.module, spelling]),
        [
            ["LINK07", "tsonic.json", "./own"],
            ["BIND04", "l.ts", "unknown"],
        ],
    );
});

test("a local export asks ambient modules only for a name the whole file cannot explain", () => {
    const project = begin(
        [
            "export { now as then, earlier, later, imported, free };",
            "const now: int32 = 1; type earlier = int32; function later(): void {}",
            'import { other as imported } from "h";',
        ].join("\n"),
    );
    openList(project);
    api.useAmbient(project, "app", "g", "tsonic.json", 0, 3);
    assert.deepEqual(api.wantedModules(project).rows.find(row => row.specifier === "g").names, ["free", "int32"]);
});

function forwarded(order, source) {
    const project = begin(source);
    api.useTarget(project, "app", "a.ts", "y");
    add(
        project,
        "p.ts",
        "export class C { static readonly size: uint32 = 3; } export function now(): int32 { return 1; }",
        "lib",
    );
    add(project, "q.ts", "export function now(): int32 { return 2; }", "lib");
    openList(project);
    order.forEach((name, i) => {
        const pass =
            name === "types"
                ? 'export type { C } from "./p.js";'
                : name === "other"
                  ? 'export { now } from "./q.js";'
                  : 'export { C, now } from "./p.js";';
        add(project, name + ".ts", pass, "lib");
        api.mapModule(project, "app", name, "lib", name + ".ts");
        api.useAmbient(project, "app", name, "tsonic.json", i * 10, i * 10 + name.length);
        if (name.startsWith("only")) {
            api.offerTarget(project, "app", name, true, "x");
        }
    });
    return check(project);
}

test("ambient forwarding compares declarations before availability in either order", () => {
    for (const order of [
        ["onlyA", "all"],
        ["all", "onlyA"],
    ]) {
        assert.notEqual(forwarded(order, use).program, null);
        assert.notEqual(forwarded(order, "export { now };").program, null);
    }
    assert.deepEqual(forwarded(["onlyA", "onlyB"], use).codes, ["LINK09"]);
    assert.deepEqual(forwarded(["onlyA", "other"], use).codes, ["LINK02"]);
    assert.notEqual(forwarded(["onlyA", "other"], "export const unused: int32 = 1;").program, null);
});

test("an ambient type-only route cannot make the constructor available", () => {
    for (const order of [
        ["types", "onlyA"],
        ["onlyA", "types"],
    ]) {
        assert.notEqual(forwarded(order, "export type { C };").program, null);
        assert.notEqual(forwarded(order, "export function f(x: C): void {}").program, null);
        assert.deepEqual(forwarded(order, "export function f(): C { return new C(); }").codes, ["LINK09"]);
        assert.deepEqual(forwarded(order, "export type Fixed = int32[C.size];").codes, ["LINK09"]);
    }
});

test("an ambient module never asks itself to explain a local export", () => {
    const project = begin("export { now };");
    api.mapModule(project, "app", "g", "app", "a.ts");
    openList(project);
    api.useAmbient(project, "app", "g", "tsonic.json", 0, 3);
    assert.deepEqual(check(project).codes, ["LINK03"]);
});
