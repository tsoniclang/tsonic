import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { sep } from "node:path";
import { test } from "node:test";
import ts from "typescript";

const sdk = "@tsoniclang/tsts";

function boundary(file: string, syntax: ts.SourceFile): void {
    const exported = new Map<string, string>();
    for (const statement of syntax.statements) {
        if (!ts.isExportDeclaration(statement) || !statement.moduleSpecifier
            || !ts.isStringLiteral(statement.moduleSpecifier) || statement.moduleSpecifier.text !== sdk
            || !statement.exportClause || !ts.isNamedExports(statement.exportClause)) {
            assert.fail(file + ": only named exports from the SDK root may cross the boundary");
        }
        for (const item of statement.exportClause.elements) {
            const mode = statement.isTypeOnly || item.isTypeOnly ? "type" : "value";
            const name = item.name.text;
            assert.ok(!exported.has(name), "Duplicate export " + name);
            exported.set(name, mode + ":" + (item.propertyName ?? item.name).text);
        }
    }
    assert.deepEqual(Object.fromEntries(exported), {
        checkSource: "value:checkTsonicProject",
        SourceProject: "type:SourceProject",
        CheckResult: "type:TsonicOutcome",
        CheckedSource: "type:TsonicProgram",
    });
}

function checkImports(file: string, source: string): void {
    const syntax = ts.createSourceFile(file, source, ts.ScriptTarget.Latest);
    if (file === "index.ts") return boundary(file, syntax);
    function visit(node: ts.Node): void {
        if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
            const name = node.moduleSpecifier;
            if (!name) return;
            if (!ts.isStringLiteral(name)) assert.fail(file + ": expected a literal specifier");
            const typeOnly = ts.isImportDeclaration(node) ? node.importClause?.isTypeOnly === true : node.isTypeOnly;
            const valid = file.startsWith("test/e2e/") && (
                ["@tsonic/host", "./project.ts", "node:assert/strict", "node:test"].includes(name.text)
                || (name.text === sdk && typeOnly)
            );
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
    assert.deepEqual(files, ["index.ts"]);
    for (const file of files) checkImports(file, readFileSync("src/" + file, "utf8"));
    for (const file of sources("test/e2e")) checkImports("test/e2e/" + file, readFileSync("test/e2e/" + file, "utf8"));
});

test("a sibling type, runtime dependency, deep SDK import or private end-to-end shortcut fails", () => {
    for (const invalid of [
        'export { checkProject as checkSource } from "@tsoniclang/tsts";',
        'export * from "@tsoniclang/tsts";',
        'export { checkSource } from "./check.js";',
        'import "./project/request.js";',
        'export function checkSource() {}',
    ]) assert.throws(() => checkImports("index.ts", invalid));
    const file = "test/e2e/example.ts";
    assert.throws(() => checkImports(file, 'import type { SafetySubject } from "../safety/declarations.js";'),
        /cannot depend/);
    assert.throws(() => checkImports(file, 'import "@tsoniclang/tsts";'), /cannot depend/);
    assert.throws(() => checkImports(file, 'export type { Node } from "@tsoniclang/tsts/internal";'), /cannot depend/);
    assert.throws(() => checkImports(file, 'type Alias = import("../safety/declarations.js").SafetySubject;'),
        /static ESM/);
    assert.throws(() => checkImports("test/e2e/example.ts", 'import { checkSource } from "../../dist/check.js";'),
        /cannot depend/);
});
