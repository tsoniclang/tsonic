import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../bootstrap/client.mjs";

let client;
before(async () => {
    client = await compileClient("test/instances/closure.tsonic.ts", { roots: ["test/instances/structure.tsonic.ts"] });
});

test("two specializations of one template have independent sites and decisions", () => {
    assert.equal(client.repeated(), true);
});
test("an empty branch survives exactly on the chosen edge, after any evaluation", () => {
    for (const yes of [true, false]) {
        for (const effect of [true, false]) {
            assert.equal(client.fold(yes, effect), true);
        }
    }
});
test("compaction closes gaps in ordinals and splits a converted use before its consumer", () => {
    assert.equal(client.compact(false), true);
    assert.equal(client.compact(true), true);
});
test("loop retries clear choices and quiet handlers from the discarded round", () => {
    assert.equal(client.retry(), true);
});
test("foreign owners and invalid phase positions cannot be carried into an application", () => {
    assert.throws(() => client.invalid(0), /fresh rows/);
    assert.throws(() => client.invalid(1), /[Ff]oreign|[Ss]tale/);
    assert.throws(() => client.invalid(2), /phase/);
    assert.throws(() => client.invalid(3), /No such output/);
});

test("failed pattern acquisitions, traversal and delegated offer points, and generated fields survive compaction", () => {
    assert.equal(client.transfer(), true);
});
test("repeated compaction preserves the selected conditional result and the effects at its original use", () => {
    for (const yes of [true, false]) {
        for (const effect of [true, false]) {
            assert.equal(client.conditional(yes, effect), true);
        }
    }
});
