import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeDefId } from "../../packages/host/dist/ids/index.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { pipelineWiring } from "../../packages/host/dist/pipeline/wiring.js";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { layoutInput } from "./fixtures/front/layout-input.mjs";

function declarationName(definition) {
  const decoded = decodeDefId(definition);
  assert.equal(decoded.kind, "decoded");
  return decoded.value.segments.at(-1)?.name;
}

test("ordinary typeof borrows the qualified type without demanding a constant execution", async () => {
  const input = analysisInput(await loadFrontFixture(), "sdk-minimal", `
    export function borrow(value: typeof SIZE): typeof SIZE { return value; }
    const SIZE = 4;
    const flag: boolean = true;
    export function runtime(): boolean { return flag; }
  `, ["borrow", "runtime"]);
  const evaluate = pipelineWiring.evaluate.evaluate;
  pipelineWiring.evaluate.evaluate = () => assert.fail("ordinary typeof and ordinary runtime storage cannot demand evaluation");
  let result;
  try {
    result = analyzeHostProgram(input);
  } finally {
    pipelineWiring.evaluate.evaluate = evaluate;
  }
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const { index, modules } = result.value;
  const borrowed = index.signatures.find(row => row.kind === "api-body" && row.bindings.kind === "parametric"
    && declarationName(row.definition) === "borrow");
  assert.ok(borrowed);
  const signature = index.types.signatures[borrowed.signature];
  assert.equal(signature.parameters[0].type, signature.result);
  const type = index.types.terms[signature.result];
  assert.equal(type.kind, "literal");
  assert.deepEqual(type.value, { kind: "number", value: { numerator: 4n, denominator: 1n, negativeZero: false } });
  const chapter = modules.find(row => row.module === input.snapshot.entryPoint);
  const runtime = chapter?.bodies.find(row => row.kind === "selected" && declarationName(row.tir.owner) === "runtime");
  assert.ok(runtime);
  assert.equal(runtime.mir.places.some(place => place.base.kind === "static" && declarationName(place.base.definition) === "flag"), true);
  assert.deepEqual(index.constants, []);
});

test("an earlier geometry resource refusal leaves the exact later extent request unread", async () => {
  const { create, baseline } = layoutInput(await loadFrontFixture());
  const source = `const SIZE = 4;
    const element = make<boolean>({ datalayout: Abi, bytesize: 4, bytealignment: 4, stride: 4, fields: [] });
    export const measured = measure(makeArray<boolean, typeof SIZE>({ datalayout: Abi,
      elementlayout: element, length: 4, bytesize: 16, bytealignment: 4, stride: 16 }));`;
  const layoutOf = pipelineWiring.metadata.layoutOf;
  const evaluate = pipelineWiring.evaluate.evaluate;
  for (const maximumSteps of [2, 3]) {
    let diagnostic;
    let reads = 0;
    let requests = 0;
    pipelineWiring.metadata.layoutOf = (...args) => {
      const step = layoutOf(...args);
      if (step.kind !== "paused" || args[1].kind !== "array") return step;
      for (const request of step.requests) {
        if (request.kind !== "constant" || request.reference.context !== "fixed-array-extent") continue;
        const reference = request.reference;
        requests += 1;
        Object.defineProperty(request, "reference", { get() {
          reads += 1;
          assert.equal(maximumSteps, 3, "the later genuine request must remain unopened after refusal");
          return reference;
        } });
      }
      return step;
    };
    pipelineWiring.evaluate.evaluate = (...args) => {
      assert.equal(diagnostic === undefined, true, "no later evaluator demand after the original stop");
      const step = evaluate(...args);
      if (step.kind === "done" && step.value.kind === "refused") diagnostic = step.value.diagnostics[0];
      return step;
    };
    let result;
    try {
      const limits = { ...baseline.limits, evaluation: { ...baseline.limits.evaluation, maximumSteps } };
      result = analyzeHostProgram(create(source, { ...baseline, limits }));
    } finally {
      pipelineWiring.evaluate.evaluate = evaluate;
      pipelineWiring.metadata.layoutOf = layoutOf;
    }
    assert.equal(requests, 1);
    if (maximumSteps === 3) {
      assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
      assert.equal(reads, 1);
      const extent = result.value.index.constants.find(row => row.reference.context === "fixed-array-extent");
      assert.equal(extent?.value.kind, "floating");
      assert.equal(extent.value.bits, 0x4010000000000000n);
    } else {
      assert.equal(result.kind, "refused");
      assert.equal("value" in result, false);
      assert.equal(reads, 0);
      assert.equal(result.diagnostics.length, 1);
      assert.equal(result.diagnostics[0] === diagnostic, true);
      assert.equal(diagnostic.source, "evaluate");
      assert.deepEqual(diagnostic.arguments, [{ kind: "text", value: "evaluation.maximumSteps" }, { kind: "number", value: 2 }]);
    }
  }
});
