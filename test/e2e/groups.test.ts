import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Limited, ProjectLimits, Rejected } from "../reader/client.mjs";
import { evaluation, check, good } from "../fixtures/consumer.ts";

const text = "export function main(): ((void)) {}";

test("the source reader retains every type group and the correct direct children", () => {
    const outcome = check(text, new ProjectLimits(1, 35, 7, 0, 2, 0xffff_ffff, 0xffff_ffff, evaluation));
    assert.equal(outcome.kind(), Accepted);
    const program = outcome.program();
    const unit = program.source(program.root().module()).value();
    const main = program.entry(program.root().entry()).value();
    const nodes = unit.nodes();
    assert.equal(nodes.count(), 7);
    const declaration = unit.node(main.functionNode()).value().children();
    assert.equal(declaration.count(), 3);
    assert.equal(declaration.at(0).same(nodes.at(2)), true);
    assert.equal(declaration.at(1).same(nodes.at(3)), true);
    assert.equal(declaration.at(2).same(nodes.at(6)), true);
    assert.equal(main.body().same(declaration.at(2)), true);
    const syntax: [string, number, number, number][] = [];
    for (let index = 3; index <= 5; index++) {
        const reference = nodes.at(index);
        const node = unit.node(reference).value();
        const children = node.children();
        syntax.push([node.kind(), node.span().start(), node.span().end(), children.count()]);
        if (index < 5) assert.equal(children.at(0).same(nodes.at(index + 1)), true);
        assert.throws(() => children.at(children.count()), RangeError);
        const use = program.use(reference, main.context()).value();
        assert.equal(use.kind(), "Annotation");
        assert.equal(use.type().same(main.resultType()), true);
    }
    assert.deepEqual(syntax, [["GroupedType", 24, 32, 1], ["GroupedType", 25, 31, 1], ["VoidType", 26, 30, 0]]);
    assert.equal(program.exits(main.scope(), main.context()).value().at(0).block().same(main.body()), true);
});

test("depth is active, nodes cumulative; neither limit can expose a partially checked group", () => {
    for (const depth of [0, 1]) {
        const result = check(text, new ProjectLimits(1, 35, 7, 0, depth, 0xffff_ffff, 0xffff_ffff, evaluation));
        assert.equal(result.kind(), Limited);
        const issue = result.limit();
        assert.deepEqual([issue.dimension(), issue.used(), issue.requested(), issue.ceiling()], ["depth", depth, 1, depth]);
        assert.deepEqual([issue.site().operation(), issue.site().span()?.start(), issue.site().span()?.end()],
            ["type", 24 + depth, 25 + depth]);
    }
    assert.equal(check(good, new ProjectLimits(1, 31, 5, 0, 0, 0xffff_ffff, 0xffff_ffff, evaluation)).kind(), Accepted);
    const two = "function helper(): ((void)) {}\n" + text;
    assert.equal(check(two, new ProjectLimits(1, 66, 13, 0, 2, 0xffff_ffff, 0xffff_ffff, evaluation)).program().entries().count(), 2);
    const last = check(two, new ProjectLimits(1, 66, 12, 0, 2, 0xffff_ffff, 0xffff_ffff, evaluation)).limit();
    assert.deepEqual([last.dimension(), last.used(), last.requested(), last.site().span()?.start()],
        ["nodes", 9, 4, 31]);
    const badInterior = "export function main(): (/*";
    const stop = check(badInterior, new ProjectLimits(1, 27, 1, 0, 1, 0xffff_ffff, 0xffff_ffff, evaluation)).limit();
    assert.deepEqual([stop.dimension(), stop.used(), stop.requested(), stop.site().operation()], ["nodes", 1, 1, "type"]);
    const admitted = check(badInterior, new ProjectLimits(1, 27, 2, 0, 1, 0xffff_ffff, 0xffff_ffff, evaluation)).limit();
    assert.equal(admitted.site().operation(), "SYN01");
});

test("missing closer and invalid return retain exact sites; a malformed header cannot define a sibling", () => {
    const result = check("function helper(): (void {}\n" + good);
    assert.equal(result.kind(), Rejected);
    const issues = result.diagnostics();
    assert.equal(issues.count(), 1);
    const issue = issues.at(0);
    assert.deepEqual([issue.code(), issue.expected(), issue.actual(), issue.span().start()],
        ["SYN03", "RParen", "LBrace", 25]);
    const invalid = check("export function main(): ((boolean)) {}").diagnostics();
    assert.equal(invalid.count(), 2);
    const entry = invalid.at(0);
    const body = invalid.at(1);
    assert.deepEqual([entry.code(), entry.span().start(), entry.span().end()], ["ENTRY02", 24, 35]);
    const related = body.related().at(0).span();
    assert.deepEqual([body.code(), body.span().start(), related.start(), related.end()], ["BODY01", 37, 24, 35]);
});

test("large type nesting does not depend on the JavaScript call stack", () => {
    const depth = 32768;
    const source = "export function main(): " + "(".repeat(depth) + "void" + ")".repeat(depth) + " {}";
    const result = check(source, new ProjectLimits(1, 65567, 32773, 0, depth, 0xffff_ffff, 0xffff_ffff, evaluation));
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const unit = program.source(program.root().module()).value();
    assert.equal(unit.nodes().count(), 32773);
    const entry = program.entry(program.root().entry()).value();
    let type = unit.node(entry.functionNode()).value().children().at(1);
    for (let index = 0; index < depth; index++) {
        const node = unit.node(type).value();
        assert.equal(node.kind(), "GroupedType");
        type = node.children().at(0);
    }
    assert.equal(unit.node(type).value().kind(), "VoidType");
    assert.equal(program.use(type, entry.context()).value().type().same(entry.resultType()), true);
    const stop = check(source, new ProjectLimits(1, 65567, 32773, 0, depth - 1, 0xffff_ffff, 0xffff_ffff, evaluation)).limit();
    assert.equal(stop.dimension(), "depth");
    assert.equal(stop.site().span()?.start(), 32791);
});
