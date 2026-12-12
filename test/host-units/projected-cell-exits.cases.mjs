import assert from "node:assert/strict";
import { instanceKey, viewTypes } from "../../packages/host/dist/ir-types/index.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { publishHostProgram } from "../../packages/host/dist/pipeline/publication.js";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { observeAnalysis } from "./fixtures/analysis-observations.mjs";
import { checkActualBodyRoundCuts } from "./fixtures/body-round-cuts.mjs";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { analyzeProjectedCellInput as stage, projectedCellInput } from "./fixtures/facts-verification.mjs";

const fixture = await loadFrontFixture();

const specimen = (store, binding) => projectedCellInput(fixture, store, binding);

function succeed(result) {
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  return result.value;
}

function factoryOf(summaries) {
  const selected = summaries.find(summary => summary.completionValues.some(result => result.kind === "cell"
    && summary.arena.cells[result.cell]?.occurrence.source?.kind === "write"));
  assert.equal(selected !== undefined, true, "the actual factory publishes a result-relative cell");
  return selected;
}


export async function checkReceiverFieldExits() {
  for (const writesBeforeEveryExit of [true, false]) {
    const constructor = writesBeforeEveryExit
      ? "constructor(public flag: boolean, stop: boolean) { if (stop) throw this.flag; }"
      : "flag: boolean; constructor(flag: boolean, stop: boolean) { if (stop) throw flag; this.flag = flag; if (flag) throw stop; }";
    const input = analysisInput(fixture, "sdk-minimal", `
      class Box { ${constructor} read(): boolean { return this.flag; } }
      export function run(flag: boolean, stop: boolean): boolean { return ((new Box(flag, stop)).read)(); }
    `, ["run"]);
    const { actual, account, typed, summaries } = await stage(input);
    const selected = summaries.find(summary => summary.key.kind === "body"
      && viewTypes(typed.source.types).signatures[summary.signature].kind === "construct");
    assert.equal(selected.returns, true);
    assert.equal(selected.unwinds, true);
    const [written] = selected.contentsOnReturn;
    assert.equal(selected.contentsOnReturn.length, 1);
    const { id, role, occurrence } = selected.arena.cells[written.target];
    assert.equal(role.anchor.kind, "held");
    assert.equal(selected.arena.producers[selected.arena.boundProducers[role.anchor.producer].producer].kind, "receiver");
    assert.equal(occurrence.source.kind, "write");
    assert.equal(selected.arena.projections[role.path].projection.member.decision.key.value, "flag");
    assert.deepEqual(selected.contentsOnUnwind, writesBeforeEveryExit ? selected.contentsOnReturn : []);
    assert.deepEqual(selected.completionValues, []);
    const program = succeed(publishHostProgram(input, typed, actual, account));
    const caller = program.modules.flatMap(module => module.bodies).find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
    const call = caller.mir.blocks.find(row => row.terminator.kind === "call" && row.terminator.callee.kind === "construction").terminator;
    const read = caller.mir.blocks[call.next].terminator;
    assert.equal(call.callee.kind, "construction");
    assert.equal(read.callee.kind, "virtual");
    assert.deepEqual(call.receiver, read.receiver);
    assert.equal(call.callee.execution.instance.body, selected.key.execution.instance.body);
    const allocated = caller.mir.blocks.find(row => row.terminator.kind === "allocate-reference").terminator;
    assert.deepEqual(read.receiver, { kind: "place", place: allocated.destination });
  }
}

export async function checkReturningField() {
  for (const binding of ["let item:Box; item = make(choice);", "const item = make(choice);"]) {
    const input = await specimen("if (choice) item.flag = true; else item.flag = false;", binding);
    const { typed, account, actual, summaries } = await stage(input);
    const factory = factoryOf(summaries);
    const { cell, value, path } = factory.completionValues.find(row => row.kind === "cell");
    const projected = factory.arena.cells[cell];
    assert.equal(projected.role.path, path);
    assert.equal(projected.occurrence.source.kind, "write");
    assert.equal(factory.result, value);
    const [content] = factory.contentsOnReturn;
    assert.equal(content.target, cell);
    assert.equal(factory.contentsOnReturn.length, 1);
    assert.deepEqual(factory.contentsOnUnwind, []);
    assert.equal(projected.role.anchor.exit, "return");
    assert.equal(projected.role.anchor.value, value);
    const elected = succeed(publishHostProgram(input, typed, actual, account));
    const live = elected.modules.flatMap(module => module.bodies).filter(row => row.kind === "selected");
    assert.equal(live.some(body => body.mir.blocks.some(({ terminator }) => terminator.kind === "return"
      && terminator.value?.kind === "place" && body.mir.places[terminator.value.place].base.projection?.kind === "field")), true);
  }
}


