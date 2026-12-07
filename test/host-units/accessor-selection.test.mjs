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
  ({ verifyTir } = await import("../../packages/host/dist/ir-tir/index.js"));
  ({ tirReadyReadAdmission } = await import("../../packages/host/dist/ir-program/index.js"));
  mir = await import("../../packages/host/dist/ir-mir/index.js");
  ({ sameCheckedMemberTarget } = await import("../../packages/host/dist/ir-hir/index.js"));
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

  test(`authored declared ${access} access borrows its exact role and open receiver effects`, async () => {
    const input = analysisInput(fixture, "sdk-minimal", `${interfaceSource}\n${sourceText}`, ["use"]);
    const program = analyzeHostProgram(input);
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
      const declared = program.value.index.summaries.find(row => row.key.kind === "declared"
        && row.key.execution.request.definition === call.callee.endpoint.declaration);
      assert.equal(declared?.key.execution.provided, provided);
      assert.deepEqual(declared.parameters.map(row => row.slot.kind), provided === 0 ? ["receiver"] : ["receiver", "parameter"]);
      assert.equal(declared.parameters.every(row => row.reads.kind === "open" && row.writes.kind === "open"), true);
      assert.equal(declared.returns && declared.unwinds, true);
    }
    if (access !== "read-write") return;
    const { analyzeTypedSource } = await import("../../packages/host/dist/pipeline/analysis-barrier.js");
    const { parseFacts, printFacts, verifyFacts } = await import("../../packages/host/dist/ir-facts/index.js");
    const source = captureSourceBarrier(input);
    assert.equal(source.kind, "ok", source.diagnostics[0]?.message);
    const account = createAccount(input.limits.dataflow);
    const typed = typeSourceBarrier(input, source.value, account);
    assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
    const analysis = analyzeTypedSource(input, typed.value, account);
    assert.equal(analysis.kind, "ok", analysis.diagnostics[0]?.message);
    for (const entry of typed.value.required.declared.values()) {
      const key = { kind: "declared", execution: entry.execution };
      const reader = analysis.value.verification.declaredInputsOf;
      assert.deepEqual(reader(structuredClone(key)), { implicitReceiver: true, captures: 0 });
      assert.equal(reader({ ...key, execution: { ...entry.execution, provided: entry.execution.provided === 0 ? 1 : 0 } }), null);
    }
    const actual = [...analysis.value.facts.values()].find(row => row.execution.instance.body === selected.instance.body);
    assert.ok(actual);
    const encoded = printFacts(actual);
    const decoded = parseFacts(encoded);
    assert.equal(decoded.kind, "parsed");
    assert.equal(printFacts(decoded.value), encoded);
    const graph = analysis.value.verification.mirBody(actual.execution.instance);
    assert.ok(graph);
    const verify = facts => verifyFacts(facts, graph, analysis.value.verification, createAccount(input.limits.dataflow));
    assert.deepEqual(verify(decoded.value), { kind: "complete", violations: [] });
    const boundaries = decoded.value.arena.producers.filter(row => row.kind === "open-call-result" && row.callee.kind === "accessor");
    const [getter, setter] = boundaries;
    assert.deepEqual(boundaries.map(row => row.callee.role), roles);
    assert.equal(getter.at.node, setter.at.node);
    assert.notEqual(getter.callee.block, setter.callee.block);
    const crossed = { ...decoded.value, arena: { ...decoded.value.arena, producers: decoded.value.arena.producers.map(row =>
      row !== setter ? row : { ...row, callee: { ...row.callee, block: getter.callee.block } }) } };
    const rejected = verify(crossed);
    assert.equal(rejected.kind, "complete");
    assert.equal(rejected.violations.some(finding => finding.rule === "producer-resolves" && finding.site.producer === setter.id), true);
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
    const allocations = selected.mir.blocks.map(row => row.terminator).filter(row => row.kind === "class-allocate");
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
    const encoded = mir.printMir(selected.mir);
    const decoded = mir.parseMir(encoded);
    assert.equal(decoded.kind, "parsed");
    assert.equal(mir.printMir(decoded.value), encoded);
    const context = { selectedNativeFacts: input.snapshot.nativeFacts, source: selected.tir, types: published.value.index.types,
      limits: input.limits.mirVerification, requiredEntries: selected.mir.entries.map(row => row.provided),
      declarationOf: typed.value.declarationOf, bodyOwner: identity => fixture.ids.decodeBodyId(identity).value.owner,
      bodyOf: instance => bodies.find(row => types.sameInstance(row.instance, instance))?.tir ?? null };
    assert.deepEqual(mir.verifyMir(decoded.value, context), { kind: "complete", violations: [] });
    const removed = { ...decoded.value, blocks: decoded.value.blocks.map(row => {
      const { terminator } = row;
      return terminator.kind === "call" && terminator.callee.kind === "accessor" ? {
        ...row, terminator: { kind: "goto", origin: terminator.origin, tir: terminator.tir, target: terminator.next },
      } : row;
    }) };
    const absent = mir.verifyMir(removed, context);
    assert.equal(absent.kind, "complete");
    const completion = removed.blocks.find(row => row.terminator.kind === "return");
    assert.ok(completion);
    assert.equal(absent.violations.some(row => row.rule === "accessor-path-exact" && row.site.block === completion.id), true);
    if (owner === "run" && calls.length === 1) {
      const inputPlace = decoded.value.places.find(place => place.base.kind === "local"
        && decoded.value.locals[place.base.local].role.kind === "parameter");
      assert.ok(inputPlace);
      assert.notEqual(completion.terminator.value.place, inputPlace.id);
      const wrong = { ...decoded.value, blocks: decoded.value.blocks.map(row => row.id !== completion.id ? row : {
        ...row, terminator: { ...row.terminator, value: { kind: "place", place: inputPlace.id } },
      }) };
      const rejected = mir.verifyMir(wrong, context);
      assert.equal(rejected.kind, "complete");
      assert.equal(rejected.violations.some(row => row.rule === "accessor-path-exact" && row.site.block === completion.id), true, source);
    }
    if (calls.length === 2) {
      const [getter, setter] = calls;
      const splitBlock = selected.mir.blocks[getter.next];
      const setterBlock = selected.mir.blocks.find(row => row.terminator === setter);
      const split = splitBlock.terminator;
      const bypassBlock = selected.mir.blocks[split.targets[0].target];
      assert.equal(bypassBlock.terminator.kind, "goto");
      const [peer] = allocations;
      assert.notEqual(peer.destination, allocation.destination);
      assert.equal(selected.mir.places[peer.destination].storage, selected.mir.places[allocation.destination].storage);
      const variant = (block, terminator) => ({ ...selected.mir, blocks: selected.mir.blocks.map(row =>
        row === block ? { ...row, terminator } : row) });
      for (const [candidate, rule] of [
        [variant(setterBlock, { ...setter, receiver: { kind: "place", place: peer.destination } }), "call-receiver-exact"],
        [variant(setterBlock, { ...setter, arguments: [{ ...setter.arguments[0], operand: split.operand }] }), "accessor-path-exact"],
        [variant(splitBlock, { ...split, targets: [{ ...split.targets[0], target: setterBlock.id }] }), "accessor-path-exact"],
        [variant(bypassBlock, { ...bypassBlock.terminator, target: setterBlock.id }), "accessor-path-exact"],
        [variant(setterBlock, { kind: "goto", origin: setter.origin, tir: setter.tir, target: setter.next }), "accessor-path-exact"],
      ]) {
        const checked = mir.verifyMir(candidate, context);
        assert.equal(checked.kind, "complete");
        assert.equal(checked.violations.some(row => row.rule === rule), true, rule);
      }
      const finish = selected.mir.blocks.find(row => row.terminator.kind === "return");
      const inputPlace = selected.mir.places.find(place => place.base.kind === "local"
        && selected.mir.locals[place.base.local].role.kind === "parameter");
      assert.ok(finish && inputPlace);
      const expected = finish.terminator.value;
      const forwarded = bypassBlock.statements.find(row => row.kind === "assign" && row.place === expected.place);
      assert.ok(forwarded);
      assert.deepEqual(forwarded.value.operand, split.operand);
      const crossed = { ...selected.mir, blocks: selected.mir.blocks.map(row => row !== bypassBlock ? row : {
        ...row, statements: row.statements.map(statement => statement !== forwarded ? statement : {
          ...statement, value: { kind: "use", operand: { kind: "place", place: inputPlace.id } },
        }),
      }) };
      const checked = mir.verifyMir(crossed, context);
      assert.equal(checked.kind, "complete");
      assert.equal(checked.violations.some(row => row.rule === "accessor-path-exact" && row.site.block === bypassBlock.id), true);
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
    const context = { selectedNativeFacts: input.snapshot.nativeFacts, source: selected.tir, types: published.value.index.types,
      limits: input.limits.mirVerification, requiredEntries: selected.mir.entries.map(row => row.provided),
      declarationOf: typed.value.declarationOf, bodyOwner: identity => fixture.ids.decodeBodyId(identity).value.owner,
      bodyOf: instance => bodies.find(row => types.sameInstance(row.instance, instance))?.tir ?? null };
    const decoded = mir.parseMir(mir.printMir(selected.mir));
    assert.equal(decoded.kind, "parsed");
    assert.deepEqual(mir.verifyMir(decoded.value, context), { kind: "complete", violations: [] });
    const removed = { ...decoded.value, blocks: decoded.value.blocks.map(row => {
      const { terminator } = row;
      return terminator.kind === "call" && terminator.callee.kind === "accessor" ? {
        ...row, terminator: { kind: "goto", origin: terminator.origin, tir: terminator.tir, target: terminator.next },
      } : row;
    }) };
    const absent = mir.verifyMir(removed, context);
    assert.equal(absent.kind, "complete");
    assert.equal(absent.violations.some(row => row.rule === "accessor-path-exact"), true, expression);
    const successor = decoded.value.blocks.find(row => row.terminator.kind === "return");
    assert.ok(successor);
    const crossed = { ...removed, blocks: removed.blocks.map((row, position) => row === decoded.value.blocks[position] ? row : {
      ...row, terminator: { ...row.terminator, tir: successor.terminator.tir, origin: successor.terminator.origin },
    }) };
    const skipped = mir.verifyMir(crossed, context);
    assert.equal(skipped.kind, "complete");
    assert.equal(skipped.violations.some(row => row.rule === "accessor-path-exact" && row.site.block === successor.id), true, expression);
  }
});

