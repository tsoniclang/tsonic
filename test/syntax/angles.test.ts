import assert from "node:assert/strict";
import { test } from "node:test";
import { parsed } from "../fixtures/declarations.ts";
import { reportsFor, unitOf } from "../fixtures/unit.ts";
import { parseModule } from "../../dist/syntax/declarations.js";

function expression(input: string) {
    const text = "function test():void{return " + input + ";}";
    const { syntax, reports } = parsed(text, 0);
    assert.equal(reports.errorCount(), 0);
    assert.equal(syntax.count(), reports.nodeCount());
    const block = syntax.body(syntax.definition(0));
    const node = syntax.child(syntax.child(block, 0), 0);
    const span = syntax.span(node);
    assert.equal(text.slice(span.start(), span.end()), input);
    return { syntax, node, text };
}

test("postfix angles enclose a list of type roots and ordinary arguments keep their own order", () => {
    const pattern = "<Box<Box<T>>, (a: (string | boolean)) => T,>";
    const { syntax, node, text } = expression("item.apply" + pattern + "/* before call */(x,y,)");
    assert.equal(syntax.kind(node), "Call");
    assert.equal(syntax.kind(syntax.child(node, 0)), "Member");
    const argumentsList = syntax.typeArguments(node);
    assert.ok(argumentsList);
    const span = syntax.span(argumentsList);
    assert.equal(text.slice(span.start(), span.end()), pattern);
    assert.equal(syntax.childCount(argumentsList), 2);
    const box = syntax.child(argumentsList, 0);
    assert.equal(syntax.kind(box), "TypeApplication");
    assert.equal(syntax.kind(syntax.child(box, 1)), "TypeApplication");
    assert.equal(syntax.kind(syntax.child(argumentsList, 1)), "FunctionType");
    assert.equal(syntax.argumentCount(node), 2);
    assert.equal(syntax.spelling(syntax.argument(node, 0)), "x");
    assert.equal(syntax.spelling(syntax.argument(node, 1)), "y");
});

test("a failed angle parse restores the relational token, escapes, lines, and both admission counters", () => {
    for (const input of ["x < y + z > (other)", "x < f() > (other)", "x < (y + z) > (other)",
        "x < \\u0079 /*\r\n𝄞 */ + z > (\\u006fther)"]) {
        const { syntax, node, text } = expression(input);
        assert.equal(syntax.kind(node), "Greater");
        const compared = syntax.child(node, 0);
        assert.equal(syntax.kind(compared), "Less");
        const right = syntax.child(syntax.child(node, 1), 0);
        assert.equal(syntax.spelling(right), "other");
        const unit = unitOf(text);
        const reports = reportsFor(unit, syntax.count(), 0);
        assert.ok(parseModule(unit, reports));
        assert.equal(reports.nodeCount(), syntax.count());
    }
});

test("outer comparisons, shifts, adjacent closers and siblings do not hide a nested application", () => {
    for (const [input, expected] of [
        ["left < f<T>(x)", "Less"], ["left + f<T>(x)", "Add"], ["left >> f<T>(x)", "ShiftRight"],
        ["left <= f<T>(x)", "LessEqual"], ["left << f<T>(x)", "ShiftLeft"],
        ["left < middle && other < f<T>(x)", "LogicalAnd"],
    ] as const) {
        const { syntax, node } = expression(input);
        assert.equal(syntax.kind(node), expected);
        const tail = expected === "LogicalAnd" ? syntax.child(node, 1) : node;
        const call = syntax.child(tail, 1);
        assert.equal(syntax.kind(call), "Call");
        assert.equal(syntax.argumentCount(call), 1);
        assert.equal(syntax.spelling(syntax.child(call, 0)), "f");
    }
    const { syntax, node } = expression("a < b >> c");
    assert.equal(syntax.kind(node), "Less");
    assert.equal(syntax.kind(syntax.child(node, 1)), "ShiftRight");
});

test("a long flat chain is not charged as nested type applications", () => {
    const { syntax, node } = expression("input < ".repeat(5000) + "last");
    assert.equal(syntax.kind(node), "Less");
    assert.equal(syntax.spelling(syntax.child(node, 1)), "last");
});
