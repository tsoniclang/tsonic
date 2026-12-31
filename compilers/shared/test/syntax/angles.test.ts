import { parseModule } from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { parsed } from "../fixtures/declarations.ts";
import { reportsFor, unitOf } from "../fixtures/unit.ts";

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
    assert.ok(syntax.isCall(node));
    assert.ok(syntax.isMember(syntax.child(node, 0)));
    const argumentsList = syntax.typeArguments(node);
    assert.ok(argumentsList);
    const span = syntax.span(argumentsList);
    assert.equal(text.slice(span.start(), span.end()), pattern);
    assert.equal(syntax.childCount(argumentsList), 2);
    const box = syntax.child(argumentsList, 0);
    assert.ok(syntax.isTypeApplication(box));
    assert.ok(syntax.isTypeApplication(syntax.child(box, 1)));
    assert.ok(syntax.isFunctionType(syntax.child(argumentsList, 1)));
    assert.equal(syntax.argumentCount(node), 2);
    assert.equal(syntax.spelling(syntax.argument(node, 0)), "x");
    assert.equal(syntax.spelling(syntax.argument(node, 1)), "y");
});

test("a failed angle parse restores the relational token, escapes, lines, and both admission counters", () => {
    for (const input of [
        "x < y + z > (other)",
        "x < f() > (other)",
        "x < (y + z) > (other)",
        "x < \\u0079 /*\r\n𝄞 */ + z > (\\u006fther)",
    ]) {
        const { syntax, node, text } = expression(input);
        assert.equal(syntax.operator(node), "Greater");
        const compared = syntax.child(node, 0);
        assert.equal(syntax.operator(compared), "Less");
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
        ["left < f<T>(x)", "Less"],
        ["left + f<T>(x)", "Add"],
        ["left >> f<T>(x)", "ShiftRight"],
        ["left <= f<T>(x)", "LessEqual"],
        ["left << f<T>(x)", "ShiftLeft"],
        ["left < middle && other < f<T>(x)", "LogicalAnd"],
    ] as const) {
        const { syntax, node } = expression(input);
        assert.equal(syntax.operator(node), expected);
        const tail = expected === "LogicalAnd" ? syntax.child(node, 1) : node;
        const call = syntax.child(tail, 1);
        assert.ok(syntax.isCall(call));
        assert.equal(syntax.argumentCount(call), 1);
        assert.equal(syntax.spelling(syntax.child(call, 0)), "f");
    }
    const { syntax, node } = expression("a < b >> c");
    assert.equal(syntax.operator(node), "Less");
    assert.equal(syntax.operator(syntax.child(node, 1)), "ShiftRight");
});

test("a long flat chain is not charged as nested type applications", () => {
    const { syntax, node } = expression("input < ".repeat(5000) + "last");
    assert.equal(syntax.operator(node), "Less");
    assert.equal(syntax.spelling(syntax.child(node, 1)), "last");
});

test("generic call lookahead keeps labelled entries, nested tests and literal inputs in the type list", () => {
    const args = [
        "K<[X: _, Y: F<X>], Tag>",
        "X extends Box<infer T extends Clone> ? T : Y extends A & B ? C : D",
        '"m"',
        "Pair<_, E>",
        "P & { count: int32 }",
    ];
    const { syntax, node, text } = expression("take<" + args.join(", ") + ">(value)");
    const list = syntax.typeArguments(node);
    assert.ok(list);
    assert.equal(syntax.childCount(list), args.length);
    for (const [index, argument] of args.entries()) {
        const span = syntax.span(syntax.child(list, index));
        assert.equal(text.slice(span.start(), span.end()), argument);
    }
});

test("a constructor entry list occupies one argument node even when empty", () => {
    for (const entries of ["[]", "[_]", "[X: _, Y: F<X>]", "[A & B, _]"]) {
        const { syntax, node } = expression("take<K<" + entries + ">>(x)");
        assert.ok(syntax.typeArguments(node));
    }
});

test("conditional results associate to the right and an intersection binds before an alternative", () => {
    const { syntax, node, text } = expression("take<X extends A & B | C ? D : Y extends E ? F : G>(x)");
    const list = syntax.typeArguments(node);
    assert.ok(list);
    const conditional = syntax.child(list, 0);
    assert.equal(syntax.childCount(conditional), 4);
    const condition = syntax.child(conditional, 1);
    const intersection = syntax.child(condition, 0);
    assert.equal(syntax.childCount(intersection), 2);
    const first = syntax.span(intersection);
    assert.equal(text.slice(first.start(), first.end()), "A & B");
    const no = syntax.child(conditional, 3);
    assert.equal(syntax.childCount(no), 4);
    const span = syntax.span(no);
    assert.equal(text.slice(span.start(), span.end()), "Y extends E ? F : G");
});
