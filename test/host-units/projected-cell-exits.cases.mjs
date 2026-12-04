import assert from "node:assert/strict";
import { accountFailure, createAccount } from "../../packages/host/dist/dataflow/index.js";
import { InvocationAccount } from "../../packages/host/dist/dataflow/account.js";
import { parseFacts, parseSummary, printFacts, printSummary, verifyFacts, verifySummary } from "../../packages/host/dist/ir-facts/index.js";
import { verifyCells } from "../../packages/host/dist/ir-facts/verify-cells.js";
import { instanceKey } from "../../packages/host/dist/ir-types/index.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { publishHostProgram } from "../../packages/host/dist/pipeline/publication.js";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { checkActualBodyRoundCuts } from "./fixtures/body-round-cuts.mjs";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { analyzeProjectedCellInput as stage, projectedCellInput } from "./fixtures/facts-verification.mjs";

const fixture = await loadFrontFixture();
const limits = { maximumWork: 1000000, maximumResultEntries: 1000000 };

const specimen = (store, binding) => projectedCellInput(fixture, store, binding);

function succeed(result) {
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  return result.value;
}

function factoryOf(summaries) {
  const selected = summaries.find(summary => summary.completionCells.some(result =>
    summary.arena.cells[result.cell]?.occurrence.source?.kind === "write"));
  assert.equal(selected !== undefined, true, "the actual factory publishes a result-relative cell");
  return selected;
}

function verifyCompleted(result) {
  assert.equal(result.kind, "complete");
  assert.deepEqual(result.violations.map(finding => finding.rule), []);
}

function possiblyAbsent(arena, id) {
  return { ...arena, origins: arena.origins.map(row => row.id === id ? { ...row, includesAbsence: true } : row) };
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
    const { actual, account, typed } = await stage(input);
    const selected = [...actual.summaries.values()].map(answer => answer.value).find(summary => !("kind" in summary)
      && summary.key.kind === "body" && actual.verification.types.signatures[summary.signature].kind === "construct");
    assert.equal(selected.returns, true);
    assert.equal(selected.unwinds, true);
    const owner = { kind: "summary", key: selected.key };
    const proof = actual.verification.projectedExitOf(owner);
    assert.equal(proof.length, 1);
    const expected = proof[0];
    const { id, role, occurrence } = expected.row;
    assert.equal(role.anchor.kind, "held");
    assert.equal(selected.arena.producers[selected.arena.boundProducers[role.anchor.producer].producer].kind, "receiver");
    assert.equal(occurrence.source.kind, "write");
    assert.equal(selected.arena.projections[role.path].projection.member.decision.key.value, "flag");
    assert.notEqual(expected.onReturn, null);
    assert.equal(expected.onUnwind !== null, writesBeforeEveryExit);
    assert.deepEqual(selected.contentsOnReturn, [{ target: id, value: expected.onReturn }]);
    assert.deepEqual(selected.contentsOnUnwind, writesBeforeEveryExit ? selected.contentsOnReturn : []);
    assert.deepEqual(selected.completionCells, []);
    const parsed = parseSummary(printSummary(selected));
    assert.equal(parsed.kind, "parsed");
    const resources = () => ({ account: createAccount(limits), conditionRefusal: { kind: "refused", diagnostics: [] } });
    verifyCompleted(verifySummary(parsed.value, actual.verification, resources()));
    const crossed = { ...parsed.value, contentsOnUnwind: writesBeforeEveryExit ? [] : parsed.value.contentsOnReturn };
    const refused = verifySummary(crossed, actual.verification, resources());
    assert.equal(refused.kind, "complete");
    assert.equal(refused.violations.some(finding => finding.rule === "summary-finite" && finding.site.cell === id), true);
    const program = succeed(publishHostProgram(input, typed, actual, account));
    const caller = program.modules.flatMap(module => module.bodies).find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
    const [facts] = caller.facts;
    const projected = facts.arena.cells.find(cell => cell.role.kind === "projected" && cell.occurrence.source.kind === "application");
    const { source, point } = projected.occurrence;
    const call = caller.mir.blocks[point.block].terminator;
    const read = caller.mir.blocks[call.next].terminator;
    assert.equal(call.callee.kind, "construction");
    assert.equal(read.callee.kind, "virtual");
    assert.deepEqual(call.receiver, read.receiver);
    assert.equal(source.cell, id);
    assert.equal(source.summary.execution.instance.body, selected.key.execution.instance.body);
    assert.equal(facts.arena.producers[facts.arena.boundProducers[projected.role.anchor.producer].producer].kind, "allocation");
  }
}

