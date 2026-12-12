import assert from "node:assert/strict";
import test from "node:test";
import { createAccount } from "../../packages/host/dist/dataflow/index.js";
import { classInterfaceOf } from "../../packages/host/dist/decls/index.js";
import { createTypePublicationWork, instanceKey, readType, typePublicationRefusalOf, verifyNativeFacts, viewTypes } from "../../packages/host/dist/ir-types/index.js";
import { usedPublicationRecords, usedPublicationWork } from "../../packages/host/dist/ir-types/work.js";
import { analyzeTypedSource } from "../../packages/host/dist/pipeline/analysis-barrier.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { typeSourceBarrier } from "../../packages/host/dist/pipeline/typed-barrier.js";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { nativeFactsFixture } from "./fixtures/native-facts.mjs";

const source = `
  interface Shape { area(): boolean; }
  class Square implements Shape { area(): boolean { return true; } }
  class Derived extends Square {}
  class Peer { area(): boolean { return true; } }
  function both(first: Shape, second: Shape): boolean { return true; }
`;

async function inputFor(text, law = "preserve-reference") {
  const input = analysisInput(await loadFrontFixture(), "sdk-minimal", text, ["run"]);
  return { ...input, snapshot: { ...input.snapshot, nativeFacts: { ...input.snapshot.nativeFacts, nominalReferenceView: law } } };
}

function accepted(result) {
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  return result.value;
}

function refused(input, code) {
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "refused");
  assert.equal(Object.hasOwn(result, "value"), false);
  assert.deepEqual(result.diagnostics.map(row => [row.code.rendered, row.site.kind, row.site.origin?.module]),
    [[code, "source", input.snapshot.entryPoint]]);
  return result.diagnostics[0].site.origin;
}

function viewStatements(body) {
  return body.blocks.flatMap(block => block.statements.filter(statement => statement.kind === "assign"
    && statement.value.kind === "convert" && statement.value.operation.decision.operation.embedding?.conversion === "nominal-reference-view"));
}

function assertDeliveredAllocations(program, module) {
  const chapter = program.modules.find(row => row.module === module);
  const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
  const allocations = caller.mir.blocks.map(row => row.terminator).filter(term => term.kind === "allocate-reference");
  const views = viewStatements(caller.mir);
  const selected = caller.mir.blocks.map(row => row.terminator).find(term => term.kind === "call" && term.arguments.length === 2);
  assert.equal(views.length, 2);
  assert.equal(allocations.length, 2);
  assert.notEqual(allocations[0].tir.node, allocations[1].tir.node);
  const statements = caller.mir.blocks.flatMap(row => row.statements);
  for (const [position, argument] of selected.arguments.entries()) {
    const view = views[position];
    assert.deepEqual(argument, { kind: "value", passing: "by-value", operand: { kind: "place", place: view.place } });
    let source = view.value.operand.place;
    const seen = new Set();
    while (source !== allocations[position].destination) {
      assert.equal(seen.has(source), false, "a saved operand must lead to this argument's allocation");
      seen.add(source);
      const writes = statements.filter(row => row.kind === "assign" && row.place === source);
      assert.equal(writes.length, 1);
      assert.equal(writes[0].value.kind, "use");
      assert.equal(writes[0].value.operand.kind, "place");
      source = writes[0].value.operand.place;
    }
  }
}

test("nominal interface arguments preserve each original allocation through full publication", async () => {
  for (const text of [
    source + "export function run(): boolean { return both(new Square(), new Square()); }",
    source + "export function run(): boolean { return both(new Derived(), new Square()); }",
    source.replace("class Square implements Shape {", "class Square implements Shape { other(): boolean { return false; }")
      + "interface Shape { other(): boolean; } export function run(): boolean { return both(new Square(), new Derived()); }",
  ]) {
    const input = await inputFor(text);
    assertDeliveredAllocations(accepted(analyzeHostProgram(input)), input.snapshot.entryPoint);
  }
});

