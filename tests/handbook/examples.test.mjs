import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createRequire } from "node:module";
const ts = createRequire(new URL("../../compilers/shared/package.json", import.meta.url))("typescript");
import { named, outputs } from "./accepted.mjs";
import { writeCallers } from "./callers.mjs";
import { readPage } from "./pages.mjs";
import { described } from "./refused.mjs";
import { placed, writeShared } from "./tree.mjs";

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

function sample(target) {
    const problems = [];
    const page = readPage(join(import.meta.dirname, "sample.md"), "sample.md", (line, text) => problems.push(text));
    assert.deepEqual(problems, []);
    const examples = page.groups.flatMap(group => group.get(target) ?? []);
    placed(examples);
    return examples;
}

test("a page gives one example for each project and target, with the line of its fence", () => {
    const text = readFileSync(join(import.meta.dirname, "sample.md"), "utf8").split("\n");
    for (const target of ["js", "mojo", "csharp", "rust"]) {
        const examples = sample(target);
        const scale = examples.find(({ label }) => label === "scale");
        const files = ["src/scale/unit.ts", `src/scale/unit.${target}.ts`, "src/label.ts"];
        assert.deepEqual([...scale.sources.keys()], files);
        assert.equal(scale.folder, "sample/scale");
        for (const { sources } of examples) {
            for (const { code, line } of sources.values()) {
                assert.equal(text[line], code.split("\n")[0]);
            }
        }
    }
});

test("a diagnostic of the common build leads back to the example and the line of the page", () => {
    const temporary = join(import.meta.dirname, "../../.temp");
    mkdirSync(temporary, { recursive: true });
    const project = mkdtempSync(join(temporary, "handbook-test-"));
    const examples = sample("js").filter(({ expects }) => expects && expects.kind !== "refused");
    examples.forEach(example => writeShared(project, example));
    const ownerOfLine = writeCallers(project, examples);
    const [price, share] = examples;
    const caller = readFileSync(join(project, "src/callers/sample.ts"), "utf8").split("\n");
    const row = caller.findIndex(line => line.startsWith(`function check${share.number}(`)) + 1;
    const report = [
        "src/sample/price/price.ts:2:12 NUM01 Wrong",
        "  related src/x",
        `src/callers/sample.ts:${row}:1 CALL01 Wrong`,
        "src/main.ts:1:1 LINK01 Wrong",
    ].join("\n");
    const found = named(report, examples, ownerOfLine);
    assert.deepEqual([...found.keys()], [price, share]);
    const line = price.sources.get("src/price.ts").line + 2;
    assert.equal(found.get(price)[0], `sample.md:${line}: src/sample/price/price.ts:2:12 NUM01 Wrong`);
    assert.equal(found.get(price).length, 2);
});

test("the output of one process is divided by example", () => {
    const found = outputs("@example 3\nab\n@example 7\n@failed no\n");
    assert.deepEqual(
        [...found],
        [
            [3, "ab\n"],
            [7, "@failed no\n"],
        ],
    );
});

test("a refused example shows the line and the mark of each diagnostic", () => {
    const example = sample("js").find(({ label }) => label === "count");
    const { codes, text } = described(example, "src/sample/count/count.ts:3:12 NUM01 expected int32 Wrong.\n");
    assert.equal(codes, "NUM01");
    assert.equal(text, "return size;\n       ^ NUM01 expected int32 Wrong.\n");
});

test("the GPU setup page names the MAX version of the package", () => {
    const readme = readFileSync(join(root, "../../libs/packages/gpu/README.md"), "utf8");
    const version = /^max-core\s*=\s*"(==[\d.]+)"$/m.exec(readme)?.[1];
    assert.ok(version, "The README of the GPU package has no max-core version");
    const lines = readFileSync(join(root, "gpu/first.md"), "utf8").split("\n");
    assert.ok(lines.includes(`pixi add "max-core${version}"`), `gpu/first.md: use max-core${version}`);
});
