import { instanceKey } from "../../packages/host/dist/ir-types/index.js";
import { admitFixtureTable } from "./fixtures/types-construction.mjs";
import { createAccount, remainingWork, chargeWork, accountFailure } from "../../packages/host/dist/dataflow/index.js";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { Session } from "node:inspector";
import { basename, resolve } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { checkCoverage } from "../architecture/host/coverage.mjs";
import { parseSources } from "../architecture/host/import-graph.mjs";
import { checkInterruptedModuleInitialization, checkRepeatedStaticInitialization, checkSelectedStaticExposure } from "./fixtures/program-static-exposure.mjs";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const runtimeNames = [
  "canonical-phase",
  "canonical-syntax",
  "chapter-projection",
  "index",
  "instantiate-construction",
  "instantiate-phase",
  "instantiate-syntax",
  "instantiate-tir",
  "instantiate",
  "member-image",
  "program-values",
  "syntax-arena",
  "specialization-work",
  "work",
];
const typeOnlyNames = ["canonical-types", "contract", "data", "work-data"];
const sourceFiles = [...typeOnlyNames, ...runtimeNames].map(name => `packages/host/src/ir-program/${name}.ts`);
const runtimeFiles = runtimeNames.map(name => resolve(repository, `packages/host/dist/ir-program/${name}.js`));
const session = new Session();
const post = (method, parameters = {}) => new Promise((done, reject) => {
  session.post(method, parameters, (error, result) => error === null ? done(result) : reject(error));
});
assert.equal(process.env.TSONIC_TEST_ADMISSION !== undefined, true, "the owner requires aggregate admission before loading product fixtures");
session.connect();
await post("Debugger.enable");
await post("Profiler.enable");
await post("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
const { createInstantiationMeter, ProgramWork } = await import("../../packages/host/dist/ir-program/work.js");
let product;
let typeProduct;

before(async () => {
  assert.equal(process.env.TSONIC_TEST_ADMISSION !== undefined, true, "own whole unit requires aggregate admission");
  product = await import("../../packages/host/dist/ir-program/index.js");
  typeProduct = await import("../../packages/host/dist/ir-types/index.js");
});

test("Program verifies a real externally selected static cell", checkSelectedStaticExposure);

test("specialization binds only the selected declaration and Self, not an equally named nested or peer binder", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { createBindingLookup, createProjectionInventory, drainProjectionInventory, prepareBindingsProjection } =
    await import("../../packages/host/dist/ir-program/program-values.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    export interface Box<T> { use<T>(value:T):T; }
    export interface Peer<T> { use<T>(value:T):T; }
    export type Left = Box<boolean>;
    export type Right = Peer<boolean>;
  `);
  const source = captureSourceBarrier(input);
  assert.equal(source.kind, "ok");
  const checked = source.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [box, peer, left, right] = checked.tree.statements.nodes;
  const parameter = node => node.typeParameters.nodes[0].tsonic.parameter.declaration;
  const captured = { kind: "rigid", parameter: parameter(box) };
  const nested = { kind: "rigid", parameter: parameter(box.members.nodes[0]) };
  const peerParameter = { kind: "rigid", parameter: parameter(peer) };
  const self = { kind: "rigid", owner: box.tsonic.definition };
  const peerSelf = { kind: "rigid", owner: peer.tsonic.definition };
  const original = { methodBindings: [nested], classBindings: [peerParameter], capturedBindings: [captured], selfBindings: [self, peerSelf] };
  const boxType = left.type.tsonic.type.value;
  const peerType = right.type.tsonic.type.value;
  const actualType = fixture.types.readType(source.value.types, boxType).arguments[0];
  assert.equal(fixture.types.readType(source.value.types, peerType).arguments[0], actualType);
  assert.notEqual(boxType, peerType);
  assert.notEqual(captured.parameter, nested.parameter);
  for (const [selected, receiver, ownerType] of [[captured, self, boxType], [peerParameter, peerSelf, peerType]]) {
    const binding = { ...selected, kind: "bound", type: actualType };
    const owner = { ...receiver, kind: "bound", type: ownerType };
    const meter = createInstantiationMeter(input.limits.instantiation);
    const lookup = createBindingLookup(meter, { classBindings: [binding], methodBindings: [], capturedBindings: [], selfBindings: [owner] });
    assert.equal(lookup.kind, "complete");
    const scan = createProjectionInventory(meter, lookup.lookup, message => assert.fail(message), null);
    const prepared = prepareBindingsProjection(scan, original);
    assert.equal(prepared.kind, "copied");
    assert.equal(drainProjectionInventory(scan), null);
    const actual = prepared.value({ type: type => type, signature: () => assert.fail("bindings have no signature operand") });
    assert.equal(actual.methodBindings[0] === nested, true);
    assert.deepEqual(actual.classBindings, [selected === peerParameter ? binding : peerParameter]);
    assert.deepEqual(actual.capturedBindings, [selected === captured ? binding : captured]);
    assert.deepEqual(actual.selfBindings, [receiver === self ? owner : self, receiver === peerSelf ? owner : peerSelf]);
    assert.equal(original.capturedBindings[0].kind, "rigid");
    assert.equal(original.selfBindings[0].kind, "rigid");
  }
});
test("Program verifies the module prefix that can execute before an authored throw", checkInterruptedModuleInitialization);
test("module initialization proof and Program only retain each initialized static once", checkRepeatedStaticInitialization);
test("Program retains the original type-only star and retains native static and intrinsic resolutions", async () => {
  const { loadFrontFixture } = await import("./fixtures/front/checked-module.mjs");
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { checkedSourceViews } = await import("../../packages/host/dist/pipeline/checked-inputs.js");
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal");
  input.snapshot = fixture.projectSnapshot({ sourceFiles: {
    "main.ts": "export * from './types.js';",
    "types.ts": "export type * from './provider.js';",
    "values.ts": "export * from './provider.js'; import { state as current } from './provider.js'; "
      + "export function fromAlias(): boolean { return current; }",
    "provider.ts": "export const state: boolean = true; export function stored(): boolean { return state; } "
      + "export function absent(): undefined { return undefined; }",
  }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const source = captureSourceBarrier(input);
  assert.equal(source.kind, "ok");
  const published = analyzeHostProgram(input);
  assert.equal(published.kind, "ok", JSON.stringify(published.diagnostics));
  const { index, modules } = published.value;
  const moduleOf = name => fixture.moduleOf(fixture.packageOf("/project"), `src/${name}.ts`);
  const checkedOf = name => source.value.modules.find(row => row.module.module === moduleOf(name)).module;
  const views = checkedSourceViews(source.value.modules);
  const main = index.modules.find(row => row.module === moduleOf("main"));
  const exported = main.exports.find(row => row.name === "stored");
  assert.equal(views.nodeOf(exported.typeOnlyStar) === checkedOf("types").tree.statements.nodes[0], true);
  const runtime = checkedOf("values");
  const runtimeStar = runtime.tree.statements.nodes[0];
  const execution = runtime.bodies.find(body => body.root === runtime.tree);
  const authoredValue = { kind: "body", value: { body: execution.body, node: runtimeStar.id } };
  assert.equal(views.nodeOf(authoredValue) === runtimeStar, true);
  assert.equal(runtimeStar.isTypeOnly, false);
  const provider = modules.find(row => row.module === moduleOf("provider"));
  const consumer = modules.find(row => row.module === moduleOf("values"));
  const resolution = module => module.tree.root.statements.nodes
    .find(slot => slot.kind === "ready-callable" && slot.node.name.text === "fromAlias")
    .node.body.statements.nodes[0].expression.tsonic.resolution;
  const selected = resolution(consumer);
  assert.equal(selected.kind, "static");
  assert.deepEqual(selected.aliases, checkedOf("values").bindings.map(binding => binding.occurrence));
  assert.equal(selected.aliases.length, 1);
  const returned = name => provider.tree.root.statements.nodes
    .find(slot => slot.kind === "ready-callable" && slot.node.name.text === name)
    .node.body.statements.nodes[0].expression.tsonic.resolution;
  assert.equal(returned("stored").kind, "static");
  assert.deepEqual(returned("absent"), { kind: "intrinsic-value", intrinsic: "undefined" });
});

test("Program distinguishes bodyless callable and noncallable index formals from an executing formal", async () => {
  const { loadFrontFixture } = await import("./fixtures/front/checked-module.mjs");
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal",
    "export interface Table { lookup(key: string): boolean; [key: number]: boolean; } "
    + "export function read(key: boolean): boolean { return key; }", ["read"]);
  const program = analyzeHostProgram(input);
  assert.equal(program.kind, "ok", JSON.stringify(program.diagnostics));
  const { index, modules } = program.value;
  const main = modules.find(module => module.module === input.snapshot.entryPoint);
  const record = index.modules.find(module => module.module === main.module);
  const [tableSlot, readSlot] = main.tree.root.statements.nodes;
  assert.deepEqual([tableSlot.kind, readSlot.kind], ["ready-statement", "ready-callable"]);
  const { node: table } = tableSlot;
  const { node: read } = readSlot;
  const [method, indexed] = table.members.nodes;
  assert.deepEqual([method.kind, indexed.kind, read.kind], ["MethodSignature", "IndexSignature", "FunctionDeclaration"]);
  const formals = [method, indexed, read].map(node => node.parameters.nodes[0]);
  assert.deepEqual(formals.map(formal => [formal.tsonic.local === null, formal.tsonic.passing]),
    [[true, "by-value"], [true, null], [false, "by-value"]]);
  assert.equal(new Set(formals.map(formal => formal.tsonic.declaration)).size, formals.length);
  for (const formal of formals)
    assert.equal(record.items.some(row => row.definition === formal.tsonic.declaration && row.node === formal.id), true);
  const executions = main.bodies.filter(body => body.kind === "selected");
  assert.deepEqual(executions.map(body => body.tir.root.kind).sort(), ["Block", "SourceFile"]);
  assert.equal(formals[2].tsonic.local.body, executions.find(body => body.tir.root.kind === "Block").instance.body);
});

test("ir-program public values are exactly its locked ports", () => {
  assert.deepEqual(Object.keys(product).sort(), [
    "createSpecializationWork", "specializeTir", "tirReadyReadAdmission",
  ].sort());
});

test("paid generic body projection rejects a crossed real placement and never reads past an original stop", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `function echo<T>(value:T):T { return value; }
export function first(value:boolean):boolean { return echo(value); }
export function second(value:string):string { return echo<string>(value); }`, ["first", "second"]);
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok");
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, checked.value, account);
  assert.equal(typed.kind, "ok");
  const bodies = [...typed.value.bodies.values()];
  const template = bodies.find(body => body.bindings.kind === "parametric" && body.lexicalBindings.methodBindings.length === 1);
  const choices = bodies.filter(body => body.body === template.body && body.bindings.kind === "instantiated");
  assert.equal(choices.length, 2);
  const instanceOf = body => ({ body: body.body, bindings: body.bindings });
  const instance = instanceOf(choices[0]);
  const original = typed.value.placedSignatureByKey(instanceKey(instanceOf(template)));
  const selected = typed.value.placedSignatureByKey(instanceKey(instance));
  const crossed = typed.value.placedSignatureByKey(instanceKey(instanceOf(choices[1])));
  const resources = product.createSpecializationWork(input.limits.instantiation, account);
  const evidence = { replay: () => assert.fail("a substitution-ready body does not request candidate replay"),
    embedding: () => assert.fail("a substitution-ready body does not request embedding replay"),
    checkedDefaultOf: () => assert.fail("a body with no authored defaults does not request a checked root"), members: null };
  const specialize = (placement, resources) =>
    product.specializeTir(template, instance, placement, typed.value.source.types, resources, evidence);
  assert.throws(() => product.specializeTir(template, instance, { kind: "endpoint", template: original, selected },
    typed.value.source.types, resources), /actual substitution-ready template and placed signature/u);
  assert.throws(() => specialize({ kind: "endpoint", template: original, selected: crossed }, resources),
    /actual substitution-ready template and placed signature/u);
  const placement = { kind: "endpoint", template: original, selected };
  const complete = specialize(placement, resources);
  assert.equal(complete.kind, "complete");
  assert.deepEqual(complete.defaults, []);
  assert.deepEqual(complete.value, choices[0]);
  assert.notStrictEqual(complete.value.root, choices[0].root);
  assert.equal(complete.value.bindings === instance.bindings, true);
  const exhausted = createAccount({ ...input.limits.dataflow, maximumWork: 0 });
  const stopped = product.createSpecializationWork(input.limits.instantiation, exhausted);
  const poison = { get body() { assert.fail("a stopped projection reads no source body"); } };
  const refusal = product.specializeTir(poison, instance, placement, typed.value.source.types, stopped, evidence);
  assert.equal(refusal.kind === "resource-limit" && refusal === accountFailure(exhausted), true);
  assert.strictEqual(product.specializeTir(poison, instance, placement, typed.value.source.types, stopped, evidence), refusal);
});

test("specialization admits the actual Checked default without pulling the template's ready child", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    function pick<T>(value:T, other:T=value):T { return other; }
    export function run(value:boolean):boolean { return pick(value,value); }
  `, ["run"]);
  const source = captureSourceBarrier(input);
  assert.equal(source.kind, "ok");
  const typed = typeSourceBarrier(input, source.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok");
  const bodies = [...typed.value.bodies.values()];
  const template = bodies.find(body => body.bindings.kind === "parametric" && body.params.length === 2);
  const selected = bodies.find(body => body.bindings.kind === "instantiated" && body.body === template.body);
  const sourceSlot = template.params[1].initializer;
  const checkedSlot = selected.params[1].initializer;
  assert.equal(sourceSlot.kind, "ready-default");
  assert.equal(checkedSlot.kind, "checked-default");
  Object.defineProperty(sourceSlot, "root", { get() { assert.fail("a specialization cannot pull a template-owned ready child"); } });
  const instance = { body: selected.body, bindings: selected.bindings };
  const placement = { kind: "endpoint", template: typed.value.placedSignatureByKey(instanceKey({ body: template.body, bindings: template.bindings })),
    selected: typed.value.placedSignatureByKey(instanceKey(instance)) };
  const run = (maximumWork, maximumCreatedRecords, refuse = false) => {
    const account = createAccount({ ...input.limits.dataflow, maximumWork });
    const work = product.createSpecializationWork({ ...input.limits.instantiation, maximumCreatedRecords }, account);
    const meter = ProgramWork.state(work);
    const pulls = [];
    const evidence = { replay: () => assert.fail("this template already has its actual independent decisions"),
      embedding: () => assert.fail("this template already has its actual embeddings"), members: null, checkedDefaultOf: owner => {
      assert.equal(owner === template.params[1], true);
      pulls.push({ work: maximumWork - remainingWork(account), created: meter.created });
      return refuse ? chargeWork(account, maximumWork + 1) : { kind: "complete", value: checkedSlot.root };
    } };
    const specialize = () => product.specializeTir(template, instance, placement, source.value.types, work, evidence);
    const answer = specialize();
    return { answer, meter, pulls, specialize };
  };
  const limit = input.limits.dataflow.maximumWork;
  const capacity = input.limits.instantiation.maximumCreatedRecords;
  const ready = run(limit, capacity);
  assert.equal(ready.answer.kind, "complete");
  assert.equal(ready.pulls.length, 1);
  const [owner] = ready.answer.defaults;
  assert.equal(ready.answer.defaults.length, 1);
  assert.equal(owner === ready.answer.value.params[1] && owner.initializer.root === checkedSlot.root, true);
  for (const [work, created] of [[ready.pulls[0].work - 1, capacity], [limit, ready.pulls[0].created - 1]]) {
    const stopped = run(work, created);
    assert.equal(stopped.answer.kind, "resource-limit");
    assert.deepEqual(stopped.pulls, []);
    assert.equal(stopped.specialize() === stopped.answer, true);
  }
  const stopped = run(limit, capacity, true);
  assert.equal(stopped.answer === accountFailure(stopped.meter.account) && stopped.specialize() === stopped.answer, true);
  assert.equal(stopped.pulls.length, 1);
});

test("candidate replay refusal preserves the actual stop without opening another prepared call", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `function echo<T>(value:T):T { return value; }
function take<T>(value:T):T { echo(value); return echo(value); }
export function run(value:boolean):boolean { return take(value); }`, ["run"]);
  const source = captureSourceBarrier(input);
  assert.equal(source.kind, "ok");
  const typed = typeSourceBarrier(input, source.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok");
  const bodies = [...typed.value.bodies.values()];
  const template = bodies.find(body => body.bindings.kind === "parametric" && body.root.kind === "Block"
    && body.root.statements.nodes.length === 2 && body.root.statements.nodes[0].kind === "ExpressionStatement");
  const ready = bodies.find(body => body.body === template.body && body.bindings.kind === "instantiated");
  const target = { body: ready.body, bindings: ready.bindings };
  const placement = { kind: "endpoint", template: typed.value.placedSignatureByKey(instanceKey({ body: template.body, bindings: template.bindings })),
    selected: typed.value.placedSignatureByKey(instanceKey(target)) };
  const maximumWork = input.limits.dataflow.maximumWork;
  const account = createAccount(input.limits.dataflow);
  const resources = product.createSpecializationWork(input.limits.instantiation, account);
  const calls = [];
  const replay = (invocation, result) => {
    assert.equal(invocation.rule, "candidate");
    calls.push(invocation.input.context.occurrence);
    assert.equal(result, ready.completion);
    return chargeWork(account, maximumWork + 1);
  };
  const evidence = { replay, embedding: () => assert.fail("a deferred call does not request an embedding"),
    checkedDefaultOf: () => assert.fail("a call does not request a default root"), members: null };
  const stopped = product.specializeTir(template, target, placement, source.value.types, resources, evidence);
  assert.equal(stopped.kind === "resource-limit" && stopped === accountFailure(account), true);
  assert.deepEqual(calls, [{ body: template.body, node: template.root.statements.nodes[0].expression.id }]);
  const unread = { get body() { assert.fail("a stopped replay must not reopen its body"); } };
  assert.equal(product.specializeTir(unread, target, placement, source.value.types, resources, evidence) === stopped, true);
  assert.equal(calls.length, 1);
});

