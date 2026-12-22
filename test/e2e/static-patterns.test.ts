import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

test("static nominal patterns partition by exact extent, wildcard, normalized extent, mismatch and domain", () => {
    const text = `class Cell<Extent extends comptime<uint32>, Payload> {}
        class Flag<Value extends comptime<boolean>> {}
        function classify(value: Cell<4, string> | Cell<8, string> | Cell<4, boolean> | Flag<true> | Flag<false>): int32 {
            is<Cell<_, string>>(value);
            if (is<Cell<4, string>>(value)) return 1;
            if (is<Cell<0x4, _>>(value)) return 2;
            if (is<Cell<8, string>>(value)) return 3;
            if (is<Cell<12, string>>(value)) return 4;
            if (is<Flag<true>>(value)) return 5;
            if (is<Flag<false>>(value)) return 6;
            return 7;
        }`;
    const outcome = check(text + good);
    assert.equal(outcome.kind(), Accepted);
    const program = outcome.program();
    const reader = observe(program);
    const body = program.entry(reader.use(reader.item(2)).entry()).value().body();
    const wildcard = reader.use(reader.child(reader.child(body, 0), 0));
    const input = program.type(wildcard.patternType()).value();
    assert.equal(program.type(input.typeArgument(0)).value().kind(), "Wildcard");
    assert.equal(program.type(wildcard.matchedType()).value().alternativeCount(), 2);
    assert.equal(program.type(wildcard.remainingType()).value().alternativeCount(), 3);
    const predicate = (index: number) => reader.use(reader.child(reader.child(body, index + 1), 0));
    const first = predicate(0);
    assert.equal(program.type(first.matchedType()).value().kind(), "Nominal");
    assert.equal(program.type(program.type(first.matchedType()).value().typeArgument(0)).value().staticLow(), 4);
    assert.equal(program.type(first.remainingType()).value().alternativeCount(), 4);
    const second = predicate(1);
    const secondPattern = program.type(second.patternType()).value();
    assert.equal(program.type(secondPattern.typeArgument(1)).value().kind(), "Wildcard");
    assert.equal(program.type(secondPattern.typeArgument(0)).value().staticLow(), 4);
    assert.equal(program.type(second.matchedType()).value().kind(), "Nominal");
    assert.equal(program.type(program.type(second.matchedType()).value().typeArgument(0)).value().staticLow(), 4);
    assert.equal(program.type(program.type(second.matchedType()).value().typeArgument(1)).value().kind(), "Boolean");
    assert.equal(program.type(second.remainingType()).value().alternativeCount(), 3);
    const third = predicate(2);
    assert.equal(program.type(program.type(third.matchedType()).value().typeArgument(0)).value().staticLow(), 8);
    assert.equal(program.type(program.type(third.matchedType()).value().typeArgument(1)).value().kind(), "String");
    const fourth = predicate(3);
    assert.equal(program.type(fourth.matchedType()).value().kind(), "Never");
    assert.equal(program.type(fourth.remainingType()).value().alternativeCount(), 2);
    const fifth = predicate(4);
    assert.equal(program.type(program.type(fifth.matchedType()).value().typeArgument(0)).value().staticBoolean(), true);
    assert.equal(program.type(program.type(fifth.remainingType()).value().typeArgument(0)).value().staticBoolean(), false);
    const sixth = predicate(5);
    assert.equal(program.type(program.type(sixth.matchedType()).value().typeArgument(0)).value().staticBoolean(), false);
    assert.equal(program.type(sixth.remainingType()).value().kind(), "Never");
});

test("one template test node resolves concrete static partitions in separate contexts and rejects foreign sessions", () => {
    const text = `class Dim<Extent extends comptime<uint32>> {}
        function probe<Extent extends comptime<uint32>>(value: Dim<4> | Dim<8>): boolean {
            return is<Dim<Extent>>(value);
        }
        function run(first: Dim<4>, second: Dim<8>): boolean {
            probe<4>(first);
            probe<8>(second);
            return true;
        }`;
    const outcome = check(text + good);
    assert.equal(outcome.kind(), Accepted);
    const program = outcome.program();
    const reader = observe(program);
    const runEntry = program.entry(reader.use(reader.item(2)).entry()).value();
    const firstCall = reader.use(reader.child(reader.child(runEntry.body(), 0), 0));
    const secondCall = reader.use(reader.child(reader.child(runEntry.body(), 1), 0));
    const firstEntry = program.entry(firstCall.entry()).value();
    const secondEntry = program.entry(secondCall.entry()).value();
    assert.equal(firstEntry.context().same(secondEntry.context()), false);
    const firstNode = reader.child(reader.child(firstEntry.body(), 0), 0);
    const secondNode = reader.child(reader.child(secondEntry.body(), 0), 0);
    assert.equal(firstNode.same(secondNode), true);
    const firstUse = program.use(firstNode, firstEntry.context()).value();
    const secondUse = program.use(firstNode, secondEntry.context()).value();
    const firstMatched = program.type(firstUse.matchedType()).value();
    const firstRemaining = program.type(firstUse.remainingType()).value();
    const secondMatched = program.type(secondUse.matchedType()).value();
    const secondRemaining = program.type(secondUse.remainingType()).value();
    assert.equal(firstMatched.kind(), "Nominal");
    assert.equal(program.type(firstMatched.typeArgument(0)).value().staticLow(), 4);
    assert.equal(firstRemaining.kind(), "Nominal");
    assert.equal(program.type(firstRemaining.typeArgument(0)).value().staticLow(), 8);
    assert.equal(secondMatched.kind(), "Nominal");
    assert.equal(program.type(secondMatched.typeArgument(0)).value().staticLow(), 8);
    assert.equal(secondRemaining.kind(), "Nominal");
    assert.equal(program.type(secondRemaining.typeArgument(0)).value().staticLow(), 4);
    assert.equal(firstUse.patternType().same(secondUse.patternType()), false);
    const other = check(text + good).program();
    const otherReader = observe(other);
    const otherRun = other.entry(otherReader.use(otherReader.item(2)).entry()).value();
    const otherCall = otherReader.use(otherReader.child(otherReader.child(otherRun.body(), 0), 0));
    const otherEntry = other.entry(otherCall.entry()).value();
    assert.equal(program.use(firstNode, otherEntry.context()).issue().code(), "REF02");
    assert.equal(other.type(firstUse.matchedType()).issue().code(), "REF02");
});

test("a wildcard in a static type position is refused outside a resolved pattern", () => {
    const outcome = check("class Cell<Extent extends comptime<uint32>, Payload> {} type Bad = Cell<_, string>;" + good);
    assert.equal(outcome.kind(), Rejected);
    assert.equal(outcome.diagnostics().at(0).code(), "BIND02");
    assert.throws(() => outcome.program());
});
