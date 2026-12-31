import assert from "node:assert/strict";
import { build } from "../../../cases/current.mjs";
import { projectOf } from "../../../cases/read.mjs";
import { checkAccess } from "./access.mjs";

export function rejectChangedStart(api) {
    const source = `
        async function post(): Task<int32> { return 6; }
        export function run(xs: owned<int32[]>, i: int32): int32[] {
            const n = i;
            post();
            return move(xs);
        }
    `;
    const project = projectOf({ library: true, source, ambient: { app: ["lang:all"] } });
    const result = api.checkSource(build(api, project));
    assert.deepEqual(result.diagnostics, []);
    assert.ok(result.assembly);
    const selection = api.readingSelection(result.assembly, 0);
    const rows = api.readings(result.assembly, selection);
    const launched = rows.filter(row => row.proof.starts.length > 0);
    assert.equal(launched.length, 1);
    const { number, device, proof } = launched[0];
    const body = api.readingBody(selection, number, device);
    const check = () => checkAccess(api, body, proof);
    check();
    const statements = proof.statements.map(id => api.textStatement(body, id).kind);
    const copy = statements.find(kind => api.variantStatement(kind) === "Declare").value.initial;
    const moved = statements.find(kind => api.variantStatement(kind) === "ReturnValue").value.value;
    assert.equal(api.variantAccess(copy.access), "CopyValue");
    assert.equal(api.variantAccess(moved.access), "MoveValue");
    const saved = copy.access;
    copy.access = moved.access;
    assert.throws(check, /read access/);
    copy.access = saved;
    check();
    assert.equal(proof.starts.length, 1);
    const [start] = proof.starts;
    assert.equal(start.background, true);
    const row = api.textExpression(body, proof.expressions[start.expression]);
    row.kind.value.background = false;
    assert.throws(check, /background transfer/);
    row.kind = api.textExpression(body, proof.expressions[start.task]).kind;
    assert.throws(check, /changed start/);
}
