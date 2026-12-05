import assert from "node:assert/strict";
import { test } from "node:test";
import { createAccount } from "../../packages/host/dist/dataflow/index.js";
import { evaluate } from "../../packages/host/dist/evaluate/index.js";
import { parseMir, printMir, verifyMir } from "../../packages/host/dist/ir-mir/index.js";
import { instanceKey } from "../../packages/host/dist/ir-types/index.js";
import { analyzeTypedSource } from "../../packages/host/dist/pipeline/analysis-barrier.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { typeSourceBarrier } from "../../packages/host/dist/pipeline/typed-barrier.js";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { nativeCoalescingInput as inputOf, wt4Input } from "./fixtures/native-coalescing.mjs";

function readyBody(fixture, program, entry, name) {
  const chapter = program.modules.find(row => row.module === entry);
  const ready = chapter.bodies.find(row => row.kind === "selected"
    && fixture.ids.decodeDefId(row.tir.owner).value.segments.at(-1)?.name === name);
  assert.ok(ready, name);
  return ready;
}

test("a native coalescing expression selects and reads the actual present carrier or its authored signed fallback", async () => {
  const fixture = await loadFrontFixture();
  const input = await inputOf(fixture, `
    export function select(value: Native | null): Native { return value ?? -(1); }
  `, ["select"]);
  const output = analyzeHostProgram(input);
  assert.equal(output.kind, "ok", output.diagnostics[0]?.message);
  const body = readyBody(fixture, output.value, input.snapshot.entryPoint, "select");
  const types = output.value.index.types;
  const node = body.tir.root.statements.nodes[0].expression;
  const storage = node.left.tsonic.convertedType;
  const type = node.tsonic.type;
  assert.deepEqual(types.terms[type], { kind: "primitive", primitive: "int32" });
  assert.deepEqual(types.terms[storage], { kind: "optional", value: type });
  assert.equal(node.right.tsonic.operation.decision.decision.operation.carrier, "int32");
  const split = body.mir.blocks.find(row => row.terminator.kind === "switch").terminator;
  const [absence] = split.targets;
  const present = body.mir.blocks[split.otherwise];
  const fallback = body.mir.blocks[absence.target];
  assert.equal(split.operand.kind, "place");
  const [view] = body.mir.places.filter(row => row.base.kind === "checked" && row.base.projection.kind === "refined");
  assert.equal(view.base.place, split.operand.place);
  assert.equal(view.base.tir.node, node.id);
  assert.equal(view.storage, type);
  assert.equal(present.statements.some(row => row.kind === "assign" && row.value.kind === "use"
    && row.value.operand.kind === "place" && row.value.operand.place === view.id), true);
  assert.equal(fallback.statements.some(row => row.kind === "assign" && row.value.kind === "unary"), true);
  assert.equal(present.statements.some(row => row.kind === "assign" && row.value.kind === "unary"), false);
  const number = (as, numerator) => ({ kind: "number", type: as, value: { numerator, denominator: 1n, negativeZero: false } });
  const deps = { types, typeOf: id => types.terms[id], signatureOf: id => types.signatures[id],
    selectedNativeFacts: input.snapshot.nativeFacts, limits: input.limits.evaluation };
  for (const [operand, expected] of [[number(storage, 0n), 0n], [number(storage, 12n), 12n],
    [{ kind: "absence", type: storage }, -1n]]) {
    const result = evaluate(deps, body.instance, body.mir, [operand], "compile-time", { query: "constValue", key: ["select"] });
    assert.equal(result.kind, "done");
    assert.equal(result.value.kind, "ok");
    assert.deepEqual(result.value.value, { kind: "value", value: number(type, expected) });
  }
});

