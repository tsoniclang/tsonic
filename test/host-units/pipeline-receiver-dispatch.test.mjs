import assert from "node:assert/strict";
import { test } from "node:test";
import { accountFailure, chargeResultEntries, chargeWork, createAccount } from "../../packages/host/dist/dataflow/index.js";
import { InvocationAccount } from "../../packages/host/dist/dataflow/account.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { analyzeTypedSource } from "../../packages/host/dist/pipeline/analysis-barrier.js";
import { parseSummary, printSummary, staticInitializationOf, verifyDependencyInventory, verifySummary } from "../../packages/host/dist/ir-facts/index.js";
import { verifyInitialization } from "../../packages/host/dist/ir-facts/verify-initialization.js";
import { verifyRelationalArena } from "../../packages/host/dist/ir-facts/verify-relations.js";
import { hasMirValueReadAt } from "../../packages/host/dist/ir-mir/index.js";
import { parseModuleBodies, parseProgramIndex, printModuleBodies, printProgramIndex } from "../../packages/host/dist/ir-program/index.js";
import { typeSourceBarrier } from "../../packages/host/dist/pipeline/typed-barrier.js";
import { pipelineWiring } from "../../packages/host/dist/pipeline/wiring.js";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { nativeInt32Input } from "./fixtures/native-int32-input.mjs";
import { conditionRefusal } from "./fixtures/facts-verification.mjs";

async function captureDispatch() {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box {
      unselected(value:boolean):boolean { return !value; }
      read(value:boolean):boolean { return value; }
    }
    class Peer { read(value:boolean):boolean { return !value; } }
    export function run(flag:boolean):boolean { new Box(); return ((new Box()).read)(flag); }
  `, ["run"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [box, peer, run] = checked.tree.statements.nodes;
  const [unselected, read] = box.members.nodes;
  const [peerRead] = peer.members.nodes;
  const [other, returned] = run.body.statements.nodes;
  return { input, captured, box, run, unselected, read, peerRead, other, call: returned.expression };
}

test("a constructed class receiver demands the selected method entry, not its loaded siblings", async () => {
  const { input, captured, box, run, unselected, read, peerRead, call } = await captureDispatch();
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const { operationsByBody, dependencies } = typed.value.required;
  const chosenEntries = operationsByBody.get(read.tsonic.body);
  assert.equal(chosenEntries?.length, 1);
  const [chosen] = chosenEntries;
  assert.equal(chosen.execution.provided, 1);
  assert.deepEqual(chosen.execution.instance.bindings.bindings.selfBindings.map(binding => binding.owner), [box.tsonic.definition]);
  assert.equal(typed.value.placedSignatureOf(chosen.execution.instance)?.request?.definition, read.tsonic.definition);
  assert.equal(operationsByBody.has(unselected.tsonic.body), false);
  assert.equal(operationsByBody.has(peerRead.tsonic.body), false);
  const matching = dependencies.filter(edge => edge.at.body === run.tsonic.body && edge.at.node === call.id);
  assert.deepEqual(matching.map(edge => [edge.reason, edge.target.execution.instance.body, edge.target.execution.provided]),
    [["dispatch", read.tsonic.body, 1]]);
  const chapter = typed.value.modules.get(input.snapshot.entryPoint);
  const selectedRun = chapter.bodies.find(body => body.body === run.tsonic.body && body.bindings.kind === "instantiated");
  const selectedCall = selectedRun.root.statements.nodes[1].expression.tsonic.application.decision;
  assert.equal(selectedCall.kind, "virtual");
  assert.equal(selectedCall.callee.receiver, call.tsonic.application.value.receiver);
});

test("two concrete arguments reach different implementations through one physical interface formal", async () => {
  const fixture = await loadFrontFixture();
  const raw = analysisInput(fixture, "sdk-minimal", `
    interface Shape { area(): number; }
    class Square implements Shape { constructor(readonly side: number) {} area(): number { return this.side * this.side; } }
    class Circle implements Shape { constructor(readonly side: number) {} area(): number { return this.side; } }
    class Peer implements Shape { area(): number { return 5.5; } }
    function through(shape: Shape): number { return shape.area(); }
    export function main(): number { return through(new Square(2)) + through(new Circle(3)); }
  `, ["main"]);
  const input = { ...raw, snapshot: { ...raw.snapshot, nativeFacts: { ...raw.snapshot.nativeFacts, interfaceReferenceView: "preserve-reference" } } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [shape, square, circle, peer, through] = checked.tree.statements.nodes;
  const [squareMethod, circleMethod] = [square, circle].map(row => row.members.nodes[1]);
  const at = through.body.statements.nodes[0].expression.id;
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, captured.value, account);
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const analyzed = analyzeTypedSource(input, typed.value, account);
  assert.equal(analyzed.kind, "ok", analyzed.diagnostics[0]?.message);
  const { inventory, verification } = analyzed.value;
  const edges = inventory.dependencies.filter(edge => edge.reason === "dispatch" && edge.at.body === through.tsonic.body && edge.at.node === at);
  assert.equal(edges.length, 2);
  assert.deepEqual(edges.map(edge => [edge.dependent.environment.formals[0].formal,
    edge.dependent.environment.formals[0].reached.bindings.selfBindings.at(-1).owner,
    edge.target.execution.instance.body]), [
    [0, square.tsonic.definition, squareMethod.tsonic.body], [0, circle.tsonic.definition, circleMethod.tsonic.body],
  ]);
  assert.equal(typed.value.required.operationsByBody.has(peer.members.nodes[0].tsonic.body), false);
  const opposite = { ...inventory, dependencies: inventory.dependencies.map(edge =>
    edge === edges[0] ? { ...edge, target: edges[1].target } : edge) };
  const rejected = verifyDependencyInventory(opposite, verification, createAccount(input.limits.dataflow));
  assert.equal(rejected.kind, "complete");
  assert.equal(rejected.violations.some(row => row.rule === "dependency-resolves" && row.site.at?.value.node === at), true);
  const summary = verification.summaryOf({ kind: "body", execution: edges[0].dependent });
  const fields = summary.initialization.points.filter(row => row.kind === "field-need");
  assert.ok(fields.length > 0);
  assert.equal(fields.every(row => row.subject.kind === "parameter" && row.subject.index === 0 && row.witness.via.length === 1), true);
  const points = summary.initialization.points.map(row => row === fields[0] ? { ...row, subject: { kind: "parameter", index: 1 } } : row);
  const wrongSubject = verifyInitialization({ ...summary, initialization: { ...summary.initialization, points } }, verification,
    { account: createAccount(input.limits.dataflow), conditionRefusal });
  assert.equal(wrongSubject.kind, "complete");
  assert.equal(wrongSubject.violations.some(row => row.rule === "initialization-cells-resolve"), true);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const selected = chapter.bodies.find(row => row.kind === "selected" && row.instance.body === through.tsonic.body);
  assert.deepEqual(selected.mir.entries.map(row => row.provided), [1]);
  assert.equal(selected.facts.length, 2);
  const virtual = selected.mir.blocks.find(block => block.terminator.kind === "call" && block.terminator.tir.node === at).terminator;
  assert.equal(virtual.callee.kind, "virtual");
  assert.equal(virtual.callee.slot.decision.api.declaration, shape.members.nodes[0].tsonic.definition);
  const indexText = printProgramIndex(result.value.index);
  assert.equal(indexText.includes("ContextualExecution"), true);
  assert.equal(indexText.includes("ClassFormal"), true);
  const decoded = parseProgramIndex(indexText);
  assert.equal(decoded.kind, "parsed", decoded.message);
  assert.equal(printProgramIndex(decoded.value) === indexText, true);
});

test("a constructed receiver applies the exact selected virtual execution and publishes its activation", async () => {
  const { input, run, read, call } = await captureDispatch();
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.body === run.tsonic.body);
  const callee = chapter.bodies.find(row => row.kind === "selected" && row.tir.body === read.tsonic.body);
  const block = caller.mir.blocks.find(row => row.terminator.kind === "call" && row.terminator.tir.node === call.id);
  assert.equal(block.terminator.callee.kind, "virtual");
  assert.equal(block.terminator.receiver.kind, "place");
  const related = result.value.index.dependencyInventory.dependencies.filter(edge =>
    edge.at.body === caller.tir.body && edge.at.node === call.id);
  assert.deepEqual(related.map(edge => [edge.reason, edge.target.execution.instance.body, edge.target.execution.provided]),
    [["dispatch", callee.tir.body, 1]]);
  const facts = caller.facts.find(row => row.execution.provided === 1);
  const activation = facts.origins.activations.find(row => row.node === call.id && row.point.block === block.id);
  assert.equal(activation.point.statement, null);
  assert.deepEqual(activation.activation, callee.instance);
  const at = facts.origins.reads.find(row => row.node === call.id && row.place === block.terminator.receiver.place);
  const context = facts.arena.contexts[activation.context];
  assert.equal(context.receiver, at.origins);
  const supplied = block.terminator.arguments[0].operand;
  const readArgument = facts.origins.reads.find(row => row.node === call.arguments.nodes[0].id && row.place === supplied.place);
  assert.deepEqual(context.arguments, [{ kind: "provided", origins: readArgument.origins }]);
});

test("a factory receiver takes its virtual target from the actual returned allocation", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box {
      constructor(public flag: boolean) {}
      read(): boolean { return this.flag; }
    }
    function make(flag: boolean): Box { return (new Box(flag)); }
    export function run(flag: boolean): boolean { return make(flag).read(); }
  `, ["run"]);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const factory = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";make]"));
  const reader = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";Box/read]"));
  const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
  const statement = caller.tir.root.statements.nodes[0];
  const actual = statement.expression;
  const callee = actual.expression.expression;
  const dependencies = result.value.index.dependencyInventory.dependencies.filter(edge => edge.at.body === caller.tir.body);
  assert.deepEqual(dependencies.map(edge => [edge.reason, edge.at.node, edge.target.execution.instance.body]).sort(), [
    ["call", callee.id, factory.tir.body], ["dispatch", actual.id, reader.tir.body],
  ]);
  const facts = caller.facts[0];
  const applied = facts.origins.activations.find(row => row.node === actual.id);
  const bound = facts.arena.origins[facts.arena.contexts[applied.context].receiver].producers[0];
  const producer = facts.arena.producers[facts.arena.boundProducers[bound].producer];
  assert.equal(producer.kind, "created-call-result");
  assert.deepEqual(producer.at, { body: caller.tir.body, node: callee.id });

  const borrowed = analyzeHostProgram(analysisInput(fixture, "sdk-minimal", `
    class Box { read(): boolean { return true; } }
    function same(value: Box): Box { return value; }
    export function run(value: Box): boolean { return same(value).read(); }
  `, ["run"]));
  assert.equal(borrowed.kind, "refused");
  assert.equal(borrowed.diagnostics.some(row => row.source === "pipeline"
    && row.message === "The virtual call has no verified construction and placed implementation for its actual receiver."), true);
});

