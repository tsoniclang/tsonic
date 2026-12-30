import assert from "node:assert/strict";
import test from "node:test";
import { resolve } from "node:path";
import { sourceWarning } from "./build.mjs";

test("only a source declaration or a source write can own its corresponding Rust warning", () => {
    const folder = resolve("case_3");
    const path = "entry.rs";
    const files = [
        {
            path,
            authored: [
                { line: 3, word: "value", declaration: true, write: false },
                { line: 5, word: "value", declaration: false, write: true },
            ],
        },
    ];
    const classify = (code, line, word = "value", level = "warning", file = path, expansion = null) =>
        sourceWarning(
            {
                level,
                code: { code },
                message: "diagnostic for `" + word + "`",
                spans: [
                    {
                        is_primary: true,
                        file_name: resolve(folder, file),
                        line_start: line,
                        column_start: 5,
                        expansion,
                    },
                ],
            },
            folder,
            files,
        );
    assert.equal(classify("unused_variables", 3).word, "value");
    assert.equal(classify("unused_assignments", 5).line, 5);
    assert.equal(classify("unused_assignments", 3), null);
    assert.equal(classify("unused_assignments", 4), null);
    assert.equal(classify("unused_assignments", 5, "_v1"), null);
    assert.equal(classify("unused_assignments", 5, "value", "error"), null);
    assert.equal(classify("unused_variables", 5), null);
    assert.equal(classify("unused_variables", 3, "value", "warning", "driver.rs"), null);
    assert.equal(classify("unused_mut", 3), null);
    const inside = name => classify("unused_variables", 3, "value", "warning", path, { macro_decl_name: name });
    assert.equal(inside("desugaring of `async` block or function").word, "value");
    assert.equal(inside("format!"), null);
    files[0].authored.push(files[0].authored[0]);
    assert.equal(classify("unused_variables", 3), null);
});
