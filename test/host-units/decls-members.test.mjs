import { observeQueryCalls } from "./fixtures/query-calls.mjs";
import { fixtureTypeWork, insertFixtureType, insertFixtureSignature } from "./fixtures/types-construction.mjs";
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { Session } from "node:inspector";
import { fileURLToPath } from "node:url";
import { checkCoverage } from "../architecture/host/coverage.mjs";
import { parseSources } from "../architecture/host/import-graph.mjs";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";

const expansion = { maximumDepth: 64, maximumVisits: 10000, maximumUnionMembers: 1000, maximumIntersectionMembers: 1000 };
const session = new Session();
const post = (method, parameters = {}) => new Promise((resolve, reject) => {
  session.post(method, parameters, (error, result) => error === null ? resolve(result) : reject(error));
});
let declarations;
let types;
let ids;
let definition;
let origin;
let source;

test("iterator result getters qualify the original result member before its endpoint at every resource cut", async tester => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { pipelineWiring } = await import("../../packages/host/dist/pipeline/wiring.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { usedPublicationWork, usedPublicationRecords } = await import("../../packages/host/dist/ir-types/work.js");
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "es2024", `
    interface Step { get done():boolean; get value():boolean; }
    interface Cursor { next():Step; } interface Stream { [Symbol.iterator]():Cursor; }
    export function run(stream:Stream):boolean { for(const value of stream) return value; return false; }
  `, ["run"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const saved = new Map();
  const qualify = pipelineWiring.decls.qualifyAccessorArm;
  tester.mock.method(pipelineWiring.decls, "qualifyAccessorArm", (deps, selection, unit) => {
    const answer = qualify(deps, selection, unit);
    if ("result" in selection) saved.set(selection.result.member, { deps, selection, unit });
    return answer;
  });
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  assert.deepEqual([...saved.keys()], ["done", "value"]);
  const limits = { maximumWork: 100000, maximumCreatedRecords: 100000 };
  for (const [role, { deps, selection, unit }] of saved) {
    const peer = saved.get(role === "done" ? "value" : "done").selection;
    assert.equal(peer.receiver, selection.receiver);
    const run = (typeWork, reads, request) => qualify({ ...deps, declarations: { ...deps.declarations, typeWork },
      nodeOf: reference => { reads.push(reference.kind + ":" + reference.value.node); return deps.nodeOf(reference); },
      declarationSourceOf: definition => { reads.push(definition); return deps.declarationSourceOf(definition); },
    }, request, unit);
    const ample = fixture.types.createTypePublicationWork(limits);
    const opened = [];
    const ready = run(ample, opened, selection);
    assert.equal(ready.kind, "ok");
    assert.equal(ready.value.arm.endpoint.declaration, selection.origins[0].declaration);
    assert.equal(ready.value.arm.selection === selection, true);
    assert.throws(() => run(fixture.types.createTypePublicationWork(limits), [], { ...selection, result: peer.result }),
      /cannot borrow the other result member/u);
    assert.throws(() => run(fixture.types.createTypePublicationWork(limits), [], { ...selection, origins: peer.origins }),
      /independently checked declaration/u);
    for (const [dimension, exact] of [["maximumWork", usedPublicationWork(ample)], ["maximumCreatedRecords", usedPublicationRecords(ample)]]) {
      assert.equal(run(fixture.types.createTypePublicationWork({ ...limits, [dimension]: exact }), [], selection).kind, "ok");
      for (let cap = 0; cap < exact; ++cap) {
        const account = fixture.types.createTypePublicationWork({ ...limits, [dimension]: cap });
        const reads = [];
        const stop = run(account, reads, selection);
        assert.equal(stop.kind, "refused", role + ":" + dimension + ":" + cap);
        assert.deepEqual(reads, opened.slice(0, reads.length));
        if (cap === 0) assert.deepEqual(reads, []);
        const retry = [];
        assert.equal(run(account, retry, new Proxy(selection, { get: () => assert.fail("A sticky refusal cannot read the next getter.") })) === stop, true);
        assert.deepEqual(retry, []);
      }
    }
  }
});

test("selected iterator calls qualify their actual receiver and endpoint without opening an absent arm", async () => {
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { usedPublicationWork, usedPublicationRecords } = await import("../../packages/host/dist/ir-types/work.js");
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "es2024", `
    class Result { done: boolean = false; value: boolean = true; }
    class Cursor { next(): Result { return new Result(); } }
    class Stream { [Symbol.iterator](): Cursor { return new Cursor(); } }
    interface Item { done: boolean; value: boolean; }
    interface OtherCursor { next(): Item; return?(): Item; }
    interface OtherStream { [Symbol.iterator](): OtherCursor; }
    export function read(input: Stream): boolean {
      for (const value of input) { return value; }
      return false;
    }
    export function other(input: OtherStream): boolean {
      for (const value of input) { return value; }
      return false;
    }
    export function immutable(input: readonly boolean[]): boolean {
      for (const value of input) { return value; }
      return false;
    }
    export function peer(input: readonly boolean[]): boolean {
      for (const value of input) { return value; }
      return false;
    }
    export function mutable(input: boolean[]): boolean {
      for (const value of input) { return value; }
      return false;
    }
  `);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const checked = captured.value;
  const module = checked.modules.find(entry => entry.module.module === input.snapshot.entryPoint).module;
  const functions = module.tree.statements.nodes.filter(statement => statement.kind === "FunctionDeclaration");
  const qualities = (callable, role) => {
    const loop = callable.body.statements.nodes[0];
    return { occurrence: { body: callable.tsonic.body, node: loop.id }, role, origin: loop.origin };
  };
  const declarationsOf = typeWork => ({
    declarations: { ...checked, typeWork, typeExpansion: input.limits.instantiation.typeExpansion,
      bindingScopeOf: definition => checked.descriptions.get(definition).generics },
    nodeOf: checked.checked.nodeOf,
    declarationSourceOf: checked.checked.declarationSourceOf,
    protectionOf: () => null,
  });
  const limits = { maximumWork: 100000, maximumCreatedRecords: 100000 };
  const read = (qualification, request) => declarations.qualifyIteratorCall(qualification, request,
    { query: "qualifyIteratorCall", key: [request.occurrence.body, request.occurrence.node, request.role] });
  const [concrete, structural, immutable, peer, mutable] = functions;
  for (const callable of functions) {
    const loop = callable.body.statements.nodes[0];
    const iteration = loop.tsonic.iteration.value;
    const receipt = iteration.mechanism.execution;
    const typeWork = fixture.types.createTypePublicationWork(limits);
    for (const role of ["acquire", "next", "close"]) {
      const request = qualities(callable, role);
      const completed = read(declarationsOf(typeWork), request);
      assert.equal(completed.kind, "ok", JSON.stringify(completed.diagnostics));
      if (role === "close" && receipt.close.kind === "none") {
        assert.equal(completed.value.kind, "unavailable");
        continue;
      }
      assert.equal(completed.value.kind, "qualified", role);
      const bound = completed.value.call;
      assert.equal(bound.selection === request, true);
      assert.equal(bound.original === (role === "close" ? receipt.close.call : receipt[role]), true);
      assert.equal(bound.receiver, role === "acquire" ? iteration.iterable
        : fixture.types.viewTypes(checked.types).signatures[receipt.acquire.signature].result);
      assert.equal(bound.endpoint.declaration, bound.original.declaration.owner);
      assert.equal(bound.request.definition, bound.endpoint.declaration);
      assert.equal(bound.endpoint.role, callable === concrete ? "api-body" : "api-signature");
      assert.equal(bound.endpoint.body === null, callable !== concrete);
      assert.equal(bound.optional, role === "close");
      if (callable !== concrete && callable !== structural && role !== "acquire") {
        const actual = bound.original.declaringApplication;
        assert.notEqual(actual, null);
        const lexical = fixture.types.readType(checked.types, actual);
        assert.equal(lexical.kind, "declared");
        const method = checked.checked.nodeOf({ kind: "item", value: bound.original.declaration });
        assert.equal(lexical.definition, method.tsonic.parent);
        const { bindings } = bound.request.bindings;
        assert.deepEqual(bindings.classBindings.map(row => row.type), lexical.arguments);
        assert.equal(bindings.selfBindings[0].type, bound.receiver);
      }
    }
  }
  const arrayRequest = qualities(immutable, "acquire");
  const peerRequest = qualities(peer, "acquire");
  const mutableRequest = qualities(mutable, "acquire");
  const receipt = key => checked.checkedArrayIteratorOf(key, () => null).value;
  assert.equal(receipt(arrayRequest).carrier, receipt(peerRequest).carrier);
  assert.notEqual(receipt(arrayRequest).declaration, receipt(mutableRequest).declaration);
  const crossed = declarationsOf(fixture.types.createTypePublicationWork(limits));
  assert.throws(() => read({
    ...crossed,
    declarations: { ...crossed.declarations,
      checkedArrayIteratorOf: (_selection, admit) => checked.checkedArrayIteratorOf(peerRequest, admit) },
  }, arrayRequest), /own checked acquisition/u, "equal-carrier acquisition cannot borrow its peer's checked application");
  const arraySample = fixture.types.createTypePublicationWork(limits);
  const exactReceipt = declarationsOf(arraySample);
  assert.equal(read({
    ...exactReceipt,
    declarations: { ...exactReceipt.declarations, checkedArrayIteratorOf: (request, admit) => {
      const answer = checked.checkedArrayIteratorOf(request, admit);
      if (answer.kind !== "complete") return answer;
      const { description } = answer.value;
      return { ...answer, value: { ...answer.value, description: { ...description, recipe: { ...description.recipe,
        inventory: () => assert.fail("an exact selected method must not open the receiver's unrelated inventory"),
      } } } };
    } },
  }, arrayRequest).value.kind, "qualified");
  const arrayCut = fixture.types.createTypePublicationWork({ maximumWork: usedPublicationWork(arraySample) - 1,
    maximumCreatedRecords: usedPublicationRecords(arraySample) });
  const stopped = declarationsOf(arrayCut);
  const firstStop = read(stopped, arrayRequest);
  assert.equal(firstStop.kind, "refused");
  assert.equal(firstStop === fixture.types.typePublicationRefusalOf(arrayCut), true);
  assert.equal(read({ ...stopped, declarations: { ...stopped.declarations,
    checkedArrayIteratorOf: () => assert.fail("the stopped owner cannot reopen the independent array receipt") } }, arrayRequest) === firstStop, true);
  const request = qualities(concrete, "next");
  const ample = fixture.types.createTypePublicationWork(limits);
  assert.equal(read(declarationsOf(ample), request).value.kind, "qualified");
  const exact = { maximumWork: usedPublicationWork(ample), maximumCreatedRecords: usedPublicationRecords(ample) };
  assert.equal(read(declarationsOf(fixture.types.createTypePublicationWork(exact)), request).value.kind, "qualified");
  for (const maximum of [{ ...exact, maximumWork: exact.maximumWork - 1 },
    { ...exact, maximumCreatedRecords: exact.maximumCreatedRecords - 1 }]) {
    const work = fixture.types.createTypePublicationWork(maximum);
    const deps = declarationsOf(work);
    const refused = read(deps, request);
    assert.equal(refused.kind, "refused");
    assert.equal(refused === fixture.types.typePublicationRefusalOf(work), true);
    assert.equal(read({ ...deps, nodeOf: () => assert.fail("a stopped request must not reopen the occurrence") }, request) === refused, true);
  }
  assert.throws(() => read(declarationsOf(fixture.types.createTypePublicationWork(limits)),
    { ...request, origin: qualities(structural, "next").origin }), /actual synchronous checked occurrence/u);
  const marker = { kind: "actual Forms marker" };
  const marked = declarationsOf(fixture.types.createTypePublicationWork(limits));
  const skipped = read({ ...marked, protectionOf: () => marker, nodeOf: node => {
    assert.equal(node.kind, "body", "the blocked endpoint's syntax remains unread");
    return marked.nodeOf(node);
  } }, qualities(structural, "close"));
  assert.equal(skipped.value.kind, "protected");
  assert.equal(skipped.value.marker === marker, true);
});

