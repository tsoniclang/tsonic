import assert from "node:assert/strict";
import { test } from "node:test";
import { Rejected } from "../reader/client.mjs";
import { check, observe } from "../fixtures/consumer.ts";

test("formatted operator key keeps exact span, children and declaration", () => {
    const text = `class Cell { static [
    /* before */ operators /* gap */
    . /* dot */
    add](left:Cell,right:uint8):Cell{return new Cell();} }
export function main():void{new Cell()+0;}`;
    const program = check(text).program();
    const { child, item, unit, use } = observe(program);
    const definition = child(item(0), 1);
    const key = child(definition, 1);
    const start = text.indexOf("[");
    const close = text.indexOf("]");
    const span = unit.node(key).value().span();
    assert.equal(span.start(), start);
    assert.equal(span.end(), close + 1);
    assert.equal(unit.node(key).value().children().count(), 2);
    assert.equal(use(key).kind(), "OperatorKey");
    assert.equal(use(key).operator(), "Add");
    const body = program.entry(program.root().entry()).value().body();
    const call = use(child(child(body, 0), 0));
    assert.equal(call.kind(), "OperatorCall");
    assert.equal(call.declaration().same(use(definition).declaration()), true);
});

test("malformed operator key reports the unexpected token and publishes nothing", () => {
    const text = "class Cell { static [operators.add(1)](left:Cell,right:uint8):Cell{return new Cell();} }\nexport function main():void{}";
    const outcome = check(text);
    assert.equal(outcome.kind(), Rejected);
    const diagnostics = outcome.diagnostics();
    assert.equal(diagnostics.count(), 1);
    const issue = diagnostics.at(0);
    const position = text.indexOf("(");
    assert.equal(issue.code(), "SYN03");
    assert.equal(issue.span().start(), position);
    assert.equal(issue.span().end(), position + 1);
    assert.equal(issue.expected(), "RBracket");
    assert.equal(issue.actual(), "LParen");
    assert.throws(() => outcome.program());
});
