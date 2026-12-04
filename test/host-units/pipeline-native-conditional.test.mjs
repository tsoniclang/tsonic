import assert from "node:assert/strict";
import { test } from "node:test";
import { createAccount } from "../../packages/host/dist/dataflow/index.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { typeSourceBarrier } from "../../packages/host/dist/pipeline/typed-barrier.js";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { nativeInt32Input } from "./fixtures/native-int32-input.mjs";

test("native conditional takes the actual selected call results, not the checker numeric carrier", async () => {
  const fixture = await loadFrontFixture();
  const source = `
    function finish(): Native { return 1; }
    export function loop(value: Native): Native { return value === 0 ? finish() : loop(value - 1); }
  `;
  const original = await nativeInt32Input(fixture, source, true, ["loop"]);
  const nativeFacts = { ...original.snapshot.nativeFacts, integerOverflow: [
    { carrier: "int32", operation: "subtract", result: "int32", law: "wrap" },
    ...original.snapshot.nativeFacts.integerOverflow,
  ] };
  const input = { ...original, snapshot: { ...original.snapshot, nativeFacts } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const module = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const loop = module.tree.statements.nodes[2];
  const originalConditional = loop.body.statements.nodes[0].expression;
  assert.equal(originalConditional.tsonic.views.read.kind, "available");
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const complete = analyzeHostProgram(input);
  assert.equal(complete.kind, "ok", complete.diagnostics[0]?.message);
  const { index, modules } = complete.value;
  const body = modules.find(row => row.module === input.snapshot.entryPoint).bodies.find(
    row => row.kind === "selected" && row.instance.body === loop.tsonic.body);
  const conditional = body.tir.root.statements.nodes[0].expression;
  assert.deepEqual(index.types.terms[conditional.tsonic.type], { kind: "primitive", primitive: "int32" });
  assert.equal(conditional.whenTrue.tsonic.convertedType, conditional.tsonic.type);
  assert.equal(conditional.whenFalse.tsonic.convertedType, conditional.tsonic.type);
  const branch = body.mir.blocks.find(row => row.terminator.kind === "switch");
  assert.equal(branch.terminator.tir.node, originalConditional.id);
  const condition = branch.statements.find(row => row.kind === "assign" && row.value.kind === "binary"
    && row.tir.node === originalConditional.condition.id);
  assert.deepEqual(branch.terminator.operand, { kind: "place", place: condition.place });
  assert.deepEqual(body.mir.blocks.filter(row => row.terminator.kind === "call").map(row => row.terminator.tir.node).sort((left, right) => left - right),
    [originalConditional.whenTrue.id, originalConditional.whenFalse.id]);
});
