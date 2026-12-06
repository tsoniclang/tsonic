import assert from "node:assert/strict";
import { test } from "node:test";
import { createAccount } from "../../packages/host/dist/dataflow/index.js";
import { parseMir, printMir } from "../../packages/host/dist/ir-mir/index.js";
import { verifyTir } from "../../packages/host/dist/ir-tir/index.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { tirReadyReadAdmission } from "../../packages/host/dist/ir-program/index.js";
import { typeSourceBarrier } from "../../packages/host/dist/pipeline/typed-barrier.js";
import { captureSingleModule, loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { nativeInt32Input } from "./fixtures/native-int32-input.mjs";
import { checks, readsField, readsPlace, storedRootOf, storesField, walk, writesOf } from "./fixtures/lower-mir/observe.mjs";

const order = `
  function f(): Native { return 1; }
  export function order(a: Native[], i: () => Native, o: { inner: { x: Native } }, opt: { count: Native } | undefined): Native {
    a[i()] += f();
    o.inner.x = f();
    opt!.count += (opt = undefined, 1);
    try { return a[0]; } finally { a[0] = 0; }
  }
`;

function fixedInput(fixture, text, entries) {
  const source = 'import type { int32, FixedArray } from "native-fixture";\n' + text;
  const base = analysisInput(fixture, "sdk-minimal", source, entries);
  const root = "/project/node_modules/native-fixture";
  const reference = { package: fixture.packageOf("/semantics"), version: "1", moduleSpecifier: "./plugin.js", exportId: "semantics" };
  const semantics = { moduleSpecifier: "native-fixture", packageName: "native-fixture", packageVersion: "1.0.0",
    capabilities: ["primitive", "type-marker"], exports: [fixture.sdk.sourcePrimitive("int32", "int32", "number", true, 32),
      { kind: "type-marker", exportName: "FixedArray", marker: "fixed-array" }] };
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source },
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }],
    externalEntries: base.snapshot.contributions.externalEntries, providerPackages: [{ root: "/semantics", name: "semantics" }],
    semanticModules: [reference], otherPackages: [{ root, name: "native-fixture", modules: { "index.d.ts": ["declaration",
      "export type int32=number; export interface FixedArray<T,N extends number|bigint> {readonly length:N; [index:number]:T;}", true] } }],
    extraFiles: { [root + "/package.json"]: '{"name":"native-fixture","version":"1.0.0","types":"index.d.ts"}' } });
  return { ...base, snapshot, extensions: fixture.front.createCheckerExtensions([{ reference, value: { kind: "semantics-module", value: semantics } }]) };
}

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
