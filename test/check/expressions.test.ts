import { actParameterCopy, actReturn, actString } from "../../dist/check/action-kinds.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkBodies } from "../../dist/check/bodies.js";
import { scopeExits } from "../fixtures/exits.ts";
import { resolved } from "../fixtures/declarations.ts";

test("a refused diagnostic stops the first real operand; retry cannot open the other arm", () => {
    const text = "function test():boolean {return true ? first : second;}";
    const { syntax, bindings, headers, reports } = resolved(text, 0);
    assert.equal(reports.stopped(), false);
    assert.equal(checkBodies(syntax, bindings, headers, reports) === null, true);
    assert.equal(checkBodies(syntax, bindings, headers, reports) === null, true);
    assert.equal(reports.stopped(), true);
    const stop = reports.limit();
    assert.equal(stop.site().operation(), "BIND04");
    assert.equal(stop.site().span()?.start(), text.indexOf("first"));
});

test("the later return is checked but cannot take over the exit", () => {
    const { syntax, bindings, headers, reports } = resolved("function f(x:string):string {return x; return 'a';}");
    const bodies = checkBodies(syntax, bindings, headers, reports);
    if (bodies === null) assert.fail("unexpected refusal");
    const declaration = bindings.declarationAt(0);
    const id = bodies.entryFor(declaration);
    if (id === null) assert.fail("missing entry");
    const body = bodies.entry(id);
    const first = syntax.child(body.body(), 0);
    const second = syntax.child(body.body(), 1);
    const range = scopeExits(bodies, bodies.contextOf(id), bindings.blockScope(declaration));
    assert.equal(range?.length, 1);
    assert.equal(range?.[0]?.source.index(), first.index());
    assert.equal(bodies.actionAt(first)?.kind, actReturn);
    assert.equal(bodies.actionAt(second)?.kind, actReturn);
    assert.equal(bodies.actionAt(syntax.child(first, 0))?.kind, actParameterCopy);
    assert.equal(bodies.actionAt(syntax.child(second, 0))?.kind, actString);
});
