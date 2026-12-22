import { Actions, DeclarationId, NumericBits, type TypeId, Types, kindInt32 } from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";

test("type references survive row growth and require the correct declaration domain", () => {
    const types = new Types();
    const ids = Array.from({ length: 4096 }, (_, i) => types.declareSelf(new DeclarationId(i + 7)));
    for (const i of [4095, 2048, 0]) {
        const id = ids[i];
        assert.ok(id);
        assert.equal(types.selfOwner(id).position, i + 7);
    }
    assert.throws(() => types.selfOwner(types.primitive(kindInt32)), /Expected interface self/);
    const domains: [TypeId extends DeclarationId ? never : true, DeclarationId extends TypeId ? never : true] = [true, true];
    assert.ok(domains.every(Boolean));
});

test("discarded numeric operations release their rows and leave earlier decisions intact", () => {
    const actions = new Actions();
    const type = new Types().primitive(kindInt32);
    const put = (i: number) => actions.addNumericAction(type, new NumericBits(0, i));
    const kept = put(42);
    const other = actions.addStaticRead(type, type);
    assert.equal(other.position, kept.position);
    assert.throws(() => actions.number.get(other), /Wrong operation projection/);
    const mark = actions.mark();
    for (let trial = 0; trial < 3; trial++) {
        const rows = Array.from({ length: 4096 }, (_, i) => put(i));
        for (const i of [4095, 2048, 0]) {
            const row = rows[i];
            assert.ok(row);
            assert.equal(row.position, i + 1);
            assert.equal(actions.number.get(row).bits.low, i);
        }
        actions.rewind(mark);
        assert.equal(actions.mark(), mark);
        const discarded = rows[0];
        assert.ok(discarded);
        assert.throws(() => actions.number.get(discarded), RangeError);
        assert.equal(actions.number.get(kept).bits.low, 42);
    }
    const winner = put(100);
    assert.equal(winner.position, 1);
    assert.equal(actions.number.get(winner).bits.low, 100);
});
