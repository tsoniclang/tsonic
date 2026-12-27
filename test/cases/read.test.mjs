import assert from "node:assert/strict";
import { test } from "node:test";
import { projectOf } from "./read.mjs";
import { textOf } from "./text.mjs";

test("a repeated part accepts source lines and substitutes the position in each", () => {
    const repeat = ["a{i}", "b{i+1}", "c{2-i}"];
    assert.equal(textOf({ parts: [{ repeat, times: 2 }] }), "a0\nb1\nc2a1\nb2\nc1");
});

test("repeating a module preserves forms, source lines and declaration facts", () => {
    const repeat = {
        instance: "app", module: "m{i}", form: true, text: ["export declare function f{i}(): int32;", ""],
        named: [{ name: "f{i}", id: "m{i}#f{i}", facts: { fails: false, inputs: [] } }],
    };
    const { modules } = projectOf({ modules: [{ repeat, times: 2 }] });
    assert.equal(modules.length, 2);
    for (const [i, row] of modules.entries()) {
        assert.equal(row.module, "m" + i);
        assert.equal(row.form, true);
        assert.equal(row.text, "export declare function f" + i + "(): int32;\n");
        assert.equal(row.bytes.toString(), row.text);
        assert.equal(row.said, row.text);
        assert.deepEqual(row.named, [{ name: "f" + i, id: "m" + i + "#f" + i, facts: { fails: false, inputs: [] } }]);
    }
});