test("WT-4 preserves each selected entry and activates only its genuinely omitted defaults", async () => {
  const fixture = await loadFrontFixture();
  const input = await wt4Input(fixture);
  const output = analyzeHostProgram(input);
  assert.equal(output.kind, "ok", output.diagnostics[0]?.message);
  const entry = input.snapshot.entryPoint;
  const body = readyBody(fixture, output.value, entry, "f");
  const calls = readyBody(fixture, output.value, entry, "calls");
  const next = readyBody(fixture, output.value, entry, "next");
  assert.deepEqual(body.mir.entries.map(row => row.provided).sort(), [0, 1, 2]);
  const [first, second] = body.tir.params.map(row => row.tsonic.initializer);
  assert.ok(first && second && first !== second);
  const edges = output.value.index.dependencyInventory.dependencies;
  const counts = (owner, target, kind) => edges.filter(row => row.dependent.instance.body === owner
    && row.target.kind === "body" && row.target.execution.instance.body === target)
    .map(row => kind === "caller" ? row.dependent.provided : row.target.execution.provided).sort();
  assert.deepEqual(counts(calls.tir.body, body.tir.body, "callee"), [0, 1, 1, 1, 2]);
  assert.deepEqual(counts(body.tir.body, first, "caller"), [0]);
  assert.deepEqual(counts(body.tir.body, second, "caller"), [0, 1]);
  assert.deepEqual(counts(first, next.tir.body, "callee"), [0]);
  const assignment = next.tir.root.statements.nodes[0].expression;
  const destination = assignment.left.tsonic.resolution;
  assert.equal(destination.kind, "static");
  const seed = destination.declaration.owner;
  assert.equal(fixture.ids.decodeDefId(seed).value.segments.at(-1).name, "seed");
  const stores = next.mir.blocks.flatMap(block => block.statements).filter(statement => statement.kind === "assign"
    && next.mir.places[statement.place].base.kind === "static");
  assert.deepEqual(stores.map(statement => [statement.tir.node, next.mir.places[statement.place].base.definition]), [[assignment.id, seed]]);
  const chapter = output.value.modules.find(row => row.module === entry);
  const moduleEntry = output.value.index.initialization.modules.find(execution =>
    chapter.bodies.some(row => row.kind === "selected" && row.tir.body === execution.instance.body && row.tir.root.kind === "SourceFile"));
  assert.ok(moduleEntry);
  const initialized = output.value.index.summaries.find(row => row.key.kind === "body"
    && instanceKey(row.key.execution.instance) === instanceKey(moduleEntry.instance) && row.key.execution.provided === moduleEntry.provided);
  const seedCell = initialized.arena.cells.find(row => row.role.kind === "static" && row.role.declaration.definition === seed);
  assert.ok(seedCell);
  const moduleReturn = initialized.initialization.points.findIndex(point => point.kind === "return");
  assert.ok(initialized.initialization.rows.some(row => row.point === moduleReturn && row.cell === seedCell.id && row.condition === 1));
  const initializer = chapter.bodies.find(row => row.kind === "selected" && row.tir.body === second);
  const earlier = body.tir.params[0].tsonic.local;
  assert.deepEqual(initializer.tir.captures, [{ local: earlier, capture: "captured-location" }]);
  const captured = initializer.mir.locals.find(local => local.role.kind === "capture");
  assert.deepEqual([captured.source, captured.mode], [earlier, "captured-location"]);
  const call = body.mir.blocks.map(block => block.terminator).find(row => row.kind === "call" && row.callee.kind === "body"
    && row.callee.instance.body === second);
  const [argument] = call.callee.captures;
  assert.equal(argument.capture, "captured-location");
  assert.deepEqual(body.mir.locals[body.mir.places[argument.place].base.local].source, earlier);
  for (const [owner, provided, written] of [[body.tir.body, 0, true], [body.tir.body, 1, false], [body.tir.body, 2, false],
    [first, 0, true], [second, 0, false], [next.tir.body, 0, true], [calls.tir.body, 0, true]]) {
    const summary = output.value.index.summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === owner
      && row.key.execution.provided === provided);
    assert.ok(summary);
    const changed = summary.contentsOnReturn.map(write => summary.arena.cells[write.target].role)
      .filter(role => role.kind === "static").map(role => role.declaration.definition);
    assert.deepEqual(changed, written ? [seed] : []);
    const needed = summary.initialization.points.filter(point => point.kind === "need")
      .map(point => summary.arena.cells[point.cell].role).filter(role => role.kind === "static").map(role => role.declaration.definition);
    assert.deepEqual(needed, written ? [seed] : []);
  }
  const limits = { maximumWork: 151634, maximumResultEntries: 25208 };
  const run = dataflow => analyzeHostProgram({ ...input, limits: { ...input.limits, dataflow } });
  assert.equal(run(limits).kind, "ok");
  for (const [field, dimension] of [["maximumWork", "work"], ["maximumResultEntries", "result-entries"]]) {
    const maximum = limits[field] - 1;
    const refused = run({ ...limits, [field]: maximum });
    assert.equal(refused.kind, "refused");
    assert.equal("value" in refused, false);
    assert.deepEqual(refused.diagnostics.map(row => [row.code.rendered, row.arguments]),
      [["TSONIC_COMPILER_RESOURCE_LIMIT", [{ kind: "text", value: dimension }, { kind: "number", value: maximum }]]]);
  }
});

