import assert from "node:assert/strict";
import { readyModuleStatements } from "./chapter-syntax.mjs";
import { analysisInput } from "./front/analysis-input.mjs";
import { loadFrontFixture } from "./front/checked-module.mjs";
import { observeAnalysis } from "./analysis-observations.mjs";

function summariesOf(summaries, summaryKey) {
  return new Map(summaries.map(summary => [summaryKey(summary.key), summary]));
}

export async function checkSelectedStaticExposure() {
  const fixture = await loadFrontFixture();
  const { analyzeHostProgram } = await import("../../../packages/host/dist/pipeline/index.js");
  const { summaryKey } = await import("../../../packages/host/dist/ir-facts/index.js");
  const input = analysisInput(fixture, "sdk-minimal");
  const moduleOf = name => fixture.moduleOf(fixture.packageOf("/project"), `src/${name}.ts`);
  const request = { module: moduleOf("api"), name: "exposed" };
  const snapshot = (declaration, exposed) => fixture.projectSnapshot({ sourceFiles: {
    "main.ts": "export const start: boolean = true; export function run(value: boolean): boolean { return value; } run(start);",
    "api.ts": "export { selected as exposed } from './provider.js';",
    "provider.ts": declaration,
  }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }], externalEntries: exposed ? [request] : [] });
  for (const declaration of ["export const selected: boolean = true;", "export let selected: boolean | undefined;"]) {
    const { result: current, summaries } = observeAnalysis(() => analyzeHostProgram({ ...input, snapshot: snapshot(declaration, true) }));
    assert.equal(current.kind, "ok", JSON.stringify(current.diagnostics));
    const { index } = current.value;
    const initialization = index.initialization;
    const [selection] = initialization.external;
    const [reference] = selection.storage;
    const [definition] = selection.definitions;
    assert.deepEqual({ module: selection.module, name: selection.name }, request);
    assert.equal(fixture.ids.decodeDefId(definition).value.module, moduleOf("provider"));
    assert.equal(reference.definition, definition);
    const summary = summaries.find(row => row.key.kind === "body" && initialization.modules.includes(row.key.execution)
      && row.arena.cells.some(cell => cell.role.kind === "static" && cell.role.declaration === reference));
    const cell = summary.arena.cells.find(row => row.role.kind === "static" && row.role.declaration === reference);
    assert.equal(summary.contentsOnReturn.some(row => row.target === cell.id), true);
    assert.deepEqual(initialization.entries, []);
  }

  const unwritten = "export let selected: boolean;";
  const refused = analyzeHostProgram({ ...input, snapshot: snapshot(unwritten, true) });
  assert.equal(refused.kind, "refused");
  const diagnostic = refused.diagnostics.find(row => row.code.kind === "host"
    && row.code.name === "TSONIC_STATIC_READ_BEFORE_INITIALIZATION");
  assert.equal(diagnostic?.message, "Exported static storage is not initialized on the returning module plan.");
  assert.equal(diagnostic?.site.kind, "source");
  const { result: hidden, summaries: hiddenEffects } = observeAnalysis(() => analyzeHostProgram({ ...input,
    snapshot: { ...snapshot(unwritten, false), entryPoint: moduleOf("provider") } }));
  assert.equal(hidden.kind, "ok", JSON.stringify(hidden.diagnostics));
  const hiddenLookup = summariesOf(hiddenEffects, summaryKey);
  const hiddenModule = hidden.value.index.initialization.modules[0];
  const hiddenSummary = hiddenLookup.get(summaryKey({ kind: "body", execution: hiddenModule }));
  assert.deepEqual(hiddenSummary.initialization.cells, [0]);
  assert.deepEqual(hiddenSummary.contentsOnReturn, []);

  const callable = analyzeHostProgram({ ...input,
    snapshot: snapshot("export function selected(): boolean { return true; }", true) });
  assert.equal(callable.kind, "ok", JSON.stringify(callable.diagnostics));
  const { index: callableIndex } = callable.value;
  const [callableEntry] = callableIndex.initialization.external;
  assert.deepEqual({ module: callableEntry.module, name: callableEntry.name }, request);
  assert.deepEqual(callableEntry.storage, []);
  assert.equal(callableIndex.initialization.entries.length, 1);
}