test("independent dispatch readiness rejects a crossed, omitted or relabelled dependency", async () => {
  const { input, captured, call } = await captureDispatch();
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, captured.value, account);
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const analyzed = analyzeTypedSource(input, typed.value, account);
  assert.equal(analyzed.kind, "ok", JSON.stringify(analyzed.diagnostics));
  const { inventory, verification } = analyzed.value;
  const edge = inventory.dependencies.find(row => row.at.node === call.id && row.reason === "dispatch");
  assert.equal(edge.target.kind, "body");
  const check = dependencies => verifyDependencyInventory({ ...inventory, dependencies }, verification, createAccount(input.limits.dataflow));
  assert.deepEqual(check(inventory.dependencies), { kind: "complete", violations: [] });
  const crossed = check(inventory.dependencies.map(row => row === edge ? { ...row, target: { kind: "body", execution: row.dependent } } : row));
  assert.equal(crossed.kind, "complete");
  assert.equal(crossed.violations.some(row => row.rule === "dependency-resolves" && row.site.at?.value.node === call.id), true);
  for (const dependencies of [inventory.dependencies.filter(row => row !== edge),
    inventory.dependencies.map(row => row === edge ? { ...row, reason: "call" } : row)]) {
    const missing = check(dependencies);
    assert.equal(missing.kind, "complete");
    assert.equal(missing.violations.some(row => row.rule === "dependency-resolves" && row.site.at?.value.node === call.id), true);
  }
  const unread = new Proxy({}, { get() { assert.fail("The stopped reader does not open its later operand."); } });
  for (const dimension of ["work", "result-entries"]) {
    const stopped = createAccount({ maximumWork: 0, maximumResultEntries: 0 });
    const original = dimension === "work" ? chargeWork(stopped, 1) : chargeResultEntries(stopped, 1);
    assert.equal(verification.dispatchAt(stopped, unread, unread, "method") === original, true);
  }
});

test("an applied receiver field read uses the normal exit of its actual placed initializer", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box {
      other: boolean = false;
      flag: boolean = true;
      read(): boolean { return this.flag; }
    }
    export function run(): boolean { return ((new Box()).read)(); }
  `, ["run"]);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
  const initializers = caller.mir.blocks.map(row => row.terminator).filter(row => row.kind === "call" && row.callee.kind === "construction");
  const [sibling, initialize] = initializers;
  assert.equal(initializers.length, 2);
  const next = caller.mir.blocks[initialize.next].terminator;
  assert.equal(next.kind, "call");
  assert.equal(next.callee.kind, "virtual");
  assert.deepEqual(initialize.receiver, next.receiver);
  const placed = caller.mir.places[initialize.destination];
  assert.equal(placed.base.projection.kind, "initialization-field");
  const dispatch = result.value.index.dependencyInventory.dependencies.find(row => row.reason === "dispatch" && row.at.node === next.tir.node);
  const summary = result.value.index.summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === dispatch.target.execution.instance.body);
  const receiver = summary.parameters.find(row => row.slot.kind === "receiver");
  const [path] = receiver.reads.paths;
  assert.equal(receiver.reads.paths.length, 1);
  const select = summary.arena.projections[path].projection.member;
  assert.equal(select.decision.primary, placed.base.projection.field.owner);
  const { projectedFields } = await import("../../packages/host/dist/analyses/body/projected-fields.js");
  const facts = caller.facts.find(row => row.execution.provided === 0);
  const actualPath = facts.arena.projections.find(row => row.projection.kind === "field"
    && row.projection.member.decision.primary === select.decision.primary).id;
  const account = createAccount(input.limits.dataflow);
  const projections = projectedFields(caller.mir, account, null, 0, field =>
    ({ kind: "complete", value: field.owner === select.decision.primary ? select : null }), member => {
    assert.equal(member === select, true);
    return actualPath;
  }, () => assert.fail("An owned allocation does not borrow an incoming receiver field."),
  () => assert.fail("An owned allocation does not reclassify an incoming receiver field."));
  assert.equal(projections.kind, "complete");
  const field = projections.value;
  const receiverPlace = caller.mir.blocks.find(row => row.terminator.kind === "class-allocate").terminator.destination;
  assert.equal(receiverPlace, next.receiver.place);
  const before = field.rebind(null, receiverPlace, "empty");
  assert.equal(before.kind, "complete");
  assert.deepEqual(field.readAt(before.value, receiverPlace, select), { kind: "complete", value: "uninitialized" });
  const placement = operation => caller.mir.blocks.find(block => block.terminator === operation).id;
  const completed = operation => result.value.index.summaries.find(row => row.key.kind === "body"
    && row.key.execution.instance.body === operation.callee.execution.instance.body);
  const crossed = field.initialize(before.value, sibling, placement(sibling), completed(sibling),
    () => assert.fail("An unrelated initializer must not read its value."));
  assert.equal(crossed.kind, "complete");
  assert.deepEqual(field.readAt(crossed.value, receiverPlace, select), { kind: "complete", value: "uninitialized" });
  const ready = field.initialize(crossed.value, initialize, placement(initialize), completed(initialize), () => 0);
  assert.equal(ready.kind, "complete");
  assert.deepEqual(field.readAt(ready.value, receiverPlace, select), { kind: "complete", value: "initialized" });
  const meter = InvocationAccount.stateOf(account);
  const original = chargeWork(account, meter.limits.maximumWork - meter.work + 1);
  const unread = new Proxy(select, { get() { assert.fail("A stopped field proof does not read the next selection."); } });
  assert.equal(field.readAt(ready.value, receiverPlace, unread) === original, true);
  assert.equal(field.readAt(null, receiverPlace, unread) === original, true);
});

test("distinct reached classes share a physical constructor entry without sharing its execution identity", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Base<T> { constructor(public saved: T) {} }
    class Left<T> extends Base<T> { constructor(value:T) { super(value); } }
    class Right<T> extends Base<T> { constructor(value:T) { super(value); } }
    export function run(flag:boolean):boolean {
      new Base<boolean>(flag);
      new Left<boolean>(flag);
      new Right<boolean>(flag);
      return flag;
    }
  `, ["run"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [base, left, right] = checked.tree.statements.nodes;
  const body = base.members.nodes[0].tsonic.body;
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, captured.value, account);
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const analyzed = analyzeTypedSource(input, typed.value, account);
  assert.equal(analyzed.kind, "ok", JSON.stringify(analyzed.diagnostics));
  const { inventory, verification } = analyzed.value;
  const edges = inventory.dependencies.filter(row => row.reason === "constructor" && row.target.execution.instance.body === body);
  const [leftEdge, rightEdge] = edges.filter(row => row.target.execution.environment !== undefined);
  assert.equal(edges.length, 3);
  assert.deepEqual([leftEdge, rightEdge].map(row => row.target.execution.environment.receiver.bindings.selfBindings.at(-1).owner),
    [left.tsonic.definition, right.tsonic.definition]);
  assert.deepEqual(verifyDependencyInventory(inventory, verification, createAccount(input.limits.dataflow)),
    { kind: "complete", violations: [] });
  for (const dependencies of [inventory.dependencies.filter(row => row !== leftEdge),
    inventory.dependencies.map(row => row === leftEdge ? { ...row, target: rightEdge.target } : row)]) {
    const result = verifyDependencyInventory({ ...inventory, dependencies }, verification, createAccount(input.limits.dataflow));
    assert.equal(result.kind, "complete");
    assert.equal(result.violations.some(row => row.rule === "dependency-resolves" && row.site.at?.value.node === leftEdge.at.node), true);
  }
  const program = analyzeHostProgram(input);
  assert.equal(program.kind, "ok", JSON.stringify(program.diagnostics));
  const chapter = program.value.modules.find(row => row.module === checked.module);
  const selected = chapter.bodies.filter(row => row.kind === "selected" && row.instance.body === body);
  assert.equal(selected.length, 1);
  const [constructor] = selected;
  assert.deepEqual(constructor.mir.entries.map(row => row.provided), [1]);
  assert.deepEqual(constructor.facts.map(row => row.execution.provided), [1, 1, 1]);
  assert.equal(constructor.facts[0].execution.environment, undefined);
  const finalClasses = constructor.facts.slice(1).map(row => {
    const { type, bindings } = row.execution.environment.receiver;
    assert.equal(bindings.selfBindings.at(-1).type, type);
    return program.value.index.types.terms[type].definition;
  });
  assert.deepEqual(finalClasses.toSorted(), [left.tsonic.definition, right.tsonic.definition].toSorted());
  const { index } = program.value;
  const indexText = printProgramIndex(index);
  const chapterText = printModuleBodies(index, chapter);
  assert.equal(indexText.includes("ContextualExecution"), true);
  assert.equal(chapterText.includes("ContextualExecution"), true);
  for (const [raw, parse, print] of [[indexText, parseProgramIndex, printProgramIndex],
    [chapterText, raw => parseModuleBodies(index, raw), module => printModuleBodies(index, module)]]) {
    const parsed = parse(raw);
    assert.equal(parsed.kind, "parsed", parsed.message);
    assert.equal(print(parsed.value) === raw, true);
  }
});