test("Typed Source retains the actual placed endpoint through selected empty-scope replay", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const fixture = await loadFrontFixture();
  const inputs = analysisInput(fixture, "sdk-minimal");
  inputs.snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts":
    "export function left(flag: boolean): boolean { return flag; } "
    + "export function right(flag: boolean): boolean { return !flag; }" },
  externalEntries: ["left", "right"].map(name => ({ module: inputs.snapshot.entryPoint, name })),
  libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }] });
  const source = captureSourceBarrier(inputs);
  assert.equal(source.kind, "ok", JSON.stringify(source.diagnostics));
  const typed = typeSourceBarrier(inputs, source.value, createAccount(inputs.limits.dataflow));
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const ready = typed.value;
  const table = typeProduct.viewTypes(source.value.types);
  const bodies = [...ready.bodies.values()];
  const callable = bodies.filter(body => body.root.kind !== "SourceFile" && body.bindings.kind === "parametric");
  assert.equal(callable.length, 2);
  for (const template of callable) {
    const placed = ready.placedSignatureByKey(instanceKey({ body: template.body, bindings: template.bindings }));
    const own = ready.declarationOf(template.owner).endpoints;
    assert.equal(own.length, 1);
    assert.equal(own[0].body, template.body);
    assert.deepEqual(placed.request, { definition: template.owner, endpoint: own[0].role, ordinal: 0, bindings: template.bindings });
    assert.equal(placed.signature === table.signatures[template.signature], true);
    const selected = bodies.find(body => body.body === template.body && body.bindings.kind === "instantiated");
    const instantiation = { body: selected.body, bindings: selected.bindings };
    const replayed = ready.placedSignatureByKey(instanceKey(instantiation));
    assert.equal(replayed.request.bindings === selected.bindings && replayed.signature === placed.signature, true);
    assert.deepEqual(replayed.request, { ...placed.request, bindings: selected.bindings });
    assert.deepEqual(Object.values(selected.bindings.bindings).map(family => family.length), [0, 0, 0, 0]);
    assert.equal(ready.placedSignatureByKey(instanceKey(instantiation)) === replayed, true, "a ready read borrows its completed evidence");
  }
  const module = bodies.find(body => body.root.kind === "SourceFile" && body.bindings.kind === "parametric");
  const execution = ready.placedSignatureByKey(instanceKey({ body: module.body, bindings: module.bindings }));
  assert.equal(execution.request, null);
  assert.equal(execution.signature === table.signatures[module.signature], true);
  assert.notEqual(ready.placedSignatureByKey(instanceKey({ body: callable[0].body, bindings: callable[0].bindings })).signature.id,
    ready.placedSignatureByKey(instanceKey({ body: callable[1].body, bindings: callable[1].bindings })).signature.id);
});

