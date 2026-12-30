import ts from "typescript";
import { constants, nodes, parse, vocabulary } from "./declarations.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "../..");
const read = path => readFileSync(join(root, path), "utf8");

function languageNames() {
    const section = read("../../docs/language/LANGUAGE.md")
        .split("\n## ")
        .find(part => part.startsWith("Names of the language\n"));
    const rows = section.split("| Kind and home module | Canonical spelling and meaning |\n")[1].split("\n\n")[0];
    return rows
        .split("\n")
        .slice(1)
        .flatMap(line => {
            const [, home, names] = line.split("|");
            const module = /`(lang:[\w-]+)`/.exec(home)?.[1];
            assert.ok(module, line);
            const entries = [...names.matchAll(/`(\w+)`/g)];
            assert.ok(entries.length, line);
            return entries.map(([, name]) => [name, module]);
        });
}

function catalog() {
    const core = parse(read("src/names/declarations/core.ts"));
    const standard = parse(read("src/names/declarations/standard.ts"));
    const operators = parse(read("src/syntax/tokens/operators.ts"));
    const names = new Map();
    for (const { key, ctor, label } of vocabulary(standard)) {
        if (ctor === "NumericSpelling" || ctor === "LibraryInfo") {
            names.set(key, label);
        }
    }
    for (const declaration of [...constants(core), ...constants(standard), ...constants(operators)]) {
        const value = declaration.initializer;
        if (value && ts.isNewExpression(value) && value.arguments?.length && ts.isStringLiteral(value.arguments[0])) {
            names.set(declaration.name.getText(), value.arguments[0].text);
        }
    }
    const rows = [];
    for (const call of nodes(core, ts.isCallExpression)) {
        const method = call.expression;
        if (
            !ts.isPropertyAccessExpression(method) ||
            method.expression.kind !== ts.SyntaxKind.ThisKeyword ||
            method.name.text !== "declare"
        ) {
            continue;
        }
        const [key, home] = call.arguments;
        assert.equal(call.arguments.length, 2);
        assert.ok(ts.isIdentifier(key) && names.has(key.text), call.getText());
        assert.ok(ts.isStringLiteral(home) && /^lang:[\w-]+$/.test(home.text), call.getText());
        rows.push([names.get(key.text), home.text]);
    }
    // Both overloads share the name and home module of the parameter qualifier.
    const language = read("src/names/declarations/language.ts");
    const ast = /astName = "(\w+)"/.exec(language)[1];
    const functions = [...language.matchAll(/export declare function (\w+)/g)].map(([, name]) => name);
    assert.deepEqual(functions, [ast, ast]);
    const home = /included\(specifier, "(lang:[\w-]+)", astName\)/.exec(language)[1];
    assert.deepEqual(
        rows.filter(([name]) => name === ast),
        [[ast, home]],
    );
    return rows;
}

test("arithmetic requirements are ordinary library interfaces", () => {
    const language = read("src/names/declarations/language.ts");
    const names = ["Add", "Subtract", "Multiply", "Divide", "Remainder"];
    const builtins = new Set(catalog().map(([name]) => name));
    assert.equal(builtins.size, 86);
    assert.ok(builtins.has("condition"));
    for (const name of names) {
        assert.ok(!builtins.has(name), name);
        assert.equal(language.split("export interface " + name + "<").length, 2, name);
    }
});

test("the language and compiler agree on every spelling and home module in both directions", () => {
    const expected = languageNames(),
        declared = catalog();
    for (const rows of [expected, declared]) {
        const names = rows.map(([name]) => name);
        assert.equal(new Set(names).size, names.length, "duplicate language name");
        assert.ok(names.includes("Task") && !names.includes("Promise"));
    }
    assert.deepEqual(declared.sort(), expected.sort());
});
