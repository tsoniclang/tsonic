import assert from "node:assert/strict";
import { test } from "node:test";
import { parsed } from "../fixtures/declarations.ts";

test("using is an identifier and cannot introduce a declaration", () => {
    const call = parsed("function f(using: () => void): void { using(); }");
    assert.equal(call.reports.errorCount(), 0);
    const binding = parsed("function f(): void { using guard = acquire(); }");
    assert.ok(binding.reports.errorCount() > 0);
});

test("operators compose in source order even when their completion order is reversed", () => {
    const expression = "a ? b ? c : d : e ? f : g";
    const text = "function test(): void {return " + expression + "}";
    const { syntax, reports } = parsed(text);
    assert.equal(reports.errorCount(), 0);
    const block = syntax.body(syntax.child(syntax.file(0).root(), 0));
    const choice = syntax.child(syntax.child(block, 0), 0);
    assert.ok(syntax.isConditional(choice));
    assert.equal(syntax.childCount(choice), 3);
    for (const index of [1, 2]) {
        const arm = syntax.child(choice, index);
        assert.ok(syntax.isConditional(arm));
        for (let position = 0; position < 3; position++) {
            const node = syntax.child(arm, position);
            const span = syntax.span(node);
            assert.equal(syntax.role(node), "ValueName");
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
        assert.ok(syntax.isReturn(statement));
        assert.equal(syntax.childCount(statement), 0);
        const span = syntax.span(statement);
        assert.equal(text.slice(span.start(), span.end()), position === 0 ? "return" : "return;");
    }
});

test("bare return leaves the next statement intact at an unambiguous boundary", () => {
    for (const pair of [
        "return\nconst x = 1;",
        "return\nlet x = 1;",
        "return\nif (flag) return;",
        "return\nconst guard = box.lock();",
        "return;\nusing();",
        "return;\nrun();",
        "return\n; x = 1;",
    ]) {
        const { syntax, reports } = parsed("function test(): void {" + pair + "}");
        assert.equal(reports.errorCount(), 0, pair);
        const block = syntax.body(syntax.child(syntax.file(0).root(), 0));
        assert.equal(syntax.childCount(block), 2, pair);
        const statement = syntax.child(block, 0);
        assert.ok(syntax.isReturn(statement));
        assert.equal(syntax.childCount(statement), 0, pair);
    }
});
