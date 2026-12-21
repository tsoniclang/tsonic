import assert from "node:assert/strict";
import { test } from "node:test";
import { bound } from "../fixtures/declarations.ts";
import type { NodeId } from "../../dist/model/ids.js";

test("arrow arguments shadow an outer parameter only during the body, and restore through nested scopes", () => {
    const text = `function run(input:int32):void{
        const captured=1;
        apply((input:int32):int32=>{
            { const input=3; use(input); }
            apply(other=>input+other+captured);
            return input;
        },input);
    }`;
    const { syntax, bindings, reports } = bound(text, 0);
    assert.equal(reports.errorCount(), 0);
    assert.equal(bindings.count(), 1);
    const owner = bindings.declarationAt(0);
    const block = syntax.body(syntax.definition(0));
    const capture = syntax.child(block, 0);
    const call = syntax.child(syntax.child(block, 1), 0);
    const arrow = syntax.argument(call, 0);
    const parameter = syntax.parameter(arrow, 0);
    const body = syntax.arrowBody(arrow);
    const inner = syntax.child(body, 0);
    const local = syntax.child(inner, 0);
    const write = syntax.child(syntax.child(inner, 1), 0);
    const nested = syntax.argument(syntax.child(syntax.child(body, 1), 0), 0);
    const sum = syntax.arrowBody(nested);
    const pair = syntax.child(sum, 0);
    const identity = (node: NodeId) => {
        const value = bindings.expressionValue(syntax, owner, node);
        if (value === null || value === "Absence") assert.fail("missing lexical identity");
        return value.kind === "Local" ? value.declaration.index() : value.kind;
    };
    assert.equal(identity(syntax.argument(write, 0)), local.index());
    assert.equal(identity(syntax.child(pair, 0)), parameter.index());
    assert.equal(identity(syntax.child(pair, 1)), syntax.parameter(nested, 0).index());
    assert.equal(identity(syntax.child(sum, 1)), capture.index());
    assert.equal(identity(syntax.child(syntax.child(body, 2), 0)), parameter.index());
    assert.equal(identity(syntax.argument(call, 1)), "Parameter");
});

test("an initializer's arrow has lexical bindings without a containing function", () => {
    const { syntax, bindings } = bound("const first = (row:int32)=>{const slot=row;return slot;};", 0);
    const owner = bindings.declarationAt(0);
    const arrow = syntax.constantValue(bindings.definition(owner));
    const body = syntax.arrowBody(arrow);
    const declaration = syntax.child(body, 0);
    const row = bindings.expressionValue(syntax, owner, syntax.child(declaration, 1));
    const slot = bindings.expressionValue(syntax, owner, syntax.child(syntax.child(body, 1), 0));
    assert.ok(row !== "Absence" && row?.kind === "Local");
    assert.ok(slot !== "Absence" && slot?.kind === "Local");
    assert.equal(row.declaration.index(), syntax.parameter(arrow, 0).index());
    assert.equal(slot.declaration.index(), declaration.index());
});

test("duplicate arrow bindings report the escaped site and original parameter exactly", () => {
    for (const expression of ["(data, d\\u0061ta)=>data", "data=>{const d\\u0061ta=3;return data;}"]) {
        const text = "function run():void{use(" + expression + ");}";
        const { reports, syntax } = bound(text);
        const findings = reports.rejection(syntax);
        assert.equal(findings.count(), 1);
        const issue = findings.at(0);
        assert.equal(issue.code(), "BIND01");
        assert.equal(issue.span().start(), text.indexOf("d\\u0061ta"));
        assert.equal(issue.related().at(0).span().start(), text.indexOf("data"));
    }
});