export async function checkReturnedConstructionField() {
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box { constructor(public flag: boolean) {} }
    function make(flag: boolean): Box {
      new Box(!flag);
      return new Box(flag);
    }
    export function run(flag: boolean): boolean { const box = make(flag); return box.flag; }
  `, ["run"]);
  const { actual, summaries } = await stage(input);
  const summary = summaries.find(value =>
    value.completionValues.some(result => result.kind === "cell" && value.arena.cells[result.cell].occurrence.source?.kind === "application"));
  const decoded = structuredClone(summary);
  const candidate = decoded;
  const result = candidate.completionValues.find(row => row.kind === "cell");
  const cell = candidate.arena.cells[result.cell];
  assert.equal(cell.role.anchor.kind, "completion");
  assert.equal(cell.role.anchor.exit, "return");
  assert.equal(cell.role.anchor.value, candidate.result);
  const returned = candidate.arena.origins[candidate.result];
  const allocationAt = origin => {
    if (origin.kind !== "complete" || origin.includesAbsence || origin.producers.length !== 1) return null;
    const producer = candidate.arena.producers[candidate.arena.boundProducers[origin.producers[0]].producer];
    return producer.kind === "allocation" && producer.at.kind === "node" && producer.at.node.kind === "body" ? producer.at.node.value : null;
  };
  const allocated = allocationAt(returned);
  const peer = candidate.arena.origins.find(row => {
    const at = allocationAt(row);
    return at !== null && at.body === allocated.body && at.node !== allocated.node;
  });
  assert.equal(peer !== undefined, true);
  const mir = actual.mir.get(instanceKey(candidate.key.execution.instance));
  const call = mir.blocks[cell.occurrence.point.block].terminator;
  assert.equal(call.callee.kind, "construction");
  assert.deepEqual(allocated, call.tir);
}



export async function checkCrossedReferent() {
  const input = await specimen("let peer:Box; peer = new Box(); peer.flag = choice; item.flag = choice;", "const item = make(choice);");
  const { actual, summaries } = await stage(input);
  const factory = factoryOf(summaries);
  const decoded = structuredClone(factory);
  const candidate = decoded;
  const returned = candidate.arena.origins[candidate.result];
  const peer = candidate.arena.origins.find(row => row.id !== returned.id && row.kind === "complete" && !row.includesAbsence
    && row.producers.length === 1 && candidate.arena.producers[candidate.arena.boundProducers[row.producers[0]].producer].kind === "allocation");
  assert.equal(peer === undefined, false);
  assert.equal(returned.producers.length, 1);
  assert.notDeepEqual(returned.producers, peer.producers);
  const cell = candidate.completionValues.find(row => row.kind === "cell");
  assert.equal(cell.value, returned.id);
  assert.notEqual(cell.value, peer.id);
}



export async function checkCrossedProvided() {
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box { flag:boolean; }
    function make(choice:boolean = false):Box {
      let item:Box; item = new Box();
      if (choice) throw choice;
      item.flag = choice;
      return item;
    }
    export function use(flag:boolean):boolean {
      let first:Box; first = make(flag);
      let second:Box; second = make();
      return first.flag !== second.flag;
    }
  `, ["use"]);
  const { actual, typed, account, summaries } = await stage(input);
  const first = factoryOf(summaries);
  const executions = summaries.filter(value => value.key.kind === "body"
    && value.key.execution.instance.body === first.key.execution.instance.body);
  assert.deepEqual(executions.map(value => value.key.execution.provided).sort(), [0, 1]);
  for (const execution of executions) {
    assert.equal(execution.returns, true);
    assert.equal(execution.unwinds, true);
    assert.equal(execution.contentsOnReturn.length, 1);
    assert.deepEqual(execution.contentsOnUnwind, []);
  }
  const final = succeed(publishHostProgram(input, typed, actual, account));
  const calls = final.modules.flatMap(module => module.bodies).filter(row => row.kind === "selected")
    .flatMap(body => body.mir.blocks.map(block => block.terminator))
    .filter(row => row.kind === "call" && row.callee.kind === "direct"
      && row.callee.resolution.activation?.body === first.key.execution.instance.body);
  assert.deepEqual(calls.map(row => row.arguments[0].kind).toSorted(), ["omitted", "value"]);
  assert.equal(new Set(calls.map(row => row.destination)).size, 2, "the separate actual returned values do not alias");
}

export async function checkMissingWrite() {
  const input = await specimen("if (choice) item.flag = true;", "const item = make(choice);");
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "refused");
  assert.deepEqual(result.diagnostics.map(row => row.code.rendered), ["TSONIC_READ_BEFORE_INITIALIZATION"]);
}

