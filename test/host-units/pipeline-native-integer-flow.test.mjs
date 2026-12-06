import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluate } from "../../packages/host/dist/evaluate/index.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { typeSourceBarrier } from "../../packages/host/dist/pipeline/typed-barrier.js";
import { analyzeTypedSource } from "../../packages/host/dist/pipeline/analysis-barrier.js";
import { createAccount } from "../../packages/host/dist/dataflow/index.js";
import { parseMir, printMir, verifyMir } from "../../packages/host/dist/ir-mir/index.js";
import { parseModuleBodies, printModuleBodies } from "../../packages/host/dist/ir-program/index.js";
import { verifyTir } from "../../packages/host/dist/ir-tir/index.js";
import { instanceKey, verifyNativeFacts, viewTypes } from "../../packages/host/dist/ir-types/index.js";
import { tirFixtureBodyVerifier } from "./fixtures/typed-occurrence-witnesses.mjs";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { nativeInt32Input, nativeIntegerPairInput } from "./fixtures/native-int32-input.mjs";
import { checkedIntegerLaw } from "./fixtures/native-facts.mjs";

const outcome = failure => checkedIntegerLaw("int64", "int32", failure);
const number = (type, numerator) => ({ kind: "number", type, value: { numerator, denominator: 1n, negativeZero: false } });

test("two narrowing spread slots are checked in source order before the invocation", async () => {
  const fixture = await loadFrontFixture();
  const original = await nativeIntegerPairInput(fixture, `import type { int64 as Wide } from "native-fixture";
    function eat(left:Native,right:Native):Native{return right;}
    export function entry(pair:[Wide,Wide]):Native{return eat(...pair);}`, ["entry"]);
  const nativeFacts = { ...original.snapshot.nativeFacts, conversions: [outcome("unwind")] };
  const input = { ...original, snapshot: { ...original.snapshot, nativeFacts } };
  const answer = analyzeHostProgram(input);
  assert.equal(answer.kind, "ok", JSON.stringify(answer.diagnostics));
  const chapter = answer.value.modules.find(row => row.module === original.snapshot.entryPoint);
  const decoded = parseModuleBodies(answer.value.index, printModuleBodies(answer.value.index, chapter));
  assert.equal(decoded.kind, "parsed");
  const { mir, instance } = decoded.value.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";entry]"));
  const checks = mir.blocks.flatMap(block => block.terminator.kind === "invoke" ? [block.terminator] : []);
  assert.equal(checks.length, 2);
  assert.equal(mir.blocks[checks[0].next].terminator === checks[1], true);
  assert.deepEqual(checks.map(row => mir.places[row.operands[0].place].base.projection.index), [0, 1]);
  assert.deepEqual(checks.map(row => row.unwind.kind), ["escape", "escape"]);
  const call = mir.blocks[checks[1].next].terminator;
  assert.equal(call.kind, "call");
  assert.deepEqual(call.arguments.map(row => row.operand.place), checks.map(row => row.destination));
  const capture = captureSourceBarrier(input);
  assert.equal(capture.kind, "ok");
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, capture.value, account);
  assert.equal(typed.kind, "ok");
  const analyzed = analyzeTypedSource(input, typed.value, account);
  assert.equal(analyzed.kind, "ok");
  const key = instanceKey(instance);
  const context = { source: typed.value.bodies.get(key), requiredEntries: typed.value.required.entriesByInstance.get(key).provided,
    types: viewTypes(capture.value.types), selectedNativeFacts: nativeFacts, limits: input.limits.mirVerification,
    bodyOf: selection => typed.value.bodies.get(instanceKey(selection)) ?? null,
    declarationOf: typed.value.declarationOf, bodyOwner: id => capture.value.checked.bodies.get(id)?.owner ?? null };
  const issued = parseMir(printMir(analyzed.value.mir.get(key))).value;
  assert.deepEqual(verifyMir(issued, context), { kind: "complete", violations: [] });
  const [first, second] = issued.blocks.map(block => block.terminator).filter(row => row.kind === "invoke");
  second.operands[0] = first.operands[0];
  assert.equal(verifyMir(issued, context).violations.some(issue => issue.rule === "operation-selected"), true);
});

