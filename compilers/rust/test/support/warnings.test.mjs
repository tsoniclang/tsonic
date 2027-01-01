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
    const classify = (code, line, { word = "value", level = "warning", file = path, expansion = null } = {}) =>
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
    assert.equal(classify("unused_assignments", 5, { word: "_v1" }), null);
    assert.equal(classify("unused_assignments", 5, { level: "error" }), null);
    assert.equal(classify("unused_variables", 5), null);
    assert.equal(classify("unused_variables", 3, { file: "driver.rs" }), null);
    assert.equal(classify("unused_mut", 3), null);
    const inside = name => classify("unused_variables", 3, { expansion: { macro_decl_name: name } });
    assert.equal(inside("desugaring of `async` block or function").word, "value");
    assert.equal(inside("format!"), null);
    files[0].authored.push(files[0].authored[0]);
    assert.equal(classify("unused_variables", 3), null);
});

test("an unused item warning needs an authored declaration for every primary span", () => {
    const folder = resolve("fields");
    const path = "payment.rs";
    const authored = ["value", "status"].map((word, i) => ({
        item: true,
        declaration: true,
        write: false,
        line: i + 1,
        word,
    }));
    const spans = authored.map(({ word, line }) => ({
        is_primary: true,
        file_name: resolve(folder, path),
        line_start: line,
        line_end: line,
        column_start: 5,
        column_end: 5 + word.length,
        text: [{ text: "    " + word + ": u32," }],
        expansion: null,
    }));
    const classify = (sites, locations = spans) =>
        sourceWarning(
            {
                level: "warning",
                code: { code: "dead_code" },
                message: "fields are never read",
                spans: locations,
            },
            folder,
            [{ path, authored: sites }],
        );
    assert.deepEqual(
        classify(authored).sites.map(site => site.word),
        ["value", "status"],
    );
    assert.equal(classify(authored.slice(0, 1)), null);
    assert.equal(classify([...authored, authored[0]]), null);
    assert.equal(classify(authored.map(site => ({ ...site, item: false }))), null);
    assert.equal(classify(authored, [{ ...spans[0], column_start: 6 }]), null);
    assert.equal(classify(authored, [{ ...spans[0], expansion: { macro_decl_name: "generated!" } }]), null);
    assert.equal(classify(authored, []), null);
});

test("a selected tagged alternative covers its own constructor and payload only", () => {
    const folder = resolve("choices");
    const path = "tsonic_types.rs";
    const line = "    Range(&'a Range),";
    const text = "pub enum TermLoan<'a> {\n" + line + "\n}";
    const arm = { item: true, declaration: true, write: false, line: 2, word: "Range", union: "TermLoan" };
    function classify(column, end, rendered = line, records = [arm]) {
        return sourceWarning(
            {
                level: "warning",
                code: { code: "dead_code" },
                spans: [
                    {
                        is_primary: true,
                        file_name: resolve(folder, path),
                        line_start: 2,
                        line_end: 2,
                        column_start: column,
                        column_end: end,
                        text: [{ text: rendered }],
                    },
                ],
            },
            folder,
            [{ path, text, authored: records }],
        );
    }
    const constructor = classify(5, 10).sites[0];
    assert.equal(constructor.union, "TermLoan");
    assert.equal(constructor.arm, "Range");
    assert.equal(constructor.payload, null);
    assert.equal(classify(11, 20).sites[0].payload, 0);
    assert.equal(classify(15, 20), null);
    assert.equal(classify(5, 10, "    Other(&'a Range),"), null);
    assert.equal(classify(11, 20, line, []), null);
    assert.equal(classify(11, 20, line, [arm, arm]), null);
});
