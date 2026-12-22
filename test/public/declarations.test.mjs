import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

function declarations(file) {
    const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    return source.statements.filter(node => node.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword));
}

function publicType(type) {
    const names = new Map([
        ["uint32", "number"], ["ByteWidth", "number"], ["InputBytes", "Uint8Array"],
        ["Actual", "string | number"], ["Expected", "string | number"], ["RefusalKind", '"budget" | "capacity"'],
    ]);
    return type.getText().replace(/(?:mut|owned)<(\w+)>/g, "$1").replace(/List<(\w+)>/g, "readonly $1[]")
        .replace(/\b\w+\b/g, name => names.get(name) ?? name);
}

function functions(file) {
    return new Map(declarations(file).filter(ts.isFunctionDeclaration).map(fn => [
        fn.name.text, [fn.parameters.map(p => [p.name.getText(), publicType(p.type)]), publicType(fn.type)],
    ]));
}

test("the package declares the exact inputs and outputs of the portable entry", () => {
    assert.deepEqual(functions("bootstrap/host.d.ts"), functions("src/index.ts"));
});

test("the declared fields match the public rows", () => {
    const fields = row => row.members.filter(m => ts.isPropertySignature(m) || ts.isPropertyDeclaration(m))
        .map(field => [field.name.text, publicType(field.type)]);
    const declared = new Map(declarations("bootstrap/host.d.ts").filter(ts.isInterfaceDeclaration)
        .map(row => [row.name.text, fields(row)]));
    const rows = ["issue", "limit", "diagnostic", "program"].flatMap(name => declarations("src/public/" + name + ".ts"));
    const written = new Map(rows.filter(ts.isClassDeclaration).map(row => [row.name.text, fields(row)]));
    assert.deepEqual(declared, written);
});
