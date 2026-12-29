import { DeclarationId, type TypeId, TypeList, Types, kindInt32, kindString } from "../owners/client.mjs";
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
    const domains: [TypeId extends DeclarationId ? never : true, DeclarationId extends TypeId ? never : true] = [
        true,
        true,
    ];
    assert.ok(domains.every(Boolean));
});

test("reusing answers and local substitutions keeps their scopes separate and stores no more arguments", () => {
    const types = new Types();
    const owner = new DeclarationId(1);
    const values = new TypeList();
    values.append(types.primitive(kindInt32));
    const answers = types.answers(owner, values);
    const body = types.bodyEnvironment(owner, values);
    assert.notEqual(answers.scope, body.scope);
    for (let i = 0; i < 8; ++i) {
        assert.equal(types.answers(owner, values).scope, answers.scope);
        assert.equal(types.bodyEnvironment(owner, values).scope, body.scope);
    }
    values.append(types.primitive(kindString));
    const next = types.answers(owner, values);
    assert.notEqual(next.scope, answers.scope);
    assert.equal(next.actuals.start, body.actuals.start + body.actuals.count);
});
