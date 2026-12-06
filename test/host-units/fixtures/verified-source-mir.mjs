import assert from "node:assert/strict";
import { createAccount } from "../../../packages/host/dist/dataflow/index.js";
import { parseMir, printMir, verifyMir } from "../../../packages/host/dist/ir-mir/index.js";
import { instanceKey } from "../../../packages/host/dist/ir-types/index.js";
import { analyzeTypedSource } from "../../../packages/host/dist/pipeline/analysis-barrier.js";
import { captureSourceBarrier } from "../../../packages/host/dist/pipeline/source-barrier.js";
import { typeSourceBarrier } from "../../../packages/host/dist/pipeline/typed-barrier.js";

export function checkedMir(input, name, provided) {
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const account = createAccount(input.limits.dataflow);
  const result = typeSourceBarrier(input, captured.value, account);
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const ready = result.value;
  const body = [...ready.bodies.values()].find(row => row.bindings.kind === "instantiated" && row.owner.endsWith(`;${name}]`));
  assert.ok(body);
  const analysis = analyzeTypedSource(input, ready, account);
  assert.equal(analysis.kind, "ok", analysis.diagnostics[0]?.message);
  const mir = analysis.value.mir.get(instanceKey(body));
  const text = printMir(mir);
  const decoded = parseMir(text);
  assert.equal(decoded.kind, "parsed");
  const verify = (candidate, maximumWork = input.limits.mirVerification.maximumWork) => verifyMir(candidate, {
    source: body, bodyOf: instance => ready.bodies.get(instanceKey(instance)) ?? null,
    bodyOwner: id => captured.value.checked.bodies.get(id)?.owner ?? null, declarationOf: ready.declarationOf,
    types: ready.verifierOf(input.snapshot.entryPoint).types, selectedNativeFacts: input.snapshot.nativeFacts,
    limits: { ...input.limits.mirVerification, maximumWork }, requiredEntries: [provided],
  });
  assert.deepEqual(verify(decoded.value).violations, []);
  return { decoded, verify, body };
}
