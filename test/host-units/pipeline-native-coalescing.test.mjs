import { observeAnalysis } from "./fixtures/analysis-observations.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { sourceMir } from "./fixtures/source-mir.mjs";
import { evaluate } from "../../packages/host/dist/evaluate/index.js";
import { instanceKey } from "../../packages/host/dist/ir-types/index.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { nativeCoalescingInput as inputOf, wt4Input } from "./fixtures/native-coalescing.mjs";
import { nativeIntegerPairInput } from "./fixtures/native-int32-input.mjs";
import { configurationCost } from "./fixtures/configuration-cost.mjs";

function readyBody(fixture, program, entry, name) {
  const chapter = program.modules.find(row => row.module === entry);
  const ready = chapter.bodies.find(row => row.kind === "selected"
    && fixture.ids.decodeDefId(row.tir.owner).value.segments.at(-1)?.name === name);
  assert.ok(ready, name);
  return ready;
}

test("postfix assertions preserve the actual native storage until a receiving boundary", async () => {
  const fixture = await loadFrontFixture();
  const input = await inputOf(fixture, `
    export function asserted(value:Native|undefined):Native|undefined { return value!; }
    export function plain(value:Native):Native { return value!; }
  `, ["asserted", "plain"]);
  const output = analyzeHostProgram(input);
  assert.equal(output.kind, "ok", output.diagnostics[0]?.message);
  for (const name of ["asserted", "plain"]) {
    const { tir, mir } = readyBody(fixture, output.value, input.snapshot.entryPoint, name);
    const root = tir.root.statements.nodes[0].expression;
    assert.equal(root.tsonic.narrowing, null);
    assert.equal(root.tsonic.convertedType, mir.result);
    assert.equal(mir.blocks.some(row => row.terminator.kind === "check"), false);
    const term = output.value.index.types.terms[mir.result];
    assert.equal(term.kind, name === "plain" ? "primitive" : "optional");
  }
  for (const [label, body] of [
    ["not guarded", "return value!;"],
    ["known absent", "return undefined!;"],
    ["different local", "if (other !== undefined) return value!; return 0;"],
    ["overwritten", "if (value !== undefined) { value=undefined; return value!; } return 0;"],
    ["joined absent path", "if (value !== undefined) { other=value; } return value!;"],
  ]) {
    const invalid = await inputOf(fixture, `export function required(value:Native|undefined,other:Native|undefined):Native { ${body} }`, ["required"]);
    const refusal = analyzeHostProgram(invalid);
    assert.equal(refusal.kind, "refused", label);
    assert.deepEqual(refusal.diagnostics.map(row => row.code.rendered), ["TSONIC_INCOMPATIBLE_NATIVE_FLOW"], label);
    assert.equal("value" in refusal, false, label);
  }
});

test("postfix assertions keep a qualified native reference and do not erase original checker errors", async () => {
  const fixture = await loadFrontFixture();
  const input = await inputOf(fixture, "type Box={count:Native}; export function keep(value:Box|undefined):Box {return value!}", ["keep"]);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const { mir } = readyBody(fixture, result.value, input.snapshot.entryPoint, "keep");
  assert.equal(mir.blocks.some(row => row.terminator.kind === "check"), false);
  for (const expression of ["value", "undefined"]) {
    const invalid = await inputOf(fixture, `export function text(value:string|undefined):string {return ${expression}}`, ["text"]);
    const failure = analyzeHostProgram(invalid);
    assert.deepEqual(failure.diagnostics.map(row => row.code.rendered), ["TS2322"]);
  }
});

test("an absent-capable sibling retains its own original return diagnostic", async () => {
  const fixture = await loadFrontFixture();
  const crossed = await inputOf(fixture, `
    export function crossed(first:boolean|undefined, second:boolean|undefined):boolean {
      if (first!==undefined) return second;
      return true;
    }
  `, ["crossed"]);
  const refusal = analyzeHostProgram(crossed);
  assert.equal(refusal.kind, "refused");
  assert.deepEqual(refusal.diagnostics.map(row => row.code.rendered), ["TS2322"]);
  const independent = await inputOf(fixture, `
    export function crossed(first:boolean|undefined, second:boolean|undefined):boolean {
      if (first!==undefined) return second;
      return missing;
    }
  `, ["crossed"]);
  const combined = analyzeHostProgram(independent);
  assert.equal(combined.kind, "refused");
  assert.deepEqual(combined.diagnostics.map(row => row.code.rendered), ["TS2322", "TS2304"]);
});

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
  assert.equal(node.right.tsonic.role, "signed-literal");
  assert.equal(node.right.tsonic.type, type);
  assert.equal(node.right.tsonic.literal.value.numerator, -1n);
  const split = body.mir.blocks.find(row => row.terminator.kind === "absence-test").terminator;
  const present = body.mir.blocks[split.present];
  const fallback = body.mir.blocks[split.absent];
  assert.equal(split.operand.kind, "place");
  const [view] = body.mir.places.filter(row => row.base.kind === "checked" && row.base.projection.kind === "refined");
  assert.equal(view.base.place, split.operand.place);
  assert.equal(view.base.tir.node, node.id);
  assert.equal(view.storage, type);
  assert.equal(present.statements.some(row => row.kind === "assign" && row.value.kind === "use"
    && row.value.operand.kind === "place" && row.value.operand.place === view.id), true);
  const usesSignedLiteral = row => {
    if (row.kind !== "assign" || row.value.kind !== "use" || row.value.operand.kind !== "constant") return false;
    const constant = body.mir.constants[row.value.operand.constant].value;
    return constant.kind === "literal" && constant.value.kind === "number" && constant.value.value.numerator === -1n;
  };
  assert.equal(fallback.statements.some(usesSignedLiteral), true);
  assert.equal(present.statements.some(usesSignedLiteral), false);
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

