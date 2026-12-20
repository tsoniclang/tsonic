import assert from "node:assert/strict";
import { test } from "node:test";
import { Types, type PrimitiveKind } from "../../dist/types/formation.js";

test("type equality is structural and unaffected by interning order", () => {
    for (const first of ["Void", "Boolean"]) {
        const types = new Types();
        const initial: PrimitiveKind = first === "Void" ? "Void" : "Boolean";
        const next: PrimitiveKind = initial === "Void" ? "Boolean" : "Void";
        const left = types.primitive(initial);
        const fn = types.callable(left);
        const right = types.primitive(next);
        const other = types.callable(right);
        assert.notEqual(left.index(), right.index());
        assert.notEqual(fn.index(), other.index());
        assert.equal(types.kind(types.resultType(fn)), initial);
        assert.equal(types.kind(types.resultType(other)), next);
        assert.equal(types.callable(types.primitive(next)).index(), other.index());
        assert.equal(types.callable(types.primitive(initial)).index(), fn.index());
        assert.throws(() => types.resultType(left), /Expected callable/);
        assert.throws(() => types.callable(fn), /Expected a built-in result/);
        assert.equal(types.count(), 4);
    }
});