test("the same base constructor dispatches through the actual lexical or reached receiver", async () => {
  const fixture = await loadFrontFixture();
  const raw = analysisInput(fixture, "sdk-minimal", `
    class Base {
      observed: boolean;
      constructor() { this.observed = this.read(); }
      read(): boolean { return false; }
    }
    class Derived extends Base {
      flag: boolean = true;
      constructor() { super(); }
      override read(): boolean { const untouched: boolean = true; return this.flag; }
    }
    export function run(): boolean {
      new Base();
      const value = new Derived();
      return value.observed;
    }
  `, ["run"]);
  const input = { ...raw, snapshot: { ...raw.snapshot, nativeFacts: { ...raw.snapshot.nativeFacts, derivedFieldInitialization: "before-base" } } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [base, derived] = checked.tree.statements.nodes;
  const [, constructor, baseRead] = base.members.nodes;
  const [, , derivedRead] = derived.members.nodes;
  const application = constructor.body.statements.nodes[0].expression.right;
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, captured.value, account);
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const analysis = analyzeTypedSource(input, typed.value, account);
  assert.equal(analysis.kind, "ok", JSON.stringify(analysis.diagnostics));
  const { inventory, verification } = analysis.value;
  const edges = inventory.dependencies.filter(row => row.reason === "dispatch" && row.at.body === constructor.tsonic.body && row.at.node === application.id);
  assert.equal(edges.length, 2);
  const ordinary = edges.find(row => row.dependent.environment === undefined);
  const applied = edges.find(row => row.dependent.environment !== undefined);
  assert.equal(ordinary.target.execution.instance.body, baseRead.tsonic.body);
  assert.equal(applied.target.execution.instance.body, derivedRead.tsonic.body);
  const selected = verification.dispatchAt(account, applied.dependent, applied.at, "method");
  assert.equal(selected.kind, "complete");
  assert.equal(selected.value.signature, verification.tirBody(applied.target.execution.instance).signature);
  const required = verification.summaryOf(applied.target);
  const point = required.initialization.points.find(row => row.kind === "field-need");
  const graph = verification.mirBody(applied.target.execution.instance);
  const { block, statement } = point.at.point;
  const matched = hasMirValueReadAt(graph, block, statement, point.place, () => null);
  assert.deepEqual(matched, { kind: "complete", value: true });
  const stopped = createAccount({ maximumWork: 0, maximumResultEntries: 1 });
  const originalStop = chargeWork(stopped, 1);
  const cold = new Proxy(graph, { get() { assert.fail("A stopped direct read proof must not open the graph."); } });
  assert.equal(hasMirValueReadAt(cold, block, statement, point.place, () => chargeWork(stopped, 1)) === originalStop, true);
  const unrelated = graph.blocks.find(block => block.statements.some(row => row.kind === "storage-live"));
  const wrongPoint = { ...point, at: { ...point.at, point: {
    block: unrelated.id, statement: unrelated.statements.findIndex(row => row.kind === "storage-live"),
  } } };
  const resources = { account: createAccount(input.limits.dataflow), conditionRefusal };
  const crossedRead = verifyInitialization({ ...required, initialization: { ...required.initialization,
    points: required.initialization.points.map(row => row === point ? wrongPoint : row) } }, verification, resources);
  assert.equal(crossedRead.kind, "complete");
  assert.equal(crossedRead.violations.some(row => row.rule === "initialization-cells-resolve"), true);
  const stable = verification.executionValuesOf(applied.target.execution);
  const holder = graph.places[point.place].base.place;
  const sample = stable.origins.points.find(row => row.point.block === block && row.point.statement === statement && row.place === holder);
  assert.ok(sample);
  const decoded = parseSummary(printSummary(required));
  assert.equal(decoded.kind, "parsed");
  const checkedCopy = verifySummary(decoded.value, verification, { account: createAccount(input.limits.dataflow), conditionRefusal });
  assert.equal(checkedCopy.kind, "complete");
  assert.deepEqual(checkedCopy.violations.map(row => row.rule), []);
  const foreignTableOwner = verifySummary(decoded.value, { ...verification, summaryOf(key) {
    return key === decoded.value.key ? { ...required, key: ordinary.target, initialization: decoded.value.initialization } : verification.summaryOf(key);
  } }, { account: createAccount(input.limits.dataflow), conditionRefusal });
  assert.equal(foreignTableOwner.kind, "complete");
  assert.equal(foreignTableOwner.violations.some(row => row.rule === "initialization-rows-exact"), true);
  const checkedNeed = (context, meter) => verifyInitialization(decoded.value, context, { account: meter, conditionRefusal });
  const full = createAccount(input.limits.dataflow);
  assert.deepEqual(checkedNeed(verification, full).violations, []);
  const requiredIndex = required.initialization.points.indexOf(point);
  const without = { ...required, initialization: { ...required.initialization,
    points: required.initialization.points.filter((_, index) => index !== requiredIndex),
    rows: required.initialization.rows.filter(row => row.point !== requiredIndex)
      .map(row => row.point < requiredIndex ? row : { ...row, point: row.point - 1 }) } };
  const omission = verifySummary(without, verification, { account: createAccount(input.limits.dataflow), conditionRefusal });
  assert.equal(omission.kind, "complete");
  assert.equal(omission.violations.some(row => row.rule === "initialization-rows-exact"), true, "the stable field need cannot be omitted");
  for (const independent of [null, verification.executionValuesOf(ordinary.target.execution),
    { ...stable, origins: { ...stable.origins, points: stable.origins.points.filter(row => row !== sample) } },
    { ...stable, origins: { ...stable.origins, points: stable.origins.points.map(row => row === sample ? { ...row, origins: 0 } : row) } }]) {
    const result = checkedNeed({ ...verification, executionValuesOf: () => independent }, createAccount(input.limits.dataflow));
    assert.equal(result.kind, "complete");
    assert.equal(result.violations.some(row => row.rule === "initialization-cells-resolve"), true);
  }
  const { work, entries } = InvocationAccount.stateOf(full);
  for (const [maximumWork, maximumResultEntries] of [[work - 1, entries], [work, entries - 1]]) {
    const meter = createAccount({ maximumWork, maximumResultEntries });
    const failure = checkedNeed(verification, meter);
    assert.equal(failure === accountFailure(meter), true);
    assert.equal(failure.kind, "resource-limit");
    assert.equal(checkedNeed({ ...verification, executionValuesOf: () => assert.fail("stopped field input lookup") }, meter) === failure, true);
  }
  const forged = verifyDependencyInventory(inventory, { ...verification, dispatchAt(meter, caller, at, role) {
    const proof = verification.dispatchAt(meter, caller, at, role);
    return caller === applied.dependent && proof.kind === "complete" && proof.value !== null
      ? { kind: "complete", value: { ...proof.value, signature: verification.tirBody(ordinary.target.execution.instance).signature } }
      : proof;
  } }, createAccount(input.limits.dataflow));
  assert.equal(forged.kind, "complete");
  assert.equal(forged.violations.some(row => row.rule === "dependency-resolves" && row.site.at?.value.node === application.id), true);
  const published = analyzeHostProgram(input);
  assert.equal(published.kind, "ok", JSON.stringify(published.diagnostics));
  const chapter = published.value.modules.find(module => module.module === input.snapshot.entryPoint);
  const body = chapter.bodies.find(body => body.kind === "selected" && body.instance.body === constructor.tsonic.body);
  assert.equal(body.mir.entries.length, 1);
  assert.deepEqual(body.facts.map(row => row.origins.activations.find(activation => activation.node === application.id).activation.body),
    [baseRead.tsonic.body, derivedRead.tsonic.body]);
});

test("the reached override reports its original field read when the field is initialized after base", async () => {
  const fixture = await loadFrontFixture();
  const source = fieldWrite => `
    class Base {
      observed: boolean;
      constructor() { this.observed = this.read(); }
      read(): boolean { return false; }
    }
    class Derived extends Base {
      flag: boolean = true;
      constructor() { super(); }
      override read(): boolean { ${fieldWrite} return this.flag; }
    }
    export function run(): boolean {
      const value = new Derived();
      return value.observed;
    }
  `;
  const inputFor = fieldWrite => {
    const input = analysisInput(fixture, "sdk-minimal", source(fieldWrite), ["run"]);
    return { ...input, snapshot: { ...input.snapshot, nativeFacts: { ...input.snapshot.nativeFacts, derivedFieldInitialization: "after-base" } } };
  };
  const input = inputFor("");
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const derived = checked.tree.statements.nodes[1];
  const read = derived.members.nodes[2].body.statements.nodes[0].expression;
  assert.equal(read.kind, "PropertyAccessExpression");
  const refused = analyzeHostProgram(input);
  assert.equal(refused.kind, "refused");
  assert.equal("value" in refused, false);
  assert.deepEqual(refused.diagnostics.map(row => [row.code.rendered, row.site]),
    [["TSONIC_READ_BEFORE_INITIALIZATION", { kind: "source", origin: read.origin }]]);
  const early = analyzeHostProgram(inputFor("this.flag = false;"));
  assert.equal(early.kind, "ok", JSON.stringify(early.diagnostics));
});

test("virtual writes use the receiver allocated directly or returned by its actual producer", async () => {
  const fixture = await loadFrontFixture();
  for (const receiver of ["new Box()", "make()"]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      class Box {
        flag: boolean;
        set(): boolean { this.flag = true; return this.flag; }
      }
      function make(): Box { return new Box(); }
      export function run(): boolean { return (${receiver}).set(); }
    `, ["run"]);
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const chapter = result.value.modules.find(module => module.module === input.snapshot.entryPoint);
    const body = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
    const [call] = body.mir.blocks.filter(block => block.terminator.kind === "call" && block.terminator.callee.kind === "virtual");
    const [facts] = body.facts;
    const application = facts.arena.cells.find(row => row.occurrence.kind === "projected"
      && row.occurrence.point.block === call.id && row.occurrence.source.kind === "application");
    assert.equal(application.role.anchor.kind, "held");
    const bound = facts.arena.boundProducers[application.role.anchor.producer];
    assert.equal(facts.arena.producers[bound.producer].kind, receiver === "make()" ? "created-call-result" : "allocation");
  }
});

test("constructed fields carry their actual reference values through the selected constructor and result", async () => {
  const fixture = await loadFrontFixture();
  for (const initializer of ["new Box(text, other)", "make(text, other)"]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      class Box { constructor(public text: string, public other: string) {} }
      function make(text: string, other: string): Box { return new Box(text, other); }
      export function run(text: string, other: string): string {
        const value = ${initializer};
        return value.text;
      }
    `, ["run"]);
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const { index } = result.value;
    const chapter = result.value.modules.find(module => module.module === input.snapshot.entryPoint);
    const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
    const [facts] = caller.facts;
    const selectedRead = caller.tir.root.statements.nodes.at(-1).expression;
    const record = facts.origins.reads.find(row => row.node === selectedRead.id);
    const actualFormals = (arena, value) => arena.origins[value].producers.map(id => {
      const producer = arena.producers[arena.boundProducers[id].producer];
      assert.equal(producer.kind, "parameter");
      assert.equal(producer.path, null);
      return producer.index;
    });
    assert.deepEqual(actualFormals(facts.arena, record.origins), [0]);
    const escaped = index.summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === caller.instance.body);
    assert.deepEqual(actualFormals(escaped.arena, escaped.result), [0]);
    const constructor = chapter.bodies.find(row => row.kind === "selected" && row.mir.places.some(place =>
      place.base.kind === "place" && place.base.projection.kind === "initialization-field" && place.base.projection.placement === "formal"));
    const summary = index.summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === constructor.instance.body);
    const contents = summary.contentsOnReturn.map(row => {
      const cell = summary.arena.cells[row.target];
      assert.equal(cell.role.kind, "projected");
      assert.equal(cell.role.anchor.kind, "held");
      const field = summary.arena.projections[cell.role.path].projection.member.decision.key.value;
      return [field, ...actualFormals(summary.arena, row.value)];
    });
    assert.deepEqual(contents.sort(), [["other", 1], ["text", 0]]);
    assert.deepEqual(summary.contentsOnUnwind, []);
    if (initializer === "new Box(text, other)") {
      const captured = captureSourceBarrier(input);
      assert.equal(captured.kind, "ok");
      const account = createAccount(input.limits.dataflow);
      const typed = typeSourceBarrier(input, captured.value, account);
      assert.equal(typed.kind, "ok");
      const analysis = analyzeTypedSource(input, typed.value, account);
      assert.equal(analysis.kind, "ok");
      const { verification } = analysis.value;
      const actual = [...analysis.value.summaries.values()].map(row => row.value).find(row =>
        row.key.kind === "body" && row.key.execution.instance.body === constructor.instance.body);
      const [first, second] = actual.contentsOnReturn;
      const verify = candidate => verifySummary(candidate, verification, {
        account: createAccount(input.limits.dataflow), conditionRefusal,
      });
      assert.deepEqual(verify(actual).violations, []);
      const parsed = parseSummary(printSummary(actual));
      assert.equal(parsed.kind, "parsed");
      assert.deepEqual(verify(parsed.value).violations, []);
      const crossedValue = { ...actual, contentsOnReturn: [{ ...first, value: second.value }, second] };
      const rows = actual.arena.origins;
      const crossedPayload = { ...actual, arena: { ...actual.arena, origins: rows.map(row => row.id === first.value
        ? { ...rows[second.value], id: first.value } : row.id === second.value ? { ...rows[first.value], id: second.value } : row) } };
      for (const candidate of [crossedValue, crossedPayload]) {
        const checked = verify(candidate);
        assert.equal(checked.kind, "complete");
        assert.equal(checked.violations.some(row => row.rule === "summary-finite" && row.site.kind === "cell" && row.site.cell === first.target
          && row.detail[0]?.value === "A projected exit content retains its independent selected value on the applicable finite exit only."), true);
      }
      const formals = actual.arena.producers.filter(producer => producer.kind === "parameter" && producer.path === null);
      assert.deepEqual(formals.map(producer => producer.index), [0, 1]);
      const crossedRoles = { ...actual, arena: { ...actual.arena, producers: actual.arena.producers.map(producer =>
        producer === formals[0] ? { ...producer, index: formals[1].index }
          : producer === formals[1] ? { ...producer, index: formals[0].index } : producer) } };
      const checkedRoles = verify(crossedRoles);
      assert.equal(checkedRoles.kind, "complete");
      assert.deepEqual(checkedRoles.violations.filter(row => row.rule === "summary-finite" && row.site.kind === "cell"
        && row.detail[0]?.value === "A projected exit content retains its independent selected value on the applicable finite exit only.")
        .map(row => row.site.cell), [first.target, second.target]);
    }
  }
});

