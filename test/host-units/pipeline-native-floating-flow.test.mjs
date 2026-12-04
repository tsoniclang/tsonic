import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluate } from "../../packages/host/dist/evaluate/index.js";
import { parseModuleBodies, parseProgramIndex, printModuleBodies, printProgramIndex } from "../../packages/host/dist/ir-program/index.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { nativeInt32Input } from "./fixtures/native-int32-input.mjs";

test("actual native int32 flow retains its source value and widens to selected binary64", async () => {
  const fixture = await loadFrontFixture();
  const input = await nativeInt32Input(fixture, `
    function floatValue(value: number): number { return value; }
    export function returned(value: Native): number { return value; }
    export function passed(value: Native): number { return floatValue(value); }
  `, true, ["returned", "passed"]);
  const nativeFacts = { ...input.snapshot.nativeFacts, floatingArithmetic: [], conversions: [] };
  const result = analyzeHostProgram({ ...input, snapshot: { ...input.snapshot, nativeFacts } });
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const { index, modules } = result.value;
  const { types } = index;
  const chapter = modules.find(row => row.module === input.snapshot.entryPoint);
  const widened = chapter.bodies.filter(row => row.kind === "selected").flatMap(row =>
    row.mir.blocks.flatMap(block => block.statements).filter(statement =>
      statement.kind === "assign" && statement.value.kind === "convert" &&
      statement.value.operation.decision.operation.embedding?.conversion === "integer-to-float")
      .map(statement => ({ body: row, value: statement.value })));
  assert.equal(widened.length, 2);
  const returning = widened.find(({ body }) => !body.mir.blocks.some(block => block.terminator.kind === "call"));
  const passing = widened.find(({ body }) => body.mir.blocks.some(block => block.terminator.kind === "call"));
  assert.equal(returning !== undefined && passing !== undefined, true);
  for (const { value } of widened) {
    const { decision } = value.operation;
    const { from, to, embedding } = decision.operation;
    assert.deepEqual([decision.operands, decision.result, value.to, value.operand.kind], [[from], to, to, "place"]);
    assert.deepEqual(types.terms[from], { kind: "primitive", primitive: "int32" });
    assert.deepEqual(types.terms[to], { kind: "primitive", primitive: "float64" });
    assert.deepEqual([decision.execution, embedding.check], [{ kind: "pure" }, { kind: "none" }]);
  }
  const { decision } = returning.value.operation;
  const [source] = decision.operands;
  for (const [numerator, bits] of [[-2147483648n, 0xc1e0000000000000n], [0n, 0n], [2147483647n, 0x41dfffffffc00000n]]) {
    const evaluation = evaluate({ types, typeOf: id => types.terms[id], signatureOf: id => types.signatures[id],
      selectedNativeFacts: nativeFacts, limits: input.limits.evaluation }, returning.body.instance, returning.body.mir,
    [{ kind: "number", type: source, value: { numerator, denominator: 1n, negativeZero: false } }],
    "compile-time", { query: "constValue", key: [returning.body.instance, "compile-time"] });
    assert.equal(evaluation.kind, "done");
    assert.equal(evaluation.value.kind, "ok");
    assert.deepEqual(evaluation.value.value, { kind: "value", value: { kind: "floating", type: decision.result, bits } });
  }
  const indexText = printProgramIndex(index);
  const chapterText = printModuleBodies(index, chapter);
  const decodedIndex = parseProgramIndex(indexText);
  assert.equal(decodedIndex.kind, "parsed", decodedIndex.message);
  const decodedChapter = parseModuleBodies(decodedIndex.value, chapterText);
  assert.equal(decodedChapter.kind, "parsed", decodedChapter.message);
  assert.equal(printModuleBodies(decodedIndex.value, decodedChapter.value) === chapterText, true);

  const nonfit = await nativeInt32Input(fixture, "export function nonfit(): number { const value = 1; return value; }",
    true, ["nonfit"]);
  const rejected = analyzeHostProgram(nonfit);
  assert.equal(rejected.kind, "refused");
  assert.equal("value" in rejected, false);
  assert.deepEqual(rejected.diagnostics.map(row => [row.code.name, row.site.origin.length]),
    [["TSONIC_INCOMPATIBLE_NATIVE_FLOW", "value".length]]);
});
