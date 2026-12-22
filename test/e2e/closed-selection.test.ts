import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

test("a generic caller supplies distinct literal sizes to the same inner static call node", () => {
    const source = "const first=outer<3>();const second=outer<8>();" +
        "function outer<N extends comptime<uint32>>():uint32{const local=N;return read<local>();}" +
        "function read<M extends comptime<uint32>>():uint32{return M;}";
    const result = check(source + good);
    assert.equal(result.kind(), Accepted, source);
    const program = result.program();
    const { child, use, item } = observe(program);
    const first = program.entry(use(child(item(0), 1)).entry()).value();
    const second = program.entry(use(child(item(1), 1)).entry()).value();
    assert.equal(first.body().same(second.body()), true);
    const body = first.body();
    const local = child(body, 0);
    const call = child(child(body, 1), 0);
    const argumentNode = child(child(call, 1), 0);
    assert.equal(program.contexts(call).value().count(), 3);
    const left = program.use(call, first.context()).value();
    const right = program.use(call, second.context()).value();
    assert.equal(left.entry().same(right.entry()), false);
    const declaration = program.use(item(3), program.contexts(item(3)).value().at(0)).value().declaration();
    for (const [chosen, caller, expected] of [[left, first, 3], [right, second, 8]] as const) {
        const callee = program.entry(chosen.entry()).value();
        assert.equal(callee.declaration().same(declaration), true);
        assert.equal(callee.name(), "read");
        assert.equal(callee.typeArgumentCount(), 1);
        assert.equal(callee.typeArgument(0).same(chosen.typeArgument(0)), true);
        const term = program.type(chosen.typeArgument(0)).value();
        assert.equal(term.kind(), "StaticValue");
        assert.equal(term.staticDomain()?.same(callee.resultType()), true);
        assert.equal(term.staticLow(), expected);
        assert.equal(term.staticHigh(), 0);
        const argument = program.use(argumentNode, caller.context()).value();
        assert.equal(argument.kind(), "StaticArgument");
        assert.equal(argument.local().same(local), true);
        assert.equal(argument.type().same(chosen.typeArgument(0)), true);
        assert.equal(program.type(argument.type()).value().staticLow(), expected);
        assert.equal(program.use(call, callee.context()).issue().code(), "REF04");
    }
});
