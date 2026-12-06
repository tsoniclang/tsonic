import assert from "node:assert/strict";
import { test } from "node:test";
import { accountFailure, chargeWork, createAccount } from "../../packages/host/dist/dataflow/index.js";
import { InvocationAccount } from "../../packages/host/dist/dataflow/account.js";
import { boundsRechecksOf, parseFacts, printFacts, verifyFacts } from "../../packages/host/dist/ir-facts/index.js";
import { sourceOccurrences } from "../../packages/host/dist/analyses/body/source.js";
import { valueKind } from "../../packages/host/dist/analyses/body/values.js";
import { nativeCarrierHoldingOf } from "../../packages/host/dist/ir-types/index.js";
import { analyzeTypedSource } from "../../packages/host/dist/pipeline/analysis-barrier.js";
import { parseMir, printMir } from "../../packages/host/dist/ir-mir/index.js";
import { parseTir, printTir, verifyTir } from "../../packages/host/dist/ir-tir/index.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { tirReadyReadAdmission } from "../../packages/host/dist/ir-program/index.js";
import { typeSourceBarrier } from "../../packages/host/dist/pipeline/typed-barrier.js";
import { captureSingleModule, loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { nativeInt32Input } from "./fixtures/native-int32-input.mjs";
import { checkedMir } from "./fixtures/verified-source-mir.mjs";
import { checkReachedProofCuts } from "./fixtures/dataflow-cuts.mjs";
import { checks, readsField, readsPlace, storedRootOf, storesField, walk, writesOf } from "./fixtures/lower-mir/observe.mjs";

const orderBody = `
  export function order(a: Native[], i: () => Native, o: { inner: { x: Native } }, opt: { count: Native } | undefined): Native {
    a[i()] += f();
    o.inner.x = f();
    opt!.count += (opt = undefined, 1);
    try { return a[0]; } finally { a[0] = 0; }
  }
`;
const order = "function f(): Native { return 1; }\n" + orderBody;

function fixedInput(fixture, text, entries, library = fixture.sdk.barebonesLibContent) {
  const source = 'import type { int32, FixedArray } from "native-fixture";\n' + text;
  const base = analysisInput(fixture, "sdk-minimal", source, entries);
  const root = "/project/node_modules/native-fixture";
  const reference = { package: fixture.packageOf("/semantics"), version: "1", moduleSpecifier: "./plugin.js", exportId: "semantics" };
  const semantics = { moduleSpecifier: "native-fixture", packageName: "native-fixture", packageVersion: "1.0.0",
    capabilities: ["primitive", "type-marker"], exports: [fixture.sdk.sourcePrimitive("int32", "int32", "number", true, 32),
      { kind: "type-marker", exportName: "FixedArray", marker: "fixed-array" }] };
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source },
    libraries: [{ name: "lib.es5.d.ts", text: library }],
    externalEntries: base.snapshot.contributions.externalEntries, providerPackages: [{ root: "/semantics", name: "semantics" }],
    semanticModules: [reference], otherPackages: [{ root, name: "native-fixture", modules: { "index.d.ts": ["declaration",
      "export type int32=number; export interface FixedArray<T,N extends number|bigint> {readonly length:N; [index:number]:T;}", true] } }],
    extraFiles: { [root + "/package.json"]: '{"name":"native-fixture","version":"1.0.0","types":"index.d.ts"}' } });
  return { ...base, snapshot, extensions: fixture.front.createCheckerExtensions([{ reference, value: { kind: "semantics-module", value: semantics } }]) };
}