test("a checked integer flow initializes only its normal result and preserves signed values and the actual failure channel", async () => {
  const fixture = await loadFrontFixture();
  const original = await nativeInt32Input(fixture, "export function narrow(n=0):Native{try{return n;}catch{return 1;}}", true, ["narrow"]);
  for (const failure of ["unwind", "abort"]) {
    const native = { ...original.snapshot.nativeFacts, conversions: [outcome(failure)] };
    const input = { ...original, snapshot: { ...original.snapshot, nativeFacts: native } };
    const answer = analyzeHostProgram(input);
    assert.equal(answer.kind, "ok", JSON.stringify(answer.diagnostics));
    const { index, modules } = answer.value;
    const chapter = modules.find(row => row.module === input.snapshot.entryPoint);
    const selected = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";narrow]"));
    const wire = parseMir(printMir(selected.mir));
    assert.equal(wire.kind, "parsed");
    const invocation = wire.value.blocks.map(block => block.terminator).find(row => row.kind === "invoke");
    assert.equal(invocation.operation.decision.execution.kind, "pure");
    const numeric = invocation.operation.decision.operation;
    assert.deepEqual(numeric.embedding.check, { kind: "required", failure });
    assert.deepEqual([numeric.from, numeric.to].map(type => index.types.terms[type].primitive), ["int64", "int32"]);
    assert.equal(invocation.unwind.kind, failure === "abort" ? "abort" : "handler");
    const next = wire.value.blocks[invocation.next].terminator;
    assert.deepEqual(next.value, { kind: "place", place: invocation.destination });
    const deps = { types: index.types, typeOf: type => index.types.terms[type], signatureOf: sig => index.types.signatures[sig],
      selectedNativeFacts: native, limits: input.limits.evaluation };
    const run = (value, supplied = deps) => evaluate(supplied, selected.instance, wire.value, [number(numeric.from, value)], "compile-time",
      { query: "constValue", key: [instanceKey(selected.instance), "compile-time"] });
    for (const value of [-(1n << 31n), 0n, (1n << 31n) - 1n, -(1n << 31n) - 1n, 1n << 31n, (1n << 53n) + 1n]) {
      const actual = run(value);
      assert.equal(actual.kind, "done");
      assert.equal(actual.value.kind, "ok");
      const fits = value >= -(1n << 31n) && value < 1n << 31n;
      if (fits || failure === "unwind") assert.deepEqual(actual.value.value, { kind: "value", value: number(numeric.to, fits ? value : 1n) });
      else assert.equal(actual.value.diagnostics[0]?.code.name, "TSONIC_CONSTANT_EVALUATION_FAILED");
    }
    assert.throws(() => run(0n, { ...deps, selectedNativeFacts: { ...native, conversions: [outcome(failure === "abort" ? "unwind" : "abort")] } }),
      /integer domains and range law/u);
    const stopped = run(0n, { ...deps, limits: { ...deps.limits, maximumArithmeticWork: 0 },
      typeOf: () => assert.fail("unpaid type"), selectedNativeFacts: { get conversions() { return assert.fail("unpaid law"); } } });
    assert.equal(stopped.value.kind, "refused");
  }
});