test("Program carries the actual global environment and its intrinsic member origins", async () => {
  const front = await loadFrontFixture();
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = analysisInput(front, "sdk-minimal", "export type Environment = typeof globalThis; "
    + "export function id(value: boolean): boolean { return value; }");
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok");
  const { index } = result.value;
  const environment = index.types.terms.find(term => term.kind === "source-environment");
  assert.equal(environment?.kind, "source-environment");
  for (const [name, symbol] of [["globalThis", "global-this"], ["undefined", "undefined"]]) {
    const member = environment.members.find(member => member.key.kind === "text" && member.key.value === name);
    assert.deepEqual(member.origins, [{ kind: "intrinsic", symbol }]);
  }
});

test("actual TIR node prepare reads its lexical payload once before later sibling and materializes after substitution", async () => {
  const { inventoryBodySyntax } = await import("../../packages/host/dist/ir-program/instantiate-syntax.js");
  const { typedSyntaxPhaseCopy } = await import("../../packages/host/dist/ir-program/canonical-phase.js");
  const { createProjectionInventory } = await import("../../packages/host/dist/ir-program/program-values.js");
  const types = await import("../../packages/host/dist/ir-types/index.js");
  const { fixtureTypeWork } = await import("./fixtures/types-construction.mjs");
  const specimen = JSON.parse(readFileSync(new URL("./fixtures/typed-binder-syntax.json", import.meta.url)));
  const beforeBounds = { maximumWork: 10000, maximumCreatedRecords: 10000,
    typeExpansion: { maximumDepth: 10, maximumVisits: 500, maximumUnionMembers: 5, maximumIntersectionMembers: 5 } };
  const identity = value => value;
  function prepare(bounds, instrument) {
    const meter = createInstantiationMeter(bounds);
    const scan = createProjectionInventory(meter, { parameterBinding: identity, selfBinding: identity }, path => assert.fail(path), null);
    const root = structuredClone(specimen);
    const cast = root.statements.nodes[0].node.expression;
    const original = cast.type.types.nodes;
    const earlier = original[0].typeParameter;
    const later = original[1];
    const authored = earlier.tsonic;
    const name = earlier.name;
    const text = name.text;
    const scalar = { sealed: false, reads: 0 };
    for (const [role, operand] of [["expression", cast.expression], ["type", cast.type]]) {
      const kind = operand.kind;
      Object.defineProperty(operand, "kind", { get() {
        assert.equal(scalar.sealed, false, `an admitted ${role} must use its retained discriminator`);
        return kind;
      } });
    }
    Object.defineProperty(name, "text", { get() {
      assert.equal(scalar.sealed, false, "typed identifier text must be earned before materialization");
      scalar.reads += 1;
      return text;
    } });
    const reads = [];
    if (instrument) for (const [node, label] of [[earlier, "first payload"], [later, "next sibling"]]) {
      const payload = node.tsonic;
      Object.defineProperty(node, "tsonic", { get() {
        reads.push([label, bounds.maximumWork - remainingWork(meter.account)]);
        return payload;
      } });
    }
    const result = inventoryBodySyntax(scan, { root, params: [] }, typedSyntaxPhaseCopy(scan, "Instantiation.root", null), null);
    return { meter, scan, result, root, earlier, later, reads, authored, scalar, text };
  }
  const full = prepare(beforeBounds, true);
  assert.equal(full.result.kind, "complete");
  assert.equal(full.scalar.reads, 1);
  const work = beforeBounds.maximumWork - remainingWork(full.meter.account);
  const created = full.meter.created;
  const copyPlan = 1;
  const moduleReceipt = 1;
  const statementRecord = 1;
  const statementFields = 2;
  const preparedPlanIndex = 1;
  const ordinaryNodes = 21;
  const expressionStatementReceipt = 1;
  const castReceipt = 1;
  const typeReceipts = ["union", "mapped type", "mapped parameter", "infer", "inferred parameter", "predicate"].length;
  const retained = preparedPlanIndex + ordinaryNodes + expressionStatementReceipt + castReceipt + typeReceipts;
  assert.equal(work, 428 + copyPlan + moduleReceipt + statementRecord + statementFields - 1 + retained);
  assert.equal(created, 61 + copyPlan + moduleReceipt + statementRecord + retained);
  const [[first, requiredFirst], [second, requiredSecond]] = full.reads;
  assert.deepEqual([first, second], ["first payload", "next sibling"]);
  assert.equal(requiredFirst < requiredSecond && requiredSecond < work, true);
  for (const [dimension, bound] of [["maximumWork", work], ["maximumCreatedRecords", created]]) {
    for (let maximum = 0; maximum <= bound; maximum += 1) {
      const actual = prepare({ ...beforeBounds, [dimension]: maximum }, true);
      if (dimension === "maximumWork") {
        assert.deepEqual(actual.reads.map(([label]) => label), maximum < requiredFirst ? []
          : maximum < requiredSecond ? ["first payload"] : ["first payload", "next sibling"]);
      }
      if (maximum === bound) assert.equal(actual.result.kind, "complete");
      else {
        assert.equal(actual.result.kind, "resource-limit");
        assert.equal(actual.result === (actual.meter.failure ?? accountFailure(actual.meter.account)), true);
      }
    }
  }
  const declaration = full.authored.parameter.declaration;
  const table = admitFixtureTable(types, { terms: [{ kind: "param", parameter: declaration }, { kind: "string" }], signatures: [] });
  const requested = [...full.scan.types];
  const bindings = { classBindings: [], methodBindings: [{ kind: "bound", parameter: declaration, type: 1 }],
    capturedBindings: [], selfBindings: [] };
  const solved = types.substitute(table, requested, bindings, beforeBounds.typeExpansion, fixtureTypeWork(types));
  assert.equal(solved.kind, "complete");
  const ids = new Map(requested.map((type, index) => [type, solved.value[index]]));
  assert.notEqual(ids.get(full.authored.parameter.constraint), full.authored.parameter.constraint);
  const rejectChecked = () => assert.fail("The authored Typed-only specimen has no Checked slot");
  full.scalar.sealed = true;
  const copiedSyntax = full.result.value.materialize({ type: value => ids.get(value), signature: identity },
    { moduleOf: rejectChecked, declarationOf: rejectChecked, expressionOf: rejectChecked });
  assert.equal(copiedSyntax.kind, "copied");
  const image = copiedSyntax.value;
  const newRoot = image.bodyRootOf(full.root);
  assert.equal(image.bodyRootOf(full.root) === newRoot, true);
  const actual = newRoot.statements.nodes[0].node.expression.type.types.nodes[0].typeParameter;
  assert.equal(Object.is(actual, full.earlier), false);
  assert.equal(actual.id, full.earlier.id);
  assert.equal(actual.name.text, full.text);
  assert.equal(full.scalar.reads, 1);
  assert.equal(actual.tsonic.parameter.constraint, ids.get(full.authored.parameter.constraint));
  assert.equal(actual.tsonic.parameter.default, ids.get(full.authored.parameter.default));
  assert.deepEqual(full.reads.map(([label]) => label), ["first payload", "next sibling"]);
  assert.throws(() => image.bodyRootOf(specimen), /actual chapter operand/u);
});

