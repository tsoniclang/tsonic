import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { test } from "node:test";
import ts from "typescript";

const inputs = new Map<string, readonly string[]>([
    ["model/ids.ts", ["../platform/core.js"]],
    ["model/project.ts", ["../platform/core.js", "../platform/text.js", "./ids.js"]],
    ["model/range.ts", ["../platform/core.js"]],
    ["model/span.ts", ["../platform/core.js", "./range.js"]],
    ["model/source.ts", ["../platform/core.js", "../platform/text.js", "../platform/uint32-vector.js", "./range.js"]],
    ["platform/choice.ts", []],
    ["platform/core.ts", []],
    ["platform/identity.ts", ["./choice.js", "./core.js"]],
    ["platform/text.ts", ["./core.js"]],
    ["platform/text-index.ts", ["./core.js"]],
    ["platform/uint32-vector.ts", ["./core.js"]],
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

test("the seed has one source inventory and no compiler or IO dependency", () => {
    const files = readdirSync("src", { recursive: true, encoding: "utf8", withFileTypes: true })
        .filter(entry => !entry.isDirectory())
        .map(entry => relative("src", join(entry.parentPath, entry.name)).replaceAll(sep, "/"));
    assert.deepEqual(files.sort(), [...inputs.keys()].sort());
    for (const [file, expected] of inputs) {
        const source = readFileSync("src/" + file, "utf8");
        assert.deepEqual(dependencies(file, source), [...expected].sort(), file);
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
