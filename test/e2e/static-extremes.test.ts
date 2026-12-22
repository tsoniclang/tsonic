import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

const unsigned = "function width<N extends comptime<uint64>>():uint64{return N;}";
const signed = "function edge<N extends comptime<int64>>():int64{return N;}";
const sourceText = "const low:uint64=9007199254740992;const high:uint64=9007199254740993;" +
    "const named=width<high>();const literal=width<9007199254740993>();const lower=width<low>();" +
    "const minimum:int64=-9223372036854775808;const selected=edge<minimum>();" + unsigned + signed + good;

test("static uint64 module constants retain both 32-bit words beyond 53 bits", () => {
    const result = check(sourceText);
    assert.equal(result.kind(), Accepted);
    const program = result.program();
    const { use, item, child } = observe(program);
    assert.equal(use(item(0)).constant().kind(), "UInt64");
    assert.equal(use(item(0)).constant().high(), 0x00200000);
    assert.equal(use(item(0)).constant().low(), 0);
    assert.equal(use(item(1)).constant().high(), 0x00200000);
    assert.equal(use(item(1)).constant().low(), 1);
    const namedArgument = use(child(child(child(item(2), 1), 1), 0));
    assert.equal(namedArgument.kind(), "StaticArgument");
    assert.equal(namedArgument.declaration().same(use(item(1)).declaration()), true);
    const named = use(child(item(2), 1));
    const literal = use(child(item(3), 1));
    const lower = use(child(item(4), 1));
    const edge = use(child(item(6), 1));
    const namedTerm = named.typeArgument(0);
    const literalTerm = literal.typeArgument(0);
    const lowerTerm = lower.typeArgument(0);
    assert.equal(named.entry().same(literal.entry()), true);
    assert.equal(namedTerm.same(literalTerm), true);
    assert.equal(named.entry().same(lower.entry()), false);
    assert.equal(namedTerm.same(lowerTerm), false);
    assert.equal(named.typeArgumentCount(), 1);
    assert.equal(literal.typeArgumentCount(), 1);
    assert.equal(lower.typeArgumentCount(), 1);
    const high = program.type(namedTerm).value();
    assert.equal(high.staticHigh(), 0x00200000);
    assert.equal(high.staticLow(), 1);
    const low = program.type(lowerTerm).value();
    assert.equal(low.staticHigh(), 0x00200000);
    assert.equal(low.staticLow(), 0);
    const minimumTerm = edge.typeArgument(0);
    const minimum = program.type(minimumTerm).value();
    assert.equal(edge.entry().same(named.entry()), false);
    assert.equal(minimum.staticHigh(), 0x80000000);
    assert.equal(minimum.staticLow(), 0);
    assert.equal(use(item(6)).constant().kind(), "Int64");
    assert.equal(use(item(6)).constant().high(), 0x80000000);
    assert.equal(use(item(6)).constant().low(), 0);
});
