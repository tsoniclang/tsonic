import assert from "node:assert/strict";
import { test } from "node:test";
import { Parameters, Types, type PrimitiveKind } from "../../dist/types/formation.js";

test("type equality is structural and unaffected by interning order", () => {
    for (const first of ["Void", "Boolean"]) {
        const types = new Types();
        const inputs = new Parameters();
        const initial: PrimitiveKind = first === "Void" ? "Void" : "Boolean";
        const next: PrimitiveKind = initial === "Void" ? "Boolean" : "Void";
        const left = types.primitive(initial);
        const fn = types.callable(inputs, left);
        const right = types.primitive(next);
        const other = types.callable(inputs, right);
        assert.notEqual(left.index(), right.index());
        assert.notEqual(fn.index(), other.index());
        assert.equal(types.kind(types.resultType(fn)), initial);
        assert.equal(types.kind(types.resultType(other)), next);
        assert.equal(types.callable(inputs, types.primitive(next)).index(), other.index());
        assert.equal(types.callable(inputs, types.primitive(initial)).index(), fn.index());
        assert.throws(() => types.resultType(left), /Expected callable/);
        assert.throws(() => types.parameterCount(right), /Expected callable/);
        assert.equal(types.count(), 4);
    }
});

test("ordered domains separate overloads while callable identity also includes the result", () => {
    const types = new Types();
    const flag = types.primitive("Boolean");
    const name = types.primitive("String");
    const slots = new Parameters();
    slots.append(name);
    const first = types.callable(slots, flag);
    slots.append(flag);
    const longer = types.callable(slots, flag);
    const altered = types.callable(slots, name);
    slots.clear();
    slots.append(flag);
    slots.append(name);
    const reverse = types.callable(slots, flag);
    assert.notEqual(types.domain(first), types.domain(longer));
    assert.notEqual(types.domain(longer), types.domain(reverse));
    assert.equal(types.domain(longer), types.domain(altered));
    assert.notEqual(longer.index(), altered.index());
    assert.equal(types.parameterCount(first), 1);
    assert.equal(types.parameterType(first, 0).index(), name.index());
    assert.equal(types.parameterType(longer, 1).index(), flag.index());
    assert.equal(types.parameterType(reverse, 1).index(), name.index());
    assert.throws(() => types.parameterType(first, 1), RangeError);
    assert.equal(types.callable(slots, flag).index(), reverse.index());
});
