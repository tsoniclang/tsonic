import assert from "node:assert/strict";
import { test } from "node:test";
import { syntax } from "../src/compiler.mjs";
import { compile } from "../src/compile.mjs";
import { comments } from "../src/contract.mjs";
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
