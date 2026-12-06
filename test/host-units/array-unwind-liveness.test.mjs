import assert from "node:assert/strict";
import { test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import { analyzeStorageUse } from "../../packages/host/dist/analyses/liveness/index.js";
import { accountFailure, createAccount, refuseAccount, remainingWork } from "../../packages/host/dist/dataflow/index.js";
import { verifyMir, visitMirControlEdges } from "../../packages/host/dist/ir-mir/index.js";
import { instanceKey, internType, viewTypes } from "../../packages/host/dist/ir-types/index.js";
import { lowerToMir } from "../../packages/host/dist/lower-mir/index.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { lowerMirDeps, mirVerificationContext } from "../../packages/host/dist/pipeline/lower-mir-step.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { typeSourceBarrier } from "../../packages/host/dist/pipeline/typed-barrier.js";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { nativeInt32Input } from "./fixtures/native-int32-input.mjs";

const construction = "return [0, ...values, tail].length;";
const authoredBody = body => `export function read(values: Native[], tail: Native): Native { ${body} }`;

async function selectedInput(fixture, source, extentFailure) {
  assert.equal(process.env.TSONIC_TEST_ADMISSION !== undefined, true);
  const input = await nativeInt32Input(fixture, authoredBody(source), true, ["read"]);
  const original = input.snapshot.nativeFacts;
  const nativeFacts = { ...original, arrayConstruction: { kind: "exact-length", extentFailure, rangeCopy: "contiguous" },
    arrayExtents: original.arrayExtents.map(row => row.carrier === "array" ? { ...row, result: "int32" } : row) };
  return { ...input, snapshot: { ...input.snapshot, nativeFacts } };
}

function arrayStart(body) {
  const starts = body.blocks.filter(row => row.terminator.kind === "array-start");
  assert.equal(starts.length, 1);
  return starts[0];
}

function independentBody(fixture, input) {
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok", JSON.stringify(checked.diagnostics));
  const typed = typeSourceBarrier(input, checked.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const ready = typed.value;
  const interner = checked.value.types;
  const defs = { completionSelector: internType(interner, { kind: "primitive", primitive: "int32" }),
    exceptionStorage: internType(interner, { kind: "intrinsic", intrinsic: "unknown" }) };
  const run = { selectedNativeFacts: input.snapshot.nativeFacts, interner, table: viewTypes(interner), defs,
    lowering: input.limits.lowering, verification: input.limits.mirVerification, declarationOf: ready.declarationOf,
    bodyOwner: body => fixture.ids.decodeBodyId(body).value.owner, bodyOf: instance => ready.bodies.get(instanceKey(instance)) ?? null };
  const selected = [...ready.bodies.values()].filter(row => row.bindings.kind === "instantiated" && row.root.kind === "Block");
  assert.equal(selected.length, 1);
  const [tir] = selected;
  const instance = { body: tir.body, bindings: tir.bindings };
  const key = instanceKey(instance);
  const entries = ready.required.entriesByInstance.get(key)?.provided;
  assert.deepEqual(entries, [2]);
  const unit = { request: { query: "mirBody", key }, position: { kind: "result" } };
  const result = lowerToMir(lowerMirDeps(run, unit), tir, [], entries);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  assert.deepEqual(verifyMir(result.value, mirVerificationContext(run, tir, entries)), { kind: "complete", violations: [] });
  return { body: result.value, execution: { instance, provided: entries[0] } };
}

function edgesOf(block) {
  const edges = [];
  assert.equal(visitMirControlEdges(block.terminator, { kind: "edges", admit: () => null,
    visit: (kind, target, destination) => { edges.push([kind, target, destination]); return null; } }), null);
  return edges;
}

function selectedArray(input) {
  const answer = analyzeHostProgram(input);
  assert.equal(answer.kind, "ok", JSON.stringify(answer.diagnostics));
  const chapter = answer.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const selected = chapter.bodies.filter(row => row.kind === "selected"
    && row.mir.blocks.some(block => block.terminator.kind === "array-start"));
  assert.equal(selected.length, 1);
  assert.equal(selected[0].facts.length, 1);
  return selected[0];
}

function expectedStore(block, observed) {
  return { node: block.terminator.tir.node, point: { block: block.id, statement: null }, edge: "unwind", observed };
}

function storesAt(liveness, block) {
  return liveness.stores.filter(row => row.point.block === block.id && row.point.statement === null);
}

test("array extent and allocation unwind remain two MIR edges with one handler store fact", async () => {
  const fixture = await loadFrontFixture();
  const input = await selectedInput(fixture, `try { ${construction} } catch (error) { return tail; }`, "unwind");
  const independent = independentBody(fixture, input);
  const start = arrayStart(independent.body);
  const { allocationFailure, extentFailure, next } = start.terminator;
  assert.equal(allocationFailure.kind, "handler");
  assert.deepEqual(extentFailure, allocationFailure);
  assert.notEqual(allocationFailure.exception, null);
  assert.notEqual(allocationFailure.target, next);
  const unwind = ["unwind", allocationFailure.target, allocationFailure.exception];
  assert.deepEqual(edgesOf(start), [["normal", next, null], unwind, unwind]);

  const account = createAccount(input.limits.dataflow);
  const direct = analyzeStorageUse({ account }, independent);
  assert.equal(direct.kind, "ok", JSON.stringify(direct.diagnostics));
  assert.deepEqual(storesAt(direct.value.liveness, start), [expectedStore(start, false)]);
  assert.deepEqual(direct.value.suspensionEdges, []);
  const limits = { maximumWork: 1431, maximumResultEntries: 24 };
  assert.equal(input.limits.dataflow.maximumWork - remainingWork(account), limits.maximumWork);
  const exact = analyzeStorageUse({ account: createAccount(limits) }, independent);
  assert.equal(isDeepStrictEqual(exact, direct), true, JSON.stringify(limits));
  for (const [field, dimension] of [["maximumWork", "work"], ["maximumResultEntries", "result-entries"]]) {
    for (let maximum = 0; maximum < limits[field]; maximum += 1) {
      const bounded = createAccount({ ...limits, [field]: maximum });
      const result = analyzeStorageUse({ account: bounded }, independent);
      assert.equal(result.kind, "refused", `${dimension} ${maximum}`);
      assert.equal(Object.hasOwn(result, "value"), false);
      const stop = accountFailure(bounded);
      assert.deepEqual(stop, { kind: "resource-limit", dimension, maximum });
      assert.deepEqual(result.diagnostics[0].arguments,
        [{ kind: "text", value: `analyzeStorageUse.dataflow.${dimension}` }, { kind: "number", value: maximum }]);
      const retry = analyzeStorageUse({ account: bounded }, { execution: independent.execution,
        get body() { return assert.fail("The stopped liveness analysis read the MIR again."); } });
      assert.deepEqual(retry, result);
      assert.equal(accountFailure(bounded) === stop, true, "the account retains the first refusal");
    }
  }
  const external = { kind: "refused", diagnostics: analyzeStorageUse({
    account: createAccount({ ...limits, maximumWork: 0 }),
  }, independent).diagnostics };
  assert.equal(refuseAccount(account, external) === external, true);
  assert.equal(analyzeStorageUse({ account }, {
    get execution() { return assert.fail("An earlier caller refusal opened an execution."); },
    get body() { return assert.fail("An earlier caller refusal opened a MIR body."); },
  }) === external, true);

  const selected = selectedArray(input);
  const publishedStart = arrayStart(selected.mir);
  assert.deepEqual(edgesOf(publishedStart), edgesOf(start));
  assert.deepEqual(storesAt(selected.facts[0].liveness, publishedStart), [expectedStore(publishedStart, false)]);
});

test("handler payload use, abort and cleanup retain their exact store sites", async () => {
  const fixture = await loadFrontFixture();
  const caught = `try { ${construction} } catch (error) { throw error; } finally { tail = tail; }`;
  for (const extentFailure of ["unwind", "abort"]) {
    const selected = selectedArray(await selectedInput(fixture, caught, extentFailure));
    const start = arrayStart(selected.mir);
    const { allocationFailure, next } = start.terminator;
    assert.equal(allocationFailure.kind, "handler");
    assert.notEqual(allocationFailure.exception, null);
    const unwind = ["unwind", allocationFailure.target, allocationFailure.exception];
    assert.deepEqual(edgesOf(start), extentFailure === "unwind" ? [["normal", next, null], unwind, unwind]
      : [["normal", next, null], unwind]);
    assert.deepEqual(storesAt(selected.facts[0].liveness, start), [expectedStore(start, true)]);
  }

  const carried = `try { try { ${construction} } finally { tail = tail; } } catch (error) { throw error; }`;
  const selected = selectedArray(await selectedInput(fixture, carried, "unwind"));
  const start = arrayStart(selected.mir);
  const { allocationFailure, next } = start.terminator;
  assert.equal(allocationFailure.kind, "carry");
  const carry = ["carry", allocationFailure.target, null];
  assert.deepEqual(edgesOf(start), [["normal", next, null], carry, carry]);
  const handlerTransfers = selected.mir.blocks.filter(row => row.terminator.kind === "unwind-propagate"
    && row.terminator.unwind.kind === "handler");
  assert.equal(handlerTransfers.length, 1);
  const [handlerTransfer] = handlerTransfers;
  assert.notEqual(handlerTransfer.id, start.id);
  const liveness = selected.facts[0].liveness;
  assert.deepEqual(storesAt(liveness, start), []);
  assert.deepEqual(storesAt(liveness, handlerTransfer), [expectedStore(handlerTransfer, true)]);
});

test("separate array operations keep separate store facts even at a shared catch binding", async () => {
  const fixture = await loadFrontFixture();
  const input = await selectedInput(fixture, `
    try {
      [0, ...values, tail].length;
      ${construction}
    } catch (error) { throw error; }
  `, "unwind");
  const selected = selectedArray(input);
  const starts = selected.mir.blocks.filter(row => row.terminator.kind === "array-start");
  assert.equal(starts.length, 2);
  const [first, second] = starts;
  assert.equal(first.terminator.allocationFailure.kind, "handler");
  assert.equal(second.terminator.allocationFailure.kind, "handler");
  assert.notEqual(first.terminator.allocationFailure.exception, null);
  assert.deepEqual(first.terminator.allocationFailure, second.terminator.allocationFailure);
  assert.notEqual(first.terminator.tir.node, second.terminator.tir.node);
  for (const start of starts) {
    assert.deepEqual(start.terminator.extentFailure, start.terminator.allocationFailure);
    assert.deepEqual(storesAt(selected.facts[0].liveness, start), [expectedStore(start, true)]);
  }
});
