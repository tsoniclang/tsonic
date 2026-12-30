import assert from "node:assert/strict";
import { before, test } from "node:test";
import { bodyClient, compileEntries, readBody } from "../bodies.mjs";

let api;
before(async () => {
    api = await bodyClient(["test/program/ownership/construction.tsonic.ts"]);
});

test("record fields keep source evaluation order when it differs from the layout", () => {
    const text = `
function next(n: int32): int32 { if (n === 0) throw new Error("zero"); return n; }
export function run(n: int32): int32 {
    const pair: { a: int32, b: int32 } = { b: next(n), a: next(n + 1) };
    return pair.a + pair.b;
}`;
    const sample = compileEntries(api, text)("run");
    const body = readBody(api, sample);
    const [record] = body.named("construct");
    const fields = api.fields(sample, record.position);
    assert.deepEqual([...fields], [1, 0]);
    const parts = record.value.parts.map(part => part.value);
    // Field evaluation is ordered. Ownership changes once all initializers have succeeded.
    for (const part of parts) {
        assert.deepEqual(part.install, record.value.complete);
        assert.deepEqual(part.value.handoff, record.value.complete);
    }
    assert.deepEqual(
        parts.map(part => {
            const expression = body.expression(part.value);
            assert.equal(expression.name, "call");
            assert.ok(api.hasFailure(body.event(expression.value.invoke)));
            return text.slice(expression.row.site.start, expression.row.site.end);
        }),
        ["next(n)", "next(n + 1)"],
    );
    assert.throws(() => api.fields(sample, body.named("call")[0].position), /Expected construction/);
});

test("a second write to the same receiver field remains a distinct store", () => {
    const source = `
class Pair {
    a: int32;
    b: int32;
    constructor(n: int32) { this.b = n; this.a = n + 1; this.b = this.a; }
}
export function run(n: int32): int32 { return new Pair(n).b; }`;
    const sample = compileEntries(api, source)("run");
    assert.deepEqual([...api.receiverStores(sample)], [1, 0, 1]);
});

test("a nested construction completes at its own point before the parent takes it", () => {
    const source = `
export function run(n: int32): int32 {
    const outer = { inner: { data: n }, other: n + 1 };
    return outer.inner.data + outer.other;
}`;
    const sample = compileEntries(api, source)("run");
    const body = readBody(api, sample);
    const records = body.named("construct");
    assert.equal(records.length, 2);
    const parent = records.find(row => row.value.parts.length === 2);
    const inner = body.expression(parent.value.parts[0].value.value);
    assert.equal(inner.name, "construct");
    assert.notDeepEqual(inner.value.complete.node, parent.value.complete.node);
    assert.deepEqual([...api.fields(sample, inner.position)], [0]);
    assert.deepEqual([...api.fields(sample, parent.position)], [0, 1]);
});
