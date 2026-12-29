import assert from "node:assert/strict";
import { test } from "node:test";
import { syntax } from "../src/compiler.mjs";
import { compile } from "../src/compile.mjs";
import { children, comments, records } from "../src/contract.mjs";
import { tree } from "../src/tree.mjs";

function design(text) {
    return tree(new Map([["entry.ts", text]]));
}

test("only compiler comment tokens count as notes, with UTF-16 boundaries across CRLF", () => {
    const text = 'export const s = "😀/* [lld] no */"; // first\r\n/* [lld] second */\r\nexport const t = "//";';
    const unit = design(text).parsed.get("entry.ts");
    assert.deepEqual(
        comments(unit).map(({ pos, end, marked, text: body }) => [text.slice(pos, end), marked, body]),
        [
            ["// first", false, "first"],
            ["/* [lld] second */", true, "second"],
        ],
    );
});

test("imports and reexports use the decoded module path while retaining its spelling", () => {
    const text = 'import { x } from "./a\\u0062";\nexport { y } from "./y";\nexport const s = "from \\"./no\\"";';
    const unit = design(text).parsed.get("entry.ts");
    assert.deepEqual(syntax(unit).paths, [
        { request: "./ab", spelling: '"./a\\u0062"', line: 1 },
        { request: "./y", spelling: '"./y"', line: 2 },
    ]);
});

test("a missing module reports the written path at the import", async () => {
    const source = '// 😀\r\nimport { X } from "@missing/\\u0061";\nexport type Alias = X;\n';
    const errors = await compile([{ name: "command", design: design(source) }]);
    assert.deepEqual(errors, [
        {
            rule: 1,
            file: "entry.ts",
            line: 2,
            declaration: '"@missing/\\u0061"',
            problem: "missing shared module missing/a.ts",
            component: "command",
        },
    ]);
});

test("design compilation resolves the exact formatter path and prefers a local implementation", async () => {
    for (const grouped of [true, false]) {
        const base = grouped ? "src/" : "";
        const files = new Map([
            [
                base + "printer/print.ts",
                'import { decimal } from "../platform/format.js";\nexport function print(i: uint32): string { return decimal(i); }',
            ],
        ]);
        const run = () => compile([{ name: "rust", grouped, design: tree(files) }]);
        assert.deepEqual(await run(), []);
        files.set(base + "platform/format.ts", "export function decimal(i: uint32): uint32 { return i; }");
        assert.ok((await run()).some(f => f.rule === 1 && f.file === base + "printer/print.ts"));
    }
});

test("diagnostic positions following supplementary text still name the failed declaration", async () => {
    const source = "/*" + "😀".repeat(120) + "*/\nexport type First = int32;\nexport type Broken = Missing;";
    const errors = await compile([{ name: "command", design: design(source) }]);
    assert.ok(
        errors.some(
            e =>
                e.rule === 1 &&
                e.line === 3 &&
                e.file === "entry.ts" &&
                e.declaration === "Broken" &&
                e.problem.includes("Missing"),
        ),
        JSON.stringify(errors),
    );
});

test("the grammar orders attributes, members and steps inside separate blocks", () => {
    const text = [
        "/* 😀 */ attr(tag());",
        "export class C {",
        "  field: int32;",
        "  run(): void { if (ok) { a(); b(); } else { c(); } }",
        "}",
    ].join("\r\n");
    const unit = design(text).parsed.get("entry.ts");
    const entries = [...records(unit).values()];
    assert.deepEqual(
        entries.map(entry => entry.label),
        ["C", "C.field", "C.run"],
    );
    assert.equal(entries[0].attrs[0].getText(), "attr(tag());");
    const [branch] = children(entries[2].node.body);
    assert.deepEqual(
        children(branch.thenStatement).map(node => node.getText()),
        ["a();", "b();"],
    );
    assert.deepEqual(
        children(branch.elseStatement).map(node => node.getText()),
        ["c();"],
    );
});

test("a TypeScript-only step fails with its compiler diagnostic on the original line", () => {
    const unit = design("/* 😀 */\r\nexport function broken():void {\r\n design?.();\r\n}").parsed.get("entry.ts");
    assert.throws(() => records(unit), /entry\.ts:3 <file> rule 1 SYN03/);
});
