import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { test } from "node:test";
import ts from "typescript";

const inputs = new Map<string, readonly string[]>([
    ["binding/modules.ts", ["../model/admission.js", "../model/ids.js", "../platform/core.js", "../project/input.js"]],
    ["binding/scopes.ts", ["../model/ids.js", "../model/issues.js", "../platform/core.js", "../platform/list.js",
        "../platform/uint32-vector.js", "../syntax/tree.js"]],
    ["check/application.ts", ["../binding/scopes.js", "../model/ids.js", "../model/issues.js", "../model/span.js",
        "../platform/core.js", "../signatures/headers.js", "../syntax/tree.js"]],
    ["check/bodies.ts", ["../binding/scopes.js", "../model/issues.js", "../model/span.js", "../platform/core.js",
        "../signatures/headers.js", "../syntax/tree.js", "./operations.js"]],
    ["check/operations.ts", ["../model/ids.js", "../platform/core.js", "../platform/list.js", "../platform/uint32-vector.js"]],
    ["model/admission.ts", ["../platform/choice.js", "../platform/core.js", "../platform/input.js", "./limits.js", "./project.js"]],
    ["model/ids.ts", ["../platform/core.js"]],
    ["model/issues.ts", ["../platform/core.js", "../platform/list.js", "./limits.js", "./order.js", "./project.js", "./span.js", "./token.js"]],
    ["model/limits.ts", ["../platform/core.js", "../platform/input.js", "./project.js", "./range.js", "./span.js"]],
    ["model/order.ts", ["../platform/core.js", "../platform/uint32-vector.js"]],
    ["model/project.ts", ["../platform/core.js", "../platform/text.js", "./ids.js"]],
    ["model/range.ts", ["../platform/core.js"]],
    ["model/span.ts", ["../platform/core.js", "./range.js"]],
    ["model/token.ts", []],
    ["model/source.ts", ["../platform/core.js", "../platform/text.js", "../platform/uint32-vector.js", "./range.js"]],
    ["platform/choice.ts", []],
    ["platform/core.ts", []],
    ["platform/identity.ts", ["./choice.js", "./core.js"]],
    ["platform/input.ts", ["./core.js", "./text.js"]],
    ["platform/list.ts", ["./core.js"]],
    ["platform/text.ts", ["./core.js"]],
    ["platform/text-index.ts", ["./core.js"]],
    ["platform/uint32-vector.ts", ["./core.js"]],
    ["project/input-data.ts", ["../model/project.js", "../platform/input.js"]],
    ["project/input.ts", ["../model/admission.js", "../model/ids.js", "../model/order.js", "../model/project.js",
        "../platform/core.js", "../platform/input.js", "../platform/list.js", "../platform/text.js", "./input-data.js"]],
    ["project/node.ts", ["node:fs", "../model/project.js", "../platform/choice.js", "../platform/core.js", "./input-data.js"]],
    ["signatures/headers.ts", ["../binding/scopes.js", "../model/ids.js", "../model/issues.js", "../platform/core.js",
        "../platform/uint32-vector.js", "../syntax/tree.js", "../types/formation.js"]],
    ["syntax/declarations.ts", ["../model/issues.js", "../model/project.js", "../model/span.js", "../model/token.js",
        "../platform/core.js", "../platform/text.js", "./scan.js", "./tree.js"]],
    ["syntax/scan.ts", ["../model/issues.js", "../model/source.js", "../model/span.js", "../model/token.js", "../platform/core.js", "../platform/text.js"]],
    ["syntax/tree.ts", ["../model/ids.js", "../model/issues.js", "../model/project.js", "../model/source.js",
        "../model/span.js", "../platform/core.js", "../platform/text-index.js", "../platform/uint32-vector.js"]],
    ["types/formation.ts", ["../model/ids.js", "../platform/core.js", "../platform/list.js"]],
]);

function dependencies(file: string, source: string): string[] {
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest);
    const imports = new Set<string>();
    function collect(node: ts.Node): void {
        if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
            const path = node.moduleSpecifier;
            if (path === undefined) return;
            if (!ts.isStringLiteral(path)) assert.fail(file + ": expected a module path");
            imports.add(path.text);
        }
        if (ts.isImportTypeNode(node) || ts.isImportEqualsDeclaration(node)
            || (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword
                || (ts.isIdentifier(node.expression) && node.expression.text === "require")))) {
            assert.fail(file + ": only static ESM edges are allowed");
        }
        ts.forEachChild(node, collect);
    }
    collect(tree);
    return [...imports].sort();
}

test("every input is accounted for and only the disk adapter can use file services", () => {
    const files = readdirSync("src", { recursive: true, encoding: "utf8", withFileTypes: true })
        .filter(entry => !entry.isDirectory())
        .map(entry => relative("src", join(entry.parentPath, entry.name)).replaceAll(sep, "/"));
    assert.deepEqual(files.sort(), [...inputs.keys()].sort());
    for (const [file, expected] of inputs) {
        const source = readFileSync("src/" + file, "utf8");
        const actual = dependencies(file, source);
        assert.deepEqual(actual, [...expected].sort(), file);
        for (const edge of actual) {
            if (file === "project/node.ts" && edge === "node:fs") continue;
            assert.ok(/^\.\.?\//.test(edge) && edge.endsWith(".js"), file + ": " + edge);
            const target = join(file, "..", edge.slice(0, -3) + ".ts").replaceAll(sep, "/");
            assert.equal(inputs.has(target) && target !== "project/node.ts", true, file + ": " + target);
        }
    }
});

test("the inventory sees type edges and re-exports, and refuses dynamic loading", () => {
    const sample = 'import type { Node } from "checker"; export { readFile } from "node:fs";';
    assert.deepEqual(dependencies("sample.ts", sample), ["checker", "node:fs"]);
    for (const statement of [
        'type Node = import("checker").Node;',
        'import checker = require("checker");',
        'const checker = require("checker");',
        'const checker = import(moduleName);',
    ]) assert.throws(() => dependencies("sample.ts", statement), /static ESM/);
});

test("the private seed exposes neither a checker nor an implementation subpath", () => {
    for (const specifier of ["@tsonic/host", "@tsonic/host/dist/model/source.js"]) {
        assert.throws(() => import.meta.resolve(specifier), { code: "ERR_PACKAGE_PATH_NOT_EXPORTED" });
    }
});
