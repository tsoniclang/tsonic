import { formCall, formConditional, formIndex, formLess, formMember, formPlusAssign, formShiftRight,
    formTypeArguments, formUnaryMinus } from "../../dist/syntax/forms.js";
import { budgetWork } from "../../dist/model/charges.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { Counter } from "../../dist/model/limits.js";
import { Reports } from "../../dist/model/issues.js";
import { ProjectLimits } from "../../dist/model/project.js";
import { parseModule } from "../../dist/syntax/declarations.js";
import { evaluation } from "../fixtures/consumer.ts";
import { parsed } from "../fixtures/declarations.ts";
import { unitOf } from "../fixtures/unit.ts";

test("index selection composes with calls, line breaks, unary and member operations", () => {
    const base = "get<T>()";
    const prior = base + "/*\r\n */ [pick ? left : right]";
    const chain = prior + "[next(1,2)]";
    const text = "function read():void{return -" + chain + ".x;}";
    const { syntax, reports } = parsed(text, 0);
    assert.equal(syntax.count(), reports.nodeCount());
    const body = syntax.body(syntax.definition(0));
    const sign = syntax.child(syntax.child(body, 0), 0);
    const member = syntax.child(sign, 0);
    const outer = syntax.child(member, 0);
    const inner = syntax.child(outer, 0);
    assert.equal(syntax.kind(sign), formUnaryMinus);
    assert.equal(syntax.kind(member), formMember);
    for (const [index, spelling] of [[outer, chain], [inner, prior]] as const) {
        assert.equal(syntax.kind(index), formIndex);
        assert.equal(syntax.childCount(index), 2);
        const span = syntax.span(index);
        assert.equal(text.slice(span.start(), span.end()), spelling);
    }
    const producer = syntax.child(inner, 0);
    assert.equal(syntax.kind(producer), formCall);
    assert.equal(syntax.kind(syntax.child(producer, 1)), formTypeArguments);
    assert.equal(syntax.kind(syntax.child(inner, 1)), formConditional);
    const selector = syntax.child(outer, 1);
    assert.equal(syntax.kind(selector), formCall);
    assert.equal(syntax.argumentCount(selector), 2);
});

test("comparison and generic arguments stay inside the update's sole subscript", () => {
    const text = "function update():void{table[index < pick<T>(step >> 1)] += step;}";
    const { syntax } = parsed(text, 0);
    const statement = syntax.child(syntax.body(syntax.definition(0)), 0);
    const update = syntax.child(statement, 0);
    const place = syntax.child(update, 0);
    assert.equal(syntax.kind(update), formPlusAssign);
    assert.equal(syntax.kind(place), formIndex);
    assert.equal(syntax.spelling(syntax.child(place, 0)), "table");
    const comparison = syntax.child(place, 1);
    assert.equal(syntax.kind(comparison), formLess);
    assert.equal(syntax.spelling(syntax.child(comparison, 0)), "index");
    const call = syntax.child(comparison, 1);
    assert.equal(syntax.kind(call), formCall);
    assert.equal(syntax.kind(syntax.child(call, 1)), formTypeArguments);
    assert.equal(syntax.kind(syntax.argument(call, 0)), formShiftRight);
    assert.equal(syntax.spelling(syntax.child(update, 1)), "step");
});

test("an absent operand cannot attach to a bare return or swallow a complete next declaration", () => {
    const next = "function next():void{}";
    for (const body of ["return\n[slot];", "receiver[slot;", "receiver[call(first,second),];"]) {
        const text = "function prior():void{" + body + "}" + next;
        const { syntax, reports } = parsed(text);
        assert.equal(reports.errorCount(), 1);
        assert.equal(syntax.childCount(syntax.file(0).root()), 1);
        assert.equal(syntax.span(syntax.definition(0)).start(), text.length - next.length);
    }
});

function parse(body: string, nodes: number, depth: number) {
    const unit = unitOf("function test():void{" + body + "}");
    const reports = new Reports(new ProjectLimits(1, unit.text().byteLength, nodes, 0, depth, 0xffff_ffff, 1, evaluation),
        new Counter(budgetWork, 0xffff_ffff));
    const file = parseModule(unit, reports);
    assert.equal(file === null, reports.stopped());
    return reports;
}

test("each bracket admission precedes its operand; only nested brackets spend simultaneous depth", () => {
    const depth = 10_000;
    const nodes = 7 + 2 * depth;
    const nested = "base[".repeat(depth) + "slot" + "]".repeat(depth) + ";";
    const chain = "base" + "[slot]".repeat(depth) + ";";
    for (const [text, levels] of [[chain, 1], [nested, depth]] as const) {
        const success = parse(text, nodes, levels);
        assert.equal(success.stopped(), false);
        assert.equal(success.nodeCount(), nodes);
        assert.equal(parse(text, nodes - 1, levels).limit().dimension(), "nodes");
        assert.equal(parse(text, nodes, levels - 1).limit().dimension(), "depth");
    }
    for (const dimension of ["depth", "nodes"]) {
        const cut = parse("base[/*", dimension === "nodes" ? 3 : nodes, dimension === "depth" ? 0 : 1).limit();
        assert.equal(cut.dimension(), dimension);
        assert.equal(cut.site().operation(), "expression");
        assert.equal(cut.site().span()?.start(), "function test():void{base".length);
    }
    assert.equal(parse("base[/*", 4, 1).limit().site().operation(), "SYN01");
});