export async function checkReturningField() {
  for (const binding of ["let item:Box; item = make(choice);", "const item = make(choice);"]) {
    const input = await specimen("if (choice) item.flag = true; else item.flag = false;", binding);
    const { typed, account, actual } = await stage(input);
    const factory = factoryOf([...actual.summaries.values()].map(answer => answer.value).filter(value => !("kind" in value)));
    const owner = { kind: "summary", key: factory.key };
    const proof = actual.verification.projectedExitOf(owner);
    assert.equal(proof.length, 1);
    const { cell, value, path } = factory.completionCells[0];
    assert.equal(proof[0].row.id, cell);
    assert.equal(proof[0].row.role.path, path);
    assert.equal(proof[0].row.occurrence.source.kind, "write");
    assert.equal(factory.result, value);
    assert.deepEqual(factory.contentsOnReturn, [{ target: cell, value: proof[0].onReturn }]);
    assert.deepEqual(factory.contentsOnUnwind, []);
    const original = [...actual.facts.values()].find(facts => facts.execution === factory.key.execution);
    assert.equal(original !== undefined, true);
    const graph = actual.mir.get(instanceKey(original.execution.instance));
    const decoded = parseFacts(printFacts(original));
    assert.equal(decoded.kind, "parsed");
    assert.equal(decoded.value === original, false);
    verifyCompleted(verifyFacts(decoded.value, graph, actual.verification, createAccount(limits)));
    const decodedSummary = parseSummary(printSummary(factory));
    assert.equal(decodedSummary.kind, "parsed");
    const resources = () => ({ account: createAccount(limits), conditionRefusal: { kind: "refused", diagnostics: [] } });
    verifyCompleted(verifySummary(decodedSummary.value, actual.verification, resources()));
    const absentWitness = { ...actual.verification, projectedExitOf: () => null };
    assert.equal(verifySummary(decodedSummary.value, absentWitness, resources()).violations
      .some(row => row.rule === "summary-finite"), true);
    for (const changed of [
      { ...decodedSummary.value, contentsOnReturn: [] },
      { ...decodedSummary.value, contentsOnUnwind: decodedSummary.value.contentsOnReturn },
      { ...decodedSummary.value, completionCells: [] },
      { ...decodedSummary.value, arena: { ...decodedSummary.value.arena, cells: [] } },
    ]) {
      const refused = verifySummary(changed, actual.verification, resources());
      assert.equal(refused.kind, "complete");
      assert.equal(refused.violations.some(row => row.rule === "summary-finite"), true);
    }
    const preserved = decodedSummary.value;
    const other = preserved.arena.origins.find(row => row.kind === "complete" && row.producers.length === 0 && !row.includesAbsence);
    assert.equal(other === undefined, false);
    for (const altered of [
      { ...preserved, result: other.id },
      { ...preserved, returns: false },
      { ...preserved, arena: possiblyAbsent(preserved.arena, preserved.result) },
    ]) {
      const refused = verifySummary(altered, actual.verification, resources());
      assert.equal(refused.kind, "complete");
      assert.equal(refused.violations.some(row => row.rule === "summary-finite" && row.site.kind === "cell" && row.site.cell === cell), true);
    }
    const bodyProof = actual.verification.projectedExitOf({ kind: "body", execution: original.execution });
    const bodyCell = bodyProof[0].row;
    assert.equal(bodyCell.role.anchor.kind, "completion");
    assert.equal(bodyCell.role.anchor.exit, "return");
    const bodyAbsence = { ...decoded.value, arena: possiblyAbsent(decoded.value.arena, bodyCell.role.anchor.value) };
    const rejectedBody = verifyFacts(bodyAbsence, graph, actual.verification, createAccount(limits));
    assert.equal(rejectedBody.kind, "complete");
    assert.equal(rejectedBody.violations.some(row => row.rule === "cell-occurrence-resolves" && row.site.kind === "cell"
      && row.site.cell === bodyCell.id), true);
    const without = { ...decoded.value, origins: { ...decoded.value.origins, exitContents: { onReturn: [], onUnwind: [] } } };
    assert.equal(verifyFacts(without, graph, actual.verification, createAccount(limits)).violations
      .some(row => row.rule === "cell-role-resolves"), true);
    const elected = succeed(publishHostProgram(input, typed, actual, account));
    const final = factoryOf(elected.index.summaries);
    assert.equal(final === factory, false, "publication uses the paid final-domain image");
    assert.equal(final.arena.cells[final.completionCells[0].cell].role.path, path);
    const live = elected.modules.flatMap(module => module.bodies).filter(row => row.kind === "selected");
    assert.equal(live.some(body => body.facts.some(facts => facts.arena.cells.some(row => row.role.kind === "projected"
      && row.occurrence.source.kind === "application"))), true);
    assert.equal(live.some(body => body.facts.some(facts => facts.origins.reads.some(row =>
      body.mir.places[row.place]?.base.projection?.kind === "field"))), true);
  }
}

