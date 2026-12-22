import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, type CheckedProgram, type EntryRef, type NodeRef } from "../reader/client.mjs";
import { check, good, two } from "../fixtures/consumer.ts";

function visit(program: CheckedProgram, reference: EntryRef, name: string, exported: boolean, start: number) {
    const unit = program.source(program.root().module()).value();
    const entry = program.entry(reference).value();
    const declaration = program.declaration(entry.declaration()).value();
    assert.equal(declaration.module().same(program.root().module()), true);
    assert.equal(declaration.name(), name);
    assert.equal(declaration.exported(), exported);
    assert.equal(entry.name(), name);
    assert.equal(entry.functionNode().same(declaration.definition()), true);

    const node = unit.node(entry.functionNode()).value();
    assert.equal(node.exported(), exported);
    assert.equal(node.children().count(), 3);
    const binding = node.children().at(0);
    const annotation = node.children().at(1);
    assert.equal(binding.same(declaration.nameNode()), true);
    assert.equal(unit.node(binding).value().name(), name);
    assert.equal(node.children().at(2).same(entry.body()), true);
    assert.equal(unit.node(entry.body()).value().children().count(), 0);
    const types = program.type(declaration.declaredType()).value();
    assert.equal(types.kind(), "Callable");
    assert.equal(types.parameterCount(), 0);
    assert.equal(types.resultType().same(declaration.resultType()), true);
    assert.equal(declaration.declaredType().same(entry.callableType()), true);
    assert.equal(declaration.resultType().same(entry.resultType()), true);
    assert.equal(program.type(entry.resultType()).value().kind(), "Void");

    function use(nodeRef: NodeRef, offset: number) {
        assert.equal(nodeRef.same(unit.nodes().at(start + offset)), true);
        const contexts = program.contexts(nodeRef).value();
        assert.equal(contexts.count(), 1);
        assert.equal(contexts.at(0).same(entry.context()), true);
        const result = program.use(nodeRef, contexts.at(0)).value();
        assert.equal(result.node().same(nodeRef), true);
        assert.equal(result.context().same(entry.context()), true);
        return result;
    }

    const definition = use(entry.functionNode(), 0);
    const identifier = use(binding, 1);
    const result = use(annotation, 2);
    const block = use(entry.body(), 3);
    assert.deepEqual([definition.kind(), identifier.kind(), result.kind(), block.kind()],
        ["Function", "DefiningName", "Annotation", "Block"]);
    assert.equal(definition.entry().same(reference), true);
    assert.equal(definition.declaration().same(entry.declaration()), true);
    assert.equal(definition.callableType().same(entry.callableType()), true);
    assert.equal(identifier.declaration().same(entry.declaration()), true);
    assert.equal(result.type().same(entry.resultType()), true);
    assert.equal(block.scope().same(entry.scope()), true);
    const exits = program.exits(block.scope(), block.context()).value();
    assert.equal(exits.count(), 1);
    const exit = exits.at(0);
    assert.equal(exit.kind(), "Normal");
    assert.equal(exit.scope().same(entry.scope()), true);
    assert.equal(exit.block().same(entry.body()), true);
    assert.equal(exit.context().same(entry.context()), true);
    assert.equal(exits.cleanupCount(), 0);
}