function checkedMir(input, name, provided) {
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const account = createAccount(input.limits.dataflow);
  const result = typeSourceBarrier(input, captured.value, account);
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const ready = result.value;
  const body = [...ready.bodies.values()].find(row => row.bindings.kind === "instantiated" && row.owner.endsWith(`;${name}]`));
  assert.ok(body);
  const analysis = analyzeTypedSource(input, ready, account);
  assert.equal(analysis.kind, "ok", analysis.diagnostics[0]?.message);
  const mir = analysis.value.mir.get(instanceKey(body));
  const text = printMir(mir);
  const decoded = parseMir(text);
  assert.equal(decoded.kind, "parsed");
  const verify = (candidate, maximumWork = input.limits.mirVerification.maximumWork) => verifyMir(candidate, {
    source: body, bodyOf: instance => ready.bodies.get(instanceKey(instance)) ?? null,
    bodyOwner: id => captured.value.checked.bodies.get(id)?.owner ?? null, declarationOf: ready.declarationOf,
    types: ready.verifierOf(input.snapshot.entryPoint).types, selectedNativeFacts: input.snapshot.nativeFacts,
    limits: { ...input.limits.mirVerification, maximumWork }, requiredEntries: [provided],
  });
  assert.deepEqual(verify(decoded.value).violations, []);
  return { decoded, verify, body };
}

test("MIR coalescing rejects an equal-carrier peer, a crossed absence edge and an early fallback", async () => {
  const input = await inputOf(await loadFrontFixture(), `
    export function select(value: Native | null, peer: Native | null): Native {
      const absent: boolean = peer === null;
      return value ?? -1;
    }
  `, ["select"]);
  const { decoded, verify } = checkedMir(input, "select", 2);
  const crossed = structuredClone(decoded.value);
  const split = crossed.blocks.find(row => row.terminator.kind === "switch");
  const retained = crossed.blocks.flatMap(row => row.statements)
    .find(row => row.kind === "assign" && row.place === split.terminator.operand.place);
  assert.equal(retained.value.kind, "use");
  const peer = crossed.places.find(row => row.base.kind === "local"
    && crossed.locals[row.base.local].role.index === 1 && crossed.locals[row.base.local].role.kind === "parameter");
  assert.equal(peer.storage, crossed.places[retained.value.operand.place].storage);
  assert.notEqual(peer.id, retained.value.operand.place);
  retained.value.operand = { kind: "place", place: peer.id };
  assert.equal(verify(crossed).violations.some(row => row.rule === "operation-selected"), true);

  const wrongEdge = structuredClone(decoded.value);
  const branch = wrongEdge.blocks[split.id].terminator;
  const present = branch.otherwise;
  branch.otherwise = branch.targets[0].target;
  branch.targets[0].target = present;
  assert.equal(verify(wrongEdge).violations.some(row => row.rule === "checked-place-available"), true);

  const hoisted = structuredClone(decoded.value);
  const dispatch = hoisted.blocks[split.id];
  const fallback = hoisted.blocks[dispatch.terminator.targets[0].target];
  const index = fallback.statements.findIndex(row => row.kind === "assign" && row.value.kind === "unary");
  assert.equal(fallback.statements[index - 1].kind, "storage-live");
  dispatch.statements.push(...fallback.statements.splice(index - 1, 2));
  const hoistRules = verify(hoisted).violations.map(row => row.rule);
  assert.ok(hoistRules.includes("operation-selected"), `hoisted fallback: ${JSON.stringify(hoistRules)}`);

  const wrongResult = structuredClone(decoded.value);
  const absent = wrongResult.blocks[split.terminator.targets[0].target];
  const unary = absent.statements.find(row => row.kind === "assign" && row.value.kind === "unary");
  const copy = absent.statements.find(row => row.kind === "assign" && row.value.kind === "use"
    && row.value.operand.kind === "place" && row.value.operand.place === unary.place);
  copy.value.operand = unary.value.operand;
  assert.ok(verify(wrongResult).violations.some(row => row.rule === "operation-selected" && row.site.block === absent.id),
    "the fallback must store the negation, not its equal-carrier input");
  const wrongReturn = structuredClone(decoded.value);
  const returned = wrongReturn.blocks.find(row => row.terminator.kind === "return");
  returned.terminator.value = unary.value.operand;
  assert.ok(verify(wrongReturn).violations.some(row => row.rule === "operation-selected" && row.site.block === returned.id),
    "return must consume the joined value, not another same-carrier operand");
  const earlyEntry = structuredClone(decoded.value);
  earlyEntry.entries[0].block = absent.id;
  assert.ok(verify(earlyEntry).violations.some(row => row.rule === "operation-selected" && row.site.block === absent.id));
});