test("a placed generic fixed array preserves its native binding, full extent and runtime base", async () => {
  const fixture = await loadFrontFixture();
  const { chargeResultEntries, chargeWork } = await import("../../packages/host/dist/dataflow/index.js");
  const input = fixedInput(fixture, `
    function echo<T>(value: T): T { return value; }
    export function four(value: FixedArray<int32,4>): FixedArray<int32,4> { return echo<FixedArray<int32,4>>(value); }
    export function five(value: FixedArray<int32,5>): FixedArray<int32,5> { return echo<FixedArray<int32,5>>(value); }
    export function big(value: FixedArray<int32,4n>): FixedArray<int32,4n> { return echo<FixedArray<int32,4n>>(value); }
    export function wide(value: FixedArray<int32,9007199254740993n>): FixedArray<int32,9007199254740993n> {
      return echo<FixedArray<int32,9007199254740993n>>(value);
    }
    export function nested(value: FixedArray<FixedArray<int32,4>,5>): FixedArray<FixedArray<int32,4>,5> {
      return echo<FixedArray<FixedArray<int32,4>,5>>(value);
    }
  `, ["four", "five", "big", "wide", "nested"]);
  const source = captureSourceBarrier(input);
  assert.equal(source.kind, "ok", source.diagnostics[0]?.message);
  const typed = typeSourceBarrier(input, source.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const bodies = [...typed.value.bodies.values()].filter(body => body.owner.endsWith(";echo]"));
  const table = fixture.types.viewTypes(source.value.types);
  const original = table.signatures[bodies.find(body => body.bindings.kind === "parametric").signature];
  const scope = source.value.descriptions.get(original.declaration).generics;
  const checkedModule = source.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const rows = ["four", "five", "big", "wide", "nested"].map(name => {
    const caller = checkedModule.bodies.find(body => body.owner.endsWith(";" + name + "]"));
    const [candidate] = caller.candidateLists[0].candidates;
    const bindings = candidate.bindings.value;
    const actual = bindings.methodBindings[0].type;
    const selected = bodies.find(body => body.bindings.kind === "instantiated" && table.signatures[body.signature].result === actual);
    const checked = table.signatures[candidate.appliedSignature.value];
    const native = table.terms[actual];
    const erased = table.terms[checked.result];
    assert.equal(native.kind, "fixed-array");
    assert.equal(erased.kind, "fixed-array");
    assert.deepEqual(native.extent, { length: name === "wide" ? 9007199254740993n : name === "five" || name === "nested" ? 5n : 4n,
      runtimeBase: name === "big" || name === "wide" ? "bigint" : "number" });
    assert.deepEqual(native.extent, erased.extent);
    for (const [element, primitive] of [[native.element, "int32"], [erased.element, "float64"]]) {
      const term = table.terms[element];
      if (name === "nested") {
        assert.equal(term.kind, "fixed-array");
        assert.deepEqual(term.extent, { length: 4n, runtimeBase: "number" });
        assert.deepEqual(table.terms[term.element], { kind: "primitive", primitive });
      } else assert.deepEqual(term, { kind: "primitive", primitive });
    }
    return { bindings, checked, selected: table.signatures[selected.signature] };
  });
  const [four, five, big, wide, nested] = rows;
  for (const row of rows)
    assert.equal(fixture.types.verifyDirectNativeSignature(table, original, row.checked, row.selected, scope, row.bindings, () => null), true);
  for (const other of [five, big, wide, nested]) {
    assert.equal(fixture.types.verifyDirectNativeSignature(table, original, other.checked, four.selected, scope, four.bindings, () => null), false);
    assert.equal(fixture.types.verifyDirectNativeSignature(table, original, four.checked, four.selected, scope, other.bindings, () => null), false);
  }
  for (const row of [four, wide, nested]) checkReachedProofCuts(InvocationAccount.stateOf, account => {
    const result = fixture.types.verifyDirectNativeSignature(table, original, row.checked, row.selected, scope, row.bindings,
      (work, records) => chargeWork(account, work) ?? chargeResultEntries(account, records));
    return typeof result === "boolean" ? { kind: "complete", value: result } : result;
  }, true, "fixed-array signature");
  const published = analyzeHostProgram(input);
  assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
});

test("a nested inline array borrows only the selected product holdings and never drops a reference element", async () => {
  const fixture = await loadFrontFixture();
  const input = fixedInput(fixture, `
    export function mixed(value: FixedArray<[int32, FixedArray<int32, 4>], 5>): void {}
    export function textual(value: FixedArray<[int32, string], 5>): void {}
  `, ["mixed", "textual"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const types = fixture.types.viewTypes(captured.value.types);
  const clauses = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes;
  const holdings = [...input.snapshot.nativeFacts.carrierHolding.filter(row => row.carrier !== "tuple"), { carrier: "tuple", holding: "in-place" }]
    .sort((left, right) => left.carrier < right.carrier ? -1 : 1);
  for (const [name, expected] of [["mixed", "scalar-product"], ["textual", null]]) {
    const parameter = clauses.find(node => node.kind === "FunctionDeclaration" && node.name.text === name).parameters.nodes[0];
    const type = parameter.type.tsonic.type.value;
    const run = (rows, account) => {
      const roles = [];
      const kind = valueKind({ types, account, typeOf: id => types.terms[id], carrierHoldingOf: (meter, role) => {
        const stop = chargeWork(meter, 1 + rows.length);
        if (stop !== null) return stop;
        roles.push(role);
        return { kind: "complete", value: nativeCarrierHoldingOf(rows, role) };
      } }, type);
      return accountFailure(account) ?? { kind: "complete", value: [kind, roles] };
    };
    checkReachedProofCuts(InvocationAccount.stateOf, account => run(holdings, account), [expected, ["fixed-array", "tuple"]], name);
    const noTuple = holdings.filter(row => row.carrier !== "tuple");
    checkReachedProofCuts(InvocationAccount.stateOf, account => run(noTuple, account), [null, ["fixed-array", "tuple"]], name + " missing holding");
  }
});

function mutableMethodInput(fixture, text, entries, failure) {
  const library = fixture.sdk.barebonesLibContent.replace("length: number;", "length: number; push(...items:T[]):number;");
  const input = fixedInput(fixture, text, entries, library);
  const native = input.snapshot.nativeFacts;
  return { ...input, snapshot: { ...input.snapshot, nativeFacts: { ...native, arrayIndexFailure: failure,
    fixedArrayIndexFailure: failure, absentAccessFailure: failure,
    arrayConstruction: { kind: "exact-length", extentFailure: "abort", rangeCopy: "contiguous" },
    integerOverflow: [{ carrier: "int32", operation: "add", result: "int32", law: "wrap" }, ...native.integerOverflow] } } };
}

for (const failure of ["abort", "unwind"]) test(`WT-6 bound receiver and opaque mutation survive complete publication under ${failure}`, async () => {
  const fixture = await loadFrontFixture();
  const input = mutableMethodInput(fixture, `
    function f():int32 { return 1; }
    function grow(a:int32[]):int32 { a.push(0); return 1; }
    export function orderGrow(a:int32[],i:()=>int32):int32 { a[i()] += grow(a); return a[0]; }
    export function orderFixed(a:FixedArray<int32,4>,i:()=>int32):int32 { a[i()] += f(); return a[0]; }
    ${orderBody.replaceAll("Native", "int32")}`, ["orderGrow", "orderFixed", "order"], failure);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const body = name => chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(`;${name}]`));
  const grow = body("grow");
  const caller = body("orderGrow");
  const fixed = body("orderFixed");
  assert.deepEqual(["f", "grow", "orderGrow", "orderFixed", "order"].map(name => body(name).mir.blocks.length),
    [1, 3, 6, 5, failure === "abort" ? 11 : 15]);
  const syntax = parseTir(printTir(grow.tir));
  assert.equal(syntax.kind, "parsed");
  const call = syntax.value.root.statements.nodes[0].expression;
  const applied = call.tsonic.application.decision;
  const carrier = result.value.index.types.terms[applied.receiver.carrier];
  assert.equal(carrier.kind, "array");
  assert.deepEqual(result.value.index.types.terms[carrier.element], { kind: "primitive", primitive: "int32" });
  assert.deepEqual(applied.receiver, { kind: "bound", node: call.expression.expression.id, carrier: applied.receiver.carrier });
  assert.equal(applied.callee.activation, null);
  const mir = parseMir(printMir(grow.mir));
  assert.equal(mir.kind, "parsed");
  const operation = mir.value.blocks.map(block => block.terminator).find(term => term.kind === "call" && term.tir.node === call.id);
  assert.equal(operation.callee.kind, "direct");
  assert.equal(operation.receiver.kind, "place");
  assert.equal(mir.value.places[operation.receiver.place].storage, applied.receiver.carrier);
  assert.equal(operation.arguments.length, 1);
  assert.notEqual(operation.arguments[0].operand.place, operation.receiver.place);
  const summaries = result.value.index.summaries;
  const declared = summaries.find(row => row.key.kind === "declared" && row.key.execution.request.definition === applied.callee.decision.api.declaration);
  assert.deepEqual(declared.parameters.map(row => row.slot), [{ kind: "receiver" }, { kind: "parameter", index: 0 }]);
  assert.equal(declared.key.execution.request.bindings.bindings.selfBindings[0].type, applied.receiver.carrier);
  for (const selected of [grow, caller]) {
    const summary = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === selected.tir.body);
    const effect = summary.parameters.find(row => row.slot.kind === "parameter" && row.slot.index === 0);
    assert.equal(effect.reads.kind, "open");
    assert.equal(effect.writes.kind, "open");
    assert.ok(effect.writes.boundaries.some(id => summary.arena.boundaries[id].kind === "opaque-invocation"));
  }
  for (const [selected, expected, status] of [[caller, 2, "may-change"], [body("order"), 2, "preserved"], [fixed, 1, null]]) {
    const access = selected.tir.root.statements.nodes[0].expression.left;
    const retained = checks(selected.mir, access.id);
    assert.equal(retained.length, expected);
    assert.ok(retained.every(row => row.record.place === retained[0].record.place));
    const [facts] = selected.facts;
    const rows = facts.refinements.refinements.filter(row => row.kind === "bounds-recheck" && row.node === access.id);
    const place = retained[0].record.place;
    assert.deepEqual(rows, status === null ? [] : [{ kind: "bounds-recheck", node: access.id,
      guard: retained[0].block, check: retained[1].block, place, receiver: selected.mir.places[place].base.place,
      index: access.argumentExpression.id, status }]);
  }
});

test("a store recheck is qualified by the actual successful guard, held operands and completed call effect", async () => {
  const fixture = await loadFrontFixture();
  const input = mutableMethodInput(fixture, `
    function grow(a:int32[]):int32 { a.push(0); return 1; }
    export function pure(a:int32[]):int32 { return 1; }
    export function orderGrow(a:int32[],i:()=>int32):int32 { a[i()] += grow(a); return a[0]; }
  `, ["orderGrow", "pure"], "unwind");
  const account = () => createAccount(input.limits.dataflow);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const phases = account();
  const typed = typeSourceBarrier(input, captured.value, phases);
  assert.equal(typed.kind, "ok");
  const analysis = analyzeTypedSource(input, typed.value, phases);
  assert.equal(analysis.kind, "ok");
  const { verification } = analysis.value;
  const facts = [...analysis.value.facts.values()].find(candidate => verification.tirBody(candidate.execution.instance).owner.endsWith(";orderGrow]"));
  const mir = verification.mirBody(facts.execution.instance);
  const tir = verification.tirBody(facts.execution.instance);
  const decoded = parseFacts(printFacts(facts));
  assert.equal(decoded.kind, "parsed");
  const [proof] = decoded.value.refinements.refinements;
  assert.equal(proof.status, "may-change");
  const check = (rows, context = verification) => verifyFacts({ ...decoded.value, refinements: { ...decoded.value.refinements, refinements: rows } },
    mir, context, account());
  assert.deepEqual(check([proof]), { kind: "complete", violations: [] });
  for (const rows of [[], [{ ...proof, status: "preserved" }], [{ ...proof, guard: proof.check }],
    [{ ...proof, check: proof.guard }], [{ ...proof, receiver: proof.place }], [{ ...proof, index: proof.node }],
    [{ ...proof, place: proof.receiver }], [proof, proof]]) {
    const invalid = check(rows);
    assert.equal(invalid.kind, "complete");
    assert.equal(invalid.violations.some(row => row.rule === "index-bound-proof-exact"), true);
  }
  const sources = sourceOccurrences(tir, account());
  assert.equal(sources.kind, "complete");
  const grow = mir.blocks.find(block => block.terminator.kind === "call" && block.terminator.tir.node === tir.root.statements.nodes[0].expression.right.id);
  const target = [...analysis.value.facts.values()].find(candidate => verification.tirBody(candidate.execution.instance).owner.endsWith(";grow]"));
  const summary = verification.summaryOf({ kind: "body", execution: target.execution });
  assert.ok(summary);
  const pure = [...analysis.value.facts.values()].find(candidate => verification.tirBody(candidate.execution.instance).owner.endsWith(";pure]"));
  const crossed = verification.summaryOf({ kind: "body", execution: pure.execution });
  assert.ok(crossed);
  let substitutions = 0;
  const dishonest = check([{ ...proof, status: "preserved" }], { ...verification, summaryOf: key => {
    const answer = verification.summaryOf(key);
    if (answer !== summary) return answer;
    substitutions += 1;
    return crossed;
  } });
  assert.ok(substitutions > 0);
  assert.equal(dishonest.kind, "complete");
  assert.equal(dishonest.violations.some(row => row.rule === "index-bound-proof-exact"), true);
  const run = active => boundsRechecksOf(active, mir, facts.execution.provided, { sourceOf: node => sources.value.get(node),
    summaryAt: (block, call) => {
      assert.equal(block === grow.id && call === grow.terminator, true);
      return { kind: "complete", value: summary };
    } });
  checkReachedProofCuts(InvocationAccount.stateOf, run, [proof], "actual intervening extent effect");
});

test("a bound native call rejects swapping its evaluated receiver for its equal-carrier rest array", async () => {
  const fixture = await loadFrontFixture();
  const input = mutableMethodInput(fixture, "export function change(a:int32[]):int32 { a.push(0); return 1; }", ["change"], "abort");
  const { decoded, verify } = checkedMir(input, "change", 1);
  const changed = structuredClone(decoded.value);
  const operation = changed.blocks.map(block => block.terminator).find(row => row.kind === "call");
  const replacement = operation.arguments[0].operand;
  assert.equal(replacement.kind, "place");
  assert.notEqual(operation.receiver.place, replacement.place);
  assert.equal(changed.places[operation.receiver.place].storage, changed.places[replacement.place].storage);
  operation.receiver = replacement;
  assert.ok(verify(changed).violations.some(row => row.rule === "operation-selected" || row.rule === "call-receiver-exact"));
});

test("a fixed index retains the original native element and each actual extent slot", async () => {
  const fixture = await loadFrontFixture();
  const input = fixedInput(fixture, `
    export function read(native:FixedArray<int32,4>, other:FixedArray<number,9007199254740993n>):int32 {
      native[0] = 1; other[0]; return native[0];
    }`, ["read"]);
  const deps = { extensions: input.extensions, navigationCapture: input.limits.navigationCapture, literalCapture: input.limits.evaluation };
  const opened = fixture.front.openCheckedProgram(deps, input.snapshot);
  assert.equal(opened.kind, "ok");
  const captured = captureSingleModule(fixture.front, deps, opened.value, input.snapshot.entryPoint);
  assert.equal(captured.kind, "ok");
  const raw = captured.value;
  const uses = raw.memberUses.filter(use => use.kind === "property" && use.arms[0]?.kind === "index");
  assert.deepEqual(uses.map(use => use.access), ["write", "read", "read"]);
  for (const [ordinal, use] of uses.entries()) {
    const receiver = raw.types.types[use.receiverType].form.value;
    assert.equal(receiver.kind, "declared");
    assert.deepEqual(receiver.extent, receiver.arguments[1].argument);
    const element = raw.types.types[receiver.arguments[0].argument.value];
    const selected = raw.types.types[use.read ?? use.write];
    assert.deepEqual(selected.primitive, element.primitive);
    if (ordinal !== 1) assert.equal(element.primitive.value.primitive, "int32");
    else assert.notEqual(element.primitive.value?.primitive, "int32");
  }
  const answer = analyzeHostProgram(input);
  assert.equal(answer.kind, "ok", answer.diagnostics[0]?.message);
  const arrays = answer.value.index.types.terms.filter(term => term.kind === "fixed-array");
  assert.deepEqual(arrays.map(term => [term.extent.runtimeBase, term.extent.length,
    answer.value.index.types.terms[term.element].primitive]).sort(), [["bigint", 9007199254740993n, "float64"], ["number", 4n, "int32"]]);
});

for (const failure of ["abort", "unwind"]) test(`WT-6 fixed storage keeps one bounds check across the call under ${failure}`, async () => {
  const fixture = await loadFrontFixture();
  const input = fixedInput(fixture, "function f():int32{return 1;} export function orderFixed(a:FixedArray<int32,4>,i:()=>int32):int32 {a[i()] += f(); return a[0];}", ["orderFixed"]);
  const native = input.snapshot.nativeFacts;
  const result = analyzeHostProgram({ ...input, snapshot: { ...input.snapshot, nativeFacts: { ...native, fixedArrayIndexFailure: failure,
    integerOverflow: [{ carrier: "int32", operation: "add", result: "int32", law: "wrap" }, ...native.integerOverflow] } } });
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const ready = result.value.modules.find(row => row.module === input.snapshot.entryPoint).bodies.find(row =>
    row.kind === "selected" && row.tir.owner.endsWith(";orderFixed]"));
  const signature = result.value.index.types.signatures[ready.tir.signature];
  const carrier = result.value.index.types.terms[signature.parameters[0].type];
  assert.deepEqual(carrier, { kind: "fixed-array", element: carrier.element, extent: { length: 4n, runtimeBase: "number" } });
  assert.deepEqual(result.value.index.types.terms[carrier.element], { kind: "primitive", primitive: "int32" });
  const decoded = parseMir(printMir(ready.mir));
  assert.equal(decoded.kind, "parsed");
  const mir = decoded.value;
  const assignment = ready.tir.root.statements.nodes[0].expression;
  const site = assignment.left;
  const guards = checks(mir, site.id);
  assert.equal(guards.length, 1);
  const events = walk(mir).events;
  const guard = events.findIndex(event => event.kind === "check" && event.node === site.id);
  const indexCalls = events.filter(event => event.kind === "call" && event.node === site.argumentExpression.id);
  assert.equal(indexCalls.length, 1);
  const call = events.findIndex(event => event.kind === "call" && event.node === assignment.right.id);
  const store = events.findIndex(event => event.kind === "assign" && event.record.place === guards[0].record.place);
  assert.ok(events.indexOf(indexCalls[0]) < guard && guard < call && call < store);
  const [facts] = ready.facts;
  const writes = facts.origins.writes.filter(row => row.destination === "element");
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].targets, []);
  assert.equal(writes[0].operation, "mutation");
  assert.deepEqual(mir.blocks[writes[0].point.block].statements[writes[0].point.statement].place, guards[0].record.place);
  const rejected = walk(mir, { decide: event => event.block === guards[0].block && event.kind === "check" ? "unwind" : "normal" });
  assert.equal(rejected.end, failure);
  assert.equal(rejected.events.some(event => event.kind === "assign" && event.record.place === guards[0].record.place), false);
});