test("a selected virtual reference read uses the caller's held field, not a symbolic formal", async () => {
  const fixture = await loadFrontFixture();
  for (const receiver of ["new Box(text, other)", "make(text, other)"]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      class Box {
        constructor(public text: string, public other: string) {}
        read(): string { return this.text; }
      }
      function make(text: string, other: string): Box { return new Box(text, other); }
      export function run(text: string, other: string): string { return (${receiver}).read(); }
    `, ["run"]);
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
    const dispatch = result.value.index.dependencyInventory.dependencies.find(row => row.reason === "dispatch"
      && row.dependent.instance.body === caller.instance.body);
    const summaries = result.value.index.summaries;
    const called = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === dispatch.target.execution.instance.body);
    const callerSummary = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === caller.instance.body);
    const resultProducer = summary => {
      const origins = summary.arena.origins[summary.result];
      assert.equal(origins.kind, "complete");
      assert.equal(origins.includesAbsence, false);
      assert.equal(origins.producers.length, 1);
      return summary.arena.producers[summary.arena.boundProducers[origins.producers[0]].producer];
    };
    const relative = resultProducer(called);
    assert.equal(relative.kind, "receiver");
    assert.equal(called.arena.projections[relative.path].projection.member.decision.key.value, "text");
    const returned = resultProducer(callerSummary);
    assert.equal(returned.kind, "parameter");
    assert.equal(returned.index, 0);
    assert.equal(returned.path, null);
  }
});

const actualFormals = (owner, value) => owner.arena.origins[value].producers.map(id => {
  const producer = owner.arena.producers[owner.arena.boundProducers[id].producer];
  assert.equal(producer.kind, "parameter");
  assert.equal(producer.path, null);
  return producer.index;
});

test("an escaping handle keeps a deferred field read on its saved computation input, not on the factory call", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const source = "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} "
    + "export function make(left:Box,right:Box,flag:boolean):Promise<number>{if(flag){return read(right);}return read(left);}";
  const base = await nativeInt32Input(fixture, source, true, ["make"], {}, libraries);
  for (const handleActivation of ["when-first-driven", "at-creation"]) {
    const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation } } };
    const program = analyzeHostProgram(input);
    assert.equal(program.kind, "ok", JSON.stringify(program.diagnostics));
    const chapter = program.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const selected = name => chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";" + name + "]"));
    const summaryOf = name => program.value.index.summaries.find(row => row.key.kind === "body"
      && row.key.execution.instance.body === selected(name).instance.body);
    const make = summaryOf("make");
    const read = summaryOf("read");
    const fields = make.initialization.points.filter(point => point.kind === "drive-field-need");
    const immediate = make.initialization.points.filter(point => point.kind === "field-need");
    assert.equal(fields.length, handleActivation === "when-first-driven" ? 2 : 0);
    assert.equal(immediate.length, handleActivation === "when-first-driven" ? 0 : 2);
    assert.equal(new Set(fields.map(point => point.handle.producer)).size, fields.length);
    for (const [index, point] of fields.entries()) {
      const original = read.initialization.points[read.initialization.rows[point.row].point];
      assert.equal(original.kind, "field-need");
      assert.deepEqual(point.read, original.witness.read);
      assert.deepEqual(point.input, { kind: "parameter", index: 0 });
      const bound = make.arena.boundProducers[point.handle.producer];
      const argument = make.arena.contexts[bound.context].arguments[point.input.index];
      assert.deepEqual(actualFormals(make, argument.origins), [1 - index]);
      assert.equal(make.arena.projections[point.path].projection.member.decision.key.value, "side");
    }
    if (fields.length === 0) continue;
    const account = createAccount(input.limits.dataflow);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const typed = typeSourceBarrier(input, captured.value, account);
    assert.equal(typed.kind, "ok");
    const analyzed = analyzeTypedSource(input, typed.value, account);
    assert.equal(analyzed.kind, "ok");
    const { verification, summaries } = analyzed.value;
    const original = [...summaries.values()].map(answer => answer.value).find(summary => summary.key.kind === "body"
      && verification.tirBody(summary.key.execution.instance).owner.endsWith(";make]"));
    const decoded = parseSummary(printSummary(original));
    assert.equal(decoded.kind, "parsed");
    const table = decoded.value.initialization;
    const held = table.points.filter(point => point.kind === "drive-field-need");
    const index = table.points.indexOf(held[0]);
    const verify = (points, rows = table.rows) => verifySummary({ ...decoded.value, initialization: { ...table, points, rows } },
      verification, { account: createAccount(input.limits.dataflow), conditionRefusal });
    assert.deepEqual(verify(table.points), { kind: "complete", violations: [] });
    for (const patch of [{ input: { kind: "parameter", index: 1 } }, { read: { kind: "body", value:
      decoded.value.arena.producers[decoded.value.arena.boundProducers[held[0].handle.producer].producer].at } },
      { row: -1 }, { path: decoded.value.arena.projections.length }, { handle: held[1].handle }]) {
      const checked = verify(table.points.map((point, ordinal) => ordinal === index ? { ...point, ...patch } : point));
      assert.equal(checked.kind, "complete");
      assert.ok(checked.violations.some(row => row.rule === "initialization-subjects-exact" || row.rule === "initialization-rows-exact"));
    }
    const missing = verify(table.points.filter((_, ordinal) => ordinal !== index),
      table.rows.filter(row => row.point !== index).map(row => row.point < index ? row : { ...row, point: row.point - 1 }));
    assert.equal(missing.kind, "complete");
    assert.ok(missing.violations.some(row => row.rule === "initialization-rows-exact"));
    const measure = limits => {
      const meter = createAccount(limits);
      const reads = [];
      const probe = { ...held[0], get row() {
        const state = InvocationAccount.stateOf(meter);
        reads.push([state.work, state.entries]);
        return held[0].row;
      } };
      const points = table.points.map(point => point === held[0] ? probe : point);
      const resources = { account: meter, conditionRefusal };
      const checked = verifyInitialization({ ...decoded.value, initialization: { ...table, points } }, verification, resources);
      if (checked.kind !== "complete") {
        assert.equal(checked === accountFailure(meter), true);
        assert.equal(verifyInitialization(null, null, resources) === checked, true);
      }
      return { checked, reads };
    };
    const full = measure(input.limits.dataflow);
    assert.equal(full.checked.kind, "complete");
    assert.deepEqual(full.checked.violations, []);
    assert.equal(full.reads.length, 1);
    const [[work, entries]] = full.reads;
    for (const limits of [{ maximumWork: work - 1 }, { maximumResultEntries: entries - 1 }]) {
      const cut = measure({ ...input.limits.dataflow, ...limits });
      assert.notEqual(cut.checked.kind, "complete");
      assert.deepEqual(cut.reads, []);
    }
  }
});

test("a returned field joins the reference values from both actual finite exits", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box { constructor(public text: string, public peer: string) {} }
    function make(flag: boolean, text: string, peer: string): Box {
      if (flag) return new Box(text, peer);
      return new Box(peer, text);
    }
    export function run(flag: boolean, text: string, peer: string): string {
      const value = make(flag, text, peer);
      return value.text;
    }
  `, ["run"]);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const selected = name => chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(`;${name}]`));
  const summaries = result.value.index.summaries;
  const summary = name => summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === selected(name).instance.body);
  const factory = summary("make");
  const textCell = factory.completionCells.find(row => factory.arena.projections[row.path].projection.member.decision.key.value === "text");
  assert.deepEqual(actualFormals(factory, factory.contentsOnReturn.find(row => row.target === textCell.cell).value), [1, 2]);
  const reader = summary("run");
  assert.deepEqual(actualFormals(reader, reader.result), [1, 2]);
});

test("captured and provided field reads bind the actual caller place before resolving the field", async () => {
  const fixture = await loadFrontFixture();
  for (const incoming of ["capture", "parameter"]) {
    const source = incoming === "capture"
      ? "const value = new Box(first, second); const saved = value.text; return saved;"
      : "return load(new Box(first, second));";
    const input = analysisInput(fixture, "sdk-minimal", `
      class Box { constructor(public text: string, public peer: string) {} }
      function load(value: Box): string { return value.text; }
      export function run(first: string, second: string): string { ${source} }
    `, ["run"]);
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
    const operation = caller.mir.blocks.map(row => row.terminator).find(row => row.kind === "call" &&
      (incoming === "capture" ? row.callee.kind === "body" && row.callee.captures.some(capture => capture.capture === "captured-value")
        : row.callee.kind === "direct"));
    const body = incoming === "capture" ? operation.callee.instance.body : operation.callee.resolution.activation.body;
    const place = incoming === "capture" ? operation.callee.captures[0].place : operation.arguments[0].operand.place;
    assert.equal(caller.mir.places[place].base.kind, "local");
    const summaryOf = id => result.value.index.summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === id);
    const producerOf = owner => {
      const value = owner.arena.origins[owner.result];
      assert.equal(value.includesAbsence, false);
      assert.equal(value.producers.length, 1);
      return owner.arena.producers[owner.arena.boundProducers[value.producers[0]].producer];
    };
    const selected = summaryOf(body);
    const relative = producerOf(selected);
    assert.equal(relative.kind, incoming);
    assert.equal(selected.arena.projections[relative.path].projection.member.decision.key.value, "text");
    const returned = producerOf(summaryOf(caller.instance.body));
    assert.equal(returned.kind, "parameter");
    assert.equal(returned.index, 0);
    assert.equal(returned.path, null);
  }
});

