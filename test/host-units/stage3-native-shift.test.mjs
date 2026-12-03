import assert from "node:assert/strict";
import { test } from "node:test";
import { createAccount } from "../../packages/host/dist/dataflow/index.js";
import { evaluate } from "../../packages/host/dist/evaluate/index.js";
import { instanceKey, viewTypes } from "../../packages/host/dist/ir-types/index.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { typeSourceBarrier } from "../../packages/host/dist/pipeline/typed-barrier.js";
import { readyModuleRoot, readyModuleStatements } from "./fixtures/chapter-syntax.mjs";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";

const carrier = "int64";
const mask = { kind: "mask", mask: 31n };
const abort = { kind: "fail", failure: "abort" };
const source = "export function shift(left = 1, count = 1) { return left << count; }";

async function shiftInput(count, overflow, result = carrier) {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", source, ["shift"]);
  return { ...input, snapshot: { ...input.snapshot, nativeFacts: { ...input.snapshot.nativeFacts,
    invalidShiftCount: count === null ? [] : [{ carrier, law: count }],
    integerOverflow: overflow === null ? [] : [{ carrier, operation: "left-shift", result, law: overflow }],
  } } };
}

function readyShift(input) {
  const program = analyzeHostProgram(input);
  assert.equal(program.kind, "ok");
  const { index: { types }, modules } = program.value;
  const module = modules.find(row => row.module === input.snapshot.entryPoint);
  const [declaration] = readyModuleStatements(readyModuleRoot(module.tree));
  const body = module.bodies.find(row => row.kind === "selected" && row.instance.body === declaration.tsonic.signatures[0].body);
  const invoke = body.mir.blocks.find(block => block.terminator.kind === "invoke").terminator;
  const expression = body.tir.root.statements.nodes[0].expression;
  assert.equal(invoke.tir.node, expression.id);
  assert.deepEqual(invoke.unwind, { kind: "abort" });
  const type = body.tir.completion;
  assert.deepEqual(types.terms[type], { kind: "primitive", primitive: carrier });
  assert.deepEqual(invoke.operation.decision, { kind: "selected", operation: { kind: "native-operator", operator: "<<", carrier },
    operands: [type, type], result: type, execution: { kind: "invocation", writesStorage: false, failure: "abort" } });
  const integer = numerator => ({ kind: "number", type, value: { numerator, denominator: 1n, negativeZero: false } });
  const unit = { query: "constValue", key: [instanceKey(body.instance), "compile-time"] };
  const run = (left, count, nativeFacts = input.snapshot.nativeFacts, maximumArithmeticWork = input.limits.evaluation.maximumArithmeticWork) =>
    evaluate({ types, typeOf: id => types.terms[id], signatureOf: id => types.signatures[id], selectedNativeFacts: nativeFacts,
      limits: { ...input.limits.evaluation, maximumArithmeticWork } }, body.instance, body.mir,
    [integer(left), integer(count)], "compile-time", unit);
  function check(left, count, expected, nativeFacts) {
    const evaluated = run(left, count, nativeFacts);
    assert.equal(evaluated.kind, "done");
    assert.equal(evaluated.value.kind, "ok");
    const fault = typeof expected === "string";
    assert.deepEqual(evaluated.value.value, { kind: "value", value: fault ? { kind: "error", type } : integer(expected) });
    assert.deepEqual(evaluated.value.diagnostics.map(row => row.message), fault ? [expected] : []);
    if (fault) assert.deepEqual(evaluated.value.diagnostics[0].site, { kind: "source", origin: invoke.origin });
    return evaluated;
  }
  return { check, run, invoke };
}

