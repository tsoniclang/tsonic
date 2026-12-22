import { formConditional, formReturn, formValueName } from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { parsed } from "../fixtures/declarations.ts";

test("operators compose in source order even when their completion order is reversed", () => {
    const expression = "a ? b ? c : d : e ? f : g";
    const text = "function test(): void {return " + expression + "}";
    const { syntax, reports } = parsed(text);
    assert.equal(reports.errorCount(), 0);
    const block = syntax.body(syntax.child(syntax.file(0).root(), 0));
    const choice = syntax.child(syntax.child(block, 0), 0);
    assert.deepEqual(syntax.kind(choice), formConditional);
    assert.equal(syntax.childCount(choice), 3);
    for (const index of [1, 2]) {
        const arm = syntax.child(choice, index);
        assert.deepEqual(syntax.kind(arm), formConditional);
        for (let position = 0; position < 3; position++) {
            const node = syntax.child(arm, position);
            const span = syntax.span(node);
            assert.deepEqual(syntax.kind(node), formValueName);
            assert.equal(syntax.spelling(node), text.slice(span.start(), span.end()));
        }
    }
});

test("line breaks inside comments terminate return but do not discard a later return", () => {
    const text = "function test(): void {return/*\r\n*/return;}";
    const { syntax, reports } = parsed(text);
    assert.equal(reports.errorCount(), 0);
    const block = syntax.body(syntax.child(syntax.file(0).root(), 0));
    assert.equal(syntax.childCount(block), 2);
    for (const position of [0, 1]) {
        const statement = syntax.child(block, position);
        assert.deepEqual(syntax.kind(statement), formReturn);
        assert.equal(syntax.childCount(statement), 0);
        const span = syntax.span(statement);
        assert.equal(text.slice(span.start(), span.end()), position === 0 ? "return" : "return;");
    }
});
