import assert from "node:assert/strict";
import { test } from "node:test";
import { createAccount } from "../../packages/host/dist/dataflow/index.js";
import { evaluate } from "../../packages/host/dist/evaluate/index.js";
import { parseMir, printMir, verifyMir } from "../../packages/host/dist/ir-mir/index.js";
import { tirReadyReadAdmission } from "../../packages/host/dist/ir-program/index.js";
import { parseTir, printTir, verifyTir } from "../../packages/host/dist/ir-tir/index.js";
import { instanceKey, nativeOptionalIntegerLiteralFitOf } from "../../packages/host/dist/ir-types/index.js";
import { analyzeTypedSource } from "../../packages/host/dist/pipeline/analysis-barrier.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { typeSourceBarrier } from "../../packages/host/dist/pipeline/typed-barrier.js";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { nativeInt32Input } from "./fixtures/native-int32-input.mjs";

const sources = `
  function selected(value: Native | null = 40): Native | null { return value; }
  export function direct(): Native | null { return 1; }
  export function one(): Native | null { return selected(1); }
  export function nullValue(): Native | null { return selected(null); }
  export function undefinedValue(): Native | null { return selected(undefined); }
  export function omitted(): Native | null { return selected(); }
`;

function selectedOwner(fixture, chapter, name) {
  const body = chapter.bodies.find(row => row.kind === "selected" && fixture.ids.decodeDefId(row.tir.owner).value.segments.at(-1)?.name === name);
  assert.ok(body, name);
  return body;
}

function conversions(body) {
  return body.mir.blocks.flatMap(block => block.statements).filter(row => row.kind === "assign" && row.value.kind === "convert")
    .map(row => row.value.operation.decision.operation);
}

test("WT-4 integer literal injection preserves the actual supplied and omitted entry counts", async () => {
  const fixture = await loadFrontFixture();
  const input = await nativeInt32Input(fixture, sources, true,
    ["direct", "one", "nullValue", "undefinedValue", "omitted"]);
  const completed = analyzeHostProgram(input);
  assert.equal(completed.kind, "ok", completed.diagnostics[0]?.message);
  const { modules, index: { types, dependencyInventory } } = completed.value;
  const chapter = modules.find(row => row.module === input.snapshot.entryPoint);
  const selected = selectedOwner(fixture, chapter, "selected");
  assert.deepEqual(selected.facts.map(row => row.execution.provided).sort(), [0, 1]);
  const defaultBody = selected.tir.params[0].tsonic.initializer;
  assert.ok(defaultBody);
  const edges = dependencyInventory.dependencies;
  const defaultEdges = edges.filter(row => row.dependent.instance.body === selected.tir.body
    && row.target.kind === "body" && row.target.execution.instance.body === defaultBody);
  assert.deepEqual(defaultEdges.map(row => row.dependent.provided), [0]);
  for (const [name, form, provided] of [
    ["direct", "optional-integer-literal", null], ["one", "optional-integer-literal", 1],
    ["nullValue", "absence", 1], ["undefinedValue", "absence", 1], ["omitted", null, 0],
  ]) {
    const body = selectedOwner(fixture, chapter, name);
    assert.deepEqual(conversions(body).map(row => row.embedding.conversion), form === null ? [] : [form]);
    const calls = edges.filter(row => row.dependent.instance.body === body.tir.body && row.target.kind === "body"
      && row.target.execution.instance.body === selected.tir.body);
    assert.deepEqual(calls.map(row => row.target.execution.provided), provided === null ? [] : [provided]);
  }

  const direct = selectedOwner(fixture, chapter, "direct");
  const [conversion] = conversions(direct);
  const present = types.terms[conversion.to].value;
  assert.deepEqual(types.terms[present], { kind: "primitive", primitive: "int32" });
  const text = printMir(direct.mir);
  const decoded = parseMir(text);
  assert.equal(decoded.kind, "parsed");
  assert.equal(printMir(decoded.value), text);
  const native = input.snapshot.nativeFacts;
  const evaluateDirect = mir => evaluate({ types, typeOf: id => types.terms[id], signatureOf: id => types.signatures[id],
    selectedNativeFacts: native, limits: input.limits.evaluation }, direct.instance, mir, [],
    "compile-time", { query: "constValue", key: ["direct"] });
  const outcome = evaluateDirect(decoded.value);
  assert.equal(outcome.kind, "done");
  assert.equal(outcome.value.kind, "ok");
  assert.deepEqual(outcome.value.value, { kind: "value", value: { kind: "number",
    type: conversion.to, value: { numerator: 1n, denominator: 1n, negativeZero: false } } });
  const [literalConstant] = decoded.value.constants.filter(constant => constant.type === conversion.from);
  assert.equal(literalConstant.value.kind, "literal");
  assert.equal(literalConstant.value.value.kind, "number");
  const forged = { ...decoded.value, constants: decoded.value.constants.map(constant => constant !== literalConstant ? constant
    : { ...constant, value: { kind: "literal", value: { ...constant.value.value,
      value: { numerator: 2n, denominator: 1n, negativeZero: false } } } }) };
  assert.throws(() => evaluateDirect(forged), /actual exact payload/u);

  const reads = [];
  const guarded = { ...types, terms: new Proxy(types.terms, {
    get: (rows, field) => {
      if (typeof field === "string" && /^[0-9]+$/u.test(field)) reads.push(Number(field));
      return Reflect.get(rows, field);
    },
  }) };
  const demands = [];
  const complete = nativeOptionalIntegerLiteralFitOf(guarded, conversion.from, conversion.to, native, id => guarded.terms[id],
    (work, entries) => { demands.push([work, entries, reads.length]); return true; });
  assert.equal(complete.kind, "compatible");
  const allReads = reads.slice();
  for (const [cut, demand] of demands.entries()) {
    reads.length = 0;
    let count = 0;
    const stopped = nativeOptionalIntegerLiteralFitOf(guarded, conversion.from, conversion.to, native, id => guarded.terms[id], (work, entries) => {
      assert.deepEqual([work, entries, reads.length], demands[count]);
      return count++ !== cut;
    });
    assert.equal(stopped.kind, "resource-stop");
    assert.equal(count, cut + 1);
    assert.deepEqual(reads, allReads.slice(0, demand[2]));
  }
  const literal = types.terms[conversion.from];
  for (const value of [{ numerator: 2147483648n, denominator: 1n, negativeZero: false },
    { numerator: 3n, denominator: 2n, negativeZero: false }]) {
    const terms = types.terms.map((row, type) => type !== conversion.from ? row : { ...literal, value: { kind: "number", value } });
    assert.equal(nativeOptionalIntegerLiteralFitOf({ ...types, terms }, conversion.from, conversion.to, native, id => terms[id], () => true).kind, "incompatible");
  }
});