before(async () => {
  assert.equal(process.env.TSONIC_TEST_ADMISSION !== undefined, true);
  session.connect();
  await post("Debugger.enable");
  await post("Profiler.enable");
  await post("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
  declarations = await import("../../packages/host/dist/decls/index.js");
  types = await import("../../packages/host/dist/ir-types/index.js");
  ids = await import("../../packages/host/dist/ids/index.js");
  const module = ids.encodeModuleId({ package: ids.encodePackageId("/inventory"), path: "main.ts" });
  definition = ids.encodeDefId({ module, segments: [] });
  origin = { kind: "declared", declaration: definition };
  source = { kind: "item", value: { owner: definition, node: ids.nodeId(0) } };
});

after(async () => {
  try {
    const capture = await post("Profiler.takePreciseCoverage");
    const url = new URL("../../packages/host/dist/decls/members.js", import.meta.url);
    const result = capture.result.filter(script => script.url === url.href);
    const sources = [];
    for (const script of result) {
      const actual = await post("Debugger.getScriptSource", { scriptId: script.scriptId });
      sources.push({ scriptId: script.scriptId, url: script.url, text: actual.scriptSource });
    }
    await post("Profiler.stopPreciseCoverage");
    const report = checkCoverage({ canonical: realpathSync, readText: path => readFileSync(path, "utf8"), parse: parseSources,
      project: (scriptUrl, text) => ({ path: fileURLToPath(scriptUrl), text }) }, [fileURLToPath(url)], [{ ...capture, result, sources }]);
    const directory = new URL("../../.temp/decls-members-coverage/", import.meta.url);
    mkdirSync(directory, { recursive: true });
    writeFileSync(new URL("report.json", directory), `${JSON.stringify(report, null, 2)}\n`);
    assert.equal(result.length, 1);
    assert.equal(report.status, "passed", JSON.stringify(report.findings).slice(0, 6000));
    for (const file of report.files) {
      assert.equal(file.lines, 100);
      assert.equal(file.branches, 100);
      assert.equal(file.functions, 100);
    }
  } finally { session.disconnect(); }
});

function answer(deps, receiver) {
  const result = declarations.membersOf(deps, receiver);
  assert.equal(result.kind, "done");
  assert.equal(result.value.kind, "ok");
  assert.deepEqual(result.value.positions, [{ position: { kind: "result" }, error: null }]);
  assert.deepEqual(result.value.diagnostics, []);
  assert.deepEqual(result.value.emissions, []);
  return result.value.value;
}

test("native class facet inventories bind their own instance arguments and leave other member values unopened", async tester => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { pipelineWiring } = await import("../../packages/host/dist/pipeline/wiring.js");
  const { usedPublicationWork, usedPublicationRecords } = await import("../../packages/host/dist/ir-types/work.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    export class Box<T> { static chosen: boolean = true; static later: boolean = false; constructor(public value: T, public unused: T) {} }
    export class Peer { static chosen: boolean = true; }
    export type Value = typeof Box;
    export type BooleanBox = Box<boolean>;
    export type TextBox = Box<string>;
    export type PeerValue = typeof Peer;
  `);
  const capture = pipelineWiring.front.captureModules;
  let phase;
  tester.mock.method(pipelineWiring.front, "captureModules", (...args) => {
    const result = capture(...args);
    if (result.kind !== "ok") return result;
    const raw = result.value.find(row => row.module === input.snapshot.entryPoint);
    const [box] = raw.tree.statements.nodes;
    const descriptions = raw.types.classDescriptions.filter(row => row.owner.node === box.id && row.owner.module === raw.module);
    assert.deepEqual(descriptions.map(row => row.facet).sort(), ["instance", "value"]);
    for (const description of descriptions) {
      const form = raw.types.types[description.template].form.value;
      const inventory = raw.types.members[form.inventory];
      const selected = inventory.members.find(member => member.name === (form.facet === "value" ? "chosen" : "value"));
      assert.ok(selected);
      if (form.facet === "value") assert.equal(inventory.members.some(member => member.readKind === "class-prototype"), true);
      else {
        const [parameter] = form.arguments;
        const argument = raw.types.types[parameter.argument.value].form.value;
        assert.equal(argument.kind, "parameter");
        assert.deepEqual(argument.parameter, parameter.parameter);
      }
      for (const member of inventory.members) for (const access of ["read", "write"]) {
        const value = member[access];
        Object.defineProperty(member, access, { get() {
          assert.equal(member === selected, true, "an unrelated value, including the synthetic prototype, must stay unopened");
          assert.ok(phase.work, "the source barrier does not open member values");
          phase.observed.push([form.facet, access, usedPublicationWork(phase.work), usedPublicationRecords(phase.work)]);
          return value;
        } });
      }
    }
    return result;
  });
  const prepare = (limits = input.limits.instantiation) => {
    phase = { work: null, observed: [] };
    const source = captureSourceBarrier({ ...input, limits: { ...input.limits, instantiation: limits } });
    assert.equal(source.kind, "ok", JSON.stringify(source.diagnostics));
    const deps = { ...source.value, typeExpansion: limits.typeExpansion };
    phase.work = deps.typeWork;
    const { module } = deps.modules.find(row => row.module.module === input.snapshot.entryPoint);
    const [box, peer, value, booleanBox, textBox] = module.tree.statements.nodes;
    return { box, peer, deps, value: value.type.tsonic.type.value, booleanBox: booleanBox.type.tsonic.type.value,
      textBox: textBox.type.tsonic.type.value };
  };
  const first = prepare();
  const { box, peer, deps } = first;
  const recipe = deps.classDescriptionOf(box.tsonic.definition, "value").recipe;
  const headerUnit = { query: "membersOf", key: first.value };
  const named = recipe.header(headerUnit, { access: "read", read: box.members.nodes[1].tsonic.declaration.definition });
  assert.equal(named.kind, "ok");
  assert.deepEqual(named.value.key, { kind: "text", value: "later" });
  assert.equal(recipe.header(headerUnit, named.value.key).value === named.value, true);
  assert.equal(recipe.header(headerUnit, { kind: "text", value: "absent" }).value, null);
  assert.equal(recipe.header(headerUnit, { access: "read", read: peer.members.nodes[0].tsonic.declaration.definition }).value, null);
  assert.deepEqual(phase.observed, []);
  const valueInventory = answer(deps, first.value);
  assert.deepEqual(valueInventory.members.map(row => row.key.value), ["chosen", "later"]);
  assert.deepEqual(valueInventory.members[0].origins, [{ kind: "declared", declaration: box.members.nodes[0].tsonic.declaration.definition }]);
  assert.equal(valueInventory.constructs.length, 1);
  const instanceInventory = answer(deps, first.booleanBox);
  assert.deepEqual(instanceInventory.members.map(row => row.key.value), ["unused", "value"]);
  assert.deepEqual(phase.observed, []);
  const instanceMember = instanceInventory.members.findIndex(row => row.key.value === "value");
  const bool = { kind: "primitive", primitive: "bool" };
  for (const [receiver, member, expected] of [[first.value, 0, bool], [first.booleanBox, instanceMember, bool], [first.textBox, instanceMember, { kind: "string" }]]) {
    const chosen = declarations.memberTypeOf(deps, { receiver, member, access: "read" }).value;
    assert.equal(chosen.kind, "ok");
    assert.deepEqual(types.readType(deps.types, chosen.value.read), expected);
  }
  assert.deepEqual(phase.observed.map(row => row.slice(0, 2)), [["value", "read"], ["instance", "read"], ["instance", "read"]]);
  const cross = classDescriptionOf => declarations.membersOf({ ...deps, classDescriptionOf }, first.value);
  assert.throws(() => cross(() => deps.classDescriptionOf(peer.tsonic.definition, "value")), /actual receiver and facet/u);
  assert.throws(() => cross(() => deps.classDescriptionOf(box.tsonic.definition, "instance")), /actual receiver and facet/u);
  const exact = prepare();
  const exactInventory = answer(exact.deps, exact.booleanBox);
  const request = { receiver: exact.booleanBox, member: exactInventory.members.findIndex(row => row.key.value === "value"), access: "read-write" };
  assert.equal(declarations.memberTypeOf(exact.deps, request).value.kind, "ok");
  const [[, , beforeRead, readRecords], [, , beforeWrite]] = phase.observed;
  for (const [limit, prefix] of [[{ maximumWork: beforeRead - 1 }, []], [{ maximumWork: beforeWrite - 1 }, [["instance", "read"]]],
    [{ maximumCreatedRecords: readRecords - 1 }, []]]) {
    const cut = prepare({ ...input.limits.instantiation, ...limit });
    answer(cut.deps, cut.booleanBox);
    const stopped = declarations.memberTypeOf(cut.deps, { ...request, receiver: cut.booleanBox }).value;
    assert.equal(stopped.kind, "refused");
    assert.strictEqual(declarations.membersOf(cut.deps, cut.booleanBox).value, stopped);
    const stoppedRecipe = cut.deps.classDescriptionOf(cut.box.tsonic.definition, "instance").recipe;
    const unread = { get access() { assert.fail("a stopped lookup cannot open the selector"); } };
    assert.equal(stoppedRecipe.header(headerUnit, unread) === stopped, true);
    assert.equal(stoppedRecipe.member(headerUnit, unread, "read") === stopped, true);
    assert.deepEqual(phase.observed.map(row => row.slice(0, 2)), prefix);
  }
});

test("a neutral class slot binds a merged member without taking ownership of the interface annotation", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    interface Joined<T> { choice?: T; }
    class Joined<T> { marker: boolean = true; }
    export type BooleanChoice = Joined<boolean>;
    export type TextChoice = Joined<string>;
  `);
  const source = captureSourceBarrier(input);
  assert.equal(source.kind, "ok", JSON.stringify(source.diagnostics));
  const deps = { ...source.value, typeExpansion: input.limits.instantiation.typeExpansion };
  const { module } = deps.modules.find(row => row.module.module === input.snapshot.entryPoint);
  const [fragment, owner, booleanChoice, textChoice] = module.tree.statements.nodes;
  const [field] = fragment.members.nodes;
  const declared = types.readType(deps.types, field.type.tsonic.type.value);
  assert.equal(declared.kind, "param");
  assert.equal(declared.parameter, fragment.tsonic.parameters[0].declaration);
  assert.notEqual(declared.parameter, owner.tsonic.parameters[0].declaration);
  for (const [alias, present] of [[booleanChoice, { kind: "primitive", primitive: "bool" }], [textChoice, { kind: "string" }]]) {
    const receiver = alias.type.tsonic.type.value;
    const { members } = answer(deps, receiver);
    const selection = members.findIndex(row => row.key.value === "choice");
    assert.notEqual(selection, -1);
    const selected = members[selection];
    assert.deepEqual(selected.readOrigins, [{ kind: "declared", declaration: field.tsonic.declaration.definition }]);
    const result = declarations.memberTypeOf(deps, { receiver, member: selection, access: "read-write" }).value;
    assert.equal(result.kind, "ok");
    for (const role of ["read", "write"]) {
      const type = types.readType(deps.types, result.value[role]);
      assert.equal(type.kind, "optional");
      assert.deepEqual(types.readType(deps.types, type.value), present);
    }
  }
});