test("the counted generator checks the original wide induction value before yielding the converted result", async () => {
  const fixture = await loadFrontFixture();
  const lib = fixture.sdk.barebonesLibContent + " interface Step<T>{value:T;done:boolean;} interface Generator<Y,R,N>{next(value:N):Step<Y|R>;return(value:R):Step<Y|R>;} interface IterableIterator<T>{}";
  const original = await nativeInt32Input(fixture, "export function* take(n:Native):Generator<Native,Native,boolean>{for(let i=0;i<n;i++)yield i;return n;}",
    true, ["take"], {}, [{ name: "lib.es5.d.ts", text: lib }]);
  const nativeFacts = { ...original.snapshot.nativeFacts, integerOverflow: [{ carrier: "int64", operation: "increment", result: "int64", law: "wrap" }],
    conversions: [outcome("unwind")] };
  assert.deepEqual(verifyNativeFacts(nativeFacts), []);
  const input = { ...original, snapshot: { ...original.snapshot, nativeFacts } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok");
  const body = [...typed.value.bodies.values()].find(body => body.generator);
  const verify = await tirFixtureBodyVerifier(verifyTir);
  const authority = typed.value.verifierOf(input.snapshot.entryPoint);
  assert.deepEqual(verify(authority, body), []);
  const operand = body.root.statements.nodes[0].statement.expression.expression;
  const { embedding } = operand.tsonic.conversion.operation.decision.operation;
  assert.equal(operand.tsonic.conversion.role, "yield");
  const saved = embedding.check;
  try {
    for (const crossed of [{ kind: "none" }, { kind: "required", failure: "abort" }]) {
      embedding.check = crossed;
      assert.equal(verify(authority, body).some(row => row.rule === "operation-type"), true);
    }
  } finally { embedding.check = saved; }
  const answer = analyzeHostProgram(input);
  assert.equal(answer.kind, "ok", JSON.stringify(answer.diagnostics));
  const chapter = answer.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const wire = parseModuleBodies(answer.value.index, printModuleBodies(answer.value.index, chapter));
  assert.equal(wire.kind, "parsed");
  const selected = wire.value.bodies.find(row => row.kind === "selected" && row.tir.generator);
  const check = selected.mir.blocks.map(row => row.terminator).find(term => term.kind === "invoke");
  const suspension = selected.mir.blocks[check.next].terminator;
  assert.equal(check.unwind.kind, "escape");
  assert.equal(suspension.kind, "yield");
  assert.deepEqual(suspension.operand, { kind: "place", place: check.destination });
  assert.notEqual(check.destination, check.operands[0].place);
});

test("the counted generator's natural end supplies native absence, not its consumer return", async () => {
  const fixture = await loadFrontFixture();
  const lib = fixture.sdk.barebonesLibContent + " interface Step<T>{value:T;done:boolean;} interface Generator<T,R=any,N=unknown>{next(value:N):Step<T|R>;return(value:R):Step<T|R>;} interface IterableIterator<T>{}";
  const original = await nativeInt32Input(fixture, "export function* take(n:Native):Generator<Native>{for(let i=0;i<n;i++)yield i;}",
    true, ["take"], {}, [{ name: "lib.es5.d.ts", text: lib }]);
  const nativeFacts = { ...original.snapshot.nativeFacts, integerOverflow: [{ carrier: "int64", operation: "increment", result: "int64", law: "wrap" }],
    conversions: [outcome("unwind")] };
  const input = { ...original, snapshot: { ...original.snapshot, nativeFacts } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, captured.value, account);
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const source = [...typed.value.bodies.values()].find(body => body.generator && body.bindings.kind === "instantiated");
  assert.equal(source.reachesEnd, true);
  assert.equal(captured.value.checked.bodies.get(source.body).reachesEnd, true);
  const verify = await tirFixtureBodyVerifier(verifyTir);
  const authority = typed.value.verifierOf(input.snapshot.entryPoint);
  try {
    for (const crossed of [false, null]) {
      source.reachesEnd = crossed;
      assert.equal(verify(authority, source).some(issue => issue.rule === "type-closed"), true);
    }
  } finally { source.reachesEnd = true; }
  const { verifyBodyEnd } = await import("../../packages/host/dist/ir-tir/bound-type-image.js");
  const { checkTirAdmissionCuts } = await import("./fixtures/typed-occurrence-witnesses.mjs");
  const checked = captured.value.checked.bodies.get(source.body);
  checkTirAdmissionCuts(() => () => null, (admit, read) => verifyBodyEnd(authority, {
    ...checked, get reachesEnd() { read("checked end"); return checked.reachesEnd; },
  }, { ...source, get reachesEnd() { read("typed end"); return source.reachesEnd; } }, admit));
  const analyzed = analyzeTypedSource(input, typed.value, account);
  assert.equal(analyzed.kind, "ok", JSON.stringify(analyzed.diagnostics));
  const key = instanceKey({ body: source.body, bindings: source.bindings });
  const mir = parseMir(printMir(analyzed.value.mir.get(key))).value;
  const exits = mir.blocks.map(block => block.terminator).filter(term => term.kind === "return");
  const natural = exits.find(term => term.tir.node === source.root.id);
  const consumer = exits.find(term => term.tir.node !== source.root.id);
  assert.equal(natural.value.kind, "constant");
  assert.deepEqual(mir.constants[natural.value.constant].value, { kind: "literal", value: { kind: "absence" } });
  assert.equal(mir.constants[natural.value.constant].type, source.completion);
  assert.equal(consumer.value.kind, "place");
  const context = { source, requiredEntries: typed.value.required.entriesByInstance.get(key).provided,
    types: viewTypes(captured.value.types), selectedNativeFacts: nativeFacts, limits: input.limits.mirVerification,
    bodyOf: selected => typed.value.bodies.get(instanceKey(selected)) ?? null, declarationOf: typed.value.declarationOf,
    bodyOwner: id => captured.value.checked.bodies.get(id)?.owner ?? null };
  assert.deepEqual(verifyMir(mir, context), { kind: "complete", violations: [] });
  natural.value = consumer.value;
  assert.equal(verifyMir(mir, context).violations.some(issue => issue.rule === "operation-selected"), true);
  const program = analyzeHostProgram(input);
  assert.equal(program.kind, "ok", JSON.stringify(program.diagnostics));
  const chapter = program.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const summary = program.value.index.summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === source.body);
  const result = summary.arena.origins[summary.result];
  assert.equal(result.includesAbsence, true);
  assert.deepEqual(result.producers.map(id => summary.arena.producers[summary.arena.boundProducers[id].producer].channel), ["return"]);
  const decoded = parseModuleBodies(program.value.index, printModuleBodies(program.value.index, chapter));
  assert.equal(decoded.kind, "parsed");
  assert.equal(decoded.value.bodies.find(row => row.kind === "selected" && row.tir.generator).tir.reachesEnd, true);
});
