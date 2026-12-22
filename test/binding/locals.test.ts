import assert from "node:assert/strict";
import { test } from "node:test";
import { bound, parsed } from "../fixtures/declarations.ts";

test("active names undo the inner block and predeclare later names before a single use resolves", () => {
    const text = "function main(x:boolean):void{ x; { x; let x=2; {let x=false; x;} x; } x; }";
    const { bindings, syntax, reports } = bound(text);
    assert.equal(reports.errorCount(), 0);
    const scope = bindings.blockScope(bindings.declarationAt(0));
    const root = bindings.blockNode(scope);
    const middle = syntax.child(root, 1);
    const inner = syntax.child(middle, 2);
    const innerScope = bindings.scopeOf(inner);
    assert.equal(bindings.scopeCount(), 4);
    assert.equal(bindings.scopeOf(root).position, scope.position);
    assert.equal(bindings.scopeOf(middle).position, innerScope.position - 1);
    assert.equal(bindings.blockNode(innerScope).position, inner.position);
    assert.equal(bindings.scopeOwner(innerScope)?.position, 0);
    const outerName = syntax.child(syntax.child(root, 0), 0);
    assert.equal(bindings.scopeOf(outerName).position, scope.position);
    assert.notEqual(bindings.scopeOf(outerName).position, innerScope.position);
    const select = (block: typeof root, slot: number) => {
        const name = syntax.child(syntax.child(block, slot), 0);
        const value = bindings.value(name);
        if (value === null || value.absence()) assert.fail("missing lexical binding");
        if (value.slot() !== null) return "Parameter";
        return value.local()?.position;
    };
    assert.equal(select(root, 0), "Parameter");
    assert.equal(select(middle, 0), syntax.child(middle, 1).position);
    assert.equal(select(inner, 1), syntax.child(inner, 0).position);
    assert.equal(select(middle, 3), syntax.child(middle, 1).position);
    assert.equal(select(root, 2), "Parameter");
});

test("a nested malformed binding discards only its outer declaration, not the next function", () => {
    const text = "class Bad { run():void { { let name: ; } } } function next():void{const name = 1;}";
    const { syntax, reports } = parsed(text);
    assert.equal(reports.errorCount(), 1);
    assert.equal(syntax.definitionCount(), 1);
    const next = syntax.definition(0);
    assert.equal(syntax.spelling(syntax.definitionName(next)), "next");
    assert.equal(syntax.subtreeEnd(syntax.body(next)), syntax.count());
});
