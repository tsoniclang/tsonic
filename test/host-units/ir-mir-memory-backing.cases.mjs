import assert from "node:assert/strict";
import { before, test } from "node:test";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";

let createAccount, verifyMir, createScalarWires, createDecisionWires, createWireTexts, reversePostorder,
  sourceNodes, verifyCompletionControl, verifyEdges, placeLocations, rvalueOperands, verifyStorage, verifyValues,
  instanceKey, viewTypes, analyzeTypedSource, captureSourceBarrier, typeSourceBarrier;

before(async () => {
  ({ createAccount } = await import("../../packages/host/dist/dataflow/index.js"));
  ({ verifyMir } = await import("../../packages/host/dist/ir-mir/index.js"));
  ({ createScalarWires } = await import("../../packages/host/dist/ir-mir/text.js"));
  ({ createDecisionWires } = await import("../../packages/host/dist/ir-mir/text-decisions.js"));
  ({ createWireTexts, reversePostorder, sourceNodes, verifyCompletionControl, verifyEdges } =
    await import("../../packages/host/dist/ir-mir/verify-control.js"));
  ({ placeLocations, rvalueOperands, verifyStorage, verifyValues } = await import("../../packages/host/dist/ir-mir/verify-storage.js"));
  ({ instanceKey, viewTypes } = await import("../../packages/host/dist/ir-types/index.js"));
  ({ analyzeTypedSource } = await import("../../packages/host/dist/pipeline/analysis-barrier.js"));
  ({ captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js"));
  ({ typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js"));
});

function workMeter(maximum = 1_000_000) {
  return { spent: 0, maximum, exhausted: false };
}

async function fieldBacking(text) {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    export type Header = { count: boolean };
    ${text}
  `, ["inspect"]);
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok", JSON.stringify(checked.diagnostics));
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, checked.value, account);
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const analysis = analyzeTypedSource(input, typed.value, account);
  assert.equal(analysis.kind, "ok", JSON.stringify(analysis.diagnostics));
  const source = [...typed.value.bodies.values()].find(body => body.params.length === 2 && body.bindings.kind === "instantiated");
  assert.equal(source !== undefined, true);
  const identity = instanceKey({ body: source.body, bindings: source.bindings });
  const mir = analysis.value.mir.get(identity);
  assert.equal(mir !== undefined, true);
  const context = {
    source, types: viewTypes(checked.value.types), selectedNativeFacts: input.snapshot.nativeFacts,
    requiredEntries: typed.value.required.entriesByInstance.get(identity)?.provided, limits: input.limits.mirVerification,
    declarationOf: typed.value.declarationOf,
    bodyOwner: body => checked.value.checked.bodies.get(body)?.owner ?? null,
    bodyOf: instance => typed.value.bodies.get(instanceKey(instance)) ?? null,
  };
  assert.deepEqual(verifyMir(mir, context), { kind: "complete", violations: [] });
  return { mir, context };
}

function sourceInventory(source) {
  return sourceNodes(source, createWireTexts(createDecisionWires(createScalarWires())), workMeter(), false);
}

test("MIR field backing uses the local read of the actual receiver occurrence", async () => {
  const { mir, context } = await fieldBacking(
    "export function inspect(left: Header, right: Header): boolean { return left.count === right.count; }",
  );
  const { source } = context;
  const fields = mir.places.filter(place => place.base.kind === "place" && place.base.projection.kind === "field");
  assert.equal(fields.length, 2);
  const [left, right] = fields;
  const leftHolder = mir.places[left.base.place];
  const rightHolder = mir.places[right.base.place];
  assert.notEqual(leftHolder.id, rightHolder.id);
  assert.ok(leftHolder.id < right.id);
  assert.equal(left.storage, right.storage);
  assert.equal(leftHolder.storage, rightHolder.storage);
  assert.equal(right.base.projection.member.decision.location.receiver, "by-reference");
  const fillOf = holder => mir.blocks.flatMap(block => block.statements).filter(row => row.kind === "assign" && row.place === holder.id);
  const leftFills = fillOf(leftHolder);
  const rightFills = fillOf(rightHolder);
  assert.equal(leftFills.length, 1);
  assert.equal(rightFills.length, 1);
  const [leftFill] = leftFills;
  const [rightFill] = rightFills;
  assert.equal(leftFill.value.kind, "use");
  assert.equal(rightFill.value.kind, "use");
  assert.equal(leftFill.value.operand.kind, "place");
  assert.equal(rightFill.value.operand.kind, "place");
  assert.notEqual(leftFill.value.operand.place, rightFill.value.operand.place);
  assert.notEqual(leftFill.tir.node, rightFill.tir.node);
  for (const [fill, formal] of [[leftFill, source.params[0]], [rightFill, source.params[1]]]) {
    const inputPlace = mir.places[fill.value.operand.place];
    assert.equal(inputPlace.base.kind, "local");
    assert.deepEqual(mir.locals[inputPlace.base.local].source, formal.tsonic.local);
  }

  const withFill = fill => ({ ...mir, blocks: mir.blocks.map(block => ({ ...block,
    statements: block.statements.map(row => row === rightFill ? fill : row),
  })) });
  const crossedHolder = { ...mir, places: mir.places.map(row => row === right ? { ...row, base: { ...row.base, place: leftHolder.id } } : row) };
  const crossedInput = withFill({ ...rightFill, value: { ...rightFill.value, operand: leftFill.value.operand } });
  const crossedOccurrence = withFill({ ...rightFill, tir: leftFill.tir });
  const crossedOrigin = withFill({ ...rightFill, origin: leftFill.origin });
  const finding = { rule: "projection-valid", site: { kind: "place", body: mir.body, place: right.id }, detail: [] };
  for (const [label, candidate] of [["stable holder", crossedHolder], ["source local", crossedInput],
    ["authored read", crossedOccurrence], ["authored span", crossedOrigin]]) {
    assert.deepEqual(verifyMir(candidate, context), { kind: "complete", violations: [finding] }, label);
  }
  const sameCell = { ...rightHolder, id: mir.places.length };
  assert.deepEqual(verifyMir({ ...withFill({ ...rightFill, place: sameCell.id }), places: [...mir.places, sameCell] }, context),
    { kind: "complete", violations: [] }, "a second direct place for the same holder names the same cell");
  assert.deepEqual(verifyMir(crossedInput, { ...context, limits: { maximumWork: 0 } }),
    { kind: "resource-limit", body: mir.body, dimension: "work", maximum: 0 });
  const deadHolder = { ...mir, blocks: mir.blocks.map(block => ({ ...block, statements: block.statements.filter(
    statement => statement.kind !== "storage-live" || statement.local !== rightHolder.base.local),
  })) };
  const dead = verifyMir(deadHolder, context);
  assert.equal(dead.kind, "complete");
  assert.equal(dead.violations.some(row => row.rule === "storage-live-before-use" && row.detail[0]?.value === rightHolder.base.local), true);

  const inventory = sourceInventory(source);
  const locations = placeLocations(mir, workMeter());
  assert.equal(inventory !== null && locations !== null, true);
  const field = inventory.nodes.get(right.base.tir.node);
  assert.equal(field?.node.kind, "PropertyAccessExpression");
  assert.equal(field.node.expression.id, rightFill.tir.node);
  const run = maximum => {
    const meter = workMeter(maximum);
    const reads = [];
    const record = label => {
      assert.equal(meter.exhausted, false, label);
      reads.push({ label, work: meter.spent });
    };
    const receiver = field.node.expression;
    const nodes = new Map(inventory.nodes);
    nodes.set(field.node.id, { ...field, node: { ...field.node, get expression() { record("receiver"); return receiver; } } });
    const operand = rightFill.value.operand;
    const origin = rightFill.origin;
    const blocks = withFill({ ...rightFill, get origin() { record("fill origin"); return origin; },
      value: { ...rightFill.value, get operand() { record("fill operand"); return operand; } } }).blocks;
    const value = verifyValues({ ...mir, blocks }, context, nodes, locations, inventory.callableReads, inventory.savedCallResults, meter);
    return { meter, reads, value };
  };
  const complete = run(1_000_000);
  assert.deepEqual(complete.value.violations, []);
  assert.deepEqual(complete.reads.map(row => row.label), ["receiver", "fill operand", "fill origin"]);
  for (let maximum = 0; maximum <= complete.meter.spent; maximum += 1) {
    const cut = run(maximum);
    assert.equal(cut.meter.exhausted, maximum < complete.meter.spent, `work ${maximum}`);
    assert.deepEqual(cut.reads, complete.reads.filter(row => row.work <= maximum), `work ${maximum}`);
    if (!cut.meter.exhausted) assert.deepEqual(cut.value, complete.value);
  }

  const fillBlock = mir.blocks.find(block => block.statements.includes(rightFill));
  assert.equal(fillBlock !== undefined, true);
  const fillPosition = fillBlock.statements.indexOf(rightFill);
  const usePosition = fillBlock.statements.findIndex(statement => statement.kind === "assign"
    && rvalueOperands(statement.value).some(value => value.kind === "place" && value.place === right.id));
  assert.ok(usePosition > fillPosition, "the original load precedes the actual field use");
  const lateFill = { ...mir, blocks: mir.blocks.map(block => block !== fillBlock ? block : {
    ...block,
    statements: [
      ...block.statements.slice(0, fillPosition),
      ...block.statements.slice(fillPosition + 1, usePosition + 1),
      rightFill,
      ...block.statements.slice(usePosition + 1),
    ],
  }) };
  const late = verifyMir(lateFill, context);
  assert.equal(late.kind, "complete");
  assert.equal(late.violations.some(row => row.rule === "projection-valid" && row.site.kind === "instruction"
    && row.site.block === fillBlock.id && row.site.statement === usePosition - 1), true,
  "live storage and a later correct load do not prove the use");

  const values = verifyValues(mir, context, inventory.nodes, locations, inventory.callableReads, inventory.savedCallResults, workMeter());
  const { projectionReceivers } = values;
  assert.equal(projectionReceivers !== null, true);
  const control = verifyEdges(mir, workMeter()).ordinary;
  const storageMeter = workMeter();
  assert.deepEqual(verifyStorage(mir, locations, control, projectionReceivers, null, storageMeter), []);
  assert.equal(storageMeter.exhausted, false);
  for (let maximum = 0; maximum <= storageMeter.spent; maximum += 1) {
    const cut = workMeter(maximum);
    assert.deepEqual(verifyStorage(mir, locations, control, projectionReceivers, null, cut), []);
    assert.equal(cut.exhausted, maximum < storageMeter.spent, `storage work ${maximum}`);
  }
});

test("MIR field backing intersects the saved receiver along every reached predecessor", async () => {
  const { mir, context } = await fieldBacking(`
    export function inspect(value: Header, flag: boolean): boolean {
      let choice: boolean;
      if (flag) { choice = false; } else { choice = true; }
      return choice === value.count;
    }
  `);
  const { entry, load, live, useBlock, usePosition, move } = movableReceiver(mir);
  const control = verifyEdges(mir, workMeter()).ordinary;
  const predecessors = reversePostorder(control, control.entries).filter(({ position }) =>
    control.edgesAt(position).some(edge => edge.target === useBlock.id));
  assert.equal(predecessors.length, 2);
  assert.equal(predecessors.some(({ block }) => block === entry), false);
  assert.equal(useBlock.statements.indexOf(live) < usePosition && useBlock.statements.indexOf(load) < usePosition, true);
  assert.deepEqual(verifyMir(move(entry), context), { kind: "complete", violations: [] });
  const singlePath = verifyMir(move(predecessors[0].block), context);
  assert.deepEqual(singlePath, { kind: "complete", violations: [unbackedUse(mir, useBlock, usePosition - 2)] });
});

test("MIR field backing follows the actual cleanup departure instead of the physical finally block", async () => {
  const { mir, context } = await fieldBacking(`
    export function inspect(value: Header, flag: boolean): boolean {
      try { if (flag) return false; } finally { flag = !flag; }
      return flag === value.count;
    }
  `);
  const { entry, useBlock, usePosition, move } = movableReceiver(mir);
  const inventory = sourceInventory(context.source);
  const fixed = verifyEdges(mir, workMeter());
  const completed = verifyCompletionControl(mir, fixed.control, inventory.nodes, workMeter());
  assert.equal(completed.kind, "complete");
  assert.equal(completed.control.qualified, true);
  const points = reversePostorder(completed.control, completed.control.entries);
  const departures = points.map(({ block }) => block).filter(block => block.terminator.kind === "cleanup-enter");
  const isReturn = block => inventory.nodes.get(block.terminator.tir.node)?.node.kind === "ReturnStatement";
  const [returns] = departures.filter(isReturn);
  const [continues] = departures.filter(block => !isReturn(block));
  assert.equal(returns !== undefined && continues !== undefined, true);
  assert.equal(returns.terminator.entry, continues.terminator.entry);
  assert.notEqual(returns.terminator.continuation, continues.terminator.continuation);
  assert.equal(points.filter(({ block }) => block.id === returns.terminator.entry).length, 2);
  assert.notEqual(entry.id, useBlock.id);
  assert.deepEqual(verifyMir(move(continues), context), { kind: "complete", violations: [] });
  assert.deepEqual(verifyMir(move(returns), context), {
    kind: "complete", violations: [unbackedUse(mir, useBlock, usePosition - 2)],
  });
});

function unbackedUse(mir, block, statement) {
  return { rule: "projection-valid", site: { kind: "instruction", body: mir.body, block: block.id, statement }, detail: [] };
}

function movableReceiver(mir) {
  const fields = mir.places.filter(place => place.base.kind === "place" && place.base.projection.kind === "field");
  assert.equal(fields.length, 1);
  const [field] = fields;
  const holder = mir.places[field.base.place];
  assert.equal(holder.base.kind, "local");
  const useBlock = mir.blocks.find(block => block.statements.some(row => row.kind === "assign"
    && rvalueOperands(row.value).some(value => value.kind === "place" && value.place === field.id)));
  assert.equal(useBlock !== undefined, true);
  const usePosition = useBlock.statements.findIndex(row => row.kind === "assign"
    && rvalueOperands(row.value).some(value => value.kind === "place" && value.place === field.id));
  const load = useBlock.statements.find(row => row.kind === "assign" && row.place === holder.id);
  const live = useBlock.statements.find(row => row.kind === "storage-live" && row.local === holder.base.local);
  assert.equal(load !== undefined && live !== undefined, true);
  assert.equal(usePosition > useBlock.statements.indexOf(load) && usePosition > useBlock.statements.indexOf(live), true);
  assert.equal(mir.entries.length, 1);
  const entry = mir.blocks[mir.entries[0].block];
  assert.notEqual(entry.id, useBlock.id);
  const move = destination => ({ ...mir, blocks: mir.blocks.map(block => ({
    ...block,
    statements: [...block.statements.filter(row => row !== load && row !== live),
      ...(block === entry ? [live] : []), ...(block === destination ? [load] : [])],
  })) });
  return { entry, load, live, useBlock, usePosition, move };
}