async function program(fixture, source, entry, failure) {
  const input = await nativeInt32Input(fixture, source, true, [entry]);
  const facts = input.snapshot.nativeFacts;
  return { ...input, snapshot: { ...input.snapshot, nativeFacts: { ...facts, arrayIndexFailure: failure, absentAccessFailure: failure,
    integerOverflow: [{ carrier: "int32", operation: "add", result: "int32", law: "wrap" }, ...facts.integerOverflow] } } };
}

for (const failure of ["unwind", "abort"]) {
  test(`WT-6 authored order: held receivers, checks and cleanup under ${failure}`, async () => {
    const fixture = await loadFrontFixture();
    const input = await program(fixture, order, "order", failure);
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const ready = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";order]"));
    const decoded = parseMir(printMir(ready.mir));
    assert.equal(decoded.kind, "parsed");
    const mir = decoded.value;
    const [array, nested, optional, cleanup] = ready.tir.root.statements.nodes;
    const checkNode = optional.expression.left.expression;
    const decision = checkNode.tsonic.narrowing;
    assert.equal(decision.kind, "narrowed");
    assert.equal(decision.failure, failure);
    assert.deepEqual(result.value.index.types.terms[decision.source], { kind: "optional", value: decision.result });
    const sequence = optional.expression.right.expression;
    const fieldType = optional.expression.left.tsonic.access.storage;
    assert.equal(sequence.right.tsonic.convertedType, fieldType);
    assert.deepEqual(result.value.index.types.terms[fieldType], { kind: "primitive", primitive: "int32" });
    const events = walk(mir).events;
    const element = array.expression.left;
    const byNode = node => events.findIndex(event => event.statement === null && event.node === node.id);
    const initial = checks(mir, element.id);
    assert.equal(initial.length, 2);
    assert.equal(initial[0].record.place, initial[1].record.place);
    const positions = [byNode(element.argumentExpression), byNode(element), byNode(array.expression.right),
      events.findLastIndex(event => event.kind === "check" && event.node === element.id)];
    assert.equal(positions.every((value, index) => value >= 0 && (index === 0 || positions[index - 1] < value)), true);
    assert.equal(events.filter(event => event.kind === "call" && event.node === element.argumentExpression.id).length, 1);
    const inner = events.findIndex(event => readsField(mir, event, "inner"));
    const write = events.findIndex(event => storesField(mir, event, "x"));
    assert.ok(inner >= 0 && inner < byNode(nested.expression.right) && byNode(nested.expression.right) < write);
    assert.equal(storedRootOf(mir, events[inner]), storedRootOf(mir, events[write]));
    const absent = checks(mir, checkNode.id);
    assert.equal(absent.length, 1);
    const read = events.findIndex(event => readsField(mir, event, "count"));
    const replace = events.findIndex(event => event.kind === "assign" && event.node === sequence.left.id);
    const store = events.findIndex(event => storesField(mir, event, "count"));
    assert.ok(byNode(checkNode) >= 0 && byNode(checkNode) < read && read < replace && replace < store);
    const held = storedRootOf(mir, events[store]);
    assert.notEqual(held, storedRootOf(mir, events[replace]));
    assert.equal(writesOf(mir, held), 1);
    const save = events.findIndex(event => event.kind === "assign" && storedRootOf(mir, event) === held
      && event.record.value.kind === "use" && event.record.value.operand.kind === "place"
      && event.record.value.operand.place === absent[0].record.place);
    assert.ok(byNode(checkNode) < save && save < read);
    const readArray = cleanup.tryBlock.statements.nodes[0].expression;
    const cleanupStore = cleanup.finallyBlock.statements.nodes[0].expression;
    const failed = walk(mir, { decide: event => event.kind === "check" && event.node === readArray.id ? "unwind" : "normal" });
    assert.equal(failed.end, failure);
    assert.equal(failed.events.some(event => event.kind === "assign" && event.node === cleanupStore.id), failure === "unwind");
    const rejected = walk(mir, { decide: event => event.kind === "check" && event.block === initial[1].block ? "unwind" : "normal" });
    assert.equal(rejected.end, failure);
    assert.equal(rejected.events.some(event => event.kind === "assign" && event.record.place === initial[1].record.place), false);
    assert.ok(events.some(event => event.kind === "return"));
    assert.equal(readsPlace(mir, events.at(-1), checks(mir, readArray.id)[0].record.place), false);
  });
}

