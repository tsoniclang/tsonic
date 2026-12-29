import { Catalog, Counter, Reports, budgetWork, parseModule } from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { limitsOf } from "../fixtures/project.ts";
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
    assert.equal(syntax.operator(sign), "UnaryMinus");
    assert.ok(syntax.isMember(member));
    for (const [index, spelling] of [
        [outer, chain],
        [inner, prior],
    ] as const) {
        assert.ok(syntax.isIndex(index));
        assert.equal(syntax.childCount(index), 2);
        const span = syntax.span(index);
        assert.equal(text.slice(span.start(), span.end()), spelling);
    }
    const producer = syntax.child(inner, 0);
    assert.ok(syntax.isCall(producer));
    assert.equal(syntax.role(syntax.child(producer, 1)), "TypeArguments");
    assert.ok(syntax.isConditional(syntax.child(inner, 1)));
    const selector = syntax.child(outer, 1);
    assert.ok(syntax.isCall(selector));
    assert.equal(syntax.argumentCount(selector), 2);
});

test("comparison and generic arguments stay inside the update's sole subscript", () => {
    const text = "function update():void{table[index < pick<T>(step >> 1)] += step;}";
    const { syntax } = parsed(text, 0);
    const statement = syntax.child(syntax.body(syntax.definition(0)), 0);
    const update = syntax.child(statement, 0);
    const place = syntax.child(update, 0);
    assert.equal(syntax.operator(update), "PlusAssign");
    assert.ok(syntax.isIndex(place));
    assert.equal(syntax.spelling(syntax.child(place, 0)), "table");
    const comparison = syntax.child(place, 1);
    assert.equal(syntax.operator(comparison), "Less");
    assert.equal(syntax.spelling(syntax.child(comparison, 0)), "index");
    const call = syntax.child(comparison, 1);
    assert.ok(syntax.isCall(call));
    assert.equal(syntax.role(syntax.child(call, 1)), "TypeArguments");
    assert.equal(syntax.operator(syntax.argument(call, 0)), "ShiftRight");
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
    const reports = new Reports(
        limitsOf({ modules: 1, bytes: unit.text().byteLength, nodes, diagnostics: 0, depth }),
        new Counter(budgetWork, 0xffff_ffff),
    );
    const file = parseModule(unit, reports);
    assert.equal(file === null, reports.stopped());
    return reports;
}

test("each bracket admission precedes its operand; only nested brackets spend simultaneous depth", () => {
    const depth = 128;
    const nested = "base[".repeat(depth) + "slot" + "]".repeat(depth) + ";";
    const chain = "base" + "[slot]".repeat(10_000) + ";";
    for (const [text, levels, size] of [
        [chain, 1, 10_000],
        [nested, depth, depth],
    ] as const) {
        const nodes = 7 + 2 * size;
        const success = parse(text, nodes, levels);
        assert.equal(success.stopped(), false);
        assert.equal(success.nodeCount(), nodes);
        assert.equal(parse(text, nodes - 1, levels).limit(new Catalog()).usage.dimension.name, "nodes");
        assert.equal(parse(text, nodes, levels - 1).limit(new Catalog()).usage.dimension.name, "depth");
    }
    const nodes = 7 + 2 * depth;
    const oversized = "base[".repeat(10_000) + "slot" + "]".repeat(10_000) + ";";
    const refusal = parse(oversized, 20_007, 10_000).limit(new Catalog());
    assert.deepEqual(
        [refusal.usage.dimension.name, refusal.usage.used, refusal.usage.ceiling],
        ["depth", depth, depth],
    );
    for (const dimension of ["depth", "nodes"]) {
        const cut = parse("base[/*", dimension === "nodes" ? 3 : nodes, dimension === "depth" ? 0 : 1).limit(
            new Catalog(),
        );
        assert.equal(cut.usage.dimension.name, dimension);
        assert.equal(cut.charge.operation(), "expression");
        assert.equal(cut.charge.extent(0)?.start, "function test():void{base".length);
    }
    assert.equal(parse("base[/*", 4, 1).limit(new Catalog()).charge.operation(), "SYN01");
});
