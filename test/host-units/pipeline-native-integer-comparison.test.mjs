import assert from "node:assert/strict";
import { test } from "node:test";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";

import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { nativeInt32Input } from "./fixtures/native-int32-input.mjs";

test("numeric equality and ordering preserve both native integer domains and their operand positions", async () => {
  const fixture = await loadFrontFixture();
  const input = await nativeInt32Input(fixture, `
    export function left(n:Native):boolean { let wide=0; return wide<n; }
    export function right(n:Native):boolean { let wide=0; return n>wide; }
    export function equal(n:Native):boolean { let wide=0; return n===wide; }
    export function different(n:Native):boolean { let wide=0; return wide!==n; }
  `, true, ["left", "right", "equal", "different"]);
  const answer = analyzeHostProgram(input);
  assert.equal(answer.kind, "ok", JSON.stringify(answer.diagnostics));
  const { types } = answer.value.index;
  const chapter = answer.value.modules.find(row => row.module === input.snapshot.entryPoint);
  for (const [name, operator, left, right] of [["left", "<", "int64", "int32"], ["right", ">", "int32", "int64"],
    ["equal", "===", "int32", "int64"], ["different", "!==", "int64", "int32"]]) {
    const body = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(`;${name}]`));
    const decoded = structuredClone(body.mir);
    const binary = decoded.blocks.flatMap(block => block.statements).filter(statement =>
      statement.kind === "assign" && statement.value.kind === "binary");
    assert.equal(binary.length, 1);
    const { decision } = binary[0].value.operation;
    assert.deepEqual(decision.operation, { kind: "mixed-integer-comparison", operator, left, right });
    assert.deepEqual(decision.operands.map(type => types.terms[type].primitive), [left, right]);
    assert.equal(types.terms[decision.result].primitive, "bool");
  }
});

test("a literal switch subject keeps the shared exact Float64 carrier of its authored label", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { evaluate } = await import("../../packages/host/dist/evaluate/index.js");
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal",
    "export function run():boolean { switch(1) { case (1): return true; default: return false; } }", ["run"]);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const types = result.value.index.types;
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const { instance, tir, mir } = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
  const [choice] = tir.root.statements.nodes;
  const [first] = choice.caseBlock.clauses.nodes;
  const subject = types.terms[choice.expression.tsonic.convertedType];
  const label = types.terms[first.expression.tsonic.convertedType];
  assert.equal(subject.kind, "literal");
  assert.equal(label.kind, "literal");
  assert.equal(subject.base, label.base);
  assert.deepEqual(types.terms[label.base], { kind: "primitive", primitive: "float64" });
  const answer = evaluate({ types, typeOf: type => types.terms[type], signatureOf: id => types.signatures[id],
    selectedNativeFacts: input.snapshot.nativeFacts, limits: input.limits.evaluation },
  instance, mir, [], "compile-time", { query: "constValue", key: [instance, "compile-time"] });
  assert.equal(answer.kind, "done");
  assert.equal(answer.value.kind, "ok");
  assert.deepEqual(answer.value.value, { kind: "value", value: { kind: "boolean", type: tir.completion, value: true } });
});