test("Program publishes the actual ready arenas, operations and default entries", async () => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { analyzeTypedSource } = await import("../../packages/host/dist/pipeline/analysis-barrier.js");
  const { publishHostProgram } = await import("../../packages/host/dist/pipeline/publication.js");
  const { instanceKey } = await import("../../packages/host/dist/ir-types/index.js");
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal",
    "export function select(a: string, b = a): string { return b; }", ["select"]);
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok");
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, checked.value, account);
  assert.equal(typed.kind, "ok");
  const analyzed = analyzeTypedSource(input, typed.value, account);
  assert.equal(analyzed.kind, "ok");
  const accepted = publishHostProgram(input, typed.value, analyzed.value, account);
  assert.equal(accepted.kind, "ok");
  const { index, modules } = accepted.value;
  assert.equal(index.types === typeProduct.viewTypes(checked.value.types), true);
  for (const retired of ["dependencyInventory", "summaries", "bodies", "diagnostics"]) assert.equal(retired in index, false, retired);
  assert.equal(index.modules.some(module => "checkerDiagnostics" in module), false);
  assert.equal(index.initialization === analyzed.value.initialization, true);
  const main = modules.find(module => module.module === input.snapshot.entryPoint);
  assert.equal(main.tree === typed.value.modules.get(main.module).tree, true);
  const caller = main.bodies.find(body => body.kind === "selected" && body.tir.params.length === 2);
  const identity = instanceKey(caller.instance);
  assert.equal(caller.tir === typed.value.bodies.get(identity), true);
  assert.equal(caller.mir === analyzed.value.mir.get(identity), true);
  assert.equal("observations" in analyzed.value, false);
  assert.equal("observations" in caller, false);
  const [omitted, supplied] = caller.mir.entries.toSorted((left, right) => left.provided - right.provided);
  assert.deepEqual([omitted.provided, supplied.provided], [1, 2]);
  assert.equal("facts" in caller, false);
  const defaultCall = caller.mir.blocks[omitted.block].terminator;
  assert.equal(defaultCall.callee.kind, "body");
  assert.deepEqual(defaultCall.callee.instance.body, caller.tir.params[1].tsonic.initializer);
  assert.equal(caller.mir.blocks[supplied.block].terminator.kind, "return");
  const exhausted = createAccount({ ...input.limits.dataflow, maximumWork: 0 });
  const poison = { get source() { assert.fail("A publication stop cannot inspect its source."); } };
  const refused = publishHostProgram(input, poison, analyzed.value, exhausted);
  assert.equal(refused.kind, "refused");
  assert.equal(refused.diagnostics.length, 1);
  assert.equal("value" in refused, false);
});

