import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseLeft, chooseRight, isLeft, leftValue, rightValue, takeLeft } from "../../dist/platform/choice.js";
import { createAuthority, issueCredential, inspectCredential } from "../../dist/platform/identity.js";
import { Uint32Vector } from "../../dist/platform/uint32-vector.js";

test("a choice retains only its active value including zero and owned storage", () => {
    const zero = chooseLeft<number, string>(0);
    const issue = chooseRight<number, string>("absent");
    assert.equal(isLeft(zero), true);
    assert.equal(leftValue(zero), 0);
    assert.equal(isLeft(issue), false);
    assert.equal(rightValue(issue), "absent");
    assert.throws(() => leftValue(issue), /Expected left/);
    assert.throws(() => rightValue(zero), /Expected right/);
    const values = new Uint32Vector(2);
    values.append(5);
    const owned = chooseLeft<Uint32Vector, string>(values);
    assert.equal(leftValue(owned).at(0), 5);
    assert.equal(takeLeft(owned), values);
    assert.throws(() => leftValue(owned));
});

test("only the issuing authority can read a credential in its actual domain", () => {
    const owner = createAuthority("node");
    const peer = createAuthority("node");
    const ref = issueCredential(owner, 0);
    assert.equal(ref.same(issueCredential(owner, 0)), true);
    assert.equal(ref.same(issueCredential(peer, 0)), false);
    assert.equal(ref.same(issueCredential(owner, 1)), false);
    assert.equal(leftValue(inspectCredential(owner, ref)), 0);
    assert.equal(rightValue(inspectCredential(peer, ref)), true);
    assert.equal(rightValue(inspectCredential(createAuthority("type"), ref)), false);
    for (const fake of [null, undefined, 0, { ...ref }, { owner, domain: "node", position: 0 }]) {
        const inspected = Reflect.apply(inspectCredential, undefined, [owner, fake]);
        assert.equal(rightValue(inspected), false);
    }
    assert.deepEqual(Object.keys(ref), []);
});
