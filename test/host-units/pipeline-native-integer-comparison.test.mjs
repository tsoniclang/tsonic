import assert from "node:assert/strict";
import { test } from "node:test";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { typeSourceBarrier } from "../../packages/host/dist/pipeline/typed-barrier.js";
import { createAccount } from "../../packages/host/dist/dataflow/index.js";
import { verifyTir } from "../../packages/host/dist/ir-tir/index.js";
import { tirFixtureBodyVerifier } from "./fixtures/typed-occurrence-witnesses.mjs";
import { printMir, parseMir } from "../../packages/host/dist/ir-mir/index.js";
import { parseModuleBodies, parseProgramIndex, printModuleBodies, printProgramIndex } from "../../packages/host/dist/ir-program/index.js";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { nativeInt32Input } from "./fixtures/native-int32-input.mjs";

test("ordered comparisons preserve both native integer domains and their operand positions", async () => {
  const fixture = await loadFrontFixture();
  const input = await nativeInt32Input(fixture, `
    export function left(n:Native):boolean { let wide=0; return wide<n; }
    export function right(n:Native):boolean { let wide=0; return n>wide; }
  `, true, ["left", "right"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok");
  const verify = await tirFixtureBodyVerifier(verifyTir);
  const authority = typed.value.verifierOf(input.snapshot.entryPoint);
  const original = [...typed.value.bodies.values()].find(body => body.owner?.endsWith(";left]"));
  const site = original.root.statements.nodes.at(-1).expression;
  const decision = site.tsonic.operation.decision.decision;
  const selected = decision.operation;
  assert.deepEqual(verify(authority, original), []);
  try {
    for (const other of [{ ...selected, operator: ">" }, { ...selected, left: selected.right, right: selected.left },
      { kind: "native-operator", operator: "<", carrier: selected.left }]) {
      decision.operation = other;
      assert.equal(verify(authority, original).some(row => row.rule === "operation-type"), true, other.kind);
    }
  } finally { decision.operation = selected; }
  const answer = analyzeHostProgram(input);
  assert.equal(answer.kind, "ok", JSON.stringify(answer.diagnostics));
  const { types } = answer.value.index;
  const chapter = answer.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const index = parseProgramIndex(printProgramIndex(answer.value.index));
  assert.equal(index.kind, "parsed");
  const text = printModuleBodies(answer.value.index, chapter);
  const reconstructed = parseModuleBodies(index.value, text);
  assert.equal(reconstructed.kind, "parsed", reconstructed.message);
  assert.equal(printModuleBodies(index.value, reconstructed.value) === text, true);
  for (const [name, operator, left, right] of [["left", "<", "int64", "int32"], ["right", ">", "int32", "int64"]]) {
    const body = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(`;${name}]`));
    const decoded = parseMir(printMir(body.mir));
    assert.equal(decoded.kind, "parsed");
    const binary = decoded.value.blocks.flatMap(block => block.statements).filter(statement =>
      statement.kind === "assign" && statement.value.kind === "binary");
    assert.equal(binary.length, 1);
    const { decision } = binary[0].value.operation;
    assert.deepEqual(decision.operation, { kind: "mixed-integer-comparison", operator, left, right });
    assert.deepEqual(decision.operands.map(type => types.terms[type].primitive), [left, right]);
    assert.equal(types.terms[decision.result].primitive, "bool");
  }
});