test("membersOf returns only inventory metadata without reading member types, checked modules or call signature answers", () => {
  const interner = types.createTypeInterner();
  const boolean = insertFixtureType(types, interner, { kind: "primitive", primitive: "bool" });
  const call = insertFixtureSignature(types, interner, { declaration: null, owner: null, composition: null, kind: "call",
    typeParameters: [], receiver: null, parameters: [], result: boolean });
  const receiver = insertFixtureType(types, interner, { kind: "shape", members: [{ key: { kind: "text", value: "flag" },
    origins: [origin], readOrigins: [origin], writeOrigins: [], kind: "property", read: boolean, write: null,
    optional: true, readonly: true }], indexes: [{ origin: source, key: boolean, read: boolean, write: null, readonly: true }],
    calls: [call], constructs: [] });
  const term = types.readType(interner, receiver);
  const table = types.viewTypes(interner);
  const unexpected = () => { throw new Error("a typed position was read"); };
  Object.defineProperty(term.members[0], "read", { get: unexpected });
  Object.defineProperty(term.members[0], "write", { get: unexpected });
  Object.defineProperty(term.indexes[0], "read", { get: unexpected });
  Object.defineProperty(term.indexes[0], "write", { get: unexpected });
  Object.defineProperty(table.signatures, call, { get: unexpected });
  const deps = { types: interner, typeWork: fixtureTypeWork(types), get modules() { throw new Error("checked modules were read"); },
    get typeExpansion() { throw new Error("type expansion was requested"); } };
  const inventory = answer(deps, receiver);
  assert.deepEqual(inventory, { receiver, members: [{ key: { kind: "text", value: "flag" }, origins: [origin],
    readOrigins: [origin], writeOrigins: [], kind: "property", optional: true, readonly: true }],
    indexes: [{ origin: source, key: boolean, readonly: true }], calls: [call], constructs: [], accessors: [], constructors: [],
    completeness: { kind: "complete" } });
  assert.equal("read" in inventory.members[0] || "write" in inventory.members[0], false);
  assert.equal("read" in inventory.indexes[0] || "write" in inventory.indexes[0], false);
});

test("membersOf preserves callable identity and reports only genuine open parameter or dynamic reasons", () => {
  const interner = types.createTypeInterner();
  const deps = { types: interner, typeWork: fixtureTypeWork(types), modules: [], typeExpansion: expansion,
    interfaceDescriptionOf: () => null, classDescriptionOf: () => null };
  const callable = insertFixtureType(types, interner, { kind: "callable", calls: [], constructs: [] });
  const inventory = answer(deps, callable);
  assert.deepEqual(inventory.members, []);
  assert.deepEqual(inventory.completeness, { kind: "complete" });
  for (const [term, reason] of [[{ kind: "param", parameter: definition }, { kind: "parameter", parameter: definition }],
    [{ kind: "intrinsic", intrinsic: "any" }, { kind: "dynamic" }],
    [{ kind: "intrinsic", intrinsic: "unknown" }, { kind: "dynamic" }]]) {
    const receiver = insertFixtureType(types, interner, term);
    assert.deepEqual(answer(deps, receiver).completeness, { kind: "open", reasons: [reason] });
  }
  const declared = insertFixtureType(types, interner, { kind: "declared", definition, arguments: [], facet: "instance", extent: null });
  assert.throws(() => declarations.membersOf(deps, declared), /actual checked description/);
});

test("memberTypeOf reads only the requested declared structural member, without choosing a receiver representation", async () => {
  const fixture = await loadFrontFixture();
  const actual = fixture.checkedModuleOf("export type Box={flag:boolean; note:string; readonly marker:string;};");
  const alias = actual.checked.tree.statements.nodes[0];
  const receiver = alias.type.tsonic.type.value;
  const nodes = fixture.hir.indexSyntaxTree(actual.checked.tree);
  const deps = { modules: [{ module: actual.checked, nodes }], types: actual.interner, typeWork: fixtureTypeWork(types),
    get typeExpansion() { throw new Error("a closed declaration component was substituted again"); } };
  const inventory = answer(deps, receiver);
  const type = types.readType(actual.interner, receiver);
  const note = type.members.find(member => member.key.value === "note");
  assert.notEqual(note, undefined);
  Object.defineProperty(note, "read", { get() { throw new Error("an unrelated member type was demanded"); } });
  Object.defineProperty(note, "write", { get() { throw new Error("an unrelated member type was demanded"); } });
  for (const [name, expected, writable] of [["flag", { kind: "primitive", primitive: "bool" }, true],
    ["marker", { kind: "string" }, false]]) {
    const member = inventory.members.findIndex(candidate => candidate.key.value === name);
    assert.notEqual(member, -1);
    const result = declarations.memberTypeOf(deps, { receiver, member, access: "read-write" });
    assert.equal(result.kind, "done");
    assert.equal(result.value.kind, "ok");
    assert.deepEqual(result.value.positions, [{ position: { kind: "result" }, error: null }]);
    assert.deepEqual(result.value.diagnostics, []);
    assert.deepEqual(result.value.emissions, []);
    const { access, read, write } = result.value.value;
    assert.equal(access, "read-write");
    assert.deepEqual(types.readType(actual.interner, read), expected);
    assert.equal(write, writable ? read : null);
  }
  const readonly = inventory.members.findIndex(candidate => candidate.key.value === "marker");
  const unwritable = declarations.memberTypeOf(deps, { receiver, member: readonly, access: "write" }).value;
  assert.equal(unwritable.kind, "ok");
  assert.deepEqual(unwritable.value, { access: "write", write: null });
  for (const member of [-0, -1, 0.5, inventory.members.length])
    assert.throws(() => declarations.memberTypeOf(deps, { receiver, member, access: "read" }), /actual member of the receiver inventory/);
  assert.throws(() => declarations.memberTypeOf(deps, { receiver, member: 0 }), /requires its exact access/);
});

test("memberTypeOf uses the closed mapped receiver and the requested property arm", async () => {
  const fixture = await loadFrontFixture();
  const actual = fixture.checkedModuleOf(`
    type Slots<Value> = { [Key in "id"]: Value };
    type View<Value> = { readonly [Key in "id"]: Value };
    export function accept(first: Slots<boolean>, second: Slots<string>, view: View<string>): void {}
  `);
  const routine = actual.checked.tree.statements.nodes.find(node => node.kind === "FunctionDeclaration");
  const deps = { types: actual.interner, typeWork: fixtureTypeWork(types),
    get modules() { throw new Error("a projected slot has no backing declaration to read"); } };
  const parameters = routine.parameters.nodes.map(parameter => parameter.type.tsonic.type.value);
  const selected = parameters.map(receiver => {
    const member = types.readType(actual.interner, receiver).members[0];
    assert.equal(member.origins[0].kind, "mapped");
    const answer = declarations.memberTypeOf(deps, { receiver, member: 0, access: "read-write" }).value;
    assert.equal(answer.kind, "ok");
    assert.deepEqual(answer.value, { access: "read-write", read: member.read, write: member.write });
    return answer.value;
  });
  assert.notEqual(selected[0].read, selected[1].read);
  assert.equal(selected[0].read, selected[0].write);
  assert.equal(selected[1].read, selected[1].write);
  assert.equal(selected[2].read, selected[1].read);
  assert.equal(selected[2].write, null);
});

test("memberTypeOf does not guess an inference result, unretained association, or missing original error cause", async () => {
  const fixture = await loadFrontFixture();
  const actual = fixture.checkedModuleOf("export type Box={flag:boolean;};");
  const alias = actual.checked.tree.statements.nodes[0];
  const receiver = alias.type.tsonic.type.value;
  const shape = types.readType(actual.interner, receiver);
  const nodes = fixture.hir.indexSyntaxTree(actual.checked.tree);
  const deps = { modules: [{ module: actual.checked, nodes }], types: actual.interner, typeWork: fixtureTypeWork(types),
    typeExpansion: expansion, interfaceDescriptionOf: () => null, classDescriptionOf: () => null };
  const flag = shape.members.findIndex(member => member.key.value === "flag");
  const declaration = nodes.find(node => node.kind === "PropertySignature");
  assert.equal(flag >= 0 && declaration !== undefined, true);
  const answerFor = member => {
    const source = insertFixtureType(types, actual.interner, { ...shape,
      members: shape.members.map((row, index) => index === flag ? { ...row, ...member } : row) });
    return declarations.memberTypeOf(deps, { receiver: source, member: flag, access: "read-write" });
  };
  const inferredReceiver = { ...deps, modules: [{ module: actual.checked, nodes: nodes.map(node =>
    node === declaration ? { ...node, type: null } : node) }] };
  assert.throws(() => declarations.memberTypeOf(inferredReceiver, { receiver, member: flag, access: "read" }), /declaration or inferred part/);
  assert.throws(() => answerFor({ origins: [] }), /type producer for this member kind/);
  assert.throws(() => answerFor({ origins: [{ kind: "mapped", owner: source, key: { kind: "text", value: "flag" } }] }),
    /type producer for this member origin/);
  assert.throws(() => answerFor({ origins: [{ kind: "declared", declaration: alias.tsonic.definition }] }),
    /declaration or inferred part/);
  const error = insertFixtureType(types, actual.interner, { kind: "error" });
  assert.throws(() => answerFor({ read: error }), /error type without its actual cause/);
  assert.throws(() => answerFor({ write: error }), /error type without its actual cause/);
  const unavailable = insertFixtureType(types, actual.interner, { kind: "declared",
    definition: alias.tsonic.definition, arguments: [], facet: "instance", extent: null });
  assert.throws(() => declarations.memberTypeOf(deps, { receiver: unavailable, member: 0, access: "read" }), /actual checked description/);
  const table = types.viewTypes(actual.interner);
  const withheld = table.terms[receiver].members[flag];
  delete table.terms[receiver].members[flag];
  try {
    assert.throws(() => declarations.memberTypeOf(deps, { receiver, member: flag, access: "read" }), /missing from its canonical inventory/);
  } finally { table.terms[receiver].members[flag] = withheld; }
  assert.throws(() => answerFor({ read: null }), /requires its actual read type/);
});

