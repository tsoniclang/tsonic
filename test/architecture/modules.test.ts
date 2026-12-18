import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { sep } from "node:path";
import { test } from "node:test";
import ts from "typescript";

const families = [
    "attributes", "compile-time", "fixed-arrays", "memory", "ownership", "pointers",
    "primitives", "references", "safety", "strings", "values",
];
const familyFiles = families.map(name => name + "/declarations.ts");
const sdk = "@tsoniclang/tsts";
const project = ["./project/request.js", "./project/outcome.js"];

function allowed(file: string, specifier: string, typeOnly: boolean): boolean {
    if (file === "index.ts") return [...project, "./check.js"].includes(specifier);
    if (file === "check.ts") return specifier === sdk || project.includes(specifier);
    if (!typeOnly) return false;
    if (familyFiles.includes(file)) return specifier === sdk || specifier === "../source/declarations.js";
    if (file === "source/modules.ts") {
        return specifier === sdk || specifier === "./declarations.js"
            || families.some(name => specifier === "../" + name + "/declarations.js");
    }
    return specifier === sdk;
}

function checkImports(file: string, source: string): void {
    const syntax = ts.createSourceFile(file, source, ts.ScriptTarget.Latest);
    function visit(node: ts.Node): void {
        if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
            const name = node.moduleSpecifier;
            if (!name) return;
            if (!ts.isStringLiteral(name)) assert.fail(file + ": expected a literal specifier");
            const typeOnly = ts.isImportDeclaration(node) ? node.importClause?.isTypeOnly === true : node.isTypeOnly;
            const valid = file.startsWith("test/e2e/")
                ? ["@tsonic/host", sdk, "./project.ts", "node:assert/strict", "node:test"].includes(name.text)
                : allowed(file, name.text, typeOnly);
            assert.ok(valid, file + " cannot depend on " + name.text);
        } else if (ts.isImportTypeNode(node) || ts.isImportEqualsDeclaration(node)
            || (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword
                || (ts.isIdentifier(node.expression) && node.expression.text === "require")))) {
            assert.fail(file + ": use static ESM imports");
        }
        ts.forEachChild(node, visit);
    }
    visit(syntax);
}

function sources(directory: string) {
    return readdirSync(directory, { encoding: "utf8", recursive: true })
        .filter(path => path.endsWith(".ts")).map(path => path.replaceAll(sep, "/"));
}

test("Host dependencies follow the module boundary, including erased type edges", () => {
    const files = sources("src");
    const expected = [
        "index.ts", "check.ts", "project/request.ts", "project/outcome.ts",
        "source/declarations.ts", "source/modules.ts", ...familyFiles,
    ];
    assert.deepEqual(files.sort(), expected.sort());
    for (const file of files) checkImports(file, readFileSync("src/" + file, "utf8"));
    for (const file of sources("test/e2e")) checkImports("test/e2e/" + file, readFileSync("test/e2e/" + file, "utf8"));
});

test("a sibling type, runtime dependency, deep SDK import or private end-to-end shortcut fails", () => {
    const file = "values/declarations.ts";
    assert.throws(() => checkImports(file, 'import type { SafetySubject } from "../safety/declarations.js";'),
        /cannot depend/);
    assert.throws(() => checkImports(file, 'import "@tsoniclang/tsts";'), /cannot depend/);
    assert.throws(() => checkImports(file, 'export type { Node } from "@tsoniclang/tsts/internal";'), /cannot depend/);
    assert.throws(() => checkImports(file, 'type Alias = import("../safety/declarations.js").SafetySubject;'),
        /static ESM/);
    assert.throws(() => checkImports("test/e2e/example.ts", 'import { checkSource } from "../../dist/check.js";'),
        /cannot depend/);
});
