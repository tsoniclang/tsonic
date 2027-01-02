import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../../bootstrap/client.mjs";

let client;
before(async () => {
    client = await compileClient("test/program/control/projection.tsonic.ts");
});

test("one guarded end and its unconditional suffix share an order beside a local install", () => {
    assert.equal(client.checked(true, false, false), true);
});
test("removing a physical end retains the semantic suffix and renumbers the separate install", () => {
    assert.equal(client.checked(false, false, false), true);
});
test("removing the only physical end removes its flag and preserves the handler and pass-through decisions", () => {
    assert.equal(client.checked(false, false, true), true);
    assert.equal(client.checked(true, false, true), true);
});
test("a retained NoWork transfer samples unless and cannot pass an error through", () => {
    assert.equal(client.noWorkSnapshot(), true);
});
test("a local join follows the retained suffix after projection", () => {
    assert.equal(client.projectedJoin(true), true);
    assert.equal(client.projectedJoin(false), true);
});
test("a choice between distinct tails requires explicit steps", () => {
    assert.equal(client.checked(true, true, false), true);
    assert.equal(client.checked(false, true, false), true);
});
test("failed ends with an identical residual order have one onward failure", () => {
    assert.equal(client.failures(false), true);
});
test("a failed end skipping the normal suffix needs a general plan", () => {
    assert.equal(client.failures(true), true);
});
test("foreign and out-of-range retained bindings fail before indexing", () => {
    assert.throws(() => client.invalid(9, 0), /Retained binding/);
    assert.throws(() => client.invalid(8, 2), /Retained binding/);
});

test("equal ends keep independent failure residuals while different sites stay distinct", () => {
    assert.equal(client.residuals(false), true);
    assert.equal(client.residuals(true), true);
});

test("failure can enter an equal copy of the remaining ends only with the same later failure", () => {
    assert.equal(client.duplicateTail(false), true);
    assert.equal(client.duplicateTail(true), true);
});

test("cleanup lookup, successors and incoming faults skip an empty prefix and stop at a standalone install", () => {
    for (const key of [0, 1, 2]) {
        assert.equal(client.chain(8, key, false), true);
    }
});
test("cleanup resolution rejects a foreign body, missing entry or empty cycle", () => {
    assert.throws(() => client.chain(9, 0, false), /Cleanup entry/);
    assert.throws(() => client.chain(8, 3, false), /Cleanup entry/);
    assert.throws(() => client.chain(8, 0, true), /Cycle of empty/);
});

test("event selection compares all stamped wait, continuation and closing fields", () => {
    for (let variant = 1; variant <= 14; ++variant) {
        assert.equal(client.selectContext(variant, variant, false, false), 1, String(variant));
        assert.equal(client.selectContext(variant, 0, false, false), 0, String(variant));
    }
    assert.throws(() => client.selectContext(12, 15, false, false), /Missing event context/);
    assert.equal(client.selectContext(0, 12, true, false), 0);
    assert.equal(client.selectContext(12, 1, false, true), 2);
    assert.equal(client.selectContext(0, 1, false, true), 1);
    assert.equal(client.selectContext(0, 0, true, true), 1);
});
test("only a checked index can select equal waits and only within that event", () => {
    assert.throws(() => client.selectContext(0, 0, false, false), /Ambiguous event context/);
    assert.throws(() => client.selectContext(1, 2, false, false), /Missing event context/);
    assert.throws(() => client.selectContext(1, 2, false, true), /index out of range/);
    assert.throws(() => client.selectContext(1, 1, true, true), /index out of range/);
});

test("only a possible failure path counts, across all contexts of the checked site", () => {
    for (const single of [true, false]) {
        for (const first of [true, false]) {
            for (const second of [true, false]) {
                assert.equal(client.siteFailure(single, first, second), true);
            }
        }
    }
});

test("a proven bound differs from no check, testing, always checking and arithmetic faults", () => {
    assert.equal(client.sitePolicy(false), true);
    assert.throws(() => client.sitePolicy(true), /bound check cannot also be another fault/);
});