test("memberTypeOf keeps the selected receiver binding for the same actual generic declaration member", async () => {
  const fixture = await loadFrontFixture();
  const actual = fixture.checkedModuleOf("export type Box<T>={value:T;}; export type Flag=Box<boolean>; export type Text=Box<string>;");
  const [generic, flag, text] = actual.checked.tree.statements.nodes;
  const deps = { modules: [{ module: actual.checked, nodes: fixture.hir.indexSyntaxTree(actual.checked.tree) }],
    types: actual.interner, typeWork: fixtureTypeWork(types), typeExpansion: expansion };
  const genericRow = answer(deps, generic.type.tsonic.type.value).members[0];
  const receivers = [flag.type.tsonic.type.value, text.type.tsonic.type.value];
  assert.notEqual(receivers[0], receivers[1]);
  const results = receivers.map(receiver => {
    const inventory = answer(deps, receiver);
    assert.deepEqual(inventory.members[0].origins, genericRow.origins);
    const completed = declarations.memberTypeOf(deps, { receiver, member: 0, access: "read-write" });
    assert.equal(completed.kind, "done");
    assert.equal(completed.value.kind, "ok");
    const { read, write } = completed.value.value;
    assert.equal(read, write);
    return types.readType(actual.interner, read);
  });
  assert.deepEqual(results, [{ kind: "primitive", primitive: "bool" }, { kind: "string" }]);
});

test("source environment accesses open only their qualified intrinsic or declared origin", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", "export type Environment = typeof globalThis;");
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const { modules, types: interner, typeWork, interfaceDescriptionOf, classDescriptionOf } = captured.value;
  const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
  const receiver = module.tree.statements.nodes[0].type.tsonic.type.value;
  const deps = { modules, types: interner, typeWork, interfaceDescriptionOf, classDescriptionOf, typeExpansion: expansion };
  const term = types.readType(interner, receiver);
  assert.equal(term.kind, "source-environment");
  const select = (name, access, opposite) => {
    const member = term.members.findIndex(row => row.key.kind === "text" && row.key.value === name);
    const row = term.members[member];
    assert.ok(row);
    const original = Object.getOwnPropertyDescriptor(row, opposite);
    Object.defineProperty(row, opposite, { get() { assert.fail("the unrequested origin must stay unopened"); } });
    try {
      const value = declarations.memberTypeOf(deps, { receiver, member, access }).value;
      assert.equal(value.kind, "ok");
      assert.deepEqual(Object.keys(value.value), ["access", access]);
      return { row, type: value.value[access] };
    } finally { Object.defineProperty(row, opposite, original); }
  };
  assert.equal(select("globalThis", "read", "writeOrigins").type, receiver);
  const absence = select("undefined", "read", "writeOrigins");
  assert.deepEqual(types.readType(interner, absence.type), { kind: "intrinsic", intrinsic: "absence" });
  assert.equal(select("undefined", "write", "readOrigins").type, absence.row.readonly ? null : absence.type);
  let actual;
  for (const [access, opposite] of [["read", "writeOrigins"], ["write", "readOrigins"]]) {
    const selected = select("Symbol", access, opposite);
    assert.equal(selected.row.readonly, false);
    const [origin] = selected.row[access === "read" ? "readOrigins" : "writeOrigins"];
    assert.equal(origin.kind, "declared");
    const owner = fixture.ids.decodeDefId(origin.declaration).value.module;
    const declared = modules.find(row => row.module.module === owner);
    const { node } = declared.module.items.find(row => row.definition === origin.declaration);
    const checked = declared.nodes[node];
    assert.equal(checked.kind, "VariableDeclaration");
    assert.equal(checked.tsonic.declaredType.kind, "available");
    assert.equal(selected.type, checked.tsonic.declaredType.value);
    if (access === "read") actual = selected.type;
    else assert.equal(selected.type, actual);
  }
});