test("a class view follows the applied extends chain, not an equal-shaped declaration", async () => {
  const definitions = `
    class Root { flag:boolean = true; }
    class Base extends Root {}
    class Derived extends Base {}
    class Peer { flag:boolean = true; }
    function both(first: Root, second: Base): boolean { return true; }
  `;
  const input = await inputFor(definitions + "export function run(): boolean { return both(new Derived(), new Derived()); }");
  assertDeliveredAllocations(accepted(analyzeHostProgram(input)), input.snapshot.entryPoint);
  const call = "both(new Peer(), new Derived())";
  const text = definitions + `export function run(): boolean { return ${call}; }`;
  const site = refused(await inputFor(text), "TSONIC_NO_APPLICABLE_NATIVE_CANDIDATE");
  assert.equal(text.slice(site.start, site.start + site.length), call);
});

test("a nominal return carries its selected reference to the actual result slot", async () => {
  for (const expression of ["new Square()", "new Derived()", "saved"]) {
    const input = await inputFor(source + `export function run(saved:Square):Shape {return ${expression};}`);
    const result = accepted(analyzeHostProgram(input));
    const chapter = result.modules.find(row => row.module === input.snapshot.entryPoint);
    const body = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
    const views = viewStatements(body.mir);
    assert.equal(views.length, 1);
    const operation = views[0].value.operation.decision.operation;
    assert.ok(result.index.types.terms[operation.to].definition.endsWith(";Shape]"));
    assert.equal(operation.embedding.check.kind, "none");
    assert.equal(body.mir.blocks.filter(row => row.terminator.kind === "allocate-reference").length, expression === "saved" ? 0 : 1);
  }
  const peer = await inputFor(source + "export function run():Shape {return new Peer();}");
  refused(peer, "TSONIC_INCOMPATIBLE_NATIVE_FLOW");
  const unselected = await inputFor(source + "export function run():Shape {return new Square();}", null);
  assert.throws(() => analyzeHostProgram(unselected), /embedding of declared into declared \(return\)/u);
});

test("a base argument uses the applied destination, even when its type parameter has no fields", async () => {
  const definitions = `
    class Root<Part> {}
    class Derived<Value> extends Root<Value> {}
    function both(first: Root<boolean>, second: Root<string>): boolean { return true; }
  `;
  const program = suffix => inputFor(definitions + "export function run(): boolean { return both(new Derived<boolean>(), new Derived<" + suffix + ">()); }");
  const matched = await program("string");
  assertDeliveredAllocations(accepted(analyzeHostProgram(matched)), matched.snapshot.entryPoint);
  const crossed = await program("boolean");
  refused(crossed, "TSONIC_NO_APPLICABLE_NATIVE_CANDIDATE");
});

test("distinct actual interface arguments use separate same-carrier operand producers", async () => {
  const input = await inputFor(source.replace("class Square implements Shape {", "class Square implements Shape { other(): boolean { return false; }")
    + "interface Shape { other(): boolean; } export function run(): boolean { return both(new Square(), new Square()); }");
  const checked = accepted(captureSourceBarrier(input));
  const account = createAccount(input.limits.dataflow);
  const typed = accepted(typeSourceBarrier(input, checked, account));
  const body = [...typed.bodies.values()].find(row => row.bindings.kind === "instantiated" && row.owner.endsWith(";run]"));
  const analysis = accepted(analyzeTypedSource(input, typed, account));
  const mir = analysis.mir.get(instanceKey(body));
  const [first, second] = viewStatements(mir);
  assert.equal(mir.places[first.value.operand.place].storage, mir.places[second.value.operand.place].storage);
  assert.notEqual(first.value.operand.place, second.value.operand.place);
});

test("a nominal local initialization and assignment preserve their distinct source operands", async () => {
  const input = await inputFor(source + `export function run(saved:Square):Shape {
    let answer:Shape = new Square();
    answer = saved;
    return answer;
  }`);
  const program = accepted(analyzeHostProgram(input));
  const chapter = program.modules.find(row => row.module === input.snapshot.entryPoint);
  const body = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
  const call = body.mir.blocks[0].terminator;
  assert.equal(call.kind, "call");
  assert.equal(call.callee.kind, "body");
  const initializer = chapter.bodies.find(row => row.kind === "selected" && instanceKey(row.instance) === instanceKey(call.callee.instance));
  assert.notEqual(initializer.instance.body, body.instance.body);
  const initial = viewStatements(initializer.mir);
  const written = viewStatements(body.mir);
  assert.equal(initial.length, 1);
  assert.equal(written.length, 1);
  assert.equal(initial[0].value.to, written[0].value.to);
  assert.equal(body.mir.places[written[0].value.operand.place].base.local, body.mir.locals.find(local => local.role.kind === "parameter").id);
});

