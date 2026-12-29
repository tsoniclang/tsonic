import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createRequire } from "node:module";
const ts = createRequire(new URL("../../compilers/shared/package.json", import.meta.url))("typescript");
import { application } from "./handbook-native.mjs";

const root = join(import.meta.dirname, "../../docs/handbook");

// At 1280px the three columns, main and pre padding and figure borders
// leave 648px for code. Liberation Mono at .89rem uses 8.55px per cell.
const columns = 75;

test("handbook examples fit the desktop page and use braced statements", () => {
    const failures = [];
    for (const file of readdirSync(root, { recursive: true }).sort()) {
        if (!file.endsWith(".md")) {
            continue;
        }
        const page = readFileSync(join(root, file), "utf8");
        const examples = /^```(\w+).*\n([^]*?)^```/gm;
        for (const match of page.matchAll(examples)) {
            const [, language, code] = match;
            // Compiler diagnostics have their own wrapping block.
            if (language === "errors") {
                continue;
            }
            const first = page.slice(0, match.index).split("\n").length + 1;
            for (const [index, line] of code.split("\n").entries()) {
                const width = [...line].reduce((n, c) => n + (c === "\t" ? 4 - (n % 4) : 1), 0);
                if (width > columns) {
                    failures.push(`${file}:${first + index} has ${width} columns`);
                }
            }
            if (language !== "ts" && language !== "js") {
                continue;
            }
            const source = ts.createSourceFile("example." + language, code, ts.ScriptTarget.Latest);
            function requireBlock(body) {
                if (ts.isBlock(body)) {
                    return;
                }
                const { line } = source.getLineAndCharacterOfPosition(body.getStart(source));
                failures.push(`${file}:${first + line} needs braces`);
            }
            function visit(node) {
                if (ts.isIfStatement(node)) {
                    requireBlock(node.thenStatement);
                    if (node.elseStatement) {
                        requireBlock(node.elseStatement);
                    }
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

test("the native caller and entry preserve the printed filenames of a standalone project", () => {
    const sources = new Map([
        ["src/main.ts", "export function one(): int32 { return 1; }"],
        ["src/verify0.ts", "export function two(): int32 { return 2; }"],
        ["src/main_1.rs", "pub fn three() -> i32 { 3 }"],
    ]);
    const outcome = { file: "src/main.ts" };
    const calls = [{ name: "one", inputs: [], gives: 1 }];
    const { files, entry } = application([{ sources, outcome, calls }]);
    for (const [name, source] of sources) {
        assert.equal(files.get(name), source);
    }
    assert.equal(files.size, sources.size + 2);
    assert.equal(entry, "src/main_2.ts");
    assert.match(files.get(entry), /from "\.\/verify0_1\.ts"/);
    assert.match(files.get("src/verify0_1.ts"), /one as given0 .*from "\.\/main\.ts"/);
});