test("a native string key retains its immutable value through the actual call without allocating", async () => {
  const { analyzeTypedSource } = await import("../../packages/host/dist/pipeline/analysis-barrier.js");
  const { parseSummary, printSummary, verifySummary } = await import("../../packages/host/dist/ir-facts/index.js");
  const { conditionRefusal } = await import("./fixtures/facts-verification.mjs");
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
  const analysis = analyzeTypedSource(input, typed.value, account);
  assert.equal(analysis.kind, "ok");
  const summaries = [...analysis.value.summaries.values()].map(row => row.value);
  const owner = name => summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body.includes(`;${name}]`));
  const key = owner("key");
  const caller = owner("run");
  assert.ok(key && caller);
  const produced = key.arena.producers[key.arena.boundProducers[key.arena.origins[key.result].producers[0]].producer];
  assert.deepEqual([produced.kind, produced.path, produced.text], ["immutable-string", null, "value"]);
  const graph = analysis.value.verification.mirBody(caller.key.execution.instance);
  const facts = [...analysis.value.facts.values()].find(row => row.execution.instance.body === caller.key.execution.instance.body);
  const call = graph.blocks.find(row => row.terminator.kind === "call" && row.terminator.callee.kind === "direct");
  assert.ok(call && facts);
  assert.equal(call.terminator.destination, null);
  assert.equal(graph.blocks[call.terminator.next].terminator.callee.role, "getter");
  const invocation = facts.origins.invocations.find(row => row.point.block === call.id);
  assert.ok(invocation);
  const returned = facts.arena.origins[invocation.alternatives[0].result];
  const forwarded = facts.arena.producers[facts.arena.boundProducers[returned.producers[0]].producer];
  assert.deepEqual([forwarded.kind, forwarded.at, forwarded.exit], ["immutable-call-result", call.terminator.tir, "return"]);
  assert.equal(key.arena.producers.some(row => row.kind === "allocation"), false);
  const verify = (summary, verification = analysis.value.verification) => verifySummary(summary, verification,
    { account: createAccount(input.limits.dataflow), conditionRefusal });
  for (const [summary, producer, forged] of [[key, produced, { text: "other" }],
    [caller, forwarded, { kind: "created-call-result" }]]) {
    const decoded = parseSummary(printSummary(summary));
    assert.equal(decoded.kind, "parsed");
    assert.deepEqual(verify(decoded.value), { kind: "complete", violations: [] });
    const crossed = { ...decoded.value, arena: { ...decoded.value.arena, producers: decoded.value.arena.producers.map(row =>
      row.id === producer.id ? { ...row, ...forged } : row) } };
    const rejected = verify(crossed);
    assert.equal(rejected.kind, "complete");
    assert.equal(rejected.violations.some(row => row.rule === "summary-finite" && row.site.producer === producer.id), true);
    const missing = verify(decoded.value, { ...analysis.value.verification, arenaOf: () => null });
    assert.equal(missing.kind, "complete");
    assert.equal(missing.violations.some(row => row.rule === "summary-finite" && row.site.producer === producer.id), true);
  }
  const published = analyzeHostProgram(input);
  assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
  assert.equal(published.value.index.summaries.some(row => row.arena.producers.some(producer => producer.kind === "immutable-call-result")), true);
});