test("independent Typed and MIR integer-literal conversion proofs reject a crossed optional domain", async () => {
  const fixture = await loadFrontFixture();
  const input = await nativeInt32Input(fixture,
    "export function direct(): Native | null { return 1; }", true, ["direct"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, captured.value, account);
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const ready = typed.value;
  const body = [...ready.bodies.values()].find(row => row.bindings.kind === "instantiated" && row.owner.endsWith(";direct]"));
  assert.ok(body);
  const analysis = analyzeTypedSource(input, ready, account);
  assert.equal(analysis.kind, "ok", analysis.diagnostics[0]?.message);
  const mir = analysis.value.mir.get(instanceKey(body));
  const [conversion] = conversions({ mir });
  const original = ready.verifierOf(input.snapshot.entryPoint);
  const sourceText = printTir(body);
  const decoded = parseTir(sourceText);
  assert.equal(decoded.kind, "parsed");
  assert.equal(printTir(decoded.value), sourceText);
  const term = original.types.terms[conversion.to];
  const terms = original.types.terms.map((row, id) => id === term.value ? { kind: "primitive", primitive: "float64" } : row);
  const changed = { ...original.types, terms };
  const typedProof = types => verifyTir({ ...original, types },
    tirReadyReadAdmission(createAccount(input.limits.dataflow)))(body);
  assert.deepEqual(typedProof(original.types).violations, []);
  const refusedTyped = typedProof(changed);
  assert.equal(refusedTyped.kind, "complete");
  assert.equal(refusedTyped.violations.some(row => row.rule === "operation-type" && row.detail.some(detail =>
    detail.kind === "text" && detail.value.startsWith("Optional integer conversion requires"))), true);
  const image = parseMir(printMir(mir));
  assert.equal(image.kind, "parsed");
  const mirProof = types => verifyMir(image.value, {
    source: body, bodyOf: instance => ready.bodies.get(instanceKey(instance)) ?? null,
    bodyOwner: id => captured.value.checked.bodies.get(id)?.owner ?? null, declarationOf: ready.declarationOf,
    types, selectedNativeFacts: input.snapshot.nativeFacts, limits: input.limits.mirVerification, requiredEntries: [0],
  });
  assert.deepEqual(mirProof(original.types).violations, []);
  assert.equal(mirProof(changed).violations.some(row => row.rule === "operation-selected"), true);
  for (const token of ["2147483648", "1.5"]) {
    const nonFit = await nativeInt32Input(fixture,
      `export function direct(): Native | null { return ${token}; }`, true, ["direct"]);
    const result = analyzeHostProgram(nonFit);
    assert.equal(result.kind, "refused");
    assert.equal(result.diagnostics.some(diagnostic => diagnostic.source === "rules"
      && diagnostic.code.name === "TSONIC_INCOMPATIBLE_NATIVE_FLOW"
      && diagnostic.arguments.some(argument => argument.kind === "text" && argument.value === "lossy-numeric")),
    true, result.diagnostics[0]?.message);
  }
});
