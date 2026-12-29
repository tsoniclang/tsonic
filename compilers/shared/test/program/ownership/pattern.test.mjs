import assert from "node:assert/strict";
import { before, test } from "node:test";
import { bodyClient, compileEntries, readBody } from "../bodies.mjs";

let api;
before(async () => {
    api = await bodyClient(["test/program/ownership/pattern.tsonic.ts"]);
});

function pattern(names, result) {
    const source = `
function make(): int32[] { return [1, 2, 3, 4]; }
export function run(): int32 { const [${names}] = make(); return ${result}; }`;
    const sample = compileEntries(api, source)("run");
    const body = readBody(api, sample);
    const actions = body.named("destructure");
    assert.equal(actions.length, 1);
    const [{ position, value }] = actions;
    assert.equal(body.expression(value.source).name, "call");
    const checks = body.named("bound");
    assert.equal(checks.length, value.parts.filter(part => part.binding && !part.rest).length);
    let previous = value.source.handoff.phase;
    const parts = value.parts.map((part, index) => {
        assert.ok(part.acquire.phase > previous);
        previous = part.acquire.phase;
        const check = checks.find(row => row.value.delivery?.staged.position === part.binding?.position);
        return [part.field, api.acquired(sample, position, index, check?.position ?? null), part.rest];
    });
    assert.ok(previous < value.complete.phase);
    assert.throws(() => api.acquired(sample, position, parts.length, null), /Missing pattern part/);
    const other = body.named("return")[0].position;
    assert.throws(() => api.acquired(sample, other, 0, null), /Expected destructuring/);
    return parts;
}

test("a hole preserves its acquisition between two named elements", () => {
    assert.deepEqual(pattern("a, , c", "a + c"), [
        [0, "a", false],
        [1, null, false],
        [2, "c", false],
    ]);
});

test("a tail follows the last named item and owns no earlier gap", () => {
    assert.deepEqual(pattern("a, , c, ...rest", "a + c + rest[0]"), [
        [0, "a", false],
        [1, null, false],
        [2, "c", false],
        [null, "rest", true],
    ]);
});

test("leading and trailing holes have no destination and a bare tail starts at zero", () => {
    assert.deepEqual(pattern(", b, , ", "b"), [
        [0, null, false],
        [1, "b", false],
        [2, null, false],
    ]);
    assert.deepEqual(pattern("...rest", "rest[1]"), [[null, "rest", true]]);
});