test("reference stores change the reached field without changing an earlier load or assuming disjoint aliases", async () => {
  const fixture = await loadFrontFixture();
  const sameReceiver = returned => `
    const value = new Box(first);
    const saved = value.text;
    value.text = second;
    return ${returned};
  `;
  for (const [formals, body, expected] of [
    ["first: string, second: string", sameReceiver("saved"), [0]],
    ["first: string, second: string", sameReceiver("value.text"), [1]],
    ["first: string, second: string", `
      let value: Box; value = new Box(first);
      let copy: Box; copy = value;
      value.text = second;
      return copy.text;
    `, [1]],
    ["first: string, second: string, third: string", `
      let left: Box; left = new Box(first);
      let right: Box; right = new Box(second);
      left.text = third;
      return right.text;
    `, [1]],
    ["flag: boolean, first: string, second: string, third: string", `
      let left: Box; left = new Box(first);
      let right: Box; right = new Box(second);
      let target: Box; target = left;
      let observer: Box; observer = left;
      if (flag) target = right;
      target.text = third;
      return observer.text;
    `, [1, 3]],
  ]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      class Box { constructor(public text: string) {} }
      export function run(${formals}): string { ${body} }
    `, ["run"]);
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
    const summary = result.value.index.summaries.find(row => row.key.kind === "body"
      && row.key.execution.instance.body === caller.instance.body);
    const returned = summary.arena.origins[summary.result];
    assert.equal(returned.includesAbsence, false);
    assert.deepEqual(returned.producers.map(id => {
      const producer = summary.arena.producers[summary.arena.boundProducers[id].producer];
      assert.equal(producer.kind, "parameter");
      assert.equal(producer.path, null);
      return producer.index;
    }), expected);
    assert.equal(caller.facts[0].origins.writes.some(row => row.operation === "mutation" && row.destination === "member"), true);
  }
});

test("lexical reference writes retain the exact reaching field value and finite receiver contents", async () => {
  const fixture = await loadFrontFixture();
  for (const [source, expected, absence] of [
    [`
      class Box {
        constructor(public text: string | undefined) {}
        clear(): string | undefined { this.text = undefined; return this.text; }
      }
      export function run(first: string | undefined): string | undefined { return new Box(first).clear(); }
    `, [], true],
    [`
      class Box {
        constructor(public text: string) {}
        replace(value: string): string { this.text = value; return this.text; }
      }
      function make(value: string): Box { return new Box(value); }
      export function run(first: string, second: string): string { return make(first).replace(second); }
    `, [1], false],
    [`
      class Box {
        constructor(public text: string) {}
        replace(flag: boolean, value: string): string {
          if (flag) this.text = value;
          return this.text;
        }
      }
      export function run(flag: boolean, first: string, second: string): string {
        return new Box(first).replace(flag, second);
      }
    `, [1, 2], false],
    [`
      class Box {
        constructor(public text: string, newer: string, replace: boolean) {
          if (replace) this.text = newer;
        }
      }
      export function run(first: string, second: string, flag: boolean): string {
        const box = new Box(first, second, flag);
        return box.text;
      }
    `, [0, 1], false],
    [`
      class Box {
        constructor(public text: string) {}
        replace(fail: boolean, value: string): boolean {
          if (fail) throw false;
          this.text = value;
          return true;
        }
        forward(fail: boolean, value: string): boolean {
          try { return this.replace(fail, value); } catch { return false; }
        }
        load(fail: boolean, value: string): string {
          this.forward(fail, value);
          return this.text;
        }
      }
      export function run(fail: boolean, first: string, second: string): string {
        return new Box(first).load(fail, second);
      }
    `, [1, 2], false],
  ]) {
    const input = analysisInput(fixture, "sdk-minimal", source, ["run"]);
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const selected = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
    const caller = result.value.index.summaries.find(row => row.key.kind === "body"
      && row.key.execution.instance.body === selected.instance.body);
    const actual = caller.arena.origins[caller.result];
    assert.equal(actual.kind, "complete");
    assert.equal(actual.includesAbsence, absence);
    assert.deepEqual(actual.producers.map(id => {
      const producer = caller.arena.producers[caller.arena.boundProducers[id].producer];
      assert.equal(producer.kind, "parameter");
      assert.equal(producer.path, null);
      return producer.index;
    }), expected);
    const writes = result.value.index.summaries.flatMap(summary => summary.contentsOnReturn.flatMap(row => {
      const cell = summary.arena.cells[row.target];
      if (cell.role.kind !== "projected" || cell.role.anchor.kind !== "held"
        || cell.occurrence.source.kind !== "write") return [];
      const field = summary.arena.projections[cell.role.path].projection;
      return field.kind === "field" && field.member.decision.key.value === "text" ? [cell] : [];
    }));
    assert.notEqual(writes.length, 0);
  }
});

test("a held reference field without a store still reports the original virtual read", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box { text: string; read(): string { return this.text; } }
    export function run(): string { return (new Box()).read(); }
  `, ["run"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const read = checked.tree.statements.nodes[0].members.nodes[1].body.statements.nodes[0].expression;
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "refused");
  assert.equal("value" in result, false);
  assert.deepEqual(result.diagnostics.map(row => [row.code.rendered, row.site]),
    [["TSONIC_READ_BEFORE_INITIALIZATION", { kind: "source", origin: read.origin }]]);
});

test("a callee's formal field requirement uses the constructed argument at entry or first drive", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const declarations = "interface Shape {area():number;} class Ready implements Shape {constructor(readonly side:number){} area():number{return this.side;}} "
    + "class Empty implements Shape {side:number;area():number{return this.side;}} ";
  for (const [operation, argument, discard] of [
    ["plain", "new Empty()", false], ["async", "new Empty()", false],
    ["async", "new Empty()", true], ["async", "new Ready(2)", false],
  ]) {
    const plain = operation === "plain";
    const call = "through(" + argument + ")";
    const source = declarations + (plain ? "function through(shape:Shape):number" : "async function through(shape:Shape):Promise<number>")
      + "{return shape.area();} " + (plain ? "export function observe():number" : "export async function observe():Promise<number>")
      + "{" + (discard ? call + ";return 1.25;" : "return " + (plain ? "" : "await ") + call + ";") + "}";
    const base = await nativeInt32Input(fixture, source, true, ["observe"], {}, libraries);
    for (const handleActivation of ["when-first-driven", "at-creation"]) {
      const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts,
        interfaceReferenceView: "preserve-reference", handleActivation } } };
      const result = analyzeHostProgram(input);
      if (argument === "new Ready(2)" || discard && handleActivation === "when-first-driven") {
        assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
        continue;
      }
      const captured = captureSourceBarrier(input);
      assert.equal(captured.kind, "ok");
      const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
      const empty = checked.tree.statements.nodes.find(node => node.kind === "ClassDeclaration" && node.name.text === "Empty");
      const read = empty.members.nodes[1].body.statements.nodes[0].expression;
      assert.equal(result.kind, "refused");
      assert.equal("value" in result, false);
      assert.deepEqual(result.diagnostics.map(row => [row.code.rendered, row.site]),
        [["TSONIC_READ_BEFORE_INITIALIZATION", { kind: "source", origin: read.origin }]]);
    }
  }
});

test("a delayed field read follows the handle's original object, including intervening writes through aliases", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const form = "let held:Promise<number>;held=read(box);";
  const start = "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} "
    + "export async function observe(flag:boolean):Promise<number>{let box:Box;box=new Box();";
  for (const [label, statements, delayed, eager] of [
    ["empty", form + "return await held;", false, false],
    ["replacement written", form + "box=new Box();box.side=1.25;return await held;", false, false],
    ["original written", "box.side=1.25;" + form + "box=new Box();return await held;", true, true],
    ["late write", form + "box.side=1.25;return await held;", true, false],
    ["copied handle and object", "let saved:Box;saved=box;" + form + "let copy:Promise<number>;copy=held;box=new Box();saved.side=1.25;return await copy;", true, false],
    ["other handle", form + "box=new Box();box.side=1.25;let second:Promise<number>;second=read(box);return await held;", false, false],
    ["conditional replacement", form + "if(flag){box=new Box();}box.side=1.25;return await held;", false, false],
    ["discard", form + "return 1.25;", true, false],
  ]) {
    const base = await nativeInt32Input(fixture, start + statements + "}", true, ["observe"], {}, libraries);
    for (const [handleActivation, succeeds] of [["when-first-driven", delayed], ["at-creation", eager]]) {
      const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation } } };
      const result = analyzeHostProgram(input);
      assert.equal(result.kind, succeeds ? "ok" : "refused", label + ": " + handleActivation + " " + JSON.stringify(result.diagnostics));
      if (succeeds) continue;
      const captured = captureSourceBarrier(input);
      assert.equal(captured.kind, "ok");
      const module = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
      const declaration = module.tree.statements.nodes.find(node => node.kind === "FunctionDeclaration" && node.name.text === "read");
      const read = declaration.body.statements.nodes[0].expression;
      assert.equal("value" in result, false);
      assert.deepEqual(result.diagnostics.map(row => [row.code.rendered, row.site]),
        [["TSONIC_READ_BEFORE_INITIALIZATION", { kind: "source", origin: read.origin }]]);
    }
  }
});

function checkReturnedHandle(base, handleActivation, succeeds, label) {
  const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation } } };
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, succeeds ? "ok" : "refused", label + ": " + handleActivation + " " + JSON.stringify(result.diagnostics));
  if (succeeds) return result.value;
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok");
  const module = checked.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const read = module.tree.statements.nodes.find(node => node.kind === "FunctionDeclaration" && node.name.text === "read");
  assert.equal("value" in result, false);
  assert.deepEqual(result.diagnostics.map(row => [row.code.rendered, row.site]),
    [["TSONIC_READ_BEFORE_INITIALIZATION", { kind: "source", origin: read.body.statements.nodes[0].expression.origin }]]);
}

function drivesAtSuspensions(program, base, provided) {
  const chapter = program.modules.find(row => row.module === base.snapshot.entryPoint);
  const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";observe]"));
  const facts = caller.facts.find(row => row.execution.provided === provided);
  return facts.suspension.suspensions.map(site => facts.origins.activations.filter(row =>
    row.point.block === site.block && row.node === site.node).length);
}

test("returning an incoming handle preserves the selected formation and its late field writes", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const declared = "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} ";
  const select = "function pass(first:Promise<number>,second:Promise<number>,flag:boolean):Promise<number>{";
  const form = "export async function observe(flag:boolean):Promise<number>{let left:Box;let right:Box;"
    + "left=new Box();right=new Box();let first:Promise<number>;let second:Promise<number>;"
    + "first=read(left);second=read(right);let copy:Promise<number>;copy=pass(first,second,flag);";
  for (const [label, decision, after, succeeds] of [
    ["wrong object", "return second;", "left.side=1.25;return await copy;", false],
    ["right object", "return second;", "right.side=1.25;return await copy;", true],
    ["other alias", "return second;", "right.side=1.25;await copy;return await second;", true],
    ["already driven", "return second;", "right.side=1.25;await second;copy=pass(first,second,flag);return await copy;", true],
    ["earlier argument", "return first;", "left.side=1.25;return await copy;", true],
    ["choice missing a write", "if(flag){return first;}return second;", "right.side=1.25;return await copy;", false],
    ["both choices ready", "if(flag){return first;}return second;", "left.side=1.25;right.side=2.25;return await copy;", true],
  ]) {
    const base = await nativeInt32Input(fixture, declared + select + decision + "}" + form + after + "}", true, ["observe"], {}, libraries);
    const program = checkReturnedHandle(base, "when-first-driven", succeeds, label);
    if (!succeeds) continue;
    const starts = drivesAtSuspensions(program, base, 1);
    assert.deepEqual(starts, label === "other alias" || label === "already driven" ? [1, 0]
      : label === "both choices ready" ? [2] : [1], label);
  }
});

