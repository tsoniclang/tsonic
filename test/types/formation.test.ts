import { kindBoolean, kindString, kindVoid } from "../../dist/model/type-kinds.js";
import { readPassing, mutablePassing } from "../../dist/types/type-rows.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { ParameterList, Types } from "../../dist/types/formation.js";

test("type equality is structural and unaffected by interning order", () => {
    for (const first of ["Void", "Boolean"]) {
        const types = new Types();
        const inputs = new ParameterList();
        const initial = first === "Void" ? kindVoid : kindBoolean;
        const next = initial === kindVoid ? kindBoolean : kindVoid;
        const left = types.primitive(initial);
        const fn = types.callable(inputs, left, types.ownedBinding());
        const right = types.primitive(next);
        const other = types.callable(inputs, right, types.ownedBinding());
        assert.notEqual(left.index(), right.index());
        assert.notEqual(fn.index(), other.index());
        assert.equal(types.kind(types.resultType(fn)), initial);
        assert.equal(types.kind(types.resultType(other)), next);
        assert.equal(types.callable(inputs, types.primitive(next), types.ownedBinding()).index(), other.index());
        assert.equal(types.callable(inputs, types.primitive(initial), types.ownedBinding()).index(), fn.index());
        assert.throws(() => types.resultType(left), /Expected callable/);
        assert.throws(() => types.parameterCount(right), /Expected callable/);
        assert.equal(types.count(), 4);
    }
});

test("ordered domains separate overloads while callable identity also includes the result", () => {
    const types = new Types();
    const flag = types.primitive(kindBoolean);
    const name = types.primitive(kindString);
    const slots = new ParameterList();
    slots.append(name, readPassing);
    const first = types.callable(slots, flag, types.ownedBinding());
    slots.append(flag, readPassing);
    const longer = types.callable(slots, flag, types.ownedBinding());
    const altered = types.callable(slots, name, types.ownedBinding());
    slots.clear();
    slots.append(flag, readPassing);
    slots.append(name, readPassing);
    const reverse = types.callable(slots, flag, types.ownedBinding());
    assert.notEqual(types.domain(first), types.domain(longer));
    assert.notEqual(types.domain(longer), types.domain(reverse));
    assert.equal(types.domain(longer), types.domain(altered));
    assert.notEqual(longer.index(), altered.index());
    assert.equal(types.parameterCount(first), 1);
    assert.equal(types.parameterType(first, 0).index(), name.index());
    assert.equal(types.parameterType(longer, 1).index(), flag.index());
    assert.equal(types.parameterType(reverse, 1).index(), name.index());
    assert.throws(() => types.parameterType(first, 1), RangeError);
    assert.equal(types.callable(slots, flag, types.ownedBinding()).index(), reverse.index());
});

test("the mode of every slot determines callable identity, never a distinct overload domain", () => {
    const types = new Types();
    const flag = types.primitive(kindBoolean);
    const result = types.primitive(kindVoid);
    const identities = new Set<number>();
    const domains = new Set<number>();
    for (let mask = 0; mask < 64; mask += 1) {
        const parameters = new ParameterList();
        for (let slot = 0; slot < 6; slot += 1) {
            parameters.append(flag, mask & (1 << slot) ? mutablePassing : readPassing);
        }
        const signature = types.callable(parameters, result, types.ownedBinding());
        assert.equal(types.hasMutableInput(signature), mask !== 0);
        assert.equal(types.callable(parameters, result, types.ownedBinding()).index(), signature.index());
        identities.add(signature.index());
        domains.add(types.domain(signature));
        for (let slot = 0; slot < 6; slot += 1) {
            assert.equal(types.parameterAccess(signature, slot), mask & (1 << slot) ? mutablePassing : readPassing);
        }
    }
    assert.equal(identities.size, 64);
    assert.equal(domains.size, 1);
});
