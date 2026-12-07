import assert from "node:assert/strict";
import { analysisInput } from "./analysis-input.mjs";
import { loadFrontFixture } from "./checked-module.mjs";

export async function selectedMirOwner(source, entries) {
  const { captureSourceBarrier } = await import("../../../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../../../packages/host/dist/dataflow/index.js");
  const { instanceKey, internType, viewTypes } = await import("../../../../packages/host/dist/ir-types/index.js");
  const { lowerToMir } = await import("../../../../packages/host/dist/lower-mir/index.js");
  const { lowerMirDeps } = await import("../../../../packages/host/dist/pipeline/lower-mir-step.js");
  const { verifyMir } = await import("../../../../packages/host/dist/ir-mir/index.js");
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "es2024", source, entries);
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok");
  const typed = typeSourceBarrier(input, checked.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok");
  const selected = name => [...typed.value.bodies.values()].find(row => row.owner.endsWith(`;${name}]`) && row.bindings.kind === "instantiated");
  const interner = checked.value.types;
  const defs = { completionSelector: internType(interner, { kind: "primitive", primitive: "int32" }),
    exceptionStorage: internType(interner, { kind: "intrinsic", intrinsic: "unknown" }) };
  function verification(name) {
    const tir = selected(name);
    const key = instanceKey({ body: tir.body, bindings: tir.bindings });
    const { provided } = typed.value.required.entriesByInstance.get(key);
    return { source: tir, types: viewTypes(interner), limits: input.limits.mirVerification, requiredEntries: provided,
      selectedNativeFacts: input.snapshot.nativeFacts, declarationOf: typed.value.declarationOf,
      bodyOwner: identity => fixture.ids.decodeBodyId(identity).value.owner, bodyOf: instance => typed.value.bodies.get(instanceKey(instance)) ?? null };
  }
  return { selected, verification, lower(name) {
    const context = verification(name);
    const tir = context.source;
    const key = instanceKey({ body: tir.body, bindings: tir.bindings });
    const unit = { request: { query: "mirBody", key }, position: { kind: "result" } };
    const lowered = lowerToMir(lowerMirDeps({ defs, interner, lowering: input.limits.lowering }, unit), tir, [], context.requiredEntries);
    assert.equal(lowered.kind, "ok");
    assert.deepEqual(verifyMir(lowered.value, context), { kind: "complete", violations: [] });
    return { body: lowered.value, context };
  } };
}