export async function checkRepeatedStaticInitialization() {
  const front = await loadFrontFixture();
  const { analyzeHostProgram } = await import("../../../packages/host/dist/pipeline/index.js");
  const { proveInitialization } = await import("../../../packages/host/dist/analyses/body/index.js");
  const { createAccount, accountFailure } = await import("../../../packages/host/dist/dataflow/index.js");
  const { InvocationAccount } = await import("../../../packages/host/dist/dataflow/account.js");
  const { admitSummaryIdentity, summaryKey, staticInitializationOf } = await import("../../../packages/host/dist/ir-facts/index.js");
  const source = 'import { set } from "./provider.js"; export const result: boolean = set(true);';
  const snapshot = front.projectSnapshot({ sourceFiles: { "main.ts": source,
    "provider.ts": "export let state: boolean = false; export function set(value: boolean): boolean { return state = value; }" },
    libraries: [{ name: "lib.es5.d.ts", text: front.sdk.barebonesLibContent }] });
  const input = { ...analysisInput(front, "sdk-minimal", source), snapshot };
  const { result: outcome, summaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(outcome.kind, "ok", JSON.stringify(outcome.diagnostics));
  const { index } = outcome.value;
  const plan = index.initialization;
  assert.equal(plan.modules.length, 2);
  assert.deepEqual(plan.external, []);
  assert.deepEqual(plan.entries, []);
  const lookup = summariesOf(summaries, summaryKey);
  const conditionRefusal = { kind: "refused", diagnostics: [] };
  const maximumConditionAlternatives = input.limits.analyses.maximumConditionAlternatives;
  const keyOf = execution => summaryKey({ kind: "body", execution });
  const priorWrites = new Set();
  const effects = plan.modules.map(execution => {
    const account = createAccount(input.limits.dataflow);
    const result = staticInitializationOf(lookup.get(keyOf(execution)),
      key => priorWrites.has(key), { account, eventCount: 0, maximumConditionAlternatives, refusal: conditionRefusal }, "module");
    assert.equal(result.kind, "complete");
    assert.equal(result.value.kind, "bound");
    assert.deepEqual(result.value.unmet, []);
    for (const key of result.value.writes) priorWrites.add(key);
    return { writes: result.value.writes, entries: InvocationAccount.stateOf(account).entries };
  });
  const [provider, entry] = effects;
  assert.equal(provider.writes.length, 1);
  assert.equal(entry.writes.length, 2);
  assert.equal(entry.writes.includes(provider.writes[0]), true);
  assert.equal(priorWrites.size, 2);
  const orderedEntries = effects.reduce((total, effect) => total + effect.entries, 1 + priorWrites.size);
  const identities = createAccount(input.limits.dataflow);
  for (const execution of plan.modules) assert.equal(admitSummaryIdentity({ kind: "body", execution }, identities), null);
  const identityEntries = InvocationAccount.stateOf(identities).entries;
  const proof = account => proveInitialization({ account, unit: { query: "initializationProof", key: [] },
    maximumConditionAlternatives, conditionRefusal, originOf: () => assert.fail("No diagnostic origin is required."),
    summaryOf: key => ({ unit: { query: "summaryOf", key: [summaryKey(key)] }, value: lookup.get(summaryKey(key)) }),
  }, { modules: plan.modules, entries: plan.entries, storage: [] });
  const proved = proof(createAccount(input.limits.dataflow));
  assert.equal(proved.kind, "complete");
  assert.deepEqual(proved.value.value, { modules: plan.modules, entries: plan.entries });
  for (const [run, exact] of [[proof, orderedEntries + 2 * identityEntries + 8]]) {
    const enough = createAccount(input.limits.dataflow);
    const expected = run(enough);
    assert.equal(expected.kind, "complete");
    assert.equal(InvocationAccount.stateOf(enough).entries, exact);
    const exactAccount = createAccount({ ...input.limits.dataflow, maximumResultEntries: exact });
    assert.deepEqual(run(exactAccount), expected);
    const oneUnder = createAccount({ ...input.limits.dataflow, maximumResultEntries: exact - 1 });
    const stop = run(oneUnder);
    assert.deepEqual(stop, { kind: "resource-limit", dimension: "result-entries", maximum: exact - 1 });
    assert.equal(stop === accountFailure(oneUnder), true);
  }
}

export async function checkInterruptedModuleInitialization() {
  const fixture = await loadFrontFixture();
  const { analyzeHostProgram } = await import("../../../packages/host/dist/pipeline/index.js");
  const { summaryKey } = await import("../../../packages/host/dist/ir-facts/index.js");
  const input = analysisInput(fixture, "sdk-minimal");
  const provider = fixture.moduleOf(fixture.packageOf("/project"), "src/provider.ts");
  const mainText = "import './provider.js'; export let unset: boolean; export const read: boolean = unset;";
  const run = providerText => observeAnalysis(() => analyzeHostProgram({ ...input, snapshot: fixture.projectSnapshot({ sourceFiles: {
    "main.ts": mainText, "provider.ts": providerText,
  }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] }) }));
  const { result, summaries } = run("throw false; export const unreachable: boolean = true;");
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const { index, modules } = result.value;
  const [first, later] = index.initialization.modules;
  assert.equal(index.initialization.modules.length, 2);
  const lookup = summariesOf(summaries, summaryKey);
  const summaryOf = execution => lookup.get(summaryKey({ kind: "body", execution }));
  const firstBody = modules.find(module => module.module === provider).bodies
    .find(body => body.kind === "selected" && body.instance.body === first.instance.body);
  assert.ok(firstBody);
  const main = index.initialization.entry;
  assert.equal(modules.find(module => module.module === main).bodies
    .some(body => body.kind === "selected" && body.instance.body === later.instance.body), true);
  const [thrown] = readyModuleStatements(firstBody.tir.root);
  assert.equal(thrown.kind, "ThrowStatement");
  assert.equal(thrown.expression.kind, "FalseKeyword");
  assert.deepEqual(firstBody.mir.blocks.map(block => block.terminator.kind), ["throw"]);
  assert.equal(summaryOf(first).returns, false);
  assert.equal(summaryOf(first).unwinds, true);
  assert.equal(summaryOf(later).initialization.points.some(point => point.kind === "need"), true);
  const { result: returning } = run("export const flag: boolean = true;");
  assert.equal(returning.kind, "refused");
  assert.equal(returning.diagnostics.length, 1);
  const [diagnostic] = returning.diagnostics;
  assert.equal(diagnostic.code.name, "TSONIC_STATIC_READ_BEFORE_INITIALIZATION");
  assert.deepEqual(diagnostic.site, { kind: "source", origin: { module: main, start: mainText.lastIndexOf("unset"), length: 5, derived: [] } });

  const providerText = "export let unseen: boolean; throw unseen;";
  const { result: thrownRead } = run(providerText);
  assert.equal(thrownRead.kind, "refused");
  assert.equal(thrownRead.diagnostics.length, 1);
  assert.equal(thrownRead.diagnostics[0].code.name, "TSONIC_STATIC_READ_BEFORE_INITIALIZATION");
  assert.deepEqual(thrownRead.diagnostics[0].site,
    { kind: "source", origin: { module: provider, start: providerText.lastIndexOf("unseen"), length: 6, derived: [] } });
}
