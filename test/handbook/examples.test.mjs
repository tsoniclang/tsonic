import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import ts from "typescript";

const root = join(import.meta.dirname, "../../docs/handbook");

// At 1280px the three columns, main and pre padding and figure borders
// leave 648px for code. Liberation Mono at .89rem uses 8.55px per cell.
const columns = 75;

test("handbook examples fit the desktop page and use braced statements", () => {
    const failures = [];
    for (const file of readdirSync(root, { recursive: true }).sort()) {
        if (!file.endsWith(".md")) continue;
        const page = readFileSync(join(root, file), "utf8");
        const examples = /^```(\w+).*\n([^]*?)^```/gm;
        for (const match of page.matchAll(examples)) {
            const [, language, code] = match;
            // Compiler diagnostics have their own wrapping block.
            if (language === "errors") continue;
            const first = page.slice(0, match.index).split("\n").length + 1;
            for (const [index, line] of code.split("\n").entries()) {
                const width = [...line].reduce((n, c) => n + (c === "\t" ? 4 - n % 4 : 1), 0);
                if (width > columns) failures.push(`${file}:${first + index} has ${width} columns`);
            }
            if (language !== "ts" && language !== "js") continue;
            const source = ts.createSourceFile("example." + language, code, ts.ScriptTarget.Latest);
            function requireBlock(body) {
                if (ts.isBlock(body)) return;
                const { line } = source.getLineAndCharacterOfPosition(body.getStart(source));
                failures.push(`${file}:${first + line} needs braces`);
            }
            function visit(node) {
                if (ts.isIfStatement(node)) {
                    requireBlock(node.thenStatement);
                    if (node.elseStatement) requireBlock(node.elseStatement);
                } else if (ts.isIterationStatement(node, false)) {
                    requireBlock(node.statement);
                }
                ts.forEachChild(node, visit);
            }
            visit(source);
        }
    }
    assert.deepEqual(failures, []);
});
