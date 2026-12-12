import { observeAnalysis } from "./fixtures/analysis-observations.mjs";
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { accesses, interfaceSource } from "./fixtures/accessor-source.mjs";

let fixture;
let captureSourceBarrier;
let typeSourceBarrier;
let analyzeHostProgram;
let createAccount;
let decls;
let infer;
let types;
let usedPublicationWork;
let usedPublicationRecords;
let mir;
let sameCheckedMemberTarget;

before(async () => {
  assert.notEqual(process.env.TSONIC_TEST_ADMISSION, undefined);
  fixture = await loadFrontFixture();
  ({ captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js"));
  ({ typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js"));
  ({ analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js"));
  ({ createAccount } = await import("../../packages/host/dist/dataflow/index.js"));
  ({ pipelineWiring: { decls, infer } } = await import("../../packages/host/dist/pipeline/wiring.js"));
  types = await import("../../packages/host/dist/ir-types/index.js");
  ({ usedPublicationWork, usedPublicationRecords } = await import("../../packages/host/dist/ir-types/work.js"));
  mir = await import("../../packages/host/dist/ir-mir/index.js");
  ({ sameCheckedMemberTarget } = await import("../../packages/host/dist/ir-hir/index.js"));
});

test("authored interface properties issue only their used accessors in the declaring scope", () => {
  const raw = analysisInput(fixture, "sdk-minimal", `
    interface Left {value:boolean; untouched:boolean;}
    interface Right {readonly value:boolean;}
    export function update(left:Left,right:Right):boolean {left.value=right.value;return left.value;}
  `, ["update"]);
  const input = { ...raw, snapshot: { ...raw.snapshot, nativeFacts: { ...raw.snapshot.nativeFacts, nominalReferenceView: "preserve-reference" } } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const source = captured.value;
  const [left, right] = source.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes;
  const [value, unused] = left.members.nodes;
  const [peer] = right.members.nodes;
  const directory = source.nativeProperties;
  const key = property => property.tsonic.declaration.definition;
  for (const property of [value, unused, peer]) assert.equal(directory.ready(key(property)), null);
  const typed = typeSourceBarrier(input, source, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const writable = directory.ready(key(value));
  const readonly = directory.ready(key(peer));
  assert.equal(writable.node === value && readonly.node === peer, true);
  assert.equal(writable.getter.declaration, key(value));
  assert.equal(writable.setter.declaration, key(value));
  assert.notEqual(writable.getter.signature, writable.setter.signature);
  assert.equal(readonly.getter.declaration, key(peer));
  assert.equal(readonly.setter, null);
  assert.equal(directory.ready(key(unused)), null);
});

test("an optional property and an explicit absence use the same accessor storage, not the bare annotation", () => {
  const raw = analysisInput(fixture, "sdk-minimal", `
    interface Slot { optional?:boolean; explicit:boolean|undefined; untouched?:boolean; }
    export function assign(slot:Slot, flag:boolean):void { slot.optional=flag; }
  `, ["assign"]);
  const input = { ...raw, snapshot: { ...raw.snapshot, nativeFacts: { ...raw.snapshot.nativeFacts, nominalReferenceView: "preserve-reference" } } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const source = captured.value;
  const [slot] = source.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes;
  const [optional, explicit, untouched] = slot.members.nodes;
  const typed = typeSourceBarrier(input, source, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const property = source.nativeProperties.ready(optional.tsonic.declaration.definition);
  assert.equal(property.getter, null);
  const storage = types.readSignature(source.types, property.setter.signature).parameters[0].type;
  assert.equal(types.readType(source.types, storage).kind, "optional");
  assert.equal(storage, explicit.tsonic.declaredType.value);
  assert.notEqual(storage, optional.type.tsonic.type.value);
  assert.equal(source.nativeProperties.ready(untouched.tsonic.declaration.definition), null);
});

test("reading a property with a failed annotation returns its original declaration diagnostic", () => {
  for (const [property, expression] of [["label?:Missing", "input.label"], ["label:Missing", "input.label"],
    ["label?:Missing", "input.label.deep"], ["label:Missing", 'input["label"]']]) {
    const source = `interface Model { ${property}; } export function run(input:Model):string {return ${expression};}`;
    const result = analyzeHostProgram(analysisInput(fixture, "sdk-minimal", source, ["run"]));
    assert.equal(result.kind, "refused", expression);
    assert.deepEqual(result.diagnostics.map(row => [row.code.rendered, row.site.origin.start, row.site.origin.length]),
      [["TS2304", source.indexOf("Missing"), "Missing".length]], expression);
  }
});

test("a rejected private name keeps its original checker cause at the actual access", () => {
  for (const [code, source] of [
    ["TS18013", 'class Base { #value = "base"; } export function run(input: Base): string { return input.#value; }'],
    ["TS18013", 'class Base { #value = "base"; } class Derived extends Base { #value = "derived"; read(input: Base): string { return input.#value; } } export function run(input: Derived, base: Base): string { return input.read(base); }'],
  ]) {
    const result = analyzeHostProgram(analysisInput(fixture, "sdk-minimal", source, ["run"]));
    assert.equal(result.kind, "refused", code);
    assert.deepEqual(result.diagnostics.map(row => [row.code.rendered, row.site.origin.start, row.site.origin.length]),
      [[code, source.lastIndexOf("#value"), "#value".length]], code);
  }
});

test("inherited interface property arms bind the declaring parameters and the actual receiver Self", () => {
  const raw = analysisInput(fixture, "sdk-minimal", `
    interface Original<T> { value:T; }
    interface Pass<U> extends Original<U> {}
    interface Other { other:boolean; }
    interface Slot extends Other,Pass<boolean> {}
    export function update(slot:Slot,next:boolean):boolean {slot.value=next; return slot.value;}
  `, ["update"]);
  const input = { ...raw, snapshot: { ...raw.snapshot, nativeFacts: { ...raw.snapshot.nativeFacts, nominalReferenceView: "preserve-reference" } } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const [original, , , slot, update] = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes;
  const { result, inventory } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const edges = inventory.dependencies.filter(edge => edge.at.body === update.tsonic.body && edge.target.kind === "declared");
  assert.deepEqual(edges.map(edge => edge.target.execution.provided).sort(), [0, 1]);
  const [receiver, next] = update.parameters.nodes;
  assert.equal(types.readType(captured.value.types, receiver.type.tsonic.type.value).definition, slot.tsonic.definition);
  for (const { target: { execution: { request } } } of edges) {
    assert.equal(request.definition, original.members.nodes[0].tsonic.declaration.definition);
    const bindings = request.bindings.bindings;
    assert.deepEqual(bindings.selfBindings, [{ kind: "bound", owner: original.tsonic.definition, type: receiver.type.tsonic.type.value }]);
    assert.deepEqual(bindings.classBindings, [{ kind: "bound", parameter: original.tsonic.parameters[0].declaration, type: next.type.tsonic.type.value }]);
  }
});

test("an intersection property retains one declaring application and the original receiver in both Typed arms", () => {
  for (const receiver of ["Other & Pass<boolean>", "Pass<boolean> & Other", "Pass<boolean> & Peer", "Original<string> & Original<number>"]) {
    const raw = analysisInput(fixture, "sdk-minimal", `
      interface Original<T> { flag:boolean; }
      interface Pass<U> extends Original<U> {}
      interface Peer extends Original<boolean> {}
      interface Other { other:boolean; }
      export function update(slot:${receiver}, next:boolean):boolean {slot.flag=next; return slot.flag;}
    `, ["update"]);
    const input = { ...raw, snapshot: { ...raw.snapshot, nativeFacts: { ...raw.snapshot.nativeFacts, nominalReferenceView: "preserve-reference" } } };
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
    const [original, , , , update] = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes;
    const self = update.parameters.nodes[0].type.tsonic.type.value;
    assert.equal(types.readType(captured.value.types, self).kind, "intersection");
    const result = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
    if (receiver === "Original<string> & Original<number>") {
      assert.equal(result.kind, "refused");
      const [issue] = result.diagnostics;
      assert.equal(issue.code.rendered, "TSONIC_NO_APPLICABLE_NATIVE_CANDIDATE");
      assert.ok(update.body.statements.nodes.some(statement =>
        (statement.expression.left ?? statement.expression).origin === issue.site.origin));
      continue;
    }
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const body = [...result.value.bodies.values()].find(row => row.body === update.tsonic.body && row.bindings.kind === "parametric");
    const [assign, returned] = body.root.statements.nodes;
    for (const [member, role] of [[assign.expression.left, "setter"], [returned.expression, "getter"]]) {
      const { decision } = member.tsonic.selection;
      assert.equal(decision.decision[role].declaration, original.members.nodes[0].tsonic.declaration.definition);
      assert.deepEqual(decision[role].bindings.selfBindings, [{ kind: "bound", owner: original.tsonic.definition, type: self }]);
      assert.deepEqual(decision[role].bindings.classBindings, [{ kind: "bound", parameter: original.tsonic.parameters[0].declaration,
        type: update.parameters.nodes[1].type.tsonic.type.value }]);
    }
  }
});

function checkedAccess(sourceText, access) {
  const input = analysisInput(fixture, "sdk-minimal", `${interfaceSource}\n${sourceText}`, ["use"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const source = captured.value;
  const module = source.modules.find(entry => entry.module.module === input.snapshot.entryPoint).module;
  const [owner, callable] = module.tree.statements.nodes;
  assert.equal(owner.kind, "InterfaceDeclaration");
  const [getter, setter, peerGetter, peerSetter] = owner.members.nodes;
  assert.deepEqual([getter.kind, setter.kind, peerGetter.kind, peerSetter.kind],
    ["GetAccessor", "SetAccessor", "GetAccessor", "SetAccessor"]);
  const getterType = getter.type.tsonic.type.value;
  const setterType = setter.parameters.nodes[0].type.tsonic.type.value;
  assert.equal(peerGetter.type.tsonic.type.value, getterType);
  assert.equal(peerSetter.parameters.nodes[0].type.tsonic.type.value, setterType);
  assert.equal(new Set([getter, setter, peerGetter, peerSetter].map(member => member.tsonic.definition)).size, 4);
  const expression = callable.body.statements.nodes.at(-1).expression;
  const member = access === "read" ? expression : expression.left;
  assert.equal(member.kind, "PropertyAccessExpression");
  const body = callable.tsonic.body;
  const bodyNode = node => source.checked.nodeOf({ kind: "body", value: { body, node: node.id } });
  assert.equal(bodyNode(member) === member, true);
  assert.equal(bodyNode(member.expression) === member.expression, true);
  const origins = member.tsonic.origins;
  assert.equal(origins.kind, "available");
  assert.deepEqual(origins.value, [{ kind: "declared", declaration: (access === "write" ? setter : getter).tsonic.definition }]);
  if (access !== "read") {
    assert.equal(member.tsonic.access, access);
    const place = member.tsonic.place.value;
    assert.deepEqual(place.base, { kind: "receiver", node: member.expression.id });
    assert.deepEqual(place.step.origins, [{ kind: "declared", declaration: setter.tsonic.definition }]);
    assert.deepEqual(place.write, { kind: "available", value: setterType });
    assert.equal(place.read.kind, access === "write" ? "unavailable" : "available");
  }
  return { input, source, callable, member, getter, setter, peerGetter, peerSetter };
}

test("authored accessor arms have qualified Checked occurrences before Typed selection", () => {
  for (const [access, sourceText] of accesses) checkedAccess(sourceText, access);
});

test("a separately materialized assignment target retains the actual setter origin at every paid read", () => {
  for (const [access, sourceText] of accesses.filter(([mode]) => mode !== "read")) {
    const { callable, member, peerSetter } = checkedAccess(sourceText, access);
    const assignment = callable.body.statements.nodes.at(-1).expression;
    const target = assignment.tsonic.target.value;
    const selected = member.tsonic.place.value;
    const copied = structuredClone(target);
    assert.notEqual(copied, selected);
    const receiver = member.expression.id;
    let needed = 0;
    assert.equal(sameCheckedMemberTarget(receiver, copied, selected, work => { needed += work; return true; }), true);
    assert.equal(needed > 8, true);
    assert.equal(sameCheckedMemberTarget(receiver, {
      ...copied, step: { ...copied.step, origins: [{ kind: "declared", declaration: peerSetter.tsonic.definition }] },
    }, selected, () => true), false);
    const origin = copied.step.origins[0];
    let reads = 0;
    const observed = { ...copied, step: { ...copied.step, origins: {
      length: 1, get 0() { reads += 1; return origin; },
    } } };
    let reached = false;
    for (let maximum = 0; maximum <= needed; maximum += 1) {
      reads = 0;
      let spent = 0;
      let stopped = false;
      assert.equal(sameCheckedMemberTarget(receiver, observed, selected, work => {
        assert.equal(stopped, false);
        stopped = spent + work > maximum;
        if (!stopped) spent += work;
        return !stopped;
      }), maximum === needed);
      if (maximum === 0) assert.equal(reads, 0);
      if (reads > 0) reached = true;
      else assert.equal(reached, false);
      assert.equal(reads <= 1, true);
    }
    assert.equal(reached, true);
  }
});

for (const [access, sourceText] of accesses) {
  test(`authored ${access} accessor hands off only its actual applied endpoint answers`, tester => {
    const { input, source, callable, member, getter, setter } = checkedAccess(sourceText, access);
    const resume = infer.resumeSolveGroup;
    const declared = decls.declaredSignatureOf;
    const expected = access === "read" ? [getter] : access === "write" ? [setter] : [getter, setter];
    const starts = [];
    const observation = new Error("Observed the actual completed Inference handoff");
    tester.mock.method(decls, "declaredSignatureOf", (deps, request, cuts) => {
      const answer = declared(deps, request, cuts);
      if (expected.some(arm => arm.tsonic.definition === request.definition)) {
        assert.equal(answer.kind, "done");
        assert.equal(answer.value.kind, "ok");
        starts.push({ request, signature: answer.value.value });
      }
      return answer;
    });
    tester.mock.method(infer, "resumeSolveGroup", (...args) => {
      const completed = resume(...args);
      if (completed.kind !== "done" || completed.value.kind !== "ok") return completed;
      const proof = completed.value.value.memberInventories.find(row =>
        row.occurrence.body === callable.tsonic.body && row.occurrence.node === member.id);
      if (proof === undefined) return completed;
      assert.equal(Boolean(proof.accessors), true);
      assert.equal(proof.accessors.getter === null, access === "write");
      assert.equal(proof.accessors.setter === null, access === "read");
      const actual = [proof.accessors.getter, proof.accessors.setter].filter(arm => arm !== null);
      assert.deepEqual(starts.map(({ request }) => request.definition), expected.map(arm => arm.tsonic.definition));
      assert.equal(actual.length, expected.length);
      for (const [index, arm] of actual.entries()) {
        const { qualified, signature, origin } = arm;
        assert.equal(qualified.endpoint === expected[index].tsonic.signatures[0], true);
        assert.equal(qualified.request === starts[index].request && signature === starts[index].signature, true);
        assert.equal(origin.request === qualified.unit, true);
        assert.deepEqual(qualified.request.bindings.bindings.selfBindings, [{
          kind: "bound", owner: expected[index].tsonic.parent, type: member.expression.tsonic.value.views.read.value,
        }]);
        assert.deepEqual(qualified.selection.operand, { body: callable.tsonic.body, node: member.expression.id });
        assert.deepEqual(origin, { request: { query: "declaredSignatureOf", key: types.signatureRequestData(qualified.request) },
          position: { kind: "result" } });
      }
      throw observation;
    });
    assert.throws(() => typeSourceBarrier(input, source, createAccount(input.limits.dataflow)), error => error === observation);
  });

  test(`authored ${access} accessor retains the exact checked arm and its verified Typed application`, tester => {
    const { input, source, callable, member, getter, setter, peerGetter, peerSetter } = checkedAccess(sourceText, access);
    const expected = [getter, setter].filter(arm => access === "read-write" || arm === (access === "read" ? getter : setter));
    const accessorDefinitions = new Set([getter, setter, peerGetter, peerSetter].map(arm => arm.tsonic.definition));
    const producer = decls.declaredSignatureOf;
    const demands = [];
    tester.mock.method(decls, "declaredSignatureOf", (deps, request, cuts) => {
      if (accessorDefinitions.has(request.definition)) demands.push(request);
      return producer(deps, request, cuts);
    });
    const typed = typeSourceBarrier(input, source, createAccount(input.limits.dataflow));
    assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
    assert.deepEqual(demands.map(request => request.definition), expected.map(arm => arm.tsonic.definition));
    for (const request of demands) {
      const origin = { request: { query: "declaredSignatureOf", key: types.signatureRequestData(request) }, position: { kind: "result" } };
      assert.deepEqual(typed.value.database.errorOf(origin), { kind: "completed", error: null });
    }
    const body = [...typed.value.bodies.values()].find(row => row.body === callable.tsonic.body && row.bindings.kind === "parametric");
    assert.ok(body);
    const expression = body.root.statements.nodes[0].expression;
    const selected = access === "read" ? expression : expression.left;
    assert.equal(selected.id, member.id);
    const selection = selected.tsonic.selection;
    assert.equal(selection.kind, "decided");
    const { decision, getter: read, setter: write } = selection.decision;
    assert.equal(decision.location.kind, "accessor");
    assert.equal(decision.getter?.declaration ?? null, access === "write" ? null : getter.tsonic.definition);
    assert.equal(decision.setter?.declaration ?? null, access === "read" ? null : setter.tsonic.definition);
    const reached = [read, write].filter(arm => arm !== null);
    assert.equal(reached.length, demands.length);
    for (const [index, request] of demands.entries()) {
      assert.equal(reached[index].signature, typed.value.signatureIdOf(request));
      assert.deepEqual(reached[index].bindings, request.bindings.bindings);
    }
    assert.equal(selected.expression.id, member.expression.id);
    for (const arm of reached) assert.deepEqual(Object.keys(arm).sort(), ["bindings", "signature"]);

  });

  test(`authored declared ${access} access borrows its exact role and open receiver effects`, async () => {
    const input = analysisInput(fixture, "sdk-minimal", `${interfaceSource}\n${sourceText}`, ["use"]);
    const { result: program, summaries: programSummaries } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(program.kind, "ok", program.diagnostics[0]?.message);
    const roles = access === "read-write" ? ["getter", "setter"] : [access === "read" ? "getter" : "setter"];
    const selected = program.value.modules.flatMap(row => row.bodies)
      .find(row => row.kind === "selected" && row.instance.body.includes(";use]"));
    assert.ok(selected);
    const calls = selected.mir.blocks.map(row => row.terminator).filter(row => row.kind === "call" && row.callee.kind === "accessor");
    assert.deepEqual(calls.map(row => row.callee.role), roles);
    for (const call of calls) {
      const provided = call.callee.role === "getter" ? 0 : 1;
      assert.equal(call.callee.endpoint.role, "api-signature");
      assert.equal(call.arguments.length, provided);
      const declared = programSummaries.find(row => row.key.kind === "declared"
        && row.key.execution.request.definition === call.callee.endpoint.declaration);
      assert.equal(declared?.key.execution.provided, provided);
      assert.deepEqual(declared.parameters.map(row => row.slot.kind), provided === 0 ? ["receiver"] : ["receiver", "parameter"]);
      assert.equal(declared.parameters.every(row => row.reads.kind === "open" && row.writes.kind === "open"), true);
      assert.equal(declared.returns && declared.unwinds, true);
    }
    if (access !== "read-write") return;
    const { analyzeTypedSource } = await import("../../packages/host/dist/pipeline/analysis-barrier.js");
    const source = captureSourceBarrier(input);
    assert.equal(source.kind, "ok", source.diagnostics[0]?.message);
    const account = createAccount(input.limits.dataflow);
    const typed = typeSourceBarrier(input, source.value, account);
    assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
    const analysis = analyzeTypedSource(input, typed.value, account);
    assert.equal(analysis.kind, "ok", analysis.diagnostics[0]?.message);
    const graph = [...analysis.value.mir.values()].find(row => row.body === selected.instance.body);
    const operations = graph.blocks.filter(row => row.terminator.kind === "call" && row.terminator.callee.kind === "accessor");
    const [getter, setter] = operations;
    assert.deepEqual(operations.map(row => row.terminator.callee.role), roles);
    assert.equal(getter.terminator.tir.node, setter.terminator.tir.node);
    assert.notEqual(getter.id, setter.id);
  });
}

test("an ordinary same-carrier member still lowers to a physical field", () => {
  const input = analysisInput(fixture, "sdk-minimal",
    "type Cell = { value: boolean }; export function use(cell: Cell): boolean { return cell.value; }", ["use"]);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const locations = result.value.modules.flatMap(module => module.bodies).filter(body => body.kind === "selected")
    .flatMap(body => body.mir.places).filter(place => place.base.kind === "place" && place.base.projection.kind === "field");
  assert.equal(locations.some(place => place.base.projection.member.decision.location.kind === "data"
    && place.base.projection.member.getter === null && place.base.projection.member.setter === null), true);
});

test("actual class accessor occurrences demand their own reached execution and provided count", () => {
  for (const [source, owner, roles] of [
    ["return new Box(flag).value;", "run", ["getter"]],
    ["return new Box(flag).value = !flag;", "run", ["setter"]],
    ["new Box(!flag); return new Box(flag).value ||= !flag;", "run", ["getter", "setter"]],
    ["return new Box(flag).via();", "Box/via", ["getter"]],
  ]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      class Box {
        constructor(public held: boolean) {}
        get value(): boolean { return this.held; }
        set value(next: boolean) { this.held = next; }
        via(): boolean { return this.value; }
      }
      export function run(flag: boolean): boolean { ${source} }
    `, ["run"]);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
    const account = createAccount(input.limits.dataflow);
    const typed = typeSourceBarrier(input, captured.value, account);
    assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
    const { required } = typed.value;
    const chapter = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
    const [box] = chapter.tree.statements.nodes;
    const item = role => box.members.nodes.find(row => row.kind === (role === "getter" ? "GetAccessor" : "SetAccessor"));
    const edges = required.dependencies.filter(row => row.reason === "getter" || row.reason === "setter");
    assert.deepEqual(edges.map(row => row.reason), roles);
    assert.equal(new Set(edges.map(row => row.at.node)).size, 1);
    for (const edge of edges) {
      const { at, dependent, reason, target } = edge;
      assert.equal(at.body.includes(`;${owner}]`), true);
      assert.equal(target.kind, "body");
      assert.equal(target.execution.instance.body, item(reason).tsonic.body);
      assert.equal(target.execution.provided, reason === "getter" ? 0 : 1);
      const actual = required.dispatchAt(account, dependent, at, reason);
      assert.equal(actual.kind, "complete");
      assert.equal(actual.value.target === target, true);
      const ordinary = required.dispatchAt(account, dependent, at, "method");
      assert.equal(ordinary.value, null);
    }
    const published = analyzeHostProgram(input);
    assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
    const bodies = published.value.modules.flatMap(row => row.bodies);
    const selected = bodies.find(row => row.kind === "selected" && row.instance.body.includes(`;${owner}]`));
    assert.ok(selected);
    const calls = selected.mir.blocks.map(row => row.terminator)
      .filter(row => row.kind === "call" && row.callee.kind === "accessor");
    assert.deepEqual(calls.map(row => row.callee.role), roles);
    assert.equal(new Set(calls.map(row => row.receiver.place)).size, 1);
    assert.equal(new Set(calls.map(row => row.tir.node)).size, 1);
    const [first] = calls;
    const allocations = selected.mir.blocks.map(row => row.terminator).filter(row => row.kind === "allocate-reference");
    const allocation = allocations.at(-1);
    if (owner === "run") assert.deepEqual(first.receiver, { kind: "place", place: allocation.destination });
    else {
      const place = selected.mir.places[first.receiver.place];
      assert.equal(place.base.kind, "local");
      assert.equal(selected.mir.locals[place.base.local].role.kind, "receiver");
    }
    for (const call of calls) {
      assert.equal(call.callee.endpoint.declaration, item(call.callee.role).tsonic.definition);
      assert.deepEqual(Object.keys(call.callee.application).sort(), ["bindings", "signature"]);
      if (call.callee.role === "getter") {
        assert.equal(call.arguments.length, 0);
        assert.notEqual(call.destination, null);
        if (calls.length === 2) {
          const split = selected.mir.blocks[call.next].terminator;
          assert.equal(split.kind, "switch");
          assert.deepEqual(split.operand, { kind: "place", place: call.destination });
          assert.equal(selected.mir.blocks[split.otherwise].terminator === calls[1], true);
          assert.equal(selected.mir.blocks[split.targets[0].target].terminator.kind, "goto");
        }
      } else {
        assert.equal(call.destination, null);
        assert.equal(call.arguments.length, 1);
        const [argument] = call.arguments;
        assert.equal(argument.kind, "value");
        assert.equal(argument.passing, "by-value");
        const producer = selected.mir.blocks.flatMap(block => block.statements)
          .find(row => row.kind === "assign" && row.place === argument.operand.place);
        assert.equal(producer?.value.kind, "unary");
        const continuation = selected.mir.blocks[call.next];
        const forwarded = continuation.terminator.kind === "return" ? continuation.terminator.value
          : continuation.statements.find(row => row.kind === "assign").value.operand;
        assert.deepEqual(forwarded, argument.operand);
      }
    }
  }
});

test("discarding an expression still requires its reached accessor effects", () => {
  for (const [expression, explicit] of [["new Box(flag).value", true], ["new Box(flag).value = !flag", true],
    ["new Box(flag).value ||= !flag", true], ["(new Box(flag).value)", false]]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      class Box {
        constructor(public held: boolean) {}
        get value(): boolean { return this.held; }
        set value(next: boolean) { this.held = next; }
      }
      export function run(flag: boolean): ${explicit ? "boolean" : "void"} { ${expression}; ${explicit ? "return flag;" : ""} }
    `, ["run"]);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
    const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
    assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
    const published = analyzeHostProgram(input);
    assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
    const bodies = published.value.modules.flatMap(row => row.bodies);
    const selected = bodies.find(row => row.kind === "selected" && row.instance.body.includes(";run]"));
    assert.ok(selected);
    assert.equal(selected.mir.blocks.some(row => row.terminator.kind === "call" && row.terminator.callee.kind === "accessor"), true);
  }
});

test("a statically selected string key calls its producer and getter without retaining an unused result", async () => {
  const { analyzeTypedSource } = await import("../../packages/host/dist/pipeline/analysis-barrier.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box {
      constructor(public held: boolean) {}
      get value(): boolean { return this.held; }
    }
    function key(): "value" { return "value"; }
    export function run(flag: boolean): boolean { return new Box(flag)[key()]; }
  `, ["run"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, captured.value, account);
  assert.equal(typed.kind, "ok");
  const { result: analysis, summaries } = observeAnalysis(() => analyzeTypedSource(input, typed.value, account));
  assert.equal(analysis.kind, "ok");
  const owner = name => summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body.includes(`;${name}]`));
  const key = owner("key");
  const caller = owner("run");
  assert.ok(key && caller);
  const produced = key.arena.producers[key.arena.boundProducers[key.arena.origins[key.result].producers[0]].producer];
  assert.deepEqual([produced.kind, produced.path, produced.text], ["immutable-string", null, "value"]);
  const graph = [...analysis.value.mir.values()].find(body => body.body === caller.key.execution.instance.body);
  const call = graph.blocks.find(row => row.terminator.kind === "call" && row.terminator.callee.kind === "direct");
  assert.ok(call);
  assert.equal(call.terminator.destination, null);
  assert.equal(graph.blocks[call.terminator.next].terminator.callee.role, "getter");
  assert.equal(caller.arena.producers.some(row => row.kind === "immutable-call-result" && row.at.node === call.terminator.tir.node), false);
  assert.equal(key.arena.producers.some(row => row.kind === "allocation"), false);
  const published = analyzeHostProgram(input);
  assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
  const selected = published.value.modules.flatMap(row => row.bodies).find(row => row.kind === "selected"
    && row.instance.body === caller.key.execution.instance.body);
  const access = selected.tir.root.statements.nodes[0].expression;
  assert.deepEqual(access.tsonic.selection.decision.decision.key, { kind: "text", value: "value" });
});

test("a native string call can return its held argument or an immutable literal without claiming either is allocated", () => {
  const input = analysisInput(fixture, "sdk-minimal", `
    function key(flag: boolean, held: string): string { if (flag) return held; return "value"; }
    export function run(flag: boolean, held: string): string { return key(flag, held); }
  `, ["run"]);
  const { result: published, summaries: publishedSummaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
  const returned = publishedSummaries.find(row => row.key.kind === "body" && row.key.execution.instance.body.includes(";run]"));
  assert.ok(returned);
  const choices = returned.arena.origins[returned.result];
  assert.equal(choices.kind, "complete");
  assert.equal(choices.includesAbsence, false);
  const kinds = choices.producers.map(id => returned.arena.producers[returned.arena.boundProducers[id].producer].kind).sort();
  assert.deepEqual(kinds, ["immutable-call-result", "parameter"]);
  assert.equal(returned.completionValues.length, 0);
});

test("a named bracket accessor evaluates the actual key once between its receiver and getter", () => {
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box {
      constructor(public held: boolean) {}
      get 0(): boolean { return this.held; }
      set 0(next: boolean) { this.held = next; }
    }
    function key(flag: boolean): 0 { if (flag) throw flag; return 0; }
    function rhs(flag: boolean): boolean { return !flag; }
    export function run(flag: boolean): boolean {
      try { return new Box(flag)[key(flag)] ||= rhs(flag); }
      catch (error) { return flag; }
    }
  `, ["run"]);
  const published = analyzeHostProgram(input);
  assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
  const bodies = published.value.modules.flatMap(row => row.bodies);
  const selected = bodies.find(row => row.kind === "selected" && row.instance.body.includes(";run]"));
  assert.ok(selected);
  const expression = selected.tir.root.statements.nodes[0].tryBlock.statements.nodes[0].expression;
  const access = expression.left;
  assert.equal(access.kind, "ElementAccessExpression");
  assert.equal(access.tsonic.selection.decision.decision.location.kind, "accessor");
  assert.deepEqual(access.tsonic.selection.decision.decision.key,
    { kind: "number", value: { numerator: 0n, denominator: 1n, negativeZero: false } });
  const { blocks } = selected.mir;
  const keyCalls = blocks.filter(row => row.terminator.kind === "call" && row.terminator.tir.node === access.argumentExpression.id);
  assert.equal(keyCalls.length, 1);
  const [key] = keyCalls;
  assert.equal(key.terminator.unwind.kind, "handler");
  const getter = blocks[key.terminator.next].terminator;
  assert.equal(getter.kind, "call");
  assert.equal(getter.callee.kind, "accessor");
  assert.equal(getter.callee.role, "getter");
  assert.equal(getter.tir.node, access.id);
  const accessorCalls = blocks.map(row => row.terminator).filter(row => row.kind === "call" && row.callee.kind === "accessor");
  assert.deepEqual(accessorCalls.map(call => call.callee.role), ["getter", "setter"]);
  assert.deepEqual(accessorCalls[0].receiver, accessorCalls[1].receiver);

  const capture = captureSourceBarrier(input);
  assert.equal(capture.kind, "ok", capture.diagnostics[0]?.message);
  const typed = typeSourceBarrier(input, capture.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);

});

test("a caught RHS failure cannot rejoin its accessor setter with the original getter and arguments", () => {
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box {
      constructor(public held: boolean) {}
      get value(): boolean { return this.held; }
      set value(next: boolean) { this.held = next; }
    }
    function rhs(flag: boolean): boolean { if (flag) throw flag; return !flag; }
    export function run(flag: boolean): boolean {
      try { return new Box(!flag).value ||= rhs(flag); }
      catch (error) { return flag; }
    }
  `, ["run"]);
  const capture = captureSourceBarrier(input);
  assert.equal(capture.kind, "ok", capture.diagnostics[0]?.message);
  const typed = typeSourceBarrier(input, capture.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const published = analyzeHostProgram(input);
  assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
  const bodies = published.value.modules.flatMap(row => row.bodies);
  const selected = bodies.find(row => row.kind === "selected" && row.instance.body.includes(";run]"));
  assert.ok(selected);
  const body = selected.mir;
  const isCall = block => block.terminator.kind === "call";
  const getter = body.blocks.find(row => isCall(row) && row.terminator.callee.kind === "accessor"
    && row.terminator.callee.role === "getter");
  const setter = body.blocks.find(row => isCall(row) && row.terminator.callee.kind === "accessor"
    && row.terminator.callee.role === "setter");
  const rhs = body.blocks.find(row => isCall(row) && row.terminator.callee.kind === "direct"
    && row.terminator.unwind.kind === "handler");
  assert.ok(getter && setter && rhs);
  assert.equal(getter.terminator.tir.node, setter.terminator.tir.node);
  const handler = body.blocks[rhs.terminator.unwind.target];
  assert.equal(handler.terminator.kind, "return");

});

test("re-entry to a logical accessor update earns fresh getter and branch evidence", () => {
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box {
      constructor(public held: boolean) {}
      get value(): boolean { return this.held; }
      set value(next: boolean) { this.held = next; }
    }
    export function run(flag: boolean): boolean {
      let next = flag;
      while (next) { new Box(next).value &&= !next; next = false; }
      return flag;
    }
  `, ["run"]);
  const program = analyzeHostProgram(input);
  assert.equal(program.kind, "ok", program.diagnostics[0]?.message);
  const bodies = program.value.modules.flatMap(row => row.bodies);
  const selected = bodies.find(row => row.kind === "selected" && row.instance.body.includes(";run]"));
  assert.ok(selected);
  const blocks = selected.mir.blocks;
  const operations = blocks.map(row => row.terminator).filter(row => row.kind === "call" && row.callee.kind === "accessor");
  const [getter, setter] = operations;
  assert.deepEqual(operations.map(row => row.callee.role), ["getter", "setter"]);
  const split = blocks[getter.next].terminator;
  assert.equal(split.kind, "switch");
  assert.equal(blocks[split.targets[0].target].terminator, setter);
  const loop = selected.tir.root.statements.nodes.find(row => row.kind === "WhileStatement");
  assert.ok(loop);
  const header = blocks.find(row => row.tir.node === loop.expression.id && row.terminator.kind === "switch");
  assert.ok(header);
  const departure = blocks.find(row => row.id > header.id && row.terminator.kind === "goto" && row.terminator.target === header.id);
  assert.ok(departure);
  assert.equal(departure.statements.some(row => row.kind === "assign" && row.tir.node === loop.statement.statements.nodes[1].expression.id), true);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok");

});

test("a base lexical call selects the overriding accessor for its actually constructed receiver", () => {
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box {
      observed: boolean;
      constructor(public held: boolean) { this.observed = this.via(); }
      get value(): boolean { return this.held; }
      via(): boolean { return this.value; }
    }
    class Derived extends Box {
      constructor(value: boolean) { super(value); }
      override get value(): boolean { return !this.held; }
    }
    export function run(flag: boolean): boolean { const item = new Derived(flag); return item.observed; }
  `, ["run"]);
  const { result: published, inventory: publishedInventory } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
  const selected = published.value.modules.flatMap(row => row.bodies).filter(row => row.kind === "selected");
  const lexical = selected.find(row => row.instance.body.includes(";Box/via]"));
  const override = selected.find(row => row.instance.body.includes("Derived/value") && row.mir.entries.some(entry => entry.provided === 0));
  assert.ok(lexical && override);
  const transfer = lexical.mir.blocks.map(row => row.terminator).find(row => row.kind === "call" && row.callee.kind === "accessor");
  assert.equal(transfer?.callee.role, "getter");
  assert.equal(transfer.arguments.length, 0);
  const dependencies = publishedInventory.dependencies;
  const reached = dependencies.find(row => row.reason === "getter" && row.at.body === lexical.instance.body && row.at.node === transfer.tir.node);
  assert.equal(reached?.target.kind, "body");
  assert.equal(types.sameInstance(reached.target.execution.instance, override.instance), true);
  assert.equal(reached.target.execution.provided, 0);
  const advertised = selected.find(row => row.tir.owner === transfer.callee.endpoint.declaration);
  assert.equal(advertised?.instance.body, transfer.callee.endpoint.body);
  assert.equal(override.inheritedMember, advertised.tir.owner);
  assert.equal(dependencies.some(row => row.reason === "getter" && row.target.kind === "body" &&
    types.sameInstance(row.target.execution.instance, advertised.instance)), false);
});

test("a directly inherited method uses the reached subclass for its lexical accessor", () => {
  const input = analysisInput(fixture, "sdk-minimal", `
    class Base {
      constructor(public held: boolean) {}
      get value(): boolean { return this.held; }
      via(): boolean { return this.value; }
    }
    class Derived extends Base {
      constructor(value: boolean) { super(value); }
      override get value(): boolean { return !this.held; }
    }
    export function run(flag: boolean): boolean { return new Derived(flag).via(); }
  `, ["run"]);
  const { result: published, inventory: publishedInventory } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
  const bodies = published.value.modules.flatMap(row => row.bodies).filter(row => row.kind === "selected");
  const caller = bodies.find(row => row.instance.body.includes(";run]"));
  const lexical = bodies.find(row => row.instance.body.includes(";Base/via]"));
  const override = bodies.find(row => row.instance.body.includes(";Derived/value]"));
  assert.ok(caller && lexical && override);
  const call = caller.mir.blocks.map(row => row.terminator).find(row => row.kind === "call" && row.callee.kind === "virtual");
  const accessor = lexical.mir.blocks.map(row => row.terminator).find(row => row.kind === "call" && row.callee.kind === "accessor");
  assert.ok(call && accessor);
  const dependencies = publishedInventory.dependencies;
  const inherited = dependencies.find(row => row.reason === "dispatch" && row.at.body === caller.instance.body && row.at.node === call.tir.node);
  const reached = dependencies.find(row => row.reason === "getter" && row.at.body === lexical.instance.body && row.at.node === accessor.tir.node);
  assert.equal(inherited?.target.kind, "body");
  assert.equal(types.sameInstance(inherited.target.execution.instance, lexical.instance), true);
  assert.equal(inherited.target.execution.environment?.receiver?.type, call.callee.slot.carrier);
  assert.equal(reached?.target.kind, "body");
  assert.equal(types.sameInstance(reached.target.execution.instance, override.instance), true);
  assert.equal(reached.target.execution.provided, 0);
});

test("an inherited generic method binds the base parameters, not the derived receiver", () => {
  const input = analysisInput(fixture, "sdk-minimal", `
    class Base<Item> {
      constructor() {}
      take(value: Item): Item { return value; }
    }
    class Derived extends Base<boolean> { constructor() { super(); } }
    export function run(flag: boolean): boolean { return new Derived().take(flag); }
  `, ["run"]);
  const { result: published, inventory: publishedInventory } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
  const { index, modules } = published.value;
  const bodies = modules.flatMap(row => row.bodies).filter(row => row.kind === "selected");
  const caller = bodies.find(row => row.instance.body.includes(";run]"));
  const lexical = bodies.find(row => row.instance.body.includes(";Base/take]"));
  assert.ok(caller && lexical && caller.instance.bindings.kind === "instantiated" && lexical.instance.bindings.kind === "instantiated");
  const [parameter] = lexical.instance.bindings.bindings.classBindings;
  assert.equal(lexical.instance.bindings.bindings.classBindings.length, 1);
  assert.equal(parameter.kind, "bound");
  assert.equal(parameter.parameter.includes(";Base/Item]"), true);
  assert.deepEqual(index.types.terms[parameter.type], { kind: "primitive", primitive: "bool" });
  const call = caller.mir.blocks.map(row => row.terminator).find(row => row.kind === "call" && row.callee.kind === "virtual");
  const reached = publishedInventory.dependencies.find(row => row.reason === "dispatch" && row.at.body === caller.instance.body);
  assert.ok(call && reached && reached.target.kind === "body");
  assert.equal(types.sameInstance(reached.target.execution.instance, lexical.instance), true);
  assert.equal(reached.target.execution.environment?.receiver?.type, call.callee.slot.carrier);
  assert.equal(index.types.signatures[lexical.tir.signature].parameters[0].type, parameter.type);
});

test("a calculated setter consumes the real getter and RHS at native storage", async () => {
  const { nativeInt32Input } = await import("./fixtures/native-int32-input.mjs");
  const source = type => `
    class Box {
      constructor(public held: ${type}) {}
      get value(): ${type} { return this.held; }
      set value(next: ${type}) { this.held = next; }
    }
    export function run(base: ${type}, increment: ${type}): ${type} { return new Box(base).value += increment; }
  `;
  const native = await nativeInt32Input(fixture, source("Native"), true, ["run"]);
  const integerOverflow = [{ carrier: "int32", operation: "add", result: "int32", law: "wrap" }];
  for (const input of [analysisInput(fixture, "sdk-minimal", source("number"), ["run"]),
    { ...native, snapshot: { ...native.snapshot, nativeFacts: { ...native.snapshot.nativeFacts, integerOverflow } } }]) {
    const program = analyzeHostProgram(input);
    assert.equal(program.kind, "ok", program.diagnostics[0]?.message);
    const execution = program.value.modules.flatMap(row => row.bodies).find(row => row.kind === "selected" && row.instance.body.includes(";run]"));
    assert.ok(execution);
    const blocks = execution.mir.blocks;
    const calls = blocks.map(row => row.terminator).filter(row => row.kind === "call" && row.callee.kind === "accessor");
    assert.deepEqual(calls.map(row => row.callee.role), ["getter", "setter"]);
    const [getter, setter] = calls;
    assert.deepEqual(getter.receiver, setter.receiver);
    const assigned = setter.arguments[0].operand;
    const calculation = blocks.flatMap(row => row.statements).find(row => row.kind === "assign" && row.place === assigned.place);
    assert.equal(calculation?.value.kind, "binary");
    assert.deepEqual(calculation.value.left, { kind: "place", place: getter.destination });
    assert.notDeepEqual(calculation.value.right, assigned);
    assert.deepEqual(blocks[setter.next].terminator.value, assigned);
  }
});

test("prefix and postfix accessor updates return the new and old value respectively", async () => {
  const { nativeInt32Input } = await import("./fixtures/native-int32-input.mjs");
  for (const [operator, postfix, target] of [["increment", false, "new Box(base).value"], ["decrement", true, "new Box(base).value"],
    ["increment", false, 'new Box(base)["value"]'], ["decrement", true, 'new Box(base)["value"]']]) {
    const base = await nativeInt32Input(fixture, `
      class Box {
        constructor(public held: Native) {}
        get value(): Native { return this.held; }
        set value(next: Native) { this.held = next; }
      }
      export function run(base: Native): Native { return ${postfix ? target + "--" : "++" + target}; }
    `, true, ["run"]);
    const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts,
      integerOverflow: [{ carrier: "int32", operation: operator, result: "int32", law: "wrap" }] } } };
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const body = result.value.modules.flatMap(row => row.bodies).find(row => row.kind === "selected" && row.instance.body.includes(";run]"));
    assert.ok(body);
    const { blocks, places } = body.mir;
    const calls = blocks.map(row => row.terminator).filter(row => row.kind === "call" && row.callee.kind === "accessor");
    assert.deepEqual(calls.map(row => row.callee.role), ["getter", "setter"]);
    const [getter, setter] = calls;
    assert.deepEqual(getter.receiver, setter.receiver);
    const assigned = setter.arguments[0].operand;
    const storage = result.value.index.types.terms[places[assigned.place].storage];
    assert.equal(storage.primitive, "int32");
    const newValue = blocks.flatMap(row => row.statements).find(row => row.kind === "assign" && row.place === assigned.place);
    assert.equal(newValue?.value?.kind, "unary");
    const previous = { kind: "place", place: getter.destination };
    assert.deepEqual(newValue.value.operand, previous);
    const returned = blocks[setter.next].terminator;
    assert.equal(returned.kind, "return");
    assert.deepEqual(returned.value, postfix ? previous : assigned);
    assert.equal(body.mir.constants.some(row => row.value.kind === "literal" && row.value.value.kind === "string"), false);
  }
});

test("accessor result operands stay exact through returned operations and call arguments", () => {
  for (const expression of ["!(new Box(flag).value)", "new Box(flag).value === flag", "flag === new Box(flag).value",
    "choose(new Box(flag).value, flag)", "choose(flag, new Box(flag).value)", "choose(flag, !new Box(flag).value)"]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      class Box {
        constructor(public held: boolean) {}
        get value(): boolean { return this.held; }
      }
      function choose(left: boolean, right: boolean): boolean { return left === right; }
      export function run(flag: boolean): boolean { return ${expression}; }
    `, ["run"]);
    const compiled = analyzeHostProgram(input);
    assert.equal(compiled.kind, "ok", compiled.diagnostics[0]?.message);
    const bodies = compiled.value.modules.flatMap(module => module.bodies);
    const selected = bodies.find(row => row.kind === "selected" && row.instance.body.includes(";run]"));
    assert.ok(selected);
    const original = selected.mir;
    const getter = original.blocks.find(block => block.terminator.kind === "call" && block.terminator.callee.kind === "accessor")?.terminator;
    const formal = original.places.find(place => place.base.kind === "local" && original.locals[place.base.local].role.kind === "parameter");
    assert.ok(getter?.destination !== null && getter?.destination !== undefined && formal, expression);
    assert.equal(original.places[getter.destination].storage, formal.storage, expression);
    const fromGetter = operand => operand.kind === "place" && operand.place === getter.destination;
    const uses = original.blocks.flatMap(block => [
      ...block.statements.flatMap(statement => {
        if (statement.kind !== "assign") return [];
        const { value } = statement;
        return value.kind === "unary" ? [value.operand] : value.kind === "binary" ? [value.left, value.right] : [];
      }),
      ...(block.terminator.kind === "call" && block.terminator.callee.kind !== "accessor"
        ? block.terminator.arguments.flatMap(argument => argument.kind === "value" ? [argument.operand] : []) : []),
    ]);
    assert.equal(uses.filter(fromGetter).length, 1, expression);
  }
});

test("native prefix and postfix updates of a data field stay physical", async () => {
  const { nativeInt32Input } = await import("./fixtures/native-int32-input.mjs");
  for (const [operator, postfix] of [["increment", false], ["decrement", true]]) {
    const base = await nativeInt32Input(fixture, `
      class Box {
        constructor(public held: Native) {}
        change(): Native { return ${postfix ? "this.held--" : "++this.held"}; }
      }
      export function run(base: Native): Native { return new Box(base).change(); }
    `, true, ["run"]);
    const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts,
      integerOverflow: [{ carrier: "int32", operation: operator, result: "int32", law: "wrap" }] } } };
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const body = result.value.modules.flatMap(row => row.bodies).find(row => row.kind === "selected" && row.instance.body.includes(";Box/change]"));
    assert.ok(body);
    const { blocks, places } = body.mir;
    assert.equal(blocks.some(row => row.terminator.kind === "call" && row.terminator.callee.kind === "accessor"), false);
    const fields = places.filter(row => row.base.kind === "place" && row.base.projection.kind === "field");
    assert.equal(fields.length, 1);
    const [field] = fields;
    assert.equal(field.base.projection.member.decision.location.kind, "data");
    const statements = blocks.flatMap(row => row.statements);
    const prior = statements.find(row => row.kind === "assign" && row.value.kind === "use"
      && row.value.operand.kind === "place" && row.value.operand.place === field.id);
    const calculation = statements.find(row => row.kind === "assign" && row.value.kind === "unary");
    const written = statements.find(row => row.kind === "assign" && row.place === field.id);
    assert.ok(prior && calculation && written);
    assert.deepEqual(calculation.value.operand, { kind: "place", place: prior.place });
    assert.deepEqual(written.value.operand, { kind: "place", place: calculation.place });
    assert.deepEqual(blocks.find(row => row.terminator.kind === "return")?.terminator.value,
      { kind: "place", place: postfix ? prior.place : calculation.place });
  }
});

test("an accessor continuation rejects a completed equal-carrier peer result before opening its setter", tester => {
  const [access] = accesses[2];
  const { input, source, getter, peerGetter } = checkedAccess(
    "export function use(cell: Cell, input: boolean): void { cell.peer; cell.value ||= input; }", access);
  const resume = infer.resumeSolveGroup;
  const qualify = decls.qualifyAccessorArm;
  let peer = null;
  let crossed = 0;
  tester.mock.method(decls, "qualifyAccessorArm", (deps, request, unit) => {
    assert.equal(request.role, "getter", "the crossed getter must not authorize any setter");
    return qualify(deps, request, unit);
  });
  tester.mock.method(infer, "resumeSolveGroup", (deps, pending, answers) => {
    const [answer] = answers;
    if (answer?.kind !== "accessorArm") return resume(deps, pending, answers);
    const { arm } = answer;
    const endpoint = arm.qualified.endpoint.declaration;
    if (endpoint === peerGetter.tsonic.definition) peer = arm;
    if (endpoint !== getter.tsonic.definition) return resume(deps, pending, answers);
    assert.notEqual(peer, null);
    assert.equal(peer.signature.result, arm.signature.result);
    assert.notEqual(peer.origin.request, arm.origin.request);
    crossed += 1;
    return resume(deps, pending, [{ ...answer, arm: { ...arm, origin: peer.origin } }]);
  });
  assert.throws(() => typeSourceBarrier(input, source, createAccount(input.limits.dataflow)), /own completed qualified endpoint/u);
  assert.equal(crossed, 1);
});

test("accessor qualification keeps the actual getter and setter independent at the paid boundary", () => {
  const [access, text] = accesses[2];
  const { input, source, callable, member, getter, setter, peerGetter, peerSetter } = checkedAccess(text, access);
  const declarations = work => ({ modules: source.modules, types: source.types, typeWork: work,
    typeExpansion: input.limits.instantiation.typeExpansion, bindingScopeOf: definition => source.descriptions.get(definition).generics,
    interfaceDescriptionOf: source.interfaceDescriptionOf, classDescriptionOf: source.classDescriptionOf,
    checkedArrayMemberOf: source.checkedArrayMemberOf, checkedArrayIteratorOf: source.checkedArrayIteratorOf });
  const receiver = callable.parameters.nodes[0].type.tsonic.type.value;
  const inventory = decls.membersOf(declarations(source.typeWork), receiver).value;
  assert.equal(inventory.kind, "ok");
  const original = inventory.value.members.find(row => row.readOrigins.some(origin => origin.declaration === getter.tsonic.definition));
  const peer = inventory.value.members.find(row => row.readOrigins.some(origin => origin.declaration === peerGetter.tsonic.definition));
  assert.equal(original.kind, "accessor");
  assert.equal(peer.kind, "accessor");
  assert.equal(peer.writeOrigins[0].declaration, peerSetter.tsonic.definition);
  const occurrence = { body: callable.tsonic.body, node: member.id };
  const operand = { body: callable.tsonic.body, node: member.expression.id };
  const unit = { query: "qualifyAccessorArm", key: [occurrence.body, occurrence.node] };
  const max = { maximumWork: 10000, maximumCreatedRecords: 10000 };
  for (const [role, arm, own, crossed, unopened] of [
    ["getter", getter, original.readOrigins, peer.readOrigins, "place"],
    ["setter", setter, original.writeOrigins, peer.writeOrigins, "origins"],
  ]) {
    const selection = { occurrence, operand, receiver, access, role, key: original.key, origins: own, origin: member.origin };
    const open = (work, opened, protectionOf = () => null) => ({
      declarations: declarations(work), protectionOf, bindingOf: () => assert.fail("An instance accessor cannot resolve a static qualifier"),
      declarationSourceOf: source.checked.declarationSourceOf, nodeOf: reference => {
        opened.push(reference.value.node);
        return source.checked.nodeOf(reference);
      },
    });
    const armed = Object.getOwnPropertyDescriptor(member.tsonic, unopened);
    Object.defineProperty(member.tsonic, unopened, { configurable: true, get() { assert.fail(`${role} opened ${unopened}`); } });
    try {
      const available = types.createTypePublicationWork(max);
      const opened = [];
      const admitted = decls.qualifyAccessorArm(open(available, opened), selection, unit);
      assert.equal(admitted.kind, "ok");
      assert.equal(admitted.value.kind, "qualified");
      assert.equal(admitted.value.arm.selection === selection, true);
      assert.equal(admitted.value.arm.endpoint === arm.tsonic.signatures[0], true);
      assert.equal(admitted.value.arm.request.definition, arm.tsonic.definition);
      assert.deepEqual(admitted.value.arm.unit.key, types.signatureRequestData(admitted.value.arm.request));
      const owner = source.checked.declarationSourceOf(arm.tsonic.parent);
      assert.deepEqual(opened, [occurrence.node, operand.node, arm.id, owner.value.node]);

      const counter = () => open(types.createTypePublicationWork(max), []);
      assert.throws(() => decls.qualifyAccessorArm(counter(), { ...selection, origins: crossed }, unit),
        /independently checked declaration/u);
      assert.throws(() => decls.qualifyAccessorArm(counter(), { ...selection, operand: occurrence }, unit),
        /actual original receiver/u);
      assert.throws(() => decls.qualifyAccessorArm({ ...counter(), declarationSourceOf: () =>
        source.checked.declarationSourceOf((role === "getter" ? peerGetter : peerSetter).tsonic.definition) }, selection, unit),
      /actual qualified declaration/u);
      const skipped = decls.qualifyAccessorArm(open(types.createTypePublicationWork(max), [], definition => definition === arm.tsonic.definition ? arm : null),
        selection, unit);
      assert.equal(skipped.kind, "ok");
      assert.equal(skipped.value.kind, "protected");
      assert.equal(skipped.value.marker === arm, true);

      const lookupFrontier = work => {
        const lookedUp = [];
        let protectedAt = null;
        const readers = open(work, [], definition => {
          assert.equal(definition, arm.tsonic.definition);
          protectedAt = usedPublicationWork(work);
          return null;
        });
        const result = decls.qualifyAccessorArm({ ...readers, declarationSourceOf: definition => {
          lookedUp.push(definition);
          return readers.declarationSourceOf(definition);
        } }, selection, unit);
        return { result, protectedAt, lookedUp };
      };
      const complete = lookupFrontier(types.createTypePublicationWork(max));
      assert.equal(complete.result.kind, "ok");
      assert.equal(Number.isSafeInteger(complete.protectedAt), true);
      assert.deepEqual(complete.lookedUp, [arm.tsonic.definition, arm.tsonic.parent]);
      const lookupWork = complete.protectedAt + 1 + arm.tsonic.definition.length;
      const belowLookup = lookupFrontier(types.createTypePublicationWork({ ...max, maximumWork: lookupWork - 1 }));
      assert.equal(belowLookup.result.kind, "refused");
      assert.equal(belowLookup.protectedAt, complete.protectedAt);
      assert.deepEqual(belowLookup.lookedUp, []);
      const atLookup = lookupFrontier(types.createTypePublicationWork({ ...max, maximumWork: lookupWork }));
      assert.equal(atLookup.result.kind, "refused");
      assert.deepEqual(atLookup.lookedUp, [arm.tsonic.definition]);

      for (const [limit, exact] of [
        ["maximumWork", usedPublicationWork(available)],
        ["maximumCreatedRecords", usedPublicationRecords(available)],
      ]) for (let cap = 0; cap < exact; ++cap) {
        const work = types.createTypePublicationWork({ ...max, [limit]: cap });
        const reads = [];
        const failure = decls.qualifyAccessorArm(open(work, reads), selection, unit);
        assert.equal(failure.kind, "refused", `${role} ${limit} ${cap}`);
        assert.deepEqual(reads, opened.slice(0, reads.length));
        const unread = { ...selection, get origin() { return assert.fail("sticky stop reopened diagnostic origin"); } };
        const retry = decls.qualifyAccessorArm(open(work, [], () => assert.fail("sticky stop opened a declaration")), unread, unit);
        assert.equal(retry === failure, true);
        if (cap === 0) assert.equal(reads.length, 0);
      }
    } finally {
      Object.defineProperty(member.tsonic, unopened, armed);
    }
  }
});