test("a native string call can return its held argument or an immutable literal without claiming either is allocated", () => {
  const input = analysisInput(fixture, "sdk-minimal", `
    function key(flag: boolean, held: string): string { if (flag) return held; return "value"; }
    export function run(flag: boolean, held: string): string { return key(flag, held); }
  `, ["run"]);
  const published = analyzeHostProgram(input);
  assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
  const returned = published.value.index.summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body.includes(";run]"));
  assert.ok(returned);
  const choices = returned.arena.origins[returned.result];
  assert.equal(choices.kind, "complete");
  assert.equal(choices.includesAbsence, false);
  const kinds = choices.producers.map(id => returned.arena.producers[returned.arena.boundProducers[id].producer].kind).sort();
  assert.deepEqual(kinds, ["immutable-call-result", "parameter"]);
  assert.equal(returned.completionCells.length, 0);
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
  const hir = fixture.hir;
  const checked = capture.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const encoded = hir.printHir(checked);
  const parsed = hir.parseHir(encoded);
  assert.equal(parsed.kind, "parsed");
  assert.equal(hir.printHir(parsed.value), encoded);
  const typed = typeSourceBarrier(input, capture.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const context = { selectedNativeFacts: input.snapshot.nativeFacts, source: selected.tir, types: published.value.index.types,
    limits: input.limits.mirVerification, requiredEntries: selected.mir.entries.map(row => row.provided),
    declarationOf: typed.value.declarationOf, bodyOwner: identity => fixture.ids.decodeBodyId(identity).value.owner,
    bodyOf: instance => bodies.find(row => types.sameInstance(row.instance, instance))?.tir ?? null };
  assert.deepEqual(mir.verifyMir(selected.mir, context), { kind: "complete", violations: [] });
  const skip = { ...selected.mir, blocks: blocks.map(row => row !== key ? row : { ...row,
    terminator: { kind: "goto", origin: key.terminator.origin, tir: key.terminator.tir, target: key.terminator.next },
  }) };
  const omitted = mir.verifyMir(skip, context);
  assert.equal(omitted.kind, "complete");
  assert.equal(omitted.violations.some(finding => finding.rule === "accessor-path-exact" && finding.site.block === key.terminator.next), true);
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
  const context = { selectedNativeFacts: input.snapshot.nativeFacts, source: selected.tir, types: published.value.index.types,
    limits: input.limits.mirVerification, requiredEntries: body.entries.map(row => row.provided),
    declarationOf: typed.value.declarationOf, bodyOwner: identity => fixture.ids.decodeBodyId(identity).value.owner,
    bodyOf: instance => bodies.find(row => types.sameInstance(row.instance, instance))?.tir ?? null };
  assert.deepEqual(mir.verifyMir(body, context), { kind: "complete", violations: [] });
  let sufficient = context.limits.maximumWork;
  let insufficient = 0;
  while (sufficient - insufficient > 1) {
    const middle = insufficient + Math.floor((sufficient - insufficient) / 2);
    const limited = mir.verifyMir(body, { ...context, limits: { maximumWork: middle } });
    if (limited.kind === "complete") {
      assert.equal(limited.violations.length, 0);
      sufficient = middle;
    } else insufficient = middle;
  }
  assert.deepEqual(mir.verifyMir(body, { ...context, limits: { maximumWork: insufficient } }),
    { kind: "resource-limit", body: body.body, dimension: "work", maximum: insufficient });
  const changed = { ...body, blocks: body.blocks.map(row => row !== handler ? row : {
    ...row, terminator: { kind: "goto", target: setter.id, origin: handler.terminator.origin, tir: handler.terminator.tir },
  }) };
  const parsed = mir.parseMir(mir.printMir(changed));
  assert.equal(parsed.kind, "parsed");
  const verified = mir.verifyMir(parsed.value, context);
  assert.equal(verified.kind, "complete");
  assert.equal(verified.violations.some(finding => finding.rule === "accessor-path-exact" && finding.site.block === setter.id), true);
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
  const context = { selectedNativeFacts: input.snapshot.nativeFacts, source: selected.tir, types: program.value.index.types,
    limits: input.limits.mirVerification, requiredEntries: selected.mir.entries.map(row => row.provided),
    declarationOf: typed.value.declarationOf, bodyOwner: identity => fixture.ids.decodeBodyId(identity).value.owner,
    bodyOf: instance => bodies.find(row => types.sameInstance(row.instance, instance))?.tir ?? null };
  assert.deepEqual(mir.verifyMir(selected.mir, context), { kind: "complete", violations: [] });
  const stale = { ...selected.mir, blocks: blocks.map(row => row !== departure ? row : {
    ...row, terminator: { ...row.terminator, target: departure.id },
  }) };
  const ignored = mir.verifyMir(stale, context);
  assert.equal(ignored.kind, "complete");
  assert.equal(ignored.violations.some(row => row.rule === "accessor-path-exact" && row.site.block === departure.id), true);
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
  const published = analyzeHostProgram(input);
  assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
  const selected = published.value.modules.flatMap(row => row.bodies).filter(row => row.kind === "selected");
  const lexical = selected.find(row => row.instance.body.includes(";Box/via]"));
  const override = selected.find(row => row.instance.body.includes("Derived/value") && row.mir.entries.some(entry => entry.provided === 0));
  assert.ok(lexical && override);
  const transfer = lexical.mir.blocks.map(row => row.terminator).find(row => row.kind === "call" && row.callee.kind === "accessor");
  assert.equal(transfer?.callee.role, "getter");
  assert.equal(transfer.arguments.length, 0);
  const dependencies = published.value.index.dependencyInventory.dependencies;
  const reached = dependencies.find(row => row.reason === "getter" && row.at.body === lexical.instance.body && row.at.node === transfer.tir.node);
  assert.equal(reached?.target.kind, "body");
  assert.equal(types.sameInstance(reached.target.execution.instance, override.instance), true);
  assert.equal(reached.target.execution.provided, 0);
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
  const published = analyzeHostProgram(input);
  assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
  const bodies = published.value.modules.flatMap(row => row.bodies).filter(row => row.kind === "selected");
  const caller = bodies.find(row => row.instance.body.includes(";run]"));
  const lexical = bodies.find(row => row.instance.body.includes(";Base/via]"));
  const override = bodies.find(row => row.instance.body.includes(";Derived/value]"));
  assert.ok(caller && lexical && override);
  const call = caller.mir.blocks.map(row => row.terminator).find(row => row.kind === "call" && row.callee.kind === "virtual");
  const accessor = lexical.mir.blocks.map(row => row.terminator).find(row => row.kind === "call" && row.callee.kind === "accessor");
  assert.ok(call && accessor);
  const dependencies = published.value.index.dependencyInventory.dependencies;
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
  const published = analyzeHostProgram(input);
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
  const reached = index.dependencyInventory.dependencies.find(row => row.reason === "dispatch" && row.at.body === caller.instance.body);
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
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
    assert.equal(typed.kind, "ok");
    const bodies = result.value.modules.flatMap(row => row.bodies);
    const context = { selectedNativeFacts: input.snapshot.nativeFacts, source: body.tir, types: result.value.index.types,
      limits: input.limits.mirVerification, requiredEntries: body.mir.entries.map(row => row.provided),
      declarationOf: typed.value.declarationOf, bodyOwner: identity => fixture.ids.decodeBodyId(identity).value.owner,
      bodyOf: instance => bodies.find(row => types.sameInstance(row.instance, instance))?.tir ?? null };
    assert.deepEqual(mir.verifyMir(body.mir, context), { kind: "complete", violations: [] });
    const crossed = { ...body.mir, blocks: blocks.map(row => row.terminator !== returned ? row : {
      ...row, terminator: { ...returned, value: postfix ? assigned : previous },
    }) };
    const rejected = mir.verifyMir(crossed, context);
    assert.equal(rejected.kind, "complete");
    assert.equal(rejected.violations.some(row => row.rule === "accessor-path-exact" && row.site.block === setter.next), true);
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
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
    assert.equal(typed.kind, "ok");
    const compiled = analyzeHostProgram(input);
    assert.equal(compiled.kind, "ok", compiled.diagnostics[0]?.message);
    const bodies = compiled.value.modules.flatMap(module => module.bodies);
    const selected = bodies.find(row => row.kind === "selected" && row.instance.body.includes(";run]"));
    assert.ok(selected);
    const context = { selectedNativeFacts: input.snapshot.nativeFacts, source: selected.tir, types: compiled.value.index.types,
      limits: input.limits.mirVerification, requiredEntries: selected.mir.entries.map(row => row.provided),
      declarationOf: typed.value.declarationOf, bodyOwner: body => fixture.ids.decodeBodyId(body).value.owner,
      bodyOf: instance => bodies.find(row => types.sameInstance(row.instance, instance))?.tir ?? null };
    const decode = graph => {
      const parsed = mir.parseMir(mir.printMir(graph));
      assert.equal(parsed.kind, "parsed", expression);
      return parsed.value;
    };
    const original = decode(selected.mir);
    assert.deepEqual(mir.verifyMir(original, context), { kind: "complete", violations: [] }, expression);
    const getter = original.blocks.find(block => block.terminator.kind === "call" && block.terminator.callee.kind === "accessor")?.terminator;
    const formal = original.places.find(place => place.base.kind === "local" && original.locals[place.base.local].role.kind === "parameter");
    assert.ok(getter?.destination !== null && getter?.destination !== undefined && formal, expression);
    assert.equal(original.places[getter.destination].storage, formal.storage, expression);
    const replacement = { kind: "place", place: formal.id };
    const isGetter = operand => operand.kind === "place" && operand.place === getter.destination;
    let consumed;
    const crossed = { ...original, blocks: original.blocks.map(block => {
      const statements = block.statements.map((statement, position) => {
        if (statement.kind !== "assign") return statement;
        const value = statement.value;
        if (value.kind === "unary" && isGetter(value.operand)) {
          assert.equal(consumed, undefined, expression);
          consumed = { block: block.id, position, statement };
          return { ...statement, value: { ...value, operand: replacement } };
        }
        if (value.kind !== "binary" || !isGetter(value.left) && !isGetter(value.right)) return statement;
        assert.equal(consumed, undefined, expression);
        consumed = { block: block.id, position, statement };
        return { ...statement, value: { ...value, left: isGetter(value.left) ? replacement : value.left,
          right: isGetter(value.right) ? replacement : value.right } };
      });
      const call = block.terminator;
      if (call.kind !== "call" || call.callee.kind === "accessor") return { ...block, statements };
      const arguments_ = call.arguments.map(argument => {
        if (argument.kind !== "value" || !isGetter(argument.operand)) return argument;
        assert.equal(consumed, undefined, expression);
        consumed = { block: block.id, position: null, statement: null };
        return { ...argument, operand: replacement };
      });
      return { ...block, statements, terminator: { ...call, arguments: arguments_ } };
    }) };
    assert.ok(consumed, expression);
    const rejected = mir.verifyMir(decode(crossed), context);
    assert.equal(rejected.kind, "complete", expression);
    assert.equal(rejected.violations.some(row => row.rule === "accessor-path-exact" && row.site.block === consumed.block
      && row.site.statement === consumed.position), true, expression);
    const exit = original.blocks.find(block => block.terminator.kind === "return").terminator;
    const missing = { ...original, blocks: original.blocks.map(block => ({ ...block,
      statements: block.statements.filter(statement => statement !== consumed.statement),
      terminator: block.terminator === exit || block.id === consumed.block && consumed.statement === null
        ? { ...exit, value: replacement } : block.terminator,
    })) };
    const absent = mir.verifyMir(decode(missing), context);
    assert.equal(absent.kind, "complete", expression);
    assert.equal(absent.violations.some(row => row.rule === "accessor-path-exact" && row.site.statement === null), true, expression);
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