test("coalescing a text singleton tests its native reference, not its asserted payload", async () => {
  const fixture = await loadFrontFixture();
  const input = await inputOf(fixture, 'export function pick(value:"ok", fallback:string):string { return value ?? fallback; }', ["pick"]);
  const output = analyzeHostProgram(input);
  assert.equal(output.kind, "ok", output.diagnostics[0]?.message);
  const body = readyBody(fixture, output.value, input.snapshot.entryPoint, "pick");
  const types = output.value.index.types;
  const singleton = body.mir.locals.find(row => row.role.kind === "parameter" && row.role.index === 0).storage;
  const text = body.mir.result;
  assert.equal(types.terms[singleton].base, text);
  const deps = { types, typeOf: id => types.terms[id], signatureOf: id => types.signatures[id],
    selectedNativeFacts: input.snapshot.nativeFacts, limits: input.limits.evaluation };
  for (const [value, expected] of [[{ kind: "absence", type: singleton }, "fallback"],
    [{ kind: "string", value: "ok", type: singleton }, "ok"]]) {
    const result = evaluate(deps, body.instance, body.mir, [value, { kind: "string", type: text, value: "fallback" }],
      "compile-time", { query: "constValue", key: ["pick"] });
    assert.equal(result.kind, "done");
    assert.deepEqual(result.value.value, { kind: "value", value: { kind: "string", type: text, value: expected } });
  }
});

test("an optional integer destination widens the actual present carrier and preserves absence", async () => {
  const fixture = await loadFrontFixture();
  const input = await nativeIntegerPairInput(fixture, `
    import type { int64 as Wide } from "native-fixture";
    export function widen(value: Native | null): Wide | null { return value; }
    export function inject(value: Native): Wide | null { return value; }
  `, ["widen", "inject"]);
  const output = analyzeHostProgram(input);
  assert.equal(output.kind, "ok", output.diagnostics[0]?.message);
  const { types } = output.value.index;
  const deps = { types, typeOf: id => types.terms[id], signatureOf: id => types.signatures[id],
    selectedNativeFacts: input.snapshot.nativeFacts, limits: input.limits.evaluation };
  for (const name of ["widen", "inject"]) {
    const { instance, mir } = readyBody(fixture, output.value, input.snapshot.entryPoint, name);
    const storage = mir.locals.find(row => row.role.kind === "parameter" && row.role.index === 0).storage;
    const converted = mir.blocks.flatMap(row => row.statements).find(row => row.kind === "assign" && row.value.kind === "convert").value;
    assert.equal(converted.operation.decision.operation.from, storage);
    assert.equal(converted.to, mir.result);
    assert.deepEqual(converted.operation.decision.operation.embedding, { kind: "conversion", conversion: "numeric", check: { kind: "none" } });
    assert.equal(mir.blocks.some(row => row.terminator.kind === "absence-test" || row.terminator.kind === "check"), false);
    const operands = [-2147483648n, 0n].map(numerator => ({ kind: "number", type: storage, value: { numerator, denominator: 1n, negativeZero: false } }));
    if (name === "widen") operands.push({ kind: "absence", type: storage });
    for (const operand of operands) {
      const result = evaluate(deps, instance, mir, [operand], "compile-time", { query: "constValue", key: [name] });
      assert.equal(result.kind, "done");
      assert.equal(result.value.kind, "ok");
      assert.deepEqual(result.value.value, { kind: "value", value: { ...operand, type: mir.result } });
    }
  }
});

