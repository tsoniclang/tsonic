import assert from "node:assert/strict";
import { createAccount } from "../../../packages/host/dist/dataflow/index.js";
import { instanceKey } from "../../../packages/host/dist/ir-types/index.js";
import { analyzeTypedSource } from "../../../packages/host/dist/pipeline/analysis-barrier.js";
import { captureSourceBarrier } from "../../../packages/host/dist/pipeline/source-barrier.js";
import { typeSourceBarrier } from "../../../packages/host/dist/pipeline/typed-barrier.js";

export function sourceMir(input, name, provided) {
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
  assert.equal(mir.entries.some(entry => entry.provided === provided), true);
  return { mir, body };
}