export async function checkProjectedRoundCuts() {
  const input = await specimen("if (choice) item.flag = true; else item.flag = false;", "const item = make(choice);");
  const reached = await checkActualBodyRoundCuts(async () => {
    const { actual, summaries } = await stage(input);
    const factory = factoryOf(summaries);
    assert.equal(factory.contentsOnReturn.length, 1);
    assert.equal([...actual.mir.values()].some(body => body.places.some(row => row.base.kind === "place"
      && row.base.projection.kind === "field")), true);
  }, ({ tir }) => tir.root.kind === "Block");
  assert.deepEqual(reached.toSorted(), [["Block", 1], ["Block", 1]]);
}

export async function checkNullableNominalReturn() {
  const { readyModuleRoot, readyModuleStatements } = await import("./fixtures/chapter-syntax.mjs");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box { flag:boolean; }
    export function make(choice:boolean, explicitNull:boolean):Box | null | undefined {
      let item:Box; item = new Box(); item.flag = choice;
      if (choice) return item;
      if (explicitNull) return null;
      return undefined;
    }
  `, ["make"]);
  let captured;
  const reached = await checkActualBodyRoundCuts(() => {
    captured = observeAnalysis(() => analyzeHostProgram(input));
  }, ({ tir }) => tir.root.kind === "Block");
  const result = succeed(captured.result);
  assert.deepEqual(reached, [["Block", 2]]);
  const chapter = result.modules.find(module => module.module === input.snapshot.entryPoint);
  const declaration = readyModuleStatements(readyModuleRoot(chapter.tree))
    .find(node => node.kind === "FunctionDeclaration" && node.name.text === "make");
  const body = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner === declaration.tsonic.definition);
  const conversions = body.mir.blocks.flatMap(block => block.statements)
    .filter(row => row.kind === "assign" && row.value.kind === "convert");
  assert.deepEqual(conversions.map(row => row.value.operation.decision.operation.embedding.conversion).sort(),
    ["absence", "absence", "optional-injection"]);
  assert.equal(body.mir.constants.filter(row => row.value.kind === "literal" && row.value.value.kind === "absence").length, 1);
  const summary = captured.summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === body.instance.body);
  assert.equal(summary.returns, true);
  const origins = summary.arena.origins[summary.result];
  assert.equal(origins.kind, "complete");
  assert.equal(origins.includesAbsence, true);
  assert.deepEqual(origins.producers.map(id => summary.arena.producers[summary.arena.boundProducers[id].producer].kind), ["allocation"]);
  assert.deepEqual(summary.completionValues, []);

}

export function checkProducedNullableReturn(kind) {
  const produced = kind === "allocation" ? "new Box()" : "fresh()";
  const declaration = kind === "allocation" ? "" : "function fresh():Box { return new Box(); }";
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box { flag:boolean; }
    ${declaration}
    export function make(choice:boolean):Box | null {
      if (choice) return ${produced};
      return null;
    }
  `, ["make"]);
  const { result, summaries } = observeAnalysis(() => analyzeHostProgram(input));
  succeed(result);
  const summary = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body.includes(";make];function;0]"));
  assert.equal(summary.returns, true);
  const value = summary.arena.origins[summary.result];
  assert.equal(value.kind, "complete");
  assert.equal(value.includesAbsence, true);
  assert.deepEqual(value.producers.map(id => summary.arena.producers[summary.arena.boundProducers[id].producer].kind), [kind]);
  assert.deepEqual(summary.completionValues, []);
}

export function checkClassCompletionDefaults() {
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box { value?: string; }
    function create(fail: boolean): Box {
      if (fail) throw new Box();
      return new Box();
    }
    export function read(fail: boolean): string | undefined {
      try { const value = create(fail); return value.value; } catch (error) { throw error; }
    }
  `, ["read"]);
  const { result, summaries } = observeAnalysis(() => analyzeHostProgram(input));
  succeed(result);
  const chosen = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body.includes(";create];function;0]"));
  assert.ok(chosen);
  assert.deepEqual(chosen.completionValues, [
    { kind: "class-default", exit: "return", value: chosen.result, baseline: "absent" },
    { kind: "class-default", exit: "unwind", value: chosen.thrown, baseline: "absent" },
  ]);
  assert.notEqual(chosen.result, chosen.thrown);
  const placed = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body.includes(";read/value];initializer;0]"));
  assert.ok(placed);
  assert.deepEqual(placed.completionValues.filter(row => row.kind === "class-default").map(row => [row.exit, row.value, row.baseline]),
    [["return", placed.result, "absent"], ["unwind", placed.thrown, "absent"]]);
}