test("a returned incoming alternative cannot restart another handle in the result", async () => {
  const fixture = await loadFrontFixture();
  const { checkActualBodyRoundCuts } = await import("./fixtures/body-round-cuts.mjs");
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  for (const [choices, prior, expected] of [
    ["held,foreign", "await held;", [1, 0]], ["foreign,held", "await held;", [1, 0]],
    ["held,held", "await held;", [1, 0]], ["foreign,held", "", [1]], ["foreign,foreign", "", [0]],
  ]) {
    const source = "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} "
      + "function choose(first:Promise<number>,second:Promise<number>,flag:boolean):Promise<number>{if(flag){return first;}return second;} "
      + "export async function observe(foreign:Promise<number>,flag:boolean):Promise<number>{let box:Box;box=new Box();box.side=1.25;"
      + "let held:Promise<number>;held=read(box);" + prior + "let copy:Promise<number>;copy=choose(" + choices + ",flag);return await copy;}";
    const base = await nativeInt32Input(fixture, source, true, ["observe"], {}, libraries);
    const check = () => assert.deepEqual(drivesAtSuspensions(checkReturnedHandle(base, "when-first-driven", true, choices), base, 2), expected);
    if (choices === "held,foreign") {
      const reached = await checkActualBodyRoundCuts(check, input => input.tir.owner.endsWith(";observe]") && input.execution.provided === 2);
      assert.deepEqual(reached, [["Block", 2]]);
    } else check();
  }
});

test("a callee-local handle does not bind an entry or activate an unrelated returned handle", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const prefix = "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} ";
  for (const [inside, returnsForeign] of [["read(box);", false], ["let held:Promise<number>;held=read(box);", false],
    ["let held:Promise<number>;held=read(box);", true]]) {
    const helper = "function choose(box:Box,incoming:Promise<number>):" + (returnsForeign ? "Promise<number>" : "boolean")
      + "{" + inside + (returnsForeign ? "return incoming;" : "return true;") + "}";
    const observer = "export async function observe(foreign:Promise<number>):Promise<number>{let box:Box;box=new Box();";
    const exit = returnsForeign ? "let selected:Promise<number>;selected=choose(box,foreign);return await selected;}" : "choose(box,foreign);return 1.25;}";
    for (const write of ["", "box.side=1.25;"]) {
      const base = await nativeInt32Input(fixture, prefix + helper + observer + write + exit, true, ["observe"], {}, libraries);
      for (const timing of ["when-first-driven", "at-creation"]) {
        const succeeds = write !== "" || timing === "when-first-driven";
        const program = checkReturnedHandle(base, timing, succeeds, inside + ": " + returnsForeign);
        if (succeeds) assert.deepEqual(drivesAtSuspensions(program, base, 1), returnsForeign ? [0] : []);
      }
    }
  }
});

test("an external formal field precondition remains in the actual summary, not the module's static credits", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", "class Box{side:number;} export function read(box:Box):number{return box.side;}", ["read"]);
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok");
  const module = checked.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const read = module.tree.statements.nodes[1];
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const summary = result.value.index.summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === read.tsonic.body);
  const text = printSummary(summary);
  const decoded = parseSummary(text);
  assert.equal(decoded.kind, "parsed");
  const point = decoded.value.initialization.points.find(row => row.kind === "field-need");
  assert.deepEqual(point.subject, { kind: "parameter", index: 0 });
  assert.equal(point.witness.read.value.node, read.body.statements.nodes[0].expression.id);
  const run = (summary, phase) => staticInitializationOf(summary, () => assert.fail("A formal field is not a static"),
    { account: createAccount(input.limits.dataflow), eventCount: 0, maximumConditionAlternatives: input.limits.analyses.maximumConditionAlternatives, refusal: conditionRefusal }, phase);
  assert.deepEqual(run(decoded.value, "external-entry"), { kind: "complete", value: { kind: "bound", writes: [], unmet: [] } });
  assert.deepEqual(run(decoded.value, "module"), { kind: "complete", value: { kind: "unbound" } });
  assert.equal(printSummary(decoded.value), text);
  for (const subject of [{ kind: "receiver" }, { kind: "parameter", index: 1 }]) {
    const points = decoded.value.initialization.points.map(row => row === point ? { ...row, subject } : row);
    const crossed = { ...decoded.value, initialization: { ...decoded.value.initialization, points } };
    assert.deepEqual(run(crossed, "external-entry"), { kind: "complete", value: { kind: "unbound" } });
  }
});

test("a suspended forwarding entry publishes the original qualified field requirement at activation", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const source = "class Box {side:number;} async function read(box:Box):Promise<number>{return box.side;} "
    + "export async function forward(original:Box,other:Box):Promise<number>{let handle:Promise<number>;"
    + "handle=read(original);original=other;return await handle;}";
  const base = await nativeInt32Input(fixture, source, true, ["forward"], {}, libraries);
  for (const handleActivation of ["when-first-driven", "at-creation"]) {
    const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation } } };
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const module = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
    const callable = name => module.tree.statements.nodes.find(node => node.kind === "FunctionDeclaration" && node.name.text === name);
    const target = callable("read");
    const caller = callable("forward");
    const compiled = analyzeHostProgram(input);
    assert.equal(compiled.kind, "ok", JSON.stringify(compiled.diagnostics));
    const keyFor = name => compiled.value.index.summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === name);
    const decoded = parseSummary(printSummary(keyFor(caller.tsonic.body)));
    assert.equal(decoded.kind, "parsed");
    const needs = decoded.value.initialization.points.filter(row => row.kind === "field-need");
    assert.equal(needs.length, 1);
    const [need] = needs;
    assert.deepEqual(need.subject, { kind: "parameter", index: 0 });
    assert.equal(need.witness.read.value.node, target.body.statements.nodes[0].expression.id);
    assert.deepEqual(need.witness.via.map(row => row.key), [keyFor(target.tsonic.body).key]);
    const mir = compiled.value.modules.find(row => row.module === module.module).bodies.find(row =>
      row.kind === "selected" && row.instance.body === caller.tsonic.body).mir;
    assert.equal(mir.blocks[need.at.point.block].terminator.kind, handleActivation === "at-creation" ? "call" : "await");
  }
});

test("a field read after a branch uses the reaching object, not the formal's original slot", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    type Box = { flag: boolean };
    export function read(first: Box, second: Box, enabled: boolean): boolean {
      first = second;
      if (enabled) return first.flag;
      return false;
    }
  `, ["read"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const graph = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const callable = graph.tree.statements.nodes.find(row => row.kind === "FunctionDeclaration");
  const meter = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, captured.value, meter);
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const analysis = analyzeTypedSource(input, typed.value, meter);
  assert.equal(analysis.kind, "ok", analysis.diagnostics[0]?.message);
  const owner = [...analysis.value.facts.values()].find(facts => facts.execution.instance.body === callable.tsonic.body);
  const { verification } = analysis.value;
  const summary = verification.summaryOf({ kind: "body", execution: owner.execution });
  const point = summary.initialization.points.find(row => row.kind === "field-need");
  assert.deepEqual(point.subject, { kind: "parameter", index: 1 });
  const mir = verification.mirBody(owner.execution.instance);
  assert.notEqual(point.at.point.block, mir.entries[0].block);
  const base = mir.places[point.place].base.place;
  const sample = owner.origins.points.find(row => row.place === base && row.point.block === point.at.point.block
    && row.point.statement === point.at.point.statement);
  const [bound] = owner.arena.origins[sample.origins].producers;
  const producer = owner.arena.producers[owner.arena.boundProducers[bound].producer];
  assert.deepEqual([producer.kind, producer.index], ["parameter", 1]);
  for (const subject of [{ kind: "parameter", index: 0 }, { kind: "capture", index: 1 }]) {
    const points = summary.initialization.points.map(row => row === point ? { ...row, subject } : row);
    const crossed = verifyInitialization({ ...summary, initialization: { ...summary.initialization, points } }, verification,
      { account: createAccount(input.limits.dataflow), conditionRefusal });
    assert.equal(crossed.kind, "complete");
    assert.equal(crossed.violations.some(row => row.rule === "initialization-cells-resolve"), true);
  }
});

test("a field requirement after a conditional rebind retains both actual incoming objects", async () => {
  const fixture = await loadFrontFixture();
  for (const applied of [false, true]) {
    const input = analysisInput(fixture, "sdk-minimal", `
      class Box { flag: boolean; }
      function inspect(box: Box): boolean { return box.flag; }
      export function read(first: Box, second: Box, choose: boolean): boolean {
        if (choose) first = second;
        return ${applied ? "inspect(first)" : "first.flag"};
      }
    `, ["read"]);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const callable = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes
      .find(row => row.kind === "FunctionDeclaration" && row.name.text === "read");
    const published = analyzeHostProgram(input);
    assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
    const owner = published.value.index.summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === callable.tsonic.body);
    const decoded = parseSummary(printSummary(owner));
    assert.equal(decoded.kind, "parsed");
    const needs = decoded.value.initialization.points.filter(row => row.kind === "field-need");
    assert.deepEqual(needs.map(row => row.subject), [{ kind: "parameter", index: 0 }, { kind: "parameter", index: 1 }]);
    assert.equal(needs[0].path, needs[1].path);
    assert.deepEqual(needs[0].witness, needs[1].witness);
    assert.equal(needs[0].witness.via.length, applied ? 1 : 0);
  }
});

for (const annotation of [": Box", ""]) test(`forwarding either nested object retains both paths with ${annotation ? "annotated" : "inferred"} storage`, async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box { flag: boolean; }
    class Pair { left: Box; right: Box; }
    function inspect(box: Box): boolean { return box.flag; }
    export function read(pair: Pair, choose: boolean): boolean {
      let box${annotation} = pair.left;
      if (choose) box = pair.right;
      return inspect(box);
    }
  `, ["read"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const read = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes
    .find(row => row.kind === "FunctionDeclaration" && row.name.text === "read");
  const compiled = analyzeHostProgram(input);
  assert.equal(compiled.kind, "ok", compiled.diagnostics[0]?.message);
  const summary = compiled.value.index.summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === read.tsonic.body);
  const needs = summary.initialization.points.filter(row => row.kind === "field-need" && row.witness.via.length !== 0);
  assert.deepEqual(needs.map(row => row.subject), [{ kind: "parameter", index: 0 }, { kind: "parameter", index: 0 }]);
  assert.deepEqual(needs.map(row => {
    const leaf = summary.arena.projections[row.path];
    const parent = summary.arena.projections[leaf.parent];
    assert.equal(parent.parent, null);
    return [parent.projection.member.decision.key.value, leaf.projection.member.decision.key.value];
  }).sort(), [["left", "flag"], ["right", "flag"]]);
});