for (const merged of [false, true]) test(`a ${merged ? "merged" : "named"} interface member opens only its requested value arms under the original publication account`, async tester => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { pipelineWiring } = await import("../../packages/host/dist/pipeline/wiring.js");
  const { usedPublicationWork } = await import("../../packages/host/dist/ir-types/work.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    ${merged ? "interface Holder<T> { value: T } interface Holder<T> { readonly unused: T }"
      : "interface Holder<T> { value: T; readonly unused: T } function read(holder: Holder<boolean>): boolean { return holder.value; }"}
    export type Bound = Holder<boolean>;
  `);
  let current;
  const capture = pipelineWiring.front.captureModules;
  tester.mock.method(pipelineWiring.front, "captureModules", (...args) => {
    const result = capture(...args);
    if (result.kind !== "ok") return result;
    const raw = result.value.find(row => row.module === input.snapshot.entryPoint);
    assert.equal(raw.types.interfaceDescriptions.length, 1);
    const { shape } = raw.types.interfaceDescriptions[0];
    const inventory = raw.types.members[raw.types.types[shape].form.value.inventory];
    const target = inventory.members.find(member => member.name === "value");
    const unused = inventory.members.find(member => member.name === "unused");
    for (const role of ["read", "write"]) {
      const value = target[role];
      Object.defineProperty(target, role, { get() {
        assert.ok(current.work !== undefined, "source capture must not open the selected value");
        current.observed.push([role, usedPublicationWork(current.work)]);
        return value;
      } });
      Object.defineProperty(unused, role, { get() { assert.fail("another member's value must stay unopened"); } });
    }
    return result;
  });
  const select = (access, maximumWork = input.limits.instantiation.maximumWork) => {
    current = { work: undefined, observed: [] };
    const instantiation = { ...input.limits.instantiation, maximumWork };
    const captured = captureSourceBarrier({ ...input, limits: { ...input.limits, instantiation } });
    assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
    const { modules, types: interner, typeWork, interfaceDescriptionOf, classDescriptionOf } = captured.value;
    current.work = typeWork;
    const { module } = modules.find(row => row.module.module === input.snapshot.entryPoint);
    const receiver = module.tree.statements.nodes.at(-1).type.tsonic.type.value;
    const deps = { modules, types: interner, typeWork, interfaceDescriptionOf, classDescriptionOf, typeExpansion: instantiation.typeExpansion };
    const member = answer(deps, receiver).members.findIndex(row => row.key.kind === "text" && row.key.value === "value");
    assert.ok(member >= 0);
    assert.deepEqual(current.observed, []);
    const request = { receiver, member, access };
    const { value } = declarations.memberTypeOf(deps, request);
    return { deps, request, value, observed: current.observed };
  };
  for (const [access, roles] of [["read", ["read"]], ["write", ["write"]], ["read-write", ["read", "write"]]]) {
    const actual = select(access);
    assert.equal(actual.value.kind, "ok");
    assert.equal(actual.value.value.access, access);
    assert.deepEqual(Object.keys(actual.value.value), ["access", ...roles]);
    assert.deepEqual(actual.observed.map(([role]) => role), roles);
    for (const role of roles)
      assert.deepEqual(types.readType(actual.deps.types, actual.value.value[role]), { kind: "primitive", primitive: "bool" });
  }
  const admitted = select("read-write");
  const [[, beforeRead], [, beforeWrite]] = admitted.observed;
  assert.ok(beforeRead < beforeWrite);
  const term = types.readType(admitted.deps.types, admitted.request.receiver);
  const definition = term.kind === "declared" ? term.definition : term.definitions[0];
  const description = admitted.deps.interfaceDescriptionOf(definition);
  const writeRequest = { ...admitted.request, access: "write" };
  const requestUnit = { query: "memberTypeOf", key: types.memberTypeRequestData(writeRequest) };
  const write = description.recipe.member(requestUnit, writeRequest.member, writeRequest.access);
  assert.equal(write.kind, "ok");
  assert.equal(write.value.access, "write");
  assert.throws(() => description.recipe.member(requestUnit, writeRequest.member), /requires its exact requested access/);
  const crossed = { ...admitted.deps, interfaceDescriptionOf: actual => actual === definition
    ? { ...description, recipe: { ...description.recipe, member: () => write } } : null };
  assert.throws(() => declarations.memberTypeOf(crossed, { ...writeRequest, access: "read" }), /retain its exact requested access/);
  for (const [cap, reached] of [[beforeRead - 1, []], [beforeWrite - 1, ["read"]]]) {
    const stopped = select("read-write", cap);
    assert.equal(stopped.value.kind, "refused");
    assert.strictEqual(stopped.value, types.typePublicationRefusalOf(stopped.deps.typeWork));
    assert.deepEqual(stopped.observed.map(([role]) => role), reached);
    assert.strictEqual(declarations.memberTypeOf(stopped.deps, { ...stopped.request, access: "write" }).value, stopped.value);
    assert.deepEqual(stopped.observed.map(([role]) => role), reached);
  }
});

async function nativeSelections(library, text) {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const input = analysisInput(fixture, "sdk-minimal");
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": text }, libraries: [
    { name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent },
    { name: "lib.es2023.array.d.ts", text: library },
  ] });
  return { ...input, snapshot };
}

function nativeRequest(source, module, statement) {
  const body = source.modules.find(row => row.module.module === module).module.bodies.find(candidate => candidate.root.kind === "Block");
  const expression = body.root.statements.nodes[statement].expression;
  const node = expression.kind === "PropertyAccessExpression" ? expression : expression.left;
  assert.equal(node.kind, "PropertyAccessExpression");
  const member = node.tsonic;
  const access = member.role === "value" ? "read" : member.access;
  const request = { receiver: node.expression.tsonic.value.views.read.value, access, member: {
    kind: "checked-selection", occurrence: { body: body.body, node: node.id },
    receiver: { body: body.body, node: node.expression.id }, declaration: member.origins.value[0].declaration, origin: node.origin,
  } };
  return { node, request };
}

test("a native array member uses the element of its actual receiver annotation despite checker erasure", async () => {
  const { nativeInt32Input } = await import("./fixtures/native-int32-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const fixture = await loadFrontFixture();
  const input = await nativeInt32Input(fixture,
    "export function inspect(integers:Native[], floats:number[], named:Array<Native>) { integers.inspect; floats.inspect; named.inspect; }",
    true, [], {}, [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent },
      { name: "lib.es2023.array.d.ts", text: "interface Array<T> { readonly inspect:T; }" }]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const deps = { ...captured.value, typeExpansion: input.limits.instantiation.typeExpansion };
  const [integers, floats, named] = [0, 1, 2].map(position => nativeRequest(deps, input.snapshot.entryPoint, position).request);
  assert.equal(integers.member.declaration, floats.member.declaration);
  assert.equal(integers.receiver, named.receiver);
  for (const [request, primitive] of [[integers, "int32"], [floats, "float64"], [named, "int32"]]) {
    const array = types.readType(deps.types, request.receiver);
    assert.equal(array.kind, "array");
    assert.deepEqual(types.readType(deps.types, array.element), { kind: "primitive", primitive });
    const selected = declarations.memberTypeOf(deps, request).value;
    assert.equal(selected.kind, "ok");
    assert.equal(selected.value.read, array.element);
  }
  assert.throws(() => declarations.memberTypeOf(deps, { ...integers, receiver: floats.receiver }),
    /crossed receiver, selection or role/u);
});

test("native member type demand follows both actual Checked occurrences and their independent declaration applications", async tester => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { pipelineWiring } = await import("../../packages/host/dist/pipeline/wiring.js");
  const { createDatabase } = await import("../../packages/host/dist/query/index.js");
  const { checkedSourceViews } = await import("../../packages/host/dist/pipeline/checked-inputs.js");
  const registration = await import("../../packages/host/dist/pipeline/semantic-queries.js");
  const { usedPublicationWork, usedPublicationRecords } = await import("../../packages/host/dist/ir-types/work.js");
  const input = await nativeSelections(
    "interface ReadonlyArray<T> { produce():T[]; readonly marker:boolean; } interface Array<T> { produce():T[]; }",
    `export function inspect<K,V>(left:readonly (readonly [K,V])[], right:readonly (readonly [K,V])[], rows:(readonly [K,V])[]): boolean {
      left.produce; right.produce; left.marker; rows.produce; return true;
    }`);
  const capture = captureSourceBarrier(input);
  assert.equal(capture.kind, "ok", JSON.stringify(capture.diagnostics));
  const deps = { ...capture.value, typeExpansion: input.limits.instantiation.typeExpansion };
  const selected = [0, 1, 2, 3].map(index => nativeRequest(deps, input.snapshot.entryPoint, index));
  const [left, right, marker, mutable] = selected.map(value => value.request);
  assert.equal(left.receiver, right.receiver);
  assert.equal(left.receiver, marker.receiver);
  assert.notEqual(left.receiver, mutable.receiver);
  assert.equal(left.member.declaration, right.member.declaration);
  assert.notEqual(left.member.declaration, mutable.member.declaration);
  assert.notDeepEqual(types.memberTypeRequestData(left), types.memberTypeRequestData(right));
  assert.equal(new Set(selected.map(row => ids.encodeKey(types.memberTypeRequestData(row.request)))).size, 4);
  for (const { node, request } of selected) {
    const inventory = declarations.membersOf(deps, request).value;
    assert.equal(inventory.kind, "ok");
    assert.equal(inventory.value.receiver, request.receiver);
    const entry = inventory.value.members.find(row => row.readOrigins.some(origin => origin.declaration === request.member.declaration));
    assert.equal(entry.key.value, node.name.text);
    assert.equal(entry.kind, node.name.text === "marker" ? "property" : "method");
    const choice = declarations.memberTypeOf(deps, request);
    assert.equal(choice.kind, "done");
    assert.equal(choice.value.kind, "ok");
    const literal = types.readType(deps.types, choice.value.value.read);
    if (node.name.text === "marker") assert.deepEqual(literal, { kind: "primitive", primitive: "bool" });
    else {
      assert.equal(literal.kind, "callable");
      const signature = types.readSignature(deps.types, literal.calls[0]);
      const actual = types.readType(deps.types, node.tsonic.value.views.read.value);
      assert.equal(signature.result, types.readSignature(deps.types, actual.calls[0]).result);
      assert.equal(signature.declaration, request.member.declaration);
      const array = types.readType(deps.types, signature.result);
      assert.equal(array.kind, "array");
      assert.equal(array.readonly, false);
      assert.equal(array.element, types.readType(deps.types, request.receiver).element);
      assert.equal(types.readType(deps.types, array.element).kind, "tuple");
    }
  }
  for (const request of [
    { ...left, member: { ...left.member, receiver: right.member.receiver } },
    { ...left, member: { ...left.member, declaration: mutable.member.declaration } },
    { ...left, member: { ...left.member, declaration: marker.member.declaration } },
    { ...left, member: { ...left.member, origin: right.member.origin } },
  ]) assert.throws(() => declarations.memberTypeOf(deps, request), /actual qualified checked selection/u);
  const crossed = { ...deps, checkedArrayMemberOf: (_request, admit) => {
    const original = deps.checkedArrayMemberOf(right.member, admit);
    assert.equal(original.kind, "complete");
    return { kind: "complete", value: { ...original.value,
      get element() { return assert.fail("a crossed selection never opens its argument"); },
      get description() { return assert.fail("a crossed selection never opens its neutral inventory"); },
    } };
  } };
  assert.throws(() => declarations.memberTypeOf(crossed, left), /crossed receiver, selection or role/u);
  assert.throws(() => declarations.membersOf(crossed, left), /crossed receiver, selection or role/u);
  const coldWork = types.createTypePublicationWork({ maximumWork: 0, maximumCreatedRecords: 10000 });
  const coldDeps = { ...deps, typeWork: coldWork, checkedArrayMemberOf: () => assert.fail("stopped inventory opens no selection") };
  const stoppedInventory = declarations.membersOf(coldDeps, left).value;
  assert.equal(stoppedInventory.kind, "refused");
  assert.equal(stoppedInventory === types.typePublicationRefusalOf(coldWork), true);
  assert.equal(declarations.membersOf(coldDeps, right).value === stoppedInventory, true);
  assert.throws(() => declarations.memberTypeOf(deps, { ...left, access: "write" }), /crossed receiver, selection or role/u);
  assert.throws(() => declarations.memberTypeOf(deps, { ...left, member: 0 }), /actual retained typed member inventory/u);

  const producer = pipelineWiring.decls.memberTypeOf;
  const calls = [];
  const grouping = pipelineWiring.infer.groupsOf;
  const table = pipelineWiring.rules.createRuleTable;
  const solve = pipelineWiring.infer.solveGroup;
  let liveDeclarations;
  let liveGroups;
  let liveInference;
  let beforeIssue;
  tester.mock.method(pipelineWiring.infer, "groupsOf", (...args) => {
    const grouped = grouping(...args);
    if (grouped.kind === "ok") liveGroups = grouped.value;
    return grouped;
  });
  tester.mock.method(pipelineWiring.infer, "solveGroup", (inference, ...args) => {
    liveInference = inference;
    return solve(inference, ...args);
  });
  tester.mock.method(pipelineWiring.rules, "createRuleTable", rulesDeps => {
    const rules = table(rulesDeps);
    const actual = rules.constraints.member;
    return { ...rules, constraints: { ...rules.constraints, member: { ...actual, evaluate: (input, work) => {
      if (input.constraint.occurrence.node === left.member.occurrence.node)
        beforeIssue = { work: usedPublicationWork(work.typeWork), records: usedPublicationRecords(work.typeWork), unit: work.unit };
      return actual.evaluate(input, work);
    } } } };
  });
  tester.mock.method(pipelineWiring.decls, "memberTypeOf", (live, request) => {
    liveDeclarations = live;
    const result = producer(live, request);
    calls.push({ key: types.memberTypeRequestData(request), outcome: result.value.kind });
    return result;
  });
  assert.throws(() => analyzeHostProgram(input), /actual selected native receiver representation/u);
  assert.deepEqual(calls, [{ key: types.memberTypeRequestData(left), outcome: "ok" }]);

  const base = { declarations: liveDeclarations, instantiation: input.limits.instantiation };
  const registered = registration.createSourceSemanticQueries(base, { inference: liveInference, groups: liveGroups,
    sources: checkedSourceViews(liveDeclarations.modules), forms: registration.formDiagnosticsQuery(base, () => false),
    projectForms: new Map(), groupForms: () => assert.fail("No Forms dependency in an independent member type demand"),
    bindingScopeOf: liveInference.bindingScopeOf,
    placementViews: {
      get types() { return assert.fail("No solve during an independent member type demand"); },
      declarationOf: () => assert.fail("No placement declaration during an independent member type demand"),
    } });
  const database = observeQueryCalls(createDatabase(base, input.limits.query, () => assert.fail("No recursive member type demand")));
  const memberQuery = registered.queries.memberTypeOf;
  const inventoryQuery = registered.queries.membersOf;
  const exactCopy = request => ({ ...request, member: { ...request.member, occurrence: { ...request.member.occurrence },
    receiver: { ...request.member.receiver } } });
  const live = [0, 1].map(index => nativeRequest(liveDeclarations, input.snapshot.entryPoint, index));
  for (const { request } of live) {
    const inventory = database.run(inventoryQuery, request);
    assert.equal(inventory.kind, "completed");
    assert.equal(database.run(inventoryQuery, exactCopy(request)).value === inventory.value, true);
    assert.deepEqual(database.errorOf({ request: { query: "membersOf", key: types.memberTypeRequestData(request) },
      position: { kind: "result" } }), { kind: "completed", error: null });
    const first = database.run(memberQuery, request);
    assert.equal(first.kind, "completed");
    const warm = database.run(memberQuery, exactCopy(request));
    assert.equal(warm.kind, "completed");
    assert.equal(warm.value === first.value, true);
  }
  const starts = database.started.filter(row => row.query === "memberTypeOf");
  assert.deepEqual(starts.map(row => row.key), live.map(row => types.memberTypeRequestData(row.request)));
  const inventories = database.started.filter(row => row.query === "membersOf");
  assert.deepEqual(inventories.map(row => row.key), live.map(row => types.memberTypeRequestData(row.request)));
  const completed = live.map(({ request }) => {
    const value = database.run(memberQuery, request).value;
    const origin = { request: { query: "memberTypeOf", key: types.memberTypeRequestData(request) }, position: { kind: "result" } };
    assert.deepEqual(database.errorOf(origin), { kind: "completed", error: null });
    return { kind: "memberTypeOf", request: exactCopy(request), value, origin, error: null };
  });
  const rules = table({ types: liveDeclarations.types, typeExpansion: input.limits.instantiation.typeExpansion,
    selectedNativeFacts: input.snapshot.nativeFacts });
  const { request: original, node } = live[0];
  const emptyBindings = { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] };
  const reader = (receiver, occurrence, work) => rules.member({ context: { occurrence, bindings: emptyBindings, origin: node.origin },
    receiver: { type: original.receiver, component: { kind: "body", value: receiver }, category: { kind: "dynamic" },
      numeric: null, pointer: null, sum: null, nominal: null },
    key: node.name.tsonic.key.value, access: "read", origins: node.tsonic.origins.value }, null, work);
  const issue = (work = liveDeclarations.typeWork) => reader(original.member.receiver, original.member.occurrence,
    { typeWork: work, unit: beforeIssue.unit });
  for (const bad of [completed[1], { ...completed[0], origin: completed[1].origin }, { ...completed[0], origin: {
    ...completed[0].origin, request: { query: "memberTypeOf", key: completed[0].origin.request.key.slice(0, -1) },
  } }]) {
    const step = issue();
    assert.throws(() => rules.resumeMember(step.paused, [bad],
      { typeWork: liveDeclarations.typeWork, unit: beforeIssue.unit }), /qualified selected member type|actual completed result position/u);
  }
  const copied = issue();
  assert.deepEqual(types.memberTypeRequestData(copied.requests[0].request), types.memberTypeRequestData(original));
  assert.throws(() => rules.resumeMember(copied.paused, [completed[0]],
    { typeWork: liveDeclarations.typeWork, unit: beforeIssue.unit }), /actual selected native receiver representation/u);

  const qualifiedWidth = 1 + types.memberTypeRequestData(original).reduce((sum, value) =>
    sum + 1 + (typeof value === "string" ? value.length : 0), 0);
  for (const [maximumWork, maximumCreatedRecords, expected] of [
    [0, 11, []], [qualifiedWidth - 1, 11, ["access body", "receiver body"]],
    [qualifiedWidth, 10, ["access body", "receiver body"]],
    [qualifiedWidth, 11, ["access body", "receiver body", "access node", "receiver node"]],
  ]) {
    const seen = [];
    const offered = (label, value) => ({
      get body() { seen.push(label + " body"); return value.body; },
      get node() { seen.push(label + " node"); return value.node; },
    });
    const typeWork = types.createTypePublicationWork({ maximumWork, maximumCreatedRecords });
    const step = reader(offered("receiver", original.member.receiver), offered("access", original.member.occurrence),
      { typeWork, unit: beforeIssue.unit });
    if (maximumWork === qualifiedWidth && maximumCreatedRecords === 11) {
      assert.equal(step.kind, "paused");
      assert.deepEqual(types.memberTypeRequestData(step.requests[0].request), types.memberTypeRequestData(original));
      assert.equal(usedPublicationWork(typeWork), qualifiedWidth);
      assert.equal(usedPublicationRecords(typeWork), 11);
    } else {
      assert.equal(step.kind, "done");
      assert.equal(step.value.kind, "refused");
      assert.equal(step.value === types.typePublicationRefusalOf(typeWork), true);
    }
    assert.deepEqual(seen, expected);
  }
  const issueCap = beforeIssue.work;
  const parentUnit = beforeIssue.unit;
  calls.length = 0;
  const stopped = analyzeHostProgram({ ...input, limits: { ...input.limits, instantiation: {
    ...input.limits.instantiation, maximumWork: issueCap,
  } } });
  assert.equal(stopped.kind, "refused");
  assert.equal(stopped.diagnostics[0].code.name, "TSONIC_COMPILER_RESOURCE_LIMIT");
  assert.deepEqual(stopped.diagnostics[0].evidence.slice(0, 3), ["work", parentUnit.query, ids.encodeKey(parentUnit.key)]);
  assert.deepEqual(calls, [], "the unissued selected request never reached the Query producer");
});

test("equal native carriers keep both independently selected generic accessor members and their ordered binders", async tester => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { pipelineWiring } = await import("../../packages/host/dist/pipeline/wiring.js");
  const input = await nativeSelections(`
    interface Array<T> { get first():T; set first(value:T); }
    interface Array<T> { get second():T; set second(value:T); }
  `, `export function inspect(rows:number[]): boolean { rows.first += 1; rows.second += 1; return true; }`);
  const opened = [];
  const capture = pipelineWiring.front.captureModules;
  tester.mock.method(pipelineWiring.front, "captureModules", (...args) => {
    const result = capture(...args);
    if (result.kind !== "ok") return result;
    const raw = result.value.find(row => row.module === input.snapshot.entryPoint);
    const uses = raw.memberUses.filter(row => row.access === "read-write");
    assert.equal(uses.length, 2);
    for (const [index, use] of uses.entries()) {
      assert.equal(use.kind, "property");
      const [original] = use.readDeclarations;
      const description = raw.types.interfaceDescriptions.find(row =>
        row.group.evidence.declarations.some(declaration => declaration.module === original.module));
      const inventory = raw.types.members[raw.types.types[description.shape].form.value.inventory];
      const target = inventory.members.find(member => member.origins.some(origin => origin.kind === "declaration"
        && origin.declaration.module === original.module && origin.declaration.node === original.node));
      assert.ok(target);
      for (const role of ["read", "write"]) {
        const fact = target[role];
        Object.defineProperty(target, role, { get() { opened.push([index, role]); return fact; } });
      }
    }
    return result;
  });
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  assert.deepEqual(opened, []);
  const deps = { ...captured.value, typeExpansion: input.limits.instantiation.typeExpansion };
  const [first, second] = [0, 1].map(index => nativeRequest(deps, input.snapshot.entryPoint, index).request);
  assert.equal(first.receiver, second.receiver);
  assert.notEqual(first.member.declaration, second.member.declaration);
  assert.notDeepEqual(first.member.receiver, second.member.receiver);
  const admit = (work, records) => types.admitTypePublicationStep(deps.typeWork, work, records);
  const receipts = [first, second].map(request => {
    const receipt = deps.checkedArrayMemberOf(request.member, admit);
    assert.equal(receipt.kind, "complete");
    assert.equal(receipt.value.arms.access, "read-write");
    return receipt.value;
  });
  const [left, right] = receipts;
  assert.equal(left.description === right.description, true, "distinct selections share the genuine neutral declaration group");
  const { group, recipe } = left.description;
  assert.equal(group.slots.length, 1);
  const [slot] = group.slots;
  assert.equal(slot.scope, "local");
  const fragments = group.definitions.map(definition => {
    const module = deps.modules.find(row => row.module.items.some(item => item.definition === definition));
    const node = module.nodes[module.module.items.find(item => item.definition === definition).node];
    assert.equal(node.kind, "InterfaceDeclaration");
    return node;
  });
  assert.deepEqual(slot.parameters, fragments.map(node => node.typeParameters.nodes[0].tsonic.parameter.declaration));
  const ownerOf = (declaration, kind) => {
    const owner = fragments.findIndex(fragment => fragment.members.nodes.some(node =>
      node.kind === kind && node.tsonic.definition === declaration));
    assert.ok(owner >= 0);
    return owner;
  };
  assert.notEqual(ownerOf(left.arms.read, "GetAccessor"), ownerOf(right.arms.read, "GetAccessor"));
  assert.equal(new Set(receipts.flatMap(row => [row.arms.read, row.arms.write])).size, 4);
  for (const [index, request] of [first, second].entries()) {
    const receipt = receipts[index];
    const unit = { query: "memberTypeOf", key: types.memberTypeRequestData(request) };
    const neutral = recipe.member(unit, receipt.arms, request.access);
    assert.equal(neutral.kind, "ok");
    assert.equal(ownerOf(receipt.arms.read, "GetAccessor"), ownerOf(receipt.arms.write, "SetAccessor"));
    for (const [role, kind] of [["read", "GetAccessor"], ["write", "SetAccessor"]]) {
      assert.deepEqual(types.readType(deps.types, neutral.value[role]),
        { kind: "merged-parameter", parameters: slot.parameters }, kind);
    }
    const bound = declarations.memberTypeOf(deps, request).value;
    assert.equal(bound.kind, "ok");
    const element = types.readType(deps.types, request.receiver).element;
    assert.deepEqual(bound.value, { access: "read-write", read: element, write: element });
  }
  assert.deepEqual(opened, [0, 0, 1, 1].flatMap(index => [[index, "read"], [index, "write"]]));
  opened.length = 0;
  const selected = checkedArrayMemberOf => ({ ...deps, checkedArrayMemberOf });
  assert.throws(() => declarations.memberTypeOf(selected((_selector, pay) =>
    deps.checkedArrayMemberOf(second.member, pay)), first), /crossed receiver, selection or role/u);
  assert.throws(() => declarations.memberTypeOf(selected((selector, pay) => {
    const actual = deps.checkedArrayMemberOf(selector, pay);
    assert.equal(actual.kind, "complete");
    return { kind: "complete", value: { ...actual.value, arms: { ...actual.value.arms, write: right.arms.write } } };
  }), first), /original neutral header and roles/u);
  assert.deepEqual(opened, [], "crossing either the selection or only its write origin opens no member value");
});

test("native accessor demand keeps distinct original read and write arms and never opens a later value on cut", async tester => {
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { pipelineWiring } = await import("../../packages/host/dist/pipeline/wiring.js");
  const { usedPublicationWork, usedPublicationRecords } = await import("../../packages/host/dist/ir-types/work.js");
  const input = await nativeSelections("interface Array<T> { get measure():number; set measure(value:number); readonly unused:boolean; }",
    `export function inspect(rows:boolean[]): boolean { rows.measure; rows.measure = 2; rows.measure += 1; return true; }`);
  let observed;
  let account;
  const capture = pipelineWiring.front.captureModules;
  tester.mock.method(pipelineWiring.front, "captureModules", (...args) => {
    const result = capture(...args);
    if (result.kind !== "ok") return result;
    const raw = result.value.find(row => row.module === input.snapshot.entryPoint);
    if (raw === undefined) return result;
    const selected = raw.memberUses.find(row => row.access === "read-write");
    assert.equal(selected.kind, "property");
    const original = selected.readDeclarations[0];
    const description = raw.types.interfaceDescriptions.find(row =>
      row.group.evidence.declarations.some(declaration => declaration.module === original.module));
    const inventory = raw.types.members[raw.types.types[description.shape].form.value.inventory];
    const target = inventory.members.find(member => member.origins.some(origin => origin.kind === "declaration"
      && origin.declaration.module === original.module && origin.declaration.node === original.node));
    const unused = inventory.members.find(member => member.name === "unused");
    for (const role of ["read", "write"]) {
      const value = target[role];
      Object.defineProperty(target, role, { get() {
        assert.ok(account !== undefined, "Checked capture must not open the neutral role");
        observed.push([role, usedPublicationWork(account), usedPublicationRecords(account)]);
        return value;
      } });
      Object.defineProperty(unused, role, { get() { assert.fail("an unrelated member's value must stay unread"); } });
    }
    return result;
  });
  const select = (position, limits = input.limits.instantiation) => {
    account = undefined;
    observed = [];
    const capture = captureSourceBarrier({ ...input, limits: { ...input.limits, instantiation: limits } });
    assert.equal(capture.kind, "ok", JSON.stringify(capture.diagnostics));
    account = capture.value.typeWork;
    const sourceWork = usedPublicationWork(account);
    const sourceRecords = usedPublicationRecords(account);
    const { request } = nativeRequest(capture.value, input.snapshot.entryPoint, position);
    const deps = { ...capture.value, typeExpansion: limits.typeExpansion,
      get checkedArrayMemberOf() {
        observed.push(["source", usedPublicationWork(account), usedPublicationRecords(account)]);
        return capture.value.checkedArrayMemberOf;
      } };
    return { deps, sourceWork, sourceRecords, request, value: declarations.memberTypeOf(deps, request).value, observed };
  };
  for (const [position, access, roles] of [[0, "read", ["read"]], [1, "write", ["write"]], [2, "read-write", ["read", "write"]]]) {
    const actual = select(position);
    assert.equal(actual.value.kind, "ok");
    assert.equal(actual.value.value.access, access);
    assert.deepEqual(actual.observed.map(([role]) => role), ["source", ...roles]);
    for (const role of roles)
      assert.deepEqual(types.readType(actual.deps.types, actual.value.value[role]), { kind: "primitive", primitive: "float64" });
  }
  const actual = select(2);
  const finishWork = usedPublicationWork(actual.deps.typeWork);
  const finishRecords = usedPublicationRecords(actual.deps.typeWork);
  const prefix = actual.observed.slice();
  const independent = actual.deps.checkedArrayMemberOf(actual.request.member, () => null);
  assert.equal(independent.kind, "complete");
  assert.equal(independent.value.arms.access, "read-write");
  assert.notEqual(independent.value.arms.read, independent.value.arms.write);
  const unit = { query: "memberTypeOf", key: types.memberTypeRequestData(actual.request) };
  assert.throws(() => independent.value.description.recipe.member(unit,
    { access: "read-write", read: independent.value.arms.read, write: independent.value.arms.read }, "read-write"),
  /original neutral header and roles/u);
  const limits = input.limits.instantiation;
  const [, [, readWork], [, writeWork]] = actual.observed;
  assert.ok(actual.sourceWork < readWork && readWork < writeWork && writeWork <= finishWork);
  const checkStop = (caps, seen) => {
    const stopped = select(2, { ...limits, ...caps });
    assert.equal(stopped.value.kind, "refused");
    assert.strictEqual(stopped.value, types.typePublicationRefusalOf(stopped.deps.typeWork));
    assert.deepEqual(stopped.observed.map(([role]) => role), seen);
    const limit = "maximumWork" in caps ? "work" : "created-records";
    assert.deepEqual(stopped.value.diagnostics[0].evidence.slice(0, 3),
      [limit, unit.query, ids.encodeKey(types.memberTypeRequestData(stopped.request))]);
    const unread = () => assert.fail("an already refused account must not open any part of the next request");
    assert.strictEqual(declarations.memberTypeOf(stopped.deps, {
      get receiver() { return unread(); }, get member() { return unread(); }, get access() { return unread(); },
    }).value, stopped.value);
    assert.deepEqual(stopped.observed.map(([role]) => role), seen);
  };
  for (let maximumWork = actual.sourceWork; maximumWork < finishWork; maximumWork += 1)
    checkStop({ maximumWork }, prefix.filter(([, work]) => work <= maximumWork).map(([role]) => role));
  for (let maximumCreatedRecords = actual.sourceRecords; maximumCreatedRecords < finishRecords; maximumCreatedRecords += 1)
    checkStop({ maximumCreatedRecords }, prefix.filter(([, , records]) => records <= maximumCreatedRecords).map(([role]) => role));
  const exact = select(2, { ...limits, maximumWork: finishWork, maximumCreatedRecords: finishRecords });
  assert.equal(exact.value.kind, "ok");
  assert.deepEqual(exact.observed, prefix);
});

test("an inherited construct offer retains the separately authored endpoint of its actual constructor", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Base<T> { constructor(value:T) {} }
    class Intermediate<U> extends Base<U> {}
    class Leaf extends Intermediate<boolean> {}
    class Peer { constructor(value:boolean) {} }
    class Default {}
    class Implicit extends Default {}
    export type LeafConstructor = typeof Leaf;
    export type ImplicitConstructor = typeof Implicit;
  `);
  const source = captureSourceBarrier(input);
  assert.equal(source.kind, "ok", JSON.stringify(source.diagnostics));
  const deps = { ...source.value, typeExpansion: expansion };
  const { module } = deps.modules.find(row => row.module.module === input.snapshot.entryPoint);
  const [base, , leaf, peer, , implicit, leafAlias, implicitAlias] = module.tree.statements.nodes;
  const actual = base.members.nodes[0].tsonic.signatures[0];
  const other = peer.members.nodes[0].tsonic.signatures[0];
  const receiver = leafAlias.type.tsonic.type.value;
  const inventory = answer(deps, receiver);
  assert.equal(inventory.constructors.length, 1);
  const [correspondence] = inventory.constructors;
  assert.notEqual(correspondence.signature, actual.signature);
  assert.equal(correspondence.signature, inventory.constructs[0]);
  assert.equal(correspondence.declaration, actual.declaration);
  assert.equal(correspondence.body, actual.body);
  const selected = types.readSignature(deps.types, correspondence.signature);
  assert.deepEqual(types.readType(deps.types, selected.parameters[0].type), { kind: "primitive", primitive: "bool" });
  assert.equal(types.readType(deps.types, selected.result).definition, leaf.tsonic.definition);
  const description = deps.classDescriptionOf(leaf.tsonic.definition, "value");
  const request = { query: "membersOf", key: receiver };
  const recipe = description.recipe.inventory(request);
  assert.equal(recipe.kind, "ok");
  assert.deepEqual(recipe.value.constructs, [{ signature: correspondence.signature, authored: actual.signature }]);
  assert.throws(() => declarations.membersOf({ ...deps, classDescriptionOf: () => ({ ...description,
    recipe: { ...description.recipe, inventory: () => ({ ...recipe, value: { ...recipe.value,
      constructs: [{ signature: correspondence.signature, authored: other.signature }] } }) } }) }, receiver),
  /original signature of its actual declaration/u);
  const defaultInventory = answer(deps, implicitAlias.type.tsonic.type.value);
  const [defaultOffer] = defaultInventory.constructors;
  assert.equal(defaultOffer.declaration, null);
  assert.equal(defaultOffer.body, null);
  assert.equal(types.readType(deps.types, types.readSignature(deps.types, defaultOffer.signature).result).definition, implicit.tsonic.definition);
});

