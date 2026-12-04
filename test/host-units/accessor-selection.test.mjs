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
let verifyTir;
let tirReadyReadAdmission;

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
  ({ verifyTir } = await import("../../packages/host/dist/ir-tir/index.js"));
  ({ tirReadyReadAdmission } = await import("../../packages/host/dist/ir-program/index.js"));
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

    const ready = typed.value.verifierOf(input.snapshot.entryPoint);
    assert.ok(ready);
    const verify = verifier => verifyTir(verifier, tirReadyReadAdmission(createAccount(input.limits.dataflow)))(body);
    assert.deepEqual(verify(ready), { kind: "complete", violations: [] });
    if (access === "read-write") {
      let crossed = 0;
      const outcome = verify({ ...ready, memberTableOf(instance, occurrence) {
        const row = ready.memberTableOf(instance, occurrence);
        if (occurrence.node !== member.id) return row;
        assert.ok(row?.accessors?.getter && row.accessors.setter);
        crossed += 1;
        return { ...row, accessors: {
          getter: { ...row.accessors.getter, origin: row.accessors.setter.origin },
          get setter() { return assert.fail("a crossed getter cannot open the setter proof"); },
        } };
      } });
      assert.equal(crossed, 1);
      assert.deepEqual(outcome.violations.map(row => row.rule), ["accessor-activation"]);
    }
  });

  test(`authored ${access} accessor remains unsupported by physical lowering`, () => {
    const input = analysisInput(fixture, "sdk-minimal", `${interfaceSource}\n${sourceText}`, ["use"]);
    const expected = access === "read" ? "a selected accessor invocation" : "a field assignment without a selected direct storage location";
    assert.throws(() => analyzeHostProgram(input), error => error.cause?.owner === "lower-mir"
      && error.cause.message === `not lowered yet: ${expected}`);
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
    ["return new Box(flag).value ||= !flag;", "run", ["getter", "setter"]],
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
      assert.equal(actual.value.execution === target.execution, true);
      const ordinary = required.dispatchAt(account, dependent, at, "method");
      assert.equal(ordinary.value, null);
    }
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
      declarations: declarations(work), protectionOf, declarationSourceOf: source.checked.declarationSourceOf, nodeOf: reference => {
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