export async function checkPlacedFormalRead() {
  const width = 16;
  const formals = Array.from({ length: width - 1 }, (_, index) => `arg${index}: boolean`);
  const actuals = formals.map(() => "flag");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box {
      constructor(${formals.join(", ")}, public value: boolean) {}
      read(): boolean { return this.value; }
    }
    export function run(flag: boolean): boolean { return ((new Box(${actuals.join(", ")}, flag)).read)(); }
  `, ["run"]);
  const { actual } = await stage(input);
  const selected = [...actual.summaries.values()].map(answer => answer.value).find(summary => !("kind" in summary)
    && summary.key.kind === "body" && actual.verification.types.signatures[summary.signature].kind === "construct");
  assert.equal(selected.contentsOnReturn.length, 1);
  const owner = { kind: "summary", key: selected.key };
  const original = actual.verification.tirBody(selected.key.execution.instance);
  assert.equal(original.params.length, width);
  const run = maximumWork => {
    const account = createAccount({ ...limits, maximumWork });
    const reads = [];
    const params = [];
    for (const [index, formal] of original.params.entries())
      Object.defineProperty(params, index, { get() {
        reads.push({ index, work: InvocationAccount.stateOf(account).work });
        return formal;
      } });
    const observed = { ...original, params };
    const context = { ...actual.verification, tirBody(instance) {
      const tir = actual.verification.tirBody(instance);
      return tir === original ? observed : tir;
    } };
    const verify = () => verifyCells(selected.arena, owner, context, account);
    return { account, reads, verify, result: verify() };
  };
  const complete = run(limits.maximumWork);
  verifyCompleted(complete.result);
  assert.deepEqual(complete.reads.map(row => row.index), [width - 1]);
  const cut = run(complete.reads[0].work - 1);
  assert.deepEqual(cut.reads, []);
  const stop = accountFailure(cut.account);
  assert.notEqual(stop, null);
  assert.equal(cut.result === stop && cut.verify() === stop, true);
  assert.deepEqual(cut.reads, []);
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
  const { actual } = await stage(input);
  const summary = [...actual.summaries.values()].map(answer => answer.value).find(value => !("kind" in value)
    && value.completionCells.some(result => value.arena.cells[result.cell].occurrence.source?.kind === "application"));
  const decoded = parseSummary(printSummary(summary));
  assert.equal(decoded.kind, "parsed");
  const candidate = decoded.value;
  const [result] = candidate.completionCells;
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
  const resources = () => ({ account: createAccount(limits), conditionRefusal: { kind: "refused", diagnostics: [] } });
  verifyCompleted(verifySummary(candidate, actual.verification, resources()));
  const crossed = { ...candidate, arena: { ...candidate.arena, origins: candidate.arena.origins.map(row =>
    row === returned ? { ...row, producers: peer.producers } : row) } };
  const rejected = verifySummary(crossed, actual.verification, resources());
  assert.equal(rejected.kind, "complete");
  assert.equal(rejected.violations.some(row => row.rule === "summary-finite" && row.site.cell === cell.id
    && row.detail.length === 1 && row.detail[0].kind === "text"
    && row.detail[0].value === "A projected cell retains its independent completed binding and actual qualified store or application."), true);
}

export async function checkCrossedReferent() {
  const input = await specimen("let peer:Box; peer = new Box(); peer.flag = choice; item.flag = choice;", "const item = make(choice);");
  const { actual } = await stage(input);
  const factory = factoryOf([...actual.summaries.values()].map(answer => answer.value).filter(value => !("kind" in value)));
  const decoded = parseSummary(printSummary(factory));
  assert.equal(decoded.kind, "parsed");
  const candidate = decoded.value;
  const returned = candidate.arena.origins[candidate.result];
  const peer = candidate.arena.origins.find(row => row.id !== returned.id && row.kind === "complete" && !row.includesAbsence
    && row.producers.length === 1 && candidate.arena.producers[candidate.arena.boundProducers[row.producers[0]].producer].kind === "allocation");
  assert.equal(peer === undefined, false);
  assert.equal(returned.producers.length, 1);
  assert.notDeepEqual(returned.producers, peer.producers);
  const forged = { ...candidate, arena: { ...candidate.arena, origins: candidate.arena.origins.map(row =>
    row === returned ? { ...row, producers: peer.producers } : row === peer ? { ...row, producers: returned.producers } : row) } };
  const refusal = { account: createAccount(limits), conditionRefusal: { kind: "refused", diagnostics: [] } };
  const result = verifySummary(forged, actual.verification, refusal);
  assert.equal(result.kind, "complete");
  assert.equal(result.violations.some(row => row.rule === "summary-finite" && row.site.kind === "cell"
    && row.site.cell === factory.completionCells[0].cell), true);
}

export async function checkProjectedWorkStop() {
  const { actual } = await stage(await specimen("item.flag = choice;", "const item = make(choice);"));
  const factory = factoryOf([...actual.summaries.values()].map(answer => answer.value).filter(value => !("kind" in value)));
  const owner = { kind: "summary", key: factory.key };
  const run = cuts => {
    const account = createAccount({ ...limits, ...cuts });
    const cells = [];
    const prefix = [];
    for (let position = 0; position < factory.arena.cells.length; position += 1)
      Object.defineProperty(cells, position, { get() {
        const { work, entries } = InvocationAccount.stateOf(account);
        prefix.push({ work, entries });
        return factory.arena.cells[position];
      } });
    const published = { ...factory.arena, cells };
    const verification = verifyCells(published, owner, actual.verification, account);
    return { account, published, prefix, verification };
  };
  const first = run({});
  verifyCompleted(first.verification);
  assert.equal(first.prefix.length, 1);
  const [{ work, entries }] = first.prefix;
  for (const cuts of [{ maximumWork: work - 1 }, { maximumResultEntries: entries - 1 }]) {
    const cut = run(cuts);
    assert.deepEqual(cut.prefix, []);
    assert.equal(cut.verification === accountFailure(cut.account), true);
    assert.equal(verifyCells(cut.published, owner, actual.verification, cut.account) === cut.verification, true);
    assert.deepEqual(cut.prefix, []);
  }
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
  const { actual, typed, account } = await stage(input);
  const summaries = [...actual.summaries.values()].map(answer => answer.value).filter(value => !("kind" in value));
  const first = factoryOf(summaries);
  const executions = summaries.filter(value => value.key.kind === "body"
    && value.key.execution.instance.body === first.key.execution.instance.body);
  assert.deepEqual(executions.map(value => value.key.execution.provided).sort(), [0, 1]);
  for (const execution of executions) {
    assert.equal(execution.returns, true);
    assert.equal(execution.unwinds, true);
    assert.equal(execution.contentsOnReturn.length, 1);
    assert.deepEqual(execution.contentsOnUnwind, []);
    const other = executions.find(value => value !== execution);
    const foreign = actual.verification.projectedExitOf({ kind: "summary", key: other.key });
    const crossed = { ...actual.verification, projectedExitOf: () => foreign };
    const rejected = verifySummary(execution, crossed,
      { account: createAccount(limits), conditionRefusal: { kind: "refused", diagnostics: [] } });
    assert.equal(rejected.kind, "complete");
    assert.equal(rejected.violations.some(row => row.rule === "summary-finite"), true);
  }
  const final = succeed(publishHostProgram(input, typed, actual, account));
  const projections = final.modules.flatMap(module => module.bodies).filter(row => row.kind === "selected")
    .flatMap(body => body.facts).flatMap(facts => facts.arena.cells)
    .filter(cell => cell.role.kind === "projected" && cell.role.anchor.kind === "held");
  assert.equal(new Set(projections.map(cell => cell.occurrence.source.summary.execution.provided)).size, 2);
  assert.equal(new Set(projections.map(cell => cell.role.anchor.producer)).size, 2, "the separate actual returned values do not alias");
}

export async function checkMissingWrite() {
  const input = await specimen("if (choice) item.flag = true;", "const item = make(choice);");
  assert.throws(() => analyzeHostProgram(input),
    error => (error.cause?.message ?? error.message).includes("A returned reference field needs its actual completed projected exit contents."));
}

export async function checkProjectedRoundCuts() {
  const input = await specimen("if (choice) item.flag = true; else item.flag = false;", "const item = make(choice);");
  const reached = await checkActualBodyRoundCuts(async () => {
    const { actual } = await stage(input);
    const factory = factoryOf([...actual.summaries.values()].map(answer => answer.value).filter(value => !("kind" in value)));
    assert.equal(factory.contentsOnReturn.length, 1);
    assert.equal([...actual.facts.values()].some(facts => facts.arena.cells.some(row =>
      row.role.kind === "projected" && row.occurrence.source.kind === "application")), true);
  }, ({ tir }) => tir.root.kind === "Block");
  assert.deepEqual(reached.toSorted(), [["Block", 1], ["Block", 1]]);
}

export async function checkNullableNominalReturn() {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { verifyTir: verifyTirOperation } = await import("../../packages/host/dist/ir-tir/index.js");
  const { readyModuleRoot, readyModuleStatements } = await import("./fixtures/chapter-syntax.mjs");
  const { tirFixtureBodyVerifier } = await import("./fixtures/typed-occurrence-witnesses.mjs");
  const verifyTir = await tirFixtureBodyVerifier(verifyTirOperation);
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box { flag:boolean; }
    export function make(choice:boolean, explicitNull:boolean):Box | null | undefined {
      let item:Box; item = new Box(); item.flag = choice;
      if (choice) return item;
      if (explicitNull) return null;
      return undefined;
    }
  `, ["make"]);
  let result;
  const reached = await checkActualBodyRoundCuts(() => {
    result = succeed(analyzeHostProgram(input));
  }, ({ tir }) => tir.root.kind === "Block");
  assert.deepEqual(reached, [["Block", 2]]);
  const chapter = result.modules.find(module => module.module === input.snapshot.entryPoint);
  const declaration = readyModuleStatements(readyModuleRoot(chapter.tree))
    .find(node => node.kind === "FunctionDeclaration" && node.name.text === "make");
  const body = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner === declaration.tsonic.definition);
  const conversions = body.mir.blocks.flatMap(block => block.statements)
    .filter(row => row.kind === "assign" && row.value.kind === "convert");
  assert.deepEqual(conversions.map(row => row.value.operation.decision.operation.embedding.conversion).sort(),
    ["absence", "absence", "union-injection"]);
  assert.equal(body.mir.constants.filter(row => row.value.kind === "literal" && row.value.value.kind === "absence").length, 1);
  const summary = result.index.summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === body.instance.body);
  assert.equal(summary.returns, true);
  const origins = summary.arena.origins[summary.result];
  assert.equal(origins.kind, "complete");
  assert.equal(origins.includesAbsence, true);
  assert.deepEqual(origins.producers.map(id => summary.arena.producers[summary.arena.boundProducers[id].producer].kind), ["allocation"]);
  assert.deepEqual(summary.completionCells, []);

  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const verifier = typed.value.verifierOf(input.snapshot.entryPoint);
  const candidate = verifier.module.bodies.find(row => row.bindings.kind === "instantiated" && row.owner === body.tir.owner);
  const present = candidate.root.statements.nodes.find(node => node.kind === "IfStatement").thenStatement.expression;
  const original = present.tsonic;
  const { operation: selected } = original.conversion;
  const operation = selected.decision.operation;
  const { proof } = operation.embedding;
  const [step] = proof.steps;
  assert.deepEqual(verifyTir(verifier, candidate), []);
  present.tsonic = { ...original, conversion: { ...original.conversion, operation: { ...selected,
    decision: { ...selected.decision, operation: { ...operation, embedding: { ...operation.embedding,
      proof: { ...proof, steps: [{ ...step, to: { ...step.to, root: { kind: "item", value: { owner: candidate.owner, node: present.id } } } }] },
    } } },
  } } };
  try {
    const crossed = verifyTir(verifier, candidate);
    assert.equal(crossed.some(row => row.rule === "operation-type" && row.site.node === present.id
      && row.detail.some(detail => detail.value === "an optional reference return must retain the actual checked operand and result annotation")), true);
  } finally {
    present.tsonic = original;
  }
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
  const result = succeed(analyzeHostProgram(input));
  const summary = result.index.summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body.includes(";make];function;0]"));
  assert.equal(summary.returns, true);
  const value = summary.arena.origins[summary.result];
  assert.equal(value.kind, "complete");
  assert.equal(value.includesAbsence, true);
  assert.deepEqual(value.producers.map(id => summary.arena.producers[summary.arena.boundProducers[id].producer].kind), [kind]);
  assert.deepEqual(summary.completionCells, []);
}
