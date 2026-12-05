import assert from "node:assert/strict";
import { test } from "node:test";
import { createAccount } from "../../packages/host/dist/dataflow/index.js";
import { parseMir, printMir } from "../../packages/host/dist/ir-mir/index.js";
import { verifyTir } from "../../packages/host/dist/ir-tir/index.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { tirReadyReadAdmission } from "../../packages/host/dist/ir-program/index.js";
import { typeSourceBarrier } from "../../packages/host/dist/pipeline/typed-barrier.js";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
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