test("WT-4 preserves each selected entry and activates only its genuinely omitted defaults", async () => {
  const fixture = await loadFrontFixture();
  const input = await wt4Input(fixture);
  const { result: output, summaries: outputSummaries, inventory: outputInventory } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(output.kind, "ok", output.diagnostics[0]?.message);
  const entry = input.snapshot.entryPoint;
  const body = readyBody(fixture, output.value, entry, "f");
  const calls = readyBody(fixture, output.value, entry, "calls");
  const next = readyBody(fixture, output.value, entry, "next");
  assert.deepEqual(body.mir.entries.map(row => row.provided).sort(), [0, 1, 2]);
  const [first, second] = body.tir.params.map(row => row.tsonic.initializer);
  assert.ok(first && second && first !== second);
  const edges = outputInventory.dependencies;
  const counts = (owner, target, kind) => edges.filter(row => row.dependent.instance.body === owner
    && row.target.kind === "body" && row.target.execution.instance.body === target)
    .map(row => kind === "caller" ? row.dependent.provided : row.target.execution.provided).sort();
  const providedCounts = counts(calls.tir.body, body.tir.body, "callee");
  assert.deepEqual(providedCounts, [0, 1, 1, 1, 2]);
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
  const initialized = outputSummaries.find(row => row.key.kind === "body"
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
    const summary = outputSummaries.find(row => row.key.kind === "body" && row.key.execution.instance.body === owner
      && row.key.execution.provided === provided);
    assert.ok(summary);
    const changed = summary.contentsOnReturn.map(write => summary.arena.cells[write.target].role)
      .filter(role => role.kind === "static").map(role => role.declaration.definition);
    assert.deepEqual(changed, written ? [seed] : []);
    const needed = summary.initialization.points.filter(point => point.kind === "need")
      .map(point => summary.arena.cells[point.cell].role).filter(role => role.kind === "static").map(role => role.declaration.definition);
    assert.deepEqual(needed, written ? [seed] : []);
  }
  const capture = configurationCost(input);
  const suppliedFormalReads = providedCounts.reduce((sum, provided) => sum + provided, 0);
  const work = 37277 + suppliedFormalReads + capture.work;
  const entries = 10219 + capture.entries;
  const limits = { maximumWork: work, maximumResultEntries: entries };
  const run = dataflow => analyzeHostProgram({ ...input, limits: { ...input.limits, dataflow } });
  const exact = run(limits);
  assert.equal(exact.kind, "ok");
  assert.deepEqual(exact, output);
  for (const [field, dimension] of [["maximumWork", "work"], ["maximumResultEntries", "result-entries"]]) {
    const maximum = limits[field] - 1;
    const refused = run({ ...limits, [field]: maximum });
    assert.equal(refused.kind, "refused");
    assert.equal("value" in refused, false);
    assert.deepEqual(refused.diagnostics.map(row => [row.code.rendered, row.arguments]),
      [["TSONIC_COMPILER_RESOURCE_LIMIT", [{ kind: "text", value: dimension }, { kind: "number", value: maximum }]]]);
  }
});


test("MIR coalescing saves its chosen carrier and only computes the fallback on absence", async () => {
  const input = await inputOf(await loadFrontFixture(), `
    export function select(value: Native | null, peer: Native | null, other: Native): Native {
      const absent: boolean = peer === null;
      return value ?? -other;
    }
  `, ["select"]);
  const { mir, body } = sourceMir(input, "select", 3);
  const expression = body.root.statements.nodes.at(-1).expression;
  const split = mir.blocks.find(row => row.terminator.kind === "absence-test" && row.terminator.tir.node === expression.id);
  const retained = split.statements.find(row => row.kind === "assign" && row.place === split.terminator.operand.place);
  assert.equal(retained.value.kind, "use");
  const original = mir.places[retained.value.operand.place];
  assert.deepEqual(mir.locals[original.base.local].role, { kind: "parameter", index: 0 });
  const fallback = mir.blocks[split.terminator.absent];
  const unary = fallback.statements.find(row => row.kind === "assign" && row.value.kind === "unary");
  assert.ok(unary);
  assert.equal(split.statements.some(row => row.kind === "assign" && row.value.kind === "unary"), false);
});

test("a nested effectful fallback requires both actual absence edges", async () => {
  const input = await inputOf(await loadFrontFixture(), `
    let seed: Native = 7;
    function next(): Native { seed = seed + 1; return seed; }
    export function pick(first: Native | null, second: Native | null): Native { return first ?? (second ?? next()); }
  `, ["pick"]);
  const { mir, body } = sourceMir(input, "pick", 2);
  const expression = body.root.statements.nodes[0].expression;
  const outer = mir.blocks.find(row => row.terminator.kind === "absence-test" && row.terminator.tir.node === expression.id);
  const inner = mir.blocks[outer.terminator.absent];
  assert.equal(inner.terminator.kind, "absence-test");
  const effect = mir.blocks[inner.terminator.absent];
  assert.equal(effect.terminator.kind, "call");

});

test("a merged optional is the actual left value of a second coalescence", async () => {
  const input = await inputOf(await loadFrontFixture(), `
    export function pick(first: Native | null, second: Native | null, last: Native): Native { return (first ?? second) ?? last; }
  `, ["pick"]);
  const output = analyzeHostProgram(input);
  assert.equal(output.kind, "ok", output.diagnostics[0]?.message);
  const { mir, body } = sourceMir(input, "pick", 3);
  const outer = body.root.statements.nodes[0].expression;
  const inner = outer.left.expression;
  const blocks = mir.blocks;
  const first = blocks.find(block => block.terminator.tir.node === inner.id && block.terminator.kind === "absence-test");
  const second = blocks.find(block => block.terminator.tir.node === outer.id && block.terminator.kind === "absence-test");
  assert.deepEqual(first.terminator.operand, second.terminator.operand);
  assert.notEqual(first.terminator.absent, first.terminator.present);

});