test("S-7 selects the native constructor and static initialization orders on the same authored program", async () => {
  const fixture = await loadFrontFixture();
  const source = `
    class Base { constructor() { this.init(); } init(): void {} }
    class Derived extends Base {
      v: Native = 1; seen: Native = 0;
      static count: Native = 0; static { Derived.count = 5; }
      init(): void { this.seen = this.v; }
    }
    export function s7(): Native { const d = new Derived(); return d.seen * 10 + d.v + Derived.count; }
  `;
  for (const derivedFieldInitialization of ["before-base", "after-base"]) {
    const raw = await nativeInt32Input(fixture, source, true, ["s7"]);
    const integerOverflow = ["add", "multiply"].map(operation => ({ carrier: "int32", operation, result: "int32", law: "wrap" }));
    const input = { ...raw, snapshot: { ...raw.snapshot,
      nativeFacts: { ...raw.snapshot.nativeFacts, derivedFieldInitialization, integerOverflow } } };
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
    const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
    const [base, derived] = checked.tree.statements.nodes.filter(node => node.kind === "ClassDeclaration");
    const [constructor] = base.members.nodes;
    const [field, seen, count, staticBlock, init] = derived.members.nodes;
    const expectedRead = init.body.statements.nodes[0].expression.right;
    const result = analyzeHostProgram(input);
    if (derivedFieldInitialization === "after-base") {
      assert.equal(result.kind, "refused");
      assert.equal("value" in result, false);
      assert.deepEqual(result.diagnostics.map(row => [row.code.rendered, row.site]),
        [["TSONIC_READ_BEFORE_INITIALIZATION", { kind: "source", origin: expectedRead.origin }]]);
      continue;
    }
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const dependency = result.value.index.dependencyInventory.dependencies.find(row =>
      row.reason === "dispatch" && row.dependent.instance.body === constructor.tsonic.body);
    assert.equal(dependency.target.execution.instance.body, init.tsonic.body);
    const chapter = result.value.modules.find(module => module.module === checked.module);
    const instance = chapter.bodies.find(body => body.kind === "selected" && body.instance.body === dependency.target.execution.instance.body);
    const [facts] = instance.facts;
    assert.equal(facts.initialization.reads.some(row => row.node === expectedRead.id), true);
    const selected = result.value.index.summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === instance.instance.body);
    const read = selected.initialization.points.find(row => row.kind === "field-need");
    assert.deepEqual(read.witness.read, { kind: "body", value: { body: init.tsonic.body, node: expectedRead.id } });
    const allocation = chapter.bodies.find(body => body.kind === "selected" && body.mir.blocks.some(block => block.terminator.kind === "class-allocate"));
    const construction = allocation.mir.blocks.map(block => block.terminator)
      .filter(row => row.kind === "call" && row.callee.kind === "construction")
      .map(row => row.callee.execution.instance.body);
    assert.deepEqual(construction, [field.tsonic.initializer, seen.tsonic.initializer, constructor.tsonic.body]);
    const created = result.value.index.summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === allocation.instance.body);
    const stored = created.completionCells.find(row => created.arena.projections[row.path].projection.member.decision.primary === field.tsonic.declaration.definition);
    const storeSource = created.arena.cells[stored.cell].occurrence.source;
    assert.equal(storeSource.kind, "initializer");
    assert.equal(storeSource.summary.execution.instance.body, field.tsonic.initializer);
    const wire = printProgramIndex(result.value.index);
    const decoded = parseProgramIndex(wire);
    assert.equal(decoded.kind, "parsed", decoded.message);
    assert.equal(printProgramIndex(decoded.value) === wire, true);
    const moduleBody = chapter.bodies.find(body => body.kind === "selected" && body.tir.root.kind === "SourceFile");
    const calls = moduleBody.mir.blocks.map(block => block.terminator).filter(row => row.kind === "call" && row.callee.kind === "body");
    assert.deepEqual(calls.map(row => row.callee.instance.body), [count.tsonic.initializer, staticBlock.tsonic.body]);
  }
});

test("a same-carrier allocation cannot replace the authored receiver before dispatch", async tester => {
  const { input, captured, run, other, call } = await captureDispatch();
  const dependenciesOf = pipelineWiring.summaries.dependenciesOf;
  let crossed = 0;
  tester.mock.method(pipelineWiring.summaries, "dependenciesOf", (deps, request) => {
    if (request.tir.body !== run.tsonic.body) return dependenciesOf(deps, request);
    const [prior, returned] = request.tir.root.statements.nodes;
    const typedCall = returned.expression;
    const application = typedCall.tsonic.application.decision;
    assert.equal(typedCall.id, call.id);
    assert.equal(application.kind, "virtual");
    assert.equal(prior.expression.id, other.expression.id);
    assert.notEqual(prior.expression.id, application.callee.receiver);
    assert.equal(prior.expression.tsonic.classConstruction.decision.selection.instance, application.callee.carrier);
    const originalExpression = Object.getOwnPropertyDescriptor(typedCall, "expression");
    Object.defineProperty(typedCall, "expression", { configurable: true, get() {
      assert.fail("A crossed receiver must stop before the typed callee or member proof is read.");
    } });
    const actual = application.callee.receiver;
    application.callee.receiver = prior.expression.id;
    crossed += 1;
    try {
      return dependenciesOf(deps, request);
    } finally {
      application.callee.receiver = actual;
      Object.defineProperty(typedCall, "expression", originalExpression);
    }
  });
  assert.throws(() => typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow)),
    error => error.cause?.owner === "pipeline"
      && error.cause.message === "A virtual application must retain its actual checked call and receiver occurrence.");
  assert.equal(crossed, 1);
});

test("a virtual dependency reader returns the original work and entry stops before opening the receiver", async tester => {
  const dependenciesOf = pipelineWiring.summaries.dependenciesOf;
  let cut;
  let witnessed = 0;
  tester.mock.method(pipelineWiring.summaries, "dependenciesOf", (deps, request) =>
    dependenciesOf({ ...deps, virtualAt: (at, call, application) => {
      const { limits, work, entries } = InvocationAccount.stateOf(deps.account);
      const unread = new Proxy(call, { get() { assert.fail("No call slot is read after the original stop."); } });
      let original;
      if (cut === "first-work") {
        assert.equal(chargeWork(deps.account, limits.maximumWork - work), null);
        original = deps.virtualAt(at, unread, application);
      } else original = cut === "work" ? chargeWork(deps.account, limits.maximumWork - work + 1)
        : chargeResultEntries(deps.account, limits.maximumResultEntries - entries + 1);
      assert.equal(original.kind, "resource-limit");
      assert.equal(original.dimension, cut === "result-entries" ? cut : "work");
      assert.equal(deps.virtualAt(at, unread, application) === original, true);
      assert.equal(deps.virtualAt(at, unread, application) === accountFailure(deps.account), true);
      witnessed += 1;
      return original;
    } }, request));
  for (cut of ["first-work", "work", "result-entries"]) {
    const { input, captured } = await captureDispatch();
    const result = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
    assert.equal(result.kind, "refused");
    assert.equal(result.diagnostics.length, 1);
  }
  assert.equal(witnessed, 3);
});

test("private virtual demand rejects a crossed argument occurrence before offering the method", async tester => {
  const { input, captured, run, other } = await captureDispatch();
  const dependenciesOf = pipelineWiring.summaries.dependenciesOf;
  let reached = false;
  tester.mock.method(pipelineWiring.summaries, "dependenciesOf", (deps, request) => {
    if (request.tir.body !== run.tsonic.body) return dependenciesOf(deps, request);
    return dependenciesOf({ ...deps, virtualAt: (at, call, application) => {
      const original = application.arguments;
      const argument = original[0];
      assert.equal(argument.kind, "provided");
      assert.notEqual(argument.expression, other.expression.id);
      reached = true;
      return deps.virtualAt(at, call, { ...application, arguments: [{ ...argument, expression: other.expression.id }] });
    } }, request);
  });
  assert.throws(() => typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow)),
    error => error.cause?.owner === "pipeline"
      && error.cause.message === "A virtual entry requires its actual checked supplied arguments.");
  assert.equal(reached, true);
});

