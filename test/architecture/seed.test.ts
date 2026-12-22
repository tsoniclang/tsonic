import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { test } from "node:test";
import ts from "typescript";
import { readFrontend } from "../../dist/project/node.js";
import { leftValue } from "../../dist/platform/choice.js";
import { generous } from "../fixtures/consumer.ts";
import { allowed, driver, host, portable } from "./inventory.ts";

const inputs = new Set([...portable, ...host, driver]);

function dependencies(file: string, source: string): Map<string, boolean> {
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest);
    const imports = new Map<string, boolean>();
    function collect(node: ts.Node): void {
        if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
            const path = node.moduleSpecifier;
            if (path === undefined) return;
            if (!ts.isStringLiteral(path)) assert.fail(file + ": expected a module path");
            const typeOnly = ts.isImportDeclaration(node) ? node.importClause?.isTypeOnly : node.isTypeOnly;
            imports.set(path.text, !typeOnly || imports.get(path.text) === true);
        }
        if (ts.isImportTypeNode(node) || ts.isImportEqualsDeclaration(node)
            || (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword
                || (ts.isIdentifier(node.expression) && node.expression.text === "require")))) {
            assert.fail(file + ": only static ESM edges are allowed");
        }
        ts.forEachChild(node, collect);
    }
    collect(tree);
    return imports;
}

function importsOf(file: string, source: string): string[] {
    const runtime: string[] = [];
    for (const [path, value] of dependencies(file, source)) {
        const local = /^\.\.?\//.test(path) && path.endsWith(".js");
        const target = local ? join(file, "..", path.slice(0, -3) + ".ts").replaceAll(sep, "/") : path;
        assert.ok((local ? inputs.has(target) : path.startsWith("node:")) && allowed(file, target, value),
            file + " cannot import " + path);
        if (local && value) runtime.push(target);
    }
    return runtime;
}

function checkCycles(graph: Map<string, string[]>) {
    const done = new Set<string>();
    const visiting = new Set<string>();
    function visit(file: string): void {
        if (done.has(file)) return;
        assert.ok(!visiting.has(file), "Runtime cycle " + [...visiting, file].join(" -> "));
        visiting.add(file);
        for (const target of graph.get(file) ?? []) visit(target);
        visiting.delete(file);
        done.add(file);
    }
    for (const file of graph.keys()) visit(file);
}

test("the driver supplies every portable body and host declaration in root order", () => {
    const files = readdirSync("src", { recursive: true, encoding: "utf8", withFileTypes: true })
        .filter(entry => !entry.isDirectory())
        .map(entry => relative("src", join(entry.parentPath, entry.name)).replaceAll(sep, "/"));
    assert.equal(inputs.size, portable.length + host.length + 1);
    assert.deepEqual(files.sort(), [...inputs].sort());
    const project = leftValue(readFrontend("frontend", "src", generous));
    assert.equal(project.prelude(), false);
    assert.equal(project.root().isApplication(), false);
    assert.deepEqual(project.root().keys().map(key => key.module()), [...portable, ...host]);
    assert.deepEqual(project.inputs().map(input => input.key().module()), [...portable, ...host]);
    for (const input of project.inputs()) {
        const path = input.key().module();
        if (host.includes(path)) assert.ok(input.external(), path);
        else assert.deepEqual(Buffer.from(input.utf8()), readFileSync(join("src", path)), path);
    }
});

test("all static imports obey decision ownership and runtime imports are acyclic", () => {
    const graph = new Map<string, string[]>();
    for (const file of inputs) graph.set(file, importsOf(file, readFileSync("src/" + file, "utf8")));
    checkCycles(graph);
    assert.throws(() => checkCycles(new Map([["a", ["b"]], ["b", ["a"]]])), /Runtime cycle/);
    for (const [file, specifier] of [
        ["model/ids.ts", "../project/node.js"], ["project/input.ts", "./../project/node.js"],
        ["model/ids.ts", "node:fs"], [driver, "node:child_process"], ["syntax/tree.ts", "typescript"],
        ["syntax/tree.ts", "../check/control.js"], ["check/places.ts", "../checked/finalize.js"],
        ["evaluate/constants.ts", "../check/session.js"], ["evaluate/frame.ts", "../binding/modules.js"],
    ] as const) {
        assert.throws(() => importsOf(file, 'import type { T } from "' + specifier + '";'), /cannot import/);
    }
});

test("the inventory sees type edges and re-exports, and refuses dynamic loading", () => {
    const sample = 'import type { Node } from "checker"; export { readFile } from "node:fs";';
    assert.deepEqual([...dependencies("sample.ts", sample).keys()], ["checker", "node:fs"]);
    for (const statement of [
        'type Node = import("checker").Node;',
        'import checker = require("checker");',
        'const checker = require("checker");',
        'const checker = import(moduleName);',
    ]) assert.throws(() => dependencies("sample.ts", statement), /static ESM/);
});

test("only the checked source contract is exported", async () => {
    const contract = await import("@tsonic/host");
    assert.deepEqual(Object.keys(contract).sort(), [
        "Accepted", "EvaluationLimits", "ExternalModule", "ExternalOperation", "ExternalParameter",
        "Invalid", "Limited", "ModuleKey", "ModuleMapping", "ProjectLimits", "ProjectRoot",
        "Rejected", "SourceInput", "SourceProject", "checkSource",
    ]);
    for (const specifier of ["@tsonic/host/dist/model/source.js", "@tsonic/host/dist/project/node.js",
        "@tsonic/host/dist/checked/program.js", "@tsonic/host/package.json"]) {
        assert.throws(() => import.meta.resolve(specifier), { code: "ERR_PACKAGE_PATH_NOT_EXPORTED" });
    }
});