test("a nominal interface argument requires the selected law and never uses structural lookalikes", async () => {
  const noLaw = await inputFor(source + "export function run(): boolean { return both(new Square(), new Square()); }", null);
  assert.throws(() => analyzeHostProgram(noLaw), /the actual inferred argument embedding contribution/u);
  const lookalike = await inputFor(source + "export function run(): boolean { return both(new Square(), new Peer()); }");
  refused(lookalike, "TSONIC_NO_APPLICABLE_NATIVE_CANDIDATE");
  const available = nativeFactsFixture({ nominalReferenceView: "preserve-reference" });
  assert.deepEqual(verifyNativeFacts(available), []);
  assert.equal(verifyNativeFacts({ ...available, nominalReferenceView: "box" })
    .some(row => row.rule === "native-fact-value" && row.site.field === "nominalReferenceView"), true);
});

test("the applied interface query reads the exact generic target, retaining the first stop on either account dimension", async () => {
  const input = await inputFor(`
    interface Shape<Part> { readonly value: Part; }
    class Square<Value> implements Shape<Value> { constructor(readonly value: Value) {} }
    export type BoundClass = Square<boolean>;
    export type BoundInterface = Shape<boolean>;
    export type PeerInterface = Shape<string>;
  `);
  const checked = accepted(captureSourceBarrier(input));
  const { checked: views, types } = checked;
  const chapter = checked.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [, declaration, bound, destination, peer] = chapter.tree.statements.nodes;
  const instance = bound.type.tsonic.type.value;
  const application = readType(types, instance);
  const owner = declaration.tsonic.definition;
  const bindings = {
    classBindings: declaration.tsonic.parameters.map((row, index) =>
      ({ kind: "bound", parameter: row.declaration, type: application.arguments[index] })),
    methodBindings: [], capturedBindings: [], selfBindings: [{ kind: "bound", owner, type: instance }],
  };
  const target = destination.type.tsonic.type.value;
  const termCount = viewTypes(types).terms.length;
  const limits = { maximumWork: 10000, maximumCreatedRecords: 10000 };
  function read(ty, budget) {
    const typeWork = createTypePublicationWork(budget);
    const unit = { query: "classInterfaceOf", key: [owner, instance, ty] };
    const deps = { types, typeWork, typeExpansion: input.limits.instantiation.typeExpansion, cuts: views.cuts,
      scopeOf: definition => checked.descriptions.get(definition).generics,
      itemOf: definition => {
        const at = views.declarationSourceOf(definition);
        return at === null ? null : views.nodeOf(at);
      },
    };
    const result = classInterfaceOf(deps, { declaration: owner, instance, bindings, destination: ty }, unit, destination.origin).value;
    assert.equal(viewTypes(types).terms.length, termCount);
    if (result.kind === "refused") {
      assert.equal(result, typePublicationRefusalOf(typeWork));
      const sticky = classInterfaceOf(deps, { get declaration() { assert.fail("a stopped request cannot reopen its declaration"); } },
        unit, destination.origin).value;
      assert.equal(sticky, result);
    }
    return { result, spent: usedPublicationWork(typeWork), records: usedPublicationRecords(typeWork) };
  }
  const truth = read(target, limits);
  const selected = accepted(truth.result);
  const [clause] = declaration.heritageClauses.nodes;
  assert.deepEqual(selected, { kind: "interface", instance, declaration: { owner, node: declaration.id },
    clause: clause.id, operand: clause.types.nodes[0].id, destination: target });
  assert.equal(accepted(read(peer.type.tsonic.type.value, limits).result).kind, "not-declared");
  for (const [meter, price] of [["maximumWork", truth.spent], ["maximumCreatedRecords", truth.records]]) {
    for (let under = 0; under < price; under += 1) assert.equal(read(target, { ...limits, [meter]: under }).result.kind, "refused");
    assert.deepEqual(read(target, { ...limits, [meter]: price }).result, truth.result);
  }
});
