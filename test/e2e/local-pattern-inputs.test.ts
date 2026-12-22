import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

test("a named immutable integer supplies a nested local pattern argument", () => {
    const text = `type size = string;
    class Dim<Extent extends comptime<uint32>> {}
    function probe(value: Dim<4> | Dim<6>): boolean {
        const size: uint32 = 4;
        return is<Dim<size>>(value);
    }`;
    const outcome = check(text + good);
    assert.equal(outcome.kind(), Accepted);
    const program = outcome.program();
    const reader = observe(program);
    const body = program.entry(reader.use(reader.item(2)).entry()).value().body();
    const call = reader.child(reader.child(body, 1), 0);
    const partition = reader.use(call);
    const argument = reader.use(reader.child(reader.child(reader.child(call, 1), 0), 1));
    const input = program.type(reader.use(partition.argumentAt(0)).storageType()).value();
    assert.equal(partition.kind(), "TypeTest");
    assert.equal(argument.kind(), "StaticArgument");
    assert.equal(argument.local().same(reader.child(body, 0)), true);
    assert.equal(argument.type().same(program.type(partition.patternType()).value().typeArgument(0)), true);
    assert.equal(program.type(argument.type()).value().staticLow(), 4);
    const first = input.alternative(0);
    const second = input.alternative(1);
    const four = program.type(program.type(first).value().typeArgument(0)).value().staticLow() === 4 ? first : second;
    const six = four.same(first) ? second : first;
    assert.equal(program.type(program.type(four).value().typeArgument(0)).value().staticLow(), 4);
    assert.equal(program.type(program.type(six).value().typeArgument(0)).value().staticLow(), 6);
    assert.equal(partition.matchedType().same(four), true);
    assert.equal(partition.remainingType().same(six), true);
});