test("root, preorder syntax and executable uses agree independently of query order", () => {
    const outcome = check(two);
    assert.equal(outcome.kind(), Accepted);
    const program = outcome.program();
    assert.equal(program.modules().count(), 1);
    assert.equal(program.modules().at(0).same(program.root().module()), true);
    const unit = program.source(program.modules().at(0)).value();
    assert.equal(unit.text(), two);
    const nodes = unit.nodes();
    assert.equal(nodes.count(), 9);
    assert.equal(unit.root().same(nodes.at(0)), true);
    const functions = unit.node(unit.root()).value().children();
    assert.equal(functions.count(), 2);
    assert.equal(functions.at(0).same(nodes.at(1)), true);
    assert.equal(functions.at(1).same(nodes.at(5)), true);
    const spans = Array.from({ length: nodes.count() }, (_, index) => {
        const node = unit.node(nodes.at(index)).value();
        return [node.kind(), node.span().start(), node.span().end()];
    });
    assert.deepEqual(spans, [
        ["Module", 0, 58], ["Function", 0, 26], ["BindingName", 9, 15], ["VoidType", 19, 23], ["Block", 24, 26],
        ["Function", 27, 58], ["BindingName", 43, 47], ["VoidType", 51, 55], ["Block", 56, 58],
    ]);
    assert.equal(program.entries().count(), 2);
    const helper = program.entries().at(0);
    const main = program.entries().at(1);
    assert.equal(main.same(program.root().entry()), true);
    const first = program.entry(helper).value();
    const second = program.entry(main).value();
    assert.equal(first.declaration().same(second.declaration()), false);
    assert.equal(first.context().same(second.context()), false);
    assert.equal(first.scope().same(second.scope()), false);
    assert.equal(first.callableType().same(second.callableType()), true);
    assert.equal(first.resultType().same(second.resultType()), true);
    visit(program, helper, "helper", false, 1);
    visit(program, main, "main", true, 5);
    visit(program, main, "main", true, 5);
    visit(program, helper, "helper", false, 1);
});

test("wrong program, wrong relation and a valid empty range have distinct outcomes", () => {
    const program = check(two).program();
    const peer = check(two).program();
    const module = program.root().module();
    const unit = program.source(module).value();
    const helper = program.entry(program.entries().at(0)).value();
    const main = program.entry(program.root().entry()).value();
    const foreign = peer.entry(peer.root().entry()).value();
    assert.equal(main.context().same(foreign.context()), false);
    for (const read of [
        program.source(peer.root().module()), program.entry(peer.root().entry()),
        program.declaration(foreign.declaration()), program.type(foreign.callableType()),
        program.contexts(foreign.body()), unit.node(foreign.body()),
        program.exits(foreign.scope(), main.context()), program.exits(main.scope(), foreign.context()),
        program.use(foreign.body(), main.context()), program.use(main.body(), foreign.context()),
    ]) {
        assert.equal(read.ok(), false);
        assert.equal(read.issue().code(), "REF02");
        assert.throws(() => read.value(), /Expected left arm/);
    }
    const empty = program.contexts(unit.root()).value();
    assert.equal(empty.count(), 0);
    assert.throws(() => empty.at(0), RangeError);
    for (const read of [
        program.use(unit.root(), main.context()), program.use(helper.body(), main.context()),
        program.exits(helper.scope(), main.context()), program.use(main.body(), helper.context()),
        program.exits(main.scope(), helper.context()),
    ]) assert.equal(read.issue().code(), "REF04");
    for (const range of [program.modules(), program.entries(), unit.nodes(), empty,
        unit.node(unit.root()).value().children(), program.exits(helper.scope(), helper.context()).value()]) {
        for (const index of [-1, 0.5, NaN, range.count()]) assert.throws(() => range.at(index), RangeError);
    }
    visit(program, program.entries().at(0), "helper", false, 1);
});

test("retained references survive growth; every non-module node has its own use", () => {
    const text = Array.from({ length: 4096 }, (_, index) => "function f" + index + "(): void {}\n").join("") + good;
    const program = check(text).program();
    const unit = program.source(program.root().module()).value();
    assert.equal(program.entries().count(), 4097);
    assert.equal(unit.nodes().count(), 16389);
    const first = program.entries().at(0);
    const middle = program.entries().at(2048);
    const last = program.root().entry();
    assert.equal(last.same(program.entries().at(4096)), true);
    let uses = 0;
    for (let index = 16388; index >= 1; index--) {
        const node = unit.nodes().at(index);
        const contexts = program.contexts(node).value();
        assert.equal(contexts.count(), 1);
        if (program.use(node, contexts.at(0)).ok()) uses++;
    }
    assert.equal(uses, 16388);
    visit(program, last, "main", true, 16385);
    visit(program, middle, "f2048", false, 8193);
    visit(program, first, "f0", false, 1);
});