test("a static access through a derived value does not activate the inherited constructor it describes", async () => {
  const fixture = await loadFrontFixture();
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Base<T> { constructor(value:T) {} static flag:boolean=false; }
    class Intermediate<U> extends Base<U> {}
    class Derived extends Intermediate<boolean> {}
    export function run():boolean { return Derived.flag; }
  `, ["run"]);
  const answer = analyzeHostProgram(input);
  assert.equal(answer.kind, "ok", JSON.stringify(answer.diagnostics));
  const chapter = answer.value.modules.find(module => module.module === input.snapshot.entryPoint);
  const executions = chapter.bodies.filter(body => body.kind === "selected");
  const module = executions.find(body => body.tir.root.kind === "SourceFile");
  const declaration = module.tir.root.statements.nodes[0].node.members.nodes[0].tsonic.template.body;
  assert.equal(chapter.bodies.find(body => body.tir.body === declaration).kind, "template");
  assert.equal(executions.some(body => body.tir.body === declaration), false);
});

test("membersOf projects real checked accessor origins and construct endpoints without demanding their value types", async () => {
  assert.equal(process.env.TSONIC_TEST_ADMISSION !== undefined, true);
  const fixture = await loadFrontFixture();
  const actual = fixture.checkedModuleOf("export type Fields={get flag():boolean;set flag(value:boolean);new():boolean;};");
  const alias = actual.checked.tree.statements.nodes[0];
  const receiver = alias.type.tsonic.type.value;
  const nodes = fixture.hir.indexSyntaxTree(actual.checked.tree);
  const deps = { modules: [{ module: actual.checked, nodes }], types: actual.interner, typeWork: fixtureTypeWork(types), typeExpansion: expansion };
  const inventory = answer(deps, receiver);
  assert.equal(inventory.members.length, 1);
  assert.equal(inventory.accessors.length, 2);
  const getter = nodes.find(node => node.kind === "GetAccessor");
  const setter = nodes.find(node => node.kind === "SetAccessor");
  assert.equal(getter !== undefined && setter !== undefined, true);
  assert.equal(inventory.accessors.some(row => row.getter === getter.tsonic.definition && row.setter === null), true);
  assert.equal(inventory.accessors.some(row => row.setter === setter.tsonic.definition && row.getter === null), true);
  assert.equal(inventory.constructs.length, 1);
  assert.equal(inventory.constructors.length, 1);
  const constructor = nodes.find(node => node.kind === "ConstructSignature");
  assert.equal(constructor !== undefined, true);
  assert.deepEqual(inventory.constructors[0], { signature: inventory.constructs[0], declaration: constructor.tsonic.definition, body: null });
});

test("memberTypeOf opens exactly the original checked getter and setter arms", async () => {
  const fixture = await loadFrontFixture();
  const actual = fixture.checkedModuleOf(`export type Fields = {
    get flag(): boolean; set flag(value: boolean | null);
    get readable(): boolean;
    set writable(value: boolean | null);
  };`);
  const [alias] = actual.checked.tree.statements.nodes;
  const receiver = alias.type.tsonic.type.value;
  const nodes = fixture.hir.indexSyntaxTree(actual.checked.tree);
  const deps = { modules: [{ module: actual.checked, nodes }], types: actual.interner,
    typeWork: fixtureTypeWork(types), typeExpansion: expansion };
  const inventory = answer(deps, receiver);
  const member = inventory.members.findIndex(row => row.key.value === "flag");
  const row = types.readType(actual.interner, receiver).members[member];
  const [getterOrigin] = inventory.members[member].readOrigins;
  const [setterOrigin] = inventory.members[member].writeOrigins;
  const getter = nodes.find(node => node.kind === "GetAccessor" && node.tsonic.definition === getterOrigin.declaration);
  const setter = nodes.find(node => node.kind === "SetAccessor" && node.tsonic.definition === setterOrigin.declaration);
  const read = types.readSignature(actual.interner, getter.tsonic.signatures[0].signature).result;
  const write = types.readSignature(actual.interner, setter.tsonic.signatures[0].signature).parameters[0].type;
  assert.notEqual(read, write);
  const reads = [];
  let retainedRead = read;
  Object.defineProperties(row, {
    read: { get() { reads.push("read"); return retainedRead; } },
    write: { get() { reads.push("write"); return write; } },
  });
  const request = { receiver, member, access: "read-write" };
  for (const [access, expected] of [["read", { read }], ["write", { write }], ["read-write", { read, write }]]) {
    reads.length = 0;
    const value = declarations.memberTypeOf(deps, { ...request, access }).value;
    assert.equal(value.kind, "ok");
    assert.deepEqual(value.value, { access, ...expected });
    assert.deepEqual(reads, Object.keys(expected), "only the selected fields are read in order");
  }
  for (const [name, expected] of [["readable", { read, write: null }], ["writable", { read: null, write }]]) {
    const ordinal = inventory.members.findIndex(row => row.key.value === name);
    const value = declarations.memberTypeOf(deps, { ...request, member: ordinal }).value;
    assert.deepEqual(value.value, { access: "read-write", ...expected });
  }
  const readCost = 1 + getterOrigin.declaration.length;
  const writeCost = 1 + setterOrigin.declaration.length;
  for (const [maximumWork, reached, expectedOrigin] of [[readCost - 1, [], getter.origin],
    [readCost + writeCost - 1, ["read"], setter.origin], [readCost + writeCost, ["read", "write"], null]]) {
    reads.length = 0;
    const typeWork = types.createTypePublicationWork({ maximumWork, maximumCreatedRecords: 0 });
    const limited = { ...deps, typeWork };
    const value = declarations.memberTypeOf(limited, request).value;
    assert.deepEqual(reads, reached);
    if (expectedOrigin === null) assert.equal(value.kind, "ok");
    else {
      assert.strictEqual(value, types.typePublicationRefusalOf(typeWork));
      assert.equal(value.kind, "refused");
      assert.deepEqual(value.diagnostics[0].site, { kind: "source", origin: expectedOrigin });
      const unopened = new Proxy({}, { get() { assert.fail("A previous resource stop does not reopen any accessor arm."); } });
      assert.strictEqual(declarations.memberTypeOf(limited, unopened).value, value);
      const unopenedInventory = { ...limited,
        get types() { return assert.fail("An exhausted member producer cannot reopen the receiver inventory."); } };
      assert.equal(declarations.membersOf(unopenedInventory, receiver).value === value, true);
    }
  }
  Object.defineProperty(row, "readOrigins", { value: [setterOrigin] });
  assert.throws(() => declarations.memberTypeOf(deps, { ...request, access: "read" }), /declaration of its requested arm/);
  Object.defineProperty(row, "readOrigins", { value: [{ kind: "intrinsic", symbol: "unqualified" }] });
  assert.throws(() => declarations.memberTypeOf(deps, { ...request, access: "read" }), /actual declared origin/);
  Object.defineProperty(row, "readOrigins", { value: [getterOrigin] });
  for (const type of [null, insertFixtureType(types, actual.interner, { kind: "error" })]) {
    retainedRead = type;
    reads.length = 0;
    assert.throws(() => declarations.memberTypeOf(deps, request), /declared accessor arm requires its actual checked type/);
    assert.deepEqual(reads, ["read"]);
  }
});

test("memberTypeOf keeps independently bound accessor values on the same checked declaration", async () => {
  const fixture = await loadFrontFixture();
  const actual = fixture.checkedModuleOf("export type Holder<T> = { get flag(): T; set flag(value: T | null); };");
  const [alias] = actual.checked.tree.statements.nodes;
  const nodes = fixture.hir.indexSyntaxTree(actual.checked.tree);
  const scope = fixture.hir.deriveDeclarationScopes(actual.checked, nodes).bindingScopeOf(alias.tsonic.definition);
  const [parameter] = scope.classParameters;
  const original = alias.type.tsonic.type.value;
  const deps = { modules: [{ module: actual.checked, nodes }], types: actual.interner,
    typeWork: fixtureTypeWork(types), typeExpansion: expansion };
  const originalInventory = answer(deps, original);
  const originalValue = declarations.memberTypeOf(deps, { receiver: original, member: 0, access: "read" }).value;
  assert.equal(originalValue.kind, "ok");
  assert.deepEqual(types.readType(actual.interner, originalValue.value.read), { kind: "param", parameter });
  const applied = [];
  for (const term of [{ kind: "string" }, { kind: "primitive", primitive: "bool" }]) {
    const bound = types.internType(actual.interner, term);
    const bindings = { ...types.rigidBindings(scope), classBindings: [{ kind: "bound", parameter, type: bound }] };
    const sealed = types.substitute(actual.interner, [original], bindings, expansion, deps.typeWork);
    assert.equal(sealed.kind, "complete");
    const [receiver] = sealed.value;
    assert.deepEqual(answer(deps, receiver).accessors, originalInventory.accessors);
    const value = declarations.memberTypeOf(deps, { receiver, member: 0, access: "read-write" }).value;
    assert.equal(value.kind, "ok");
    assert.equal(value.value.read, bound);
    assert.deepEqual(types.readType(actual.interner, value.value.write), { kind: "optional", value: bound });
    applied.push(receiver);
  }
  assert.notEqual(applied[0], applied[1]);
  assert.deepEqual(declarations.memberTypeOf(deps, { receiver: original, member: 0, access: "read" }).value, originalValue);
});

test("membersOf consumes construct correspondence metadata but never a constructor parameter or result type", () => {
  const interner = types.createTypeInterner();
  const boolean = insertFixtureType(types, interner, { kind: "primitive", primitive: "bool" });
  const construct = insertFixtureSignature(types, interner, { declaration: null, owner: null, composition: null, kind: "construct",
    typeParameters: [], receiver: null, parameters: [], result: boolean });
  const receiver = insertFixtureType(types, interner, { kind: "callable", calls: [], constructs: [construct] });
  const signature = types.readSignature(interner, construct);
  const unexpected = () => { throw new Error("a constructor type position was read"); };
  Object.defineProperty(signature, "parameters", { get: unexpected });
  Object.defineProperty(signature, "result", { get: unexpected });
  const inventory = answer({ types: interner, typeWork: fixtureTypeWork(types), modules: [], typeExpansion: expansion }, receiver);
  assert.deepEqual(inventory.constructors, [{ signature: construct, declaration: null, body: null }]);
});

test("membersOf rejects missing, foreign and crossed real correspondence associations instead of fabricating them", async () => {
  const fixture = await loadFrontFixture();
  const actual = fixture.checkedModuleOf("export type Fields={plain:boolean;get flag():boolean;set flag(value:boolean);new():boolean;};");
  const alias = actual.checked.tree.statements.nodes[0];
  const receiver = alias.type.tsonic.type.value;
  const term = types.readType(actual.interner, receiver);
  const nodes = fixture.hir.indexSyntaxTree(actual.checked.tree);
  const deps = { modules: [{ module: actual.checked, nodes }], types: actual.interner, typeWork: fixtureTypeWork(types), typeExpansion: expansion };
  const accessor = term.members.find(member => member.kind === "accessor");
  const property = term.members.find(member => member.kind === "property");
  assert.equal(accessor !== undefined && property !== undefined, true);
  const altered = origins => insertFixtureType(types, actual.interner, { ...term,
    members: term.members.map(member => member === accessor ? { ...member, origins } : member) });
  assert.throws(() => declarations.membersOf(deps, altered(property.origins)), /actual getter or setter declaration/);
  assert.throws(() => declarations.membersOf(deps, altered([{ kind: "mapped", owner: source, key: accessor.key }])),
    /actual checked origin correspondence/);
  assert.throws(() => declarations.membersOf(deps, altered([origin])), /module is not a checked module/);
  const getter = nodes.find(node => node.kind === "GetAccessor");
  assert.equal(getter !== undefined, true);
  const withoutGetter = { ...deps, modules: [{ module: { ...actual.checked,
    items: actual.checked.items.filter(item => item.definition !== getter.tsonic.definition) }, nodes }] };
  assert.throws(() => declarations.membersOf(withoutGetter, receiver), /actual checked declaration/);
  const wrongNode = { ...deps, modules: [{ module: actual.checked,
    nodes: nodes.map(node => node === getter ? { ...node, id: ids.nodeId(nodes.length) } : node) }] };
  assert.throws(() => declarations.membersOf(wrongNode, receiver), /actual checked declaration/);
  const constructor = nodes.find(node => node.kind === "ConstructSignature");
  assert.equal(constructor !== undefined, true);
  const withConstructor = tsonic => ({ ...deps, modules: [{ module: actual.checked,
    nodes: nodes.map(node => node === constructor ? { ...node, tsonic } : node) }] });
  assert.throws(() => declarations.membersOf(withConstructor(null), receiver), /actual checked endpoint/);
  assert.throws(() => declarations.membersOf(withConstructor(property.tsonic ?? {}), receiver), /actual checked endpoint/);
  assert.throws(() => declarations.membersOf(withConstructor({ ...constructor.tsonic, signatures: [] }), receiver),
    /one agreeing actual body association/);
  const otherBody = actual.checked.bodies[0].body;
  assert.throws(() => declarations.membersOf(withConstructor({ ...constructor.tsonic, signatures: [
    ...constructor.tsonic.signatures, { ...constructor.tsonic.signatures[0], body: otherBody }] }), receiver),
  /one agreeing actual body association/);
  const boolean = insertFixtureType(types, actual.interner, { kind: "primitive", primitive: "bool" });
  const call = insertFixtureSignature(types, actual.interner, { declaration: null, owner: null, composition: null, kind: "call",
    typeParameters: [], receiver: null, parameters: [], result: boolean });
  const wrongKind = insertFixtureType(types, actual.interner, { kind: "callable", calls: [], constructs: [call] });
  assert.throws(() => declarations.membersOf(deps, wrongKind), /actual construct signature/);
});
