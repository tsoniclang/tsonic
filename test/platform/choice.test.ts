import assert from "node:assert/strict";
import { test } from "node:test";
import { Choice } from "../../dist/platform/choice.js";
import { Authority, Credential } from "../../dist/platform/identity.js";
import { Uint32Vector } from "../../dist/platform/uint32-vector.js";

test("a choice retains only its active value including zero and owned storage", () => {
    const zero = Choice.left<number, string>(0);
    const issue = Choice.right<number, string>("absent");
    assert.equal(zero.isLeft(), true);
    assert.equal(zero.left(), 0);
    assert.equal(issue.isLeft(), false);
    assert.equal(issue.right(), "absent");
    assert.throws(() => issue.left(), /Expected left/);
    assert.throws(() => zero.right(), /Expected right/);
    const values = new Uint32Vector(2);
    values.append(5);
    const owned = Choice.left<Uint32Vector, string>(values);
    assert.equal(owned.left().at(0), 5);
});

test("only the issuing authority can read a credential in its actual domain", () => {
    const owner = new Authority();
    const peer = new Authority();
    const ref = owner.issue("node", 0);
    assert.equal(ref.same(owner.issue("node", 0)), true);
    assert.equal(ref.same(peer.issue("node", 0)), false);
    assert.equal(ref.same(owner.issue("node", 1)), false);
    assert.equal(owner.read("node", ref).left(), 0);
    assert.equal(peer.read("node", ref).right(), "owner");
    assert.equal(Credential.inspect(owner, "type", ref).right(), "domain");
    for (const fake of [null, undefined, 0, { ...ref }, { owner, domain: "node", position: 0 }]) {
        assert.equal(Credential.inspect(owner, "node", fake).right(), "domain");
    }
    assert.deepEqual(Object.keys(ref), []);
});