test("a nested effectful fallback requires both actual absence edges, including after independent decode", async () => {
  const input = await inputOf(await loadFrontFixture(), `
    let seed: Native = 7;
    function next(): Native { seed = seed + 1; return seed; }
    export function pick(first: Native | null, second: Native | null): Native { return first ?? (second ?? next()); }
  `, ["pick"]);
  const { decoded, verify, body } = checkedMir(input, "pick", 2);
  const expression = body.root.statements.nodes[0].expression;
  const outer = decoded.value.blocks.find(row => row.terminator.kind === "switch" && row.terminator.tir.node === expression.id);
  const inner = decoded.value.blocks[outer.terminator.targets[0].target];
  assert.equal(inner.terminator.kind, "switch");
  const effect = decoded.value.blocks[inner.terminator.targets[0].target];
  assert.equal(effect.terminator.kind, "call");
  for (const dispatch of [outer, inner]) {
    const crossed = structuredClone(decoded.value);
    const split = crossed.blocks[dispatch.id];
    const call = crossed.blocks[effect.id];
    const saved = split.terminator;
    const continuation = call.terminator.next;
    split.terminator = { ...call.terminator, next: call.id };
    call.terminator = { ...saved, targets: [{ ...saved.targets[0], target: continuation }] };
    assert.ok(verify(crossed).violations.some(row => row.rule === "operation-selected" && row.site.block === split.id));
  }
  let exact = input.limits.mirVerification.maximumWork;
  let insufficient = 0;
  while (exact - insufficient > 1) {
    const work = Math.floor((exact + insufficient) / 2);
    const result = verify(decoded.value, work);
    if (result.kind === "complete") { assert.deepEqual(result.violations, []); exact = work; }
    else { assert.deepEqual(result, { kind: "resource-limit", body: body.body, dimension: "work", maximum: work }); insufficient = work; }
  }
  assert.deepEqual(verify(decoded.value, exact).violations, []);
  assert.deepEqual(verify(decoded.value, exact - 1), { kind: "resource-limit", body: body.body, dimension: "work", maximum: exact - 1 });
});

test("a merged optional is the actual left value of a second coalescence", async () => {
  const input = await inputOf(await loadFrontFixture(), `
    export function pick(first: Native | null, second: Native | null, last: Native): Native { return (first ?? second) ?? last; }
  `, ["pick"]);
  const output = analyzeHostProgram(input);
  assert.equal(output.kind, "ok", output.diagnostics[0]?.message);
  const { decoded, verify, body } = checkedMir(input, "pick", 3);
  const outer = body.root.statements.nodes[0].expression;
  const inner = outer.left.expression;
  const blocks = decoded.value.blocks;
  const first = blocks.find(block => block.terminator.tir.node === inner.id && block.terminator.kind === "switch");
  const second = blocks.find(block => block.terminator.tir.node === outer.id && block.terminator.kind === "switch");
  assert.deepEqual(first.terminator.operand, second.terminator.operand);
  const fallback = blocks[first.terminator.targets[0].target];
  const crossed = structuredClone(decoded.value);
  const store = crossed.blocks[fallback.id].statements.find(row => row.kind === "assign");
  const seed = first.statements.find(row => row.kind === "assign" && row.place === store.place);
  store.value = seed.value;
  assert.ok(verify(crossed).violations.some(row => row.rule === "operation-selected"));
  const bypass = structuredClone(decoded.value);
  bypass.blocks[first.id].terminator.targets[0].target = second.id;
  assert.ok(verify(bypass).violations.length > 0);
});