test("the actual checked non-null operand, not an assertion by itself, determines the presence check", async () => {
  const fixture = await loadFrontFixture();
  const input = await program(fixture,
    "export function increment(opt:{count:Native}|undefined):Native { opt!.count += (opt=undefined,1); return 0; }", "increment", "unwind");
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const ready = result.value.modules.find(row => row.module === input.snapshot.entryPoint).bodies
    .find(row => row.kind === "selected" && row.tir.owner.endsWith(";increment]"));
  const bang = ready.tir.root.statements.nodes[0].expression.left.expression;
  const [facts] = ready.facts;
  assert.deepEqual(facts.refinements.refinements.map(row => [row.node, row.kind, row.guards]), [[bang.id, "unproven", []]]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok");
  const body = [...typed.value.bodies.values()].find(row => row.bindings.kind === "instantiated" && row.owner === ready.tir.owner);
  const context = typed.value.verifierOf(input.snapshot.entryPoint);
  const verify = selectedNativeFacts => verifyTir({ ...context, selectedNativeFacts },
    tirReadyReadAdmission(createAccount(input.limits.dataflow)))(body);
  assert.deepEqual(verify(context.selectedNativeFacts).violations, []);
  const crossed = verify({ ...context.selectedNativeFacts, absentAccessFailure: "abort" });
  assert.equal(crossed.violations.some(row => row.rule === "refinement-destination"), true);
});