after(async () => {
  try {
    const capture = await post("Profiler.takePreciseCoverage");
    const urls = new Set(runtimeFiles.map(path => pathToFileURL(path).href));
    const result = capture.result.filter(script => urls.has(script.url));
    const sources = [];
    for (const script of result) {
      const actual = await post("Debugger.getScriptSource", { scriptId: script.scriptId });
      sources.push({ scriptId: script.scriptId, url: script.url, text: actual.scriptSource });
    }
    await post("Profiler.stopPreciseCoverage");
    const raw = [{ ...capture, result, sources }];
    const report = checkCoverage({
      canonical: realpathSync,
      readText: path => readFileSync(path, "utf8"),
      parse: parseSources,
      project: (url, text) => ({ path: fileURLToPath(url), text }),
    }, [...runtimeFiles, ...typeOnlyNames.map(name => resolve(repository, `packages/host/src/ir-program/${name}.ts`))], raw);
    const root = resolve(repository, ".temp/ir-program-coverage");
    mkdirSync(root, { recursive: true });
    const directory = mkdtempSync(resolve(root, "proof-"));
    writeFileSync(resolve(directory, "raw-v8.json"), `${JSON.stringify(raw)}\n`);
    writeFileSync(resolve(directory, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
    writeFileSync(resolve(directory, "source-inputs.json"), `${JSON.stringify(sourceFiles.map(path => ({
      path, hash: createHash("sha256").update(readFileSync(resolve(repository, path))).digest("hex"),
    })), null, 2)}\n`);
    writeFileSync(resolve(root, "latest.json"), `${JSON.stringify({ directory })}\n`);
    assert.equal(result.length, runtimeFiles.length, "every real owned runtime file has nonempty V8 evidence");
    assert.equal(report.status, "passed", `Actual retained proof: ${directory}; ${JSON.stringify(report.findings).slice(0, 6000)}`);
    assert.equal(report.files.filter(file => file.status === "covered").length, runtimeFiles.length);
    assert.equal(report.files.filter(file => file.status === "not-applicable").length, typeOnlyNames.length, "the declared data sources are all type-only");
    for (const file of report.files.filter(file => file.status === "covered")) {
      assert.equal(file.lines, 100, basename(file.path));
      assert.equal(file.branches, 100, basename(file.path));
      assert.equal(file.functions, 100, basename(file.path));
    }
  } finally {
    session.disconnect();
  }
});