test("authored native left shift uses count masking and overflow independently", async () => {
  const masked = await shiftInput(mask, "abort");
  const { check } = readyShift(masked);
  const countFault = "A process-ending invalid integer shift count occurred during constant evaluation.";
  const overflowFault = "A process-ending integer overflow occurred during constant evaluation.";
  check(9_007_199_254_740_993n, 65n, 18_014_398_509_481_986n);
  check(1n, -1n, 1n << 31n);
  check(1n, 32n, 1n << 32n);
  check(1n, 63n, overflowFault);
  const failing = readyShift(await shiftInput(abort, "wrap"));
  failing.check(1n, 63n, -(1n << 63n));
  failing.check(1n, 64n, countFault);
  failing.check(1n, -1n, countFault);
  const both = readyShift(await shiftInput(abort, "abort"));
  both.check(1n, 63n, overflowFault);
  both.check(1n, 64n, countFault);
});

test("the reached count mask of a published shift is read once and only after its paid boundary", async () => {
  const input = await shiftInput(mask, "abort");
  const { check, run, invoke } = readyShift(input);
  const left = 9_007_199_254_740_993n;
  const expected = check(left, 65n, 18_014_398_509_481_986n);
  let reads = 0;
  const facts = { ...input.snapshot.nativeFacts, invalidShiftCount: [{ carrier, law: { kind: "mask", get mask() {
    reads += 1;
    return mask.mask;
  } } }] };
  check(1n, 32n, 1n << 32n, facts);
  assert.equal(reads, 0, "a valid count never reads the mask");
  let firstRead = null;
  let exact = null;
  let largestReadCount = 0;
  for (let maximum = 0; maximum < 4096; maximum += 1) {
    reads = 0;
    const limited = run(left, 65n, facts, maximum);
    assert.equal(limited.kind, "done");
    if (reads !== 0) firstRead ??= maximum;
    largestReadCount = Math.max(largestReadCount, reads);
    if (limited.value.kind === "ok") {
      assert.deepEqual(limited, expected);
      exact = maximum;
      break;
    }
    assert.equal(limited.value.kind, "refused");
    assert.deepEqual(limited.value.diagnostics[0].arguments, [
      { kind: "text", value: "evaluation.maximumArithmeticWork" }, { kind: "number", value: maximum },
    ]);
  }
  assert.notEqual(firstRead, null, "the first paid mask read is reached");
  assert.notEqual(exact, null, "the selected operation completes within the swept bound");
  assert.ok(firstRead < exact);
  const poison = new Error("mask first admitted read");
  const guarded = { ...facts, invalidShiftCount: [{ carrier, law: { kind: "mask", get mask() { throw poison; } } }] };
  const below = run(left, 65n, guarded, firstRead - 1);
  assert.equal(below.value.kind, "refused");
  assert.deepEqual(below.value.diagnostics[0].site, { kind: "source", origin: invoke.origin });
  assert.throws(() => run(left, 65n, guarded, firstRead), error => error === poison);
  assert.equal(largestReadCount, 1, `the admitted mask is read once (first ${firstRead}, complete ${exact})`);
});

test("unavailable and conflicting shift laws fail at the original authored Rules boundary", async () => {
  for (const [count, overflow, result, message] of [
    [null, "wrap", carrier, "the actual selected native shift-count law for int64 and int64"],
    [mask, null, carrier, "the actual selected native left-shift overflow law for int64 and int64"],
    [{ kind: "fail", failure: "unwind" }, "abort", "int128", "distinct native shift-count and left-shift overflow continuations"],
  ]) {
    const input = await shiftInput(count, overflow, result);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const { types, modules } = captured.value;
    const module = modules.find(row => row.module.module === input.snapshot.entryPoint).module;
    const callable = module.bodies.find(body => body.params.length === 2);
    const expression = callable.root.statements.nodes[0].expression;
    const occurrence = count === null || overflow === null ? ` at node ${expression.id} of ${callable.body}` : "";
    const expected = `not decided yet: ${message}${occurrence}`;
    const hasWideResult = () => viewTypes(types).terms.some(term => term.kind === "primitive" && term.primitive === "int128");
    assert.equal(hasWideResult(), false);
    assert.throws(() => typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow)), error =>
      error.cause?.owner === "rules" && error.cause.query === null && error.cause.origin === null && error.message === expected);
    assert.equal(hasWideResult(), false, "an unavailable continuation does not admit its result carrier");
  }
});
