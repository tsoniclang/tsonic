import assert from "node:assert/strict";
import { test } from "node:test";
import { parsed, resolved } from "../fixtures/declarations.ts";

test("a file constant has a complete syntax range and no fabricated storage block", () => {
    const text = "export const a:int32 = (b+1)\r\nconst b = 2;";
    const { syntax, reports } = parsed(text);
    assert.equal(reports.errorCount(), 0);
    assert.equal(syntax.definitionCount(), 2);
    const first = syntax.definition(0);
    const second = syntax.definition(1);
    assert.equal(syntax.span(first).start(), 0);
    assert.equal(syntax.span(first).end(), text.indexOf("\r"));
    assert.equal(syntax.span(second).end(), text.length);
    assert.equal(syntax.kind(first), "ModuleConstant");
    assert.equal(syntax.kind(syntax.constantValue(first)), "GroupedExpression");
    assert.equal(syntax.childCount(first), 3);
    assert.equal(syntax.childCount(second), 2);
    assert.equal(syntax.isExported(first), true);
    assert.equal(syntax.isExported(second), false);
    assert.equal(syntax.definitionEnd(0), second.index());
});

test("module constants bind before inference; only an annotation issues their initial type", () => {
    const { syntax, reports, bindings, headers } = resolved("const a:boolean=b;const b=true;");
    assert.equal(reports.errorCount(), 0);
    assert.equal(bindings.scopeCount(), 1);
    const first = bindings.declarationAt(0);
    const second = bindings.declarationAt(1);
    const site = syntax.constantValue(bindings.definition(first));
    const target = bindings.expressionValue(syntax, first, site);
    if (target === "Absence" || target?.kind !== "Constant") assert.fail("Expected a constant binding");
    assert.equal(target.owner.index(), second.index());
    assert.equal(headers.types().kind(headers.declaredType(first)), "Boolean");
    assert.equal(headers.resolved(second), false);
    assert.throws(() => headers.callableType(first));
    assert.throws(() => bindings.expressionValue(syntax, second, site));
});
