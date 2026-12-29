import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

// Section 10 of the LLD about `code` has each function that asks for the number of all rows of a table of the project.
// Such a function looks like a check that runs once, and a function out of a text comes later than that.
const design = readFileSync("design/legacy/lld/23-code.md", "utf8");
const folders = ["names", "signatures", "typing", "program"];
const asks = [
    /(?:^|\.)bindings(?:\(\))?\.count\(\)$/,
    /(?:^|\.)(?:syntax(?:\(\))?|tree)\.count\(\)$/,
    /\.(?:definitionCount|nameCount|fileCount|formEnd|taskCount|argumentCount|applicationCount)\(\)$/,
    /(?:^|\.)(?:syntax(?:\(\))?|tree)\.modules(?:\(\))?$/,
    /\bkinds\.applications$/,
];

// A class can hold such a table itself: the tasks of the headers, the constants of the modules, the checked bodies.
const held = new Map([
    ["HeaderTasks", "inputs.count()"],
    ["Order", "inputs.count()"],
    ["PrivateGroup", "inputs.count()"],
    ["Sources", "this.marked.count()"],
    ["Execution", "this.requests.end()"],
]);

function owner(node: ts.Node): string {
    const parts: string[] = [];
    for (let up: ts.Node | undefined = node; up; up = up.parent) {
        if (ts.isConstructorDeclaration(up)) {
            parts.unshift("constructor");
        } else if (
            (ts.isMethodDeclaration(up) || ts.isFunctionDeclaration(up) || ts.isClassDeclaration(up)) &&
            up.name
        ) {
            parts.unshift(up.name.getText());
        }
    }
    return parts.join(".");
}

function asking(name: string, source: string): Set<string> {
    const tree = ts.createSourceFile(name, source, ts.ScriptTarget.ESNext, true);
    const found = new Set<string>();
    function visit(node: ts.Node): void {
        if (ts.isCallExpression(node) || ts.isPropertyAccessExpression(node)) {
            const text = node.getText(),
                place = owner(node);
            if (
                asks.some(row => row.test(text)) ||
                held.get(place.split(".")[0] ?? "") === text.replace(/^this\.(?=inputs)/, "")
            ) {
                found.add(place);
            }
        }
        ts.forEachChild(node, visit);
    }
    visit(tree);
    return found;
}

test("a check that runs once over the project has a decision for the functions out of texts", () => {
    const found = new Set<string>();
    for (const folder of folders) {
        for (const file of readdirSync("src/" + folder, { encoding: "utf8", recursive: true }).filter(name =>
            name.endsWith(".ts"),
        )) {
            for (const name of asking(file, readFileSync("src/" + folder + "/" + file, "utf8"))) {
                found.add(name);
            }
        }
    }
    const section = design.split("\n## ").find(part => part.startsWith("10. "));
    assert.ok(section);
    const rows = section
        .split("\n")
        .filter(line => /^\| `/.test(line))
        .map(line => line.split(" | ")[0] ?? "");
    const decided = rows.flatMap(row => [...row.matchAll(/`([\w.]+)`/g)].map(match => match[1] ?? ""));
    assert.equal(new Set(decided).size, decided.length, "a function has two decisions");
    assert.deepEqual(
        [[...found].filter(name => !decided.includes(name)).sort(), decided.filter(name => !found.has(name)).sort()],
        [[], []],
        "functions without a decision, and decisions about a function that does not ask",
    );
});

test("the check finds each form of such a question", () => {
    for (const source of [
        "bindings.count()",
        "this.bindings.count()",
        "bindings.syntax().count()",
        "syntax.modules",
        "work.kinds.applications",
        "tasks.taskCount()",
    ]) {
        assert.deepEqual([...asking("a.ts", "class A { f(): void { g(" + source + "); } }")], ["A.f"], source);
    }
    assert.deepEqual(
        [
            ...asking(
                "a.ts",
                "class Order { f(): void { this.inputs.count(); } } class B { f(): void { this.inputs.count(); } }",
            ),
        ],
        ["Order.f"],
    );
    assert.deepEqual([...asking("a.ts", "function f(): void { rows.count(); }")], []);
});