test("an authored receiver parameter is not a constructed implementation proof", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    class Box { read(value:boolean):boolean { return value; } }
    export function run(box:Box, flag:boolean):boolean { return (box.read)(flag); }
  `, ["run"]);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const run = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module.tree.statements.nodes[1];
  const call = run.body.statements.nodes[0].expression;
  const typed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "refused");
  assert.deepEqual(typed.diagnostics.map(diagnostic => [diagnostic.source, diagnostic.message]),
    [["pipeline", "The virtual call has no verified construction and placed implementation for its actual receiver."]]);
  assert.equal(typed.diagnostics[0].site.origin.start, call.origin.start);
});

test("discarding a factory return does not spend its escaping handle's first drive", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const source = "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} "
    + "function make(box:Box):Promise<number>{return read(box);} export function observe():number{let box:Box;box=new Box();";
  for (const initialized of [false, true]) {
    const base = await nativeInt32Input(fixture, source + (initialized ? "box.side=1.25;" : "") + "make(box);return 1.25;}", true, ["observe"], {}, libraries);
    for (const timing of ["when-first-driven", "at-creation"]) {
      const program = checkReturnedHandle(base, timing, timing === "when-first-driven" || initialized, "discarded factory return");
      if (!program) continue;
      const chapter = program.modules.find(row => row.module === base.snapshot.entryPoint);
      const observer = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";observe]"));
      const read = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";read]"));
      assert.ok(observer.facts.every(fact => fact.origins.activations.every(row => row.activation.body !== read.instance.body)));
      const fact = observer.facts.find(row => row.execution.provided === 0);
      const result = fact.arena.producers.find(row => row.kind === "returned-handle");
      assert.ok(result);
      const binding = fact.arena.boundProducers.find(row => row.producer === result.id);
      const received = fact.origins.invocations.find(row => row.point.block === result.block && row.node === result.at.node);
      assert.deepEqual(fact.arena.origins[received.alternatives[0].result].producers, [binding.id]);
      assert.equal(observer.mir.blocks[result.block].terminator.destination, null);
    }
  }
});

test("discarded factory choices retain each actual selected source and its separately applied argument", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const base = await nativeInt32Input(fixture, "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} "
    + "function make(left:Box,right:Box,flag:boolean):Promise<number>{if(flag){return read(right);}return read(left);} "
    + "export function observe(left:Box,right:Box,flag:boolean):number{make(right,left,flag);return 1.25;}", true, ["observe"], {}, libraries);
  const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation: "when-first-driven" } } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const meter = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, captured.value, meter);
  assert.equal(typed.kind, "ok");
  const analyzed = analyzeTypedSource(input, typed.value, meter);
  assert.equal(analyzed.kind, "ok");
  const { verification, summaries } = analyzed.value;
  const summaryOf = name => [...summaries.values()].map(row => row.value).find(row =>
    row.key.kind === "body" && verification.tirBody(row.key.execution.instance).owner.endsWith(";" + name + "]"));
  const observer = summaryOf("observe");
  const factory = summaryOf("make");
  const decoded = parseSummary(printSummary(observer));
  assert.equal(decoded.kind, "parsed");
  const arena = decoded.value.arena;
  const received = arena.producers.filter(row => row.kind === "returned-handle");
  assert.equal(received.length, 2);
  assert.deepEqual(received.map(row => row.source), factory.arena.origins[factory.result].producers);
  for (const row of received) {
    const saved = arena.boundProducers.find(bound => bound.producer === row.id);
    const original = factory.arena.boundProducers[row.source];
    assert.equal(factory.arena.producers[original.producer].kind, "handle-formation");
    const [formal] = actualFormals(factory, factory.arena.contexts[original.context].arguments[0].origins);
    assert.deepEqual(actualFormals(decoded.value, arena.contexts[saved.context].arguments[0].origins), [1 - formal]);
  }
  assert.equal(observer.initialization.points.some(row => row.kind === "completed" || row.kind === "drive-field-need"), false);
  const verify = (rows, resources = input.limits.dataflow, context = verification) => {
    const account = createAccount(resources);
    const result = verifyRelationalArena({ ...arena, producers: rows }, { kind: "summary", key: observer.key }, context, account);
    if (result.kind !== "complete") {
      assert.equal(result === accountFailure(account), true);
      assert.equal(verifyRelationalArena(null, null, null, account) === result, true);
    }
    return result;
  };
  assert.deepEqual(verify(arena.producers).violations, []);
  for (const change of [{ source: received[1].source }, { source: factory.arena.boundProducers.length }, { block: -1 }]) {
    const result = verify(arena.producers.map(row => row === received[0] ? { ...row, ...change } : row));
    assert.equal(result.kind, "complete");
    assert.ok(result.violations.some(finding => finding.rule === "producer-resolves"));
  }
  const missingWitness = verify(arena.producers, input.limits.dataflow, { ...verification, suspensionEvidenceOf: () => null });
  assert.equal(missingWitness.kind, "complete");
  assert.ok(missingWitness.violations.some(finding => finding.rule === "producer-resolves"));
  const prefix = limits => {
    const account = createAccount(limits);
    const reads = [];
    const rows = arena.producers.map(row => row !== received[0] ? row : { ...row, get source() {
      const state = InvocationAccount.stateOf(account);
      reads.push([state.work, state.entries]);
      return row.source;
    } });
    const result = verifyRelationalArena({ ...arena, producers: rows }, { kind: "summary", key: observer.key }, verification, account);
    if (result.kind !== "complete") {
      assert.equal(result === accountFailure(account), true);
      assert.equal(verifyRelationalArena(null, null, null, account) === result, true);
    }
    return { result, reads };
  };
  const full = prefix(input.limits.dataflow);
  assert.deepEqual(full.result.violations, []);
  assert.equal(full.reads.length, 1);
  const [[work, entries]] = full.reads;
  for (const cap of [{ maximumWork: work - 1 }, { maximumResultEntries: entries - 1 }]) {
    const stopped = prefix({ ...input.limits.dataflow, ...cap });
    assert.notEqual(stopped.result.kind, "complete");
    assert.deepEqual(stopped.reads, []);
  }
});

test("ordinary forwarding publishes the selected factory result and the original calculation's completion pair", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const source = "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} "
    + "function make(left:Box,right:Box):Promise<number>{return read(right);} "
    + "export function relay(first:Box,second:Box):Promise<number>{make(first,second);return make(second,first);}";
  const base = await nativeInt32Input(fixture, source, true, ["relay"], {}, libraries);
  for (const timing of ["when-first-driven", "at-creation"]) {
    const program = checkReturnedHandle(base, timing, true, "forward actual second result");
    const chapter = program.modules.find(row => row.module === base.snapshot.entryPoint);
    const summaryOf = name => {
      const body = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";" + name + "]"));
      return program.index.summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === body.instance.body);
    };
    const relay = summaryOf("relay");
    const make = summaryOf("make");
    const read = summaryOf("read");
    const [bound] = relay.arena.origins[relay.result].producers;
    const returned = relay.arena.boundProducers[bound];
    const receipt = relay.arena.producers[returned.producer];
    assert.equal(receipt.kind, "returned-handle");
    assert.deepEqual([receipt.source], make.arena.origins[make.result].producers);
    assert.deepEqual(actualFormals(relay, relay.arena.contexts[returned.context].arguments[0].origins), [0]);
    const pair = relay.initialization.points.filter(row => row.kind === "completed");
    assert.deepEqual(pair.map(row => [row.handle.producer, row.exit, row.computation]), [
      [bound, "return", read.key.execution], [bound, "unwind", read.key.execution],
    ]);
    const original = make.initialization.points.filter(row => row.kind === "drive-field-need");
    const fields = relay.initialization.points.filter(row => row.kind === "drive-field-need");
    assert.equal(fields.length, timing === "when-first-driven" ? 1 : 0);
    assert.deepEqual(fields.map(row => [row.handle.producer, row.input, row.row, row.read]),
      original.map(row => [bound, row.input, row.row, row.read]));
    for (const row of fields) assert.equal(relay.arena.projections[row.path].projection.member.decision.key.value, "side");
  }
});

test("awaiting a relayed handle on an incoming object exports the original field need of the saved formal", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const source = "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} "
    + "function make(left:Box,right:Box):Promise<number>{return read(right);} "
    + "function relay(first:Box,second:Box):Promise<number>{return make(second,first);} "
    + "export async function observe(first:Box,second:Box):Promise<number>{let held:Promise<number>;held=relay(second,first);return await held;}";
  const base = await nativeInt32Input(fixture, source, true, ["observe"], {}, libraries);
  const program = checkReturnedHandle(base, "when-first-driven", true, "incoming object retained across both relays");
  const chapter = program.modules.find(row => row.module === base.snapshot.entryPoint);
  const body = name => chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";" + name + "]")).instance.body;
  const observer = program.index.summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === body("observe"));
  const needs = observer.initialization.points.filter(row => row.kind === "field-need");
  assert.deepEqual(needs.map(row => [row.subject, row.witness.read.value.body, row.witness.via[0].key.execution.instance.body]),
    [[{ kind: "parameter", index: 1 }, body("read"), body("relay")]]);
  const input = { ...base, snapshot: { ...base.snapshot, nativeFacts: { ...base.snapshot.nativeFacts, handleActivation: "when-first-driven" } } };
  const meter = createAccount(input.limits.dataflow);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const typed = typeSourceBarrier(input, captured.value, meter);
  assert.equal(typed.kind, "ok");
  const analysis = analyzeTypedSource(input, typed.value, meter);
  assert.equal(analysis.kind, "ok");
  const { verification, summaries } = analysis.value;
  const actual = [...summaries.values()].map(answer => answer.value).find(summary => summary.key.kind === "body"
    && verification.tirBody(summary.key.execution.instance).owner.endsWith(";observe]"));
  const decoded = parseSummary(printSummary(actual));
  assert.equal(decoded.kind, "parsed");
  const table = decoded.value.initialization;
  const required = table.points.find(row => row.kind === "field-need");
  const verify = (need, context = verification, limits = input.limits.dataflow) => {
    const account = createAccount(limits);
    const result = verifyInitialization({ ...decoded.value, initialization: { ...table, points: table.points.map(row =>
      row === required ? need : row) } }, context, { account, conditionRefusal });
    if (result.kind !== "complete") {
      assert.equal(result === accountFailure(account), true);
      assert.equal(verifyInitialization(null, null, { account, conditionRefusal }) === result, true);
    }
    return result;
  };
  assert.deepEqual(verify(required).violations, []);
  for (const change of [{ subject: { kind: "parameter", index: 0 } }, { witness: { ...required.witness, via: [] } }]) {
    const crossed = verify({ ...required, ...change });
    assert.equal(crossed.kind, "complete");
    assert.ok(crossed.violations.some(row => row.rule === "initialization-cells-resolve"));
  }
  const owner = required.witness.via[0].key.execution;
  const missing = verify(required, { ...verification, suspensionEvidenceOf(execution, via) {
    return execution.instance.body === owner.instance.body ? null : verification.suspensionEvidenceOf(execution, via);
  } });
  assert.equal(missing.kind, "complete");
  assert.ok(missing.violations.some(row => row.rule === "initialization-witness"));
  for (const dimension of ["maximumWork", "maximumResultEntries"]) {
    assert.notEqual(verify(required, verification, { ...input.limits.dataflow, [dimension]: 0 }).kind, "complete");
  }
});

test("first drive of a returned factory choice keeps both distinct possible saved field inputs", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const source = "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} "
    + "function make(first:Box,second:Box,flag:boolean):Promise<number>{if(flag){return read(first);}return read(second);} "
    + "export async function observe(flag:boolean):Promise<number>{let left:Box;let right:Box;left=new Box();right=new Box();"
    + "let held:Promise<number>;held=make(left,right,flag);";
  for (const [writes, succeeds] of [["left.side=1.25;", false], ["right.side=1.25;", false], ["left.side=1.25;right.side=1.25;", true]]) {
    const base = await nativeInt32Input(fixture, source + writes + "await held;return await held;}", true, ["observe"], {}, libraries);
    const program = checkReturnedHandle(base, "when-first-driven", succeeds, writes);
    if (program !== undefined) assert.deepEqual(drivesAtSuspensions(program, base, 1), [2, 0]);
  }
});

test("a factory returns the handle formed in its own execution, not a new handle at the caller", async () => {
  const fixture = await loadFrontFixture();
  const libraries = [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent + "interface Promise<T>{then(ready:(v:T)=>void):void;}" }];
  const source = "class Box{side:number;} async function read(box:Box):Promise<number>{return box.side;} "
    + "function make(box:Box):Promise<number>{return read(box);} function relay(box:Box):Promise<number>{return make(box);} "
    + "export async function observe():Promise<number>{let box:Box;box=new Box();";
  for (const [label, before, after, lazy, eager] of [
    ["ready at creation", "box.side=1.25;", "return await held;", true, true],
    ["ready at drive", "", "box.side=1.25;return await held;", true, false],
    ["same handle twice", "box.side=1.25;", "await held;return await held;", true, true],
    ["same factory twice", "box.side=1.25;", "let again:Promise<number>;again=relay(box);await held;return await again;", true, true],
    ["unwritten at drive", "", "return await held;", false, false],
    ["different object", "", "box=new Box();box.side=1.25;return await held;", false, false],
    ["never driven", "", "return 1.25;", true, false],
  ]) {
    const base = await nativeInt32Input(fixture, source + before + "let held:Promise<number>;held=relay(box);" + after + "}", true, ["observe"], {}, libraries);
    for (const [timing, succeeds] of [["when-first-driven", lazy], ["at-creation", eager]]) {
      const program = checkReturnedHandle(base, timing, succeeds, label);
      if (!succeeds) continue;
      const chapter = program.modules.find(row => row.module === base.snapshot.entryPoint);
      const selected = name => chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";" + name + "]"));
      const read = selected("read").tir.body;
      const observer = selected("observe").facts.find(row => row.execution.provided === 0);
      const expected = label === "never driven" ? [] : label === "same handle twice" ? [1, 0] : label === "same factory twice" ? [1, 1] : [1];
      const activations = observer.suspension.suspensions.map(site => observer.origins.activations.filter(row =>
        row.point.block === site.block && row.node === site.node).map(row => row.activation.body));
      assert.deepEqual(activations, expected.map(count => Array(timing === "at-creation" ? 0 : count).fill(read)), label + ": " + timing);
    }
  }
});
