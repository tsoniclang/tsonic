import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted } from "../reader/client.mjs";
import { check, observe } from "../fixtures/consumer.ts";

const source = "function build<T>(): (value:T)=>void { return value => {}; }" +
    "export function main():void { build<int32>()(1); build<boolean>()(true); }";

test("one arrow literal has open and two closed generic contexts with real parameter types", () => {
    const result = check(source);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { use, child, item } = observe(program);
    const run = program.entry(use(item(1)).entry()).value();
    const first = use(child(child(run.body(), 0), 0));
    const second = use(child(child(run.body(), 1), 0));
    for (const selected of [first, second]) {
        assert.equal(selected.kind(), "ValueCall");
        assert.equal(selected.argumentCount(), 1);
        assert.throws(() => selected.entry());
    }
    assert.equal(program.type(use(first.argumentAt(0)).type()).value().kind(), "Int32");
    assert.equal(program.type(use(second.argumentAt(0)).type()).value().kind(), "Boolean");
    const firstCall = program.use(first.callee(), run.context()).value();
    const secondCall = program.use(second.callee(), run.context()).value();
    assert.equal(firstCall.kind(), "SourceCall");
    assert.equal(secondCall.kind(), "SourceCall");
    const templateContext = program.contexts(item(0)).value().at(0);
    const declaration = program.use(item(0), templateContext).value().declaration();
    assert.equal(firstCall.declaration().same(declaration), true);
    assert.equal(secondCall.declaration().same(declaration), true);
    assert.equal(firstCall.entry().same(secondCall.entry()), false);
    assert.equal(program.entries().count(), 3);
    const firstEntry = program.entry(firstCall.entry()).value();
    const secondEntry = program.entry(secondCall.entry()).value();
    assert.equal(firstEntry.functionNode().same(item(0)), true);
    assert.equal(secondEntry.functionNode().same(item(0)), true);
    const arrow = child(child(firstEntry.body(), 0), 0);
    const parameter = child(arrow, 0);
    const contexts = program.contexts(arrow).value();
    assert.equal(contexts.count(), 3);
    for (const [context, expected] of [[templateContext, "Variable"], [firstEntry.context(), "Int32"], [secondEntry.context(), "Boolean"]] as const) {
        assert.equal([0, 1, 2].some(position => contexts.at(position).same(context)), true);
        const closure = program.use(arrow, context).value();
        assert.equal(closure.kind(), "Closure");
        assert.throws(() => closure.entry());
        const type = program.type(closure.type()).value();
        assert.equal(type.kind(), "Callable");
        assert.equal(type.parameterCount(), 1);
        const input = program.type(type.parameterType(0)).value().kind();
        const read = program.use(parameter, context).value();
        assert.equal(read.kind(), "ArrowParameter");
        assert.equal(read.parameterPosition(), 0);
        assert.equal(read.local().same(parameter), true);
        assert.equal(program.type(read.type()).value().kind(), input);
        assert.equal(input, expected);
    }
});
