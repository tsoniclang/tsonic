import assert from "node:assert/strict";
import test from "node:test";
import { createAccount } from "../../packages/host/dist/dataflow/index.js";
import { instanceKey } from "../../packages/host/dist/ir-types/index.js";
import { analyzeTypedSource } from "../../packages/host/dist/pipeline/analysis-barrier.js";
import { sourceOccurrences } from "../../packages/host/dist/analyses/body/source.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { typeSourceBarrier } from "../../packages/host/dist/pipeline/typed-barrier.js";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { nativeInt32Input } from "./fixtures/native-int32-input.mjs";

const sourceArray = name => `export function ${name}(values: Native[], value: Native): Native {
  try { return [...values, value].length; } catch (error) { throw error; }
}`;

test("allocation producers retain their own lowered native array start", async () => {
  const base = await nativeInt32Input(await loadFrontFixture(), sourceArray("run") + sourceArray("other"), true, ["run", "other"]);
  const nativeFacts = { ...base.snapshot.nativeFacts,
    arrayConstruction: { kind: "exact-length", extentFailure: "abort", rangeCopy: "contiguous" },
    arrayExtents: base.snapshot.nativeFacts.arrayExtents.map(row => row.carrier === "array" ? { ...row, result: "int32" } : row) };
  const input = { ...base, snapshot: { ...base.snapshot, nativeFacts } };
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok", JSON.stringify(checked.diagnostics));
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, checked.value, account);
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const analyzed = analyzeTypedSource(input, typed.value, account);
  assert.equal(analyzed.kind, "ok", JSON.stringify(analyzed.diagnostics));
  const { mir: graphs } = analyzed.value;
  const samples = [];
  for (const tir of typed.value.bodies.values()) {
    const mir = graphs.get(instanceKey(tir));
    const start = mir?.blocks.find(row => row.terminator.kind === "array-start");
    if (start === undefined) continue;
    assert.equal(tir.root.kind, "Block");
    assert.equal(start.terminator.tir.body, tir.body);
    const nodes = sourceOccurrences(tir, createAccount(input.limits.dataflow));
    assert.equal(nodes.kind, "complete");
    assert.equal(nodes.value.get(start.terminator.tir.node).kind, "ArrayLiteralExpression");
    assert.equal(mir.blocks[start.terminator.next].statements.some(row => row.kind === "array-finish" && row.start === start.id), true);
    samples.push(tir.body);
  }
  assert.equal(samples.length, 2);
  const [first, second] = samples;
  assert.notEqual(first, second);
});
