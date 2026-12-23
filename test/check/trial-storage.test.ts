import { DeclarationId, type TypeId, Types, kindInt32 } from "../owners/client.mjs";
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
