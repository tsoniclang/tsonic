import assert from "node:assert/strict";
import test from "node:test";
import { createAccount } from "../../packages/host/dist/dataflow/index.js";
import { classInterfaceOf } from "../../packages/host/dist/decls/index.js";
import { parseMir, printMir, verifyMir } from "../../packages/host/dist/ir-mir/index.js";
import { tirReadyReadAdmission } from "../../packages/host/dist/ir-program/index.js";
import { parseTir, printTir, verifyTir } from "../../packages/host/dist/ir-tir/index.js";
import { createTypePublicationWork, instanceKey, nativeFactsKey, readType, typePublicationRefusalOf, verifyNativeFacts, viewTypes } from "../../packages/host/dist/ir-types/index.js";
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
  return { ...input, snapshot: { ...input.snapshot, nativeFacts: { ...input.snapshot.nativeFacts, interfaceReferenceView: law } } };
}

function accepted(result) {
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  return result.value;
}

function viewStatements(body) {
  return body.blocks.flatMap(block => block.statements.filter(statement => statement.kind === "assign"
    && statement.value.kind === "convert" && statement.value.operation.decision.operation.embedding?.conversion === "interface-view"));
}

function assertDeliveredAllocations(program, module) {
  const chapter = program.modules.find(row => row.module === module);
  const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
  const allocations = caller.mir.blocks.map(row => row.terminator).filter(term => term.kind === "class-allocate");
  const views = viewStatements(caller.mir);
  const [facts] = caller.facts;
  const invocation = facts.origins.invocations.find(row => row.alternatives.some(alternative => alternative.arguments.length === 2));
  const [selected] = invocation.alternatives;
  assert.equal(views.length, 2);
  assert.equal(allocations.length, 2);
  assert.notEqual(allocations[0].tir.node, allocations[1].tir.node);
  for (const [position, argument] of selected.arguments.entries()) {
    assert.equal(argument.kind, "provided");
    assert.equal(argument.authoredIndex, position);
    const origins = facts.arena.origins[argument.actual];
    assert.equal(origins.kind, "complete");
    assert.equal(origins.producers.length, 1);
    assert.equal(origins.includesAbsence, false);
    const bound = facts.arena.boundProducers[origins.producers[0]];
    const producer = facts.arena.producers[bound.producer];
    assert.equal(producer.kind, "allocation");
    assert.deepEqual(producer.at, { kind: "node", node: { kind: "body", value: allocations[position].tir } });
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

test("independent Typed and MIR verification reject a crossed interface declaration or same-carrier argument producer", async () => {
  const input = await inputFor(source.replace("class Square implements Shape {", "class Square implements Shape { other(): boolean { return false; }")
    + "interface Shape { other(): boolean; } export function run(): boolean { return both(new Square(), new Square()); }");
  const checked = accepted(captureSourceBarrier(input));
  const account = createAccount(input.limits.dataflow);
  const typed = accepted(typeSourceBarrier(input, checked, account));
  const body = [...typed.bodies.values()].find(row => row.bindings.kind === "instantiated" && row.owner.endsWith(";run]"));
  const verification = typed.verifierOf(input.snapshot.entryPoint);
  const useTypes = candidate => verifyTir(candidate, tirReadyReadAdmission(createAccount(input.limits.dataflow)))(body);
  const decoded = parseTir(printTir(body));
  assert.equal(decoded.kind, "parsed");
  assert.equal(printTir(decoded.value), printTir(body));
  assert.deepEqual(useTypes(verification).violations, []);
  const chapter = checked.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const named = name => chapter.tree.statements.nodes.find(node => node.kind === "ClassDeclaration" && node.name.text === name);
  const square = named("Square");
  const peer = named("Peer");
  assert.equal(useTypes({ ...verification, nodeOf: at => at.kind === "item" && at.value.owner === square.tsonic.definition
    ? peer : verification.nodeOf(at) }).violations.some(row => row.rule === "conversion-carried"), true);
  const [firstFragment, secondFragment] = chapter.tree.statements.nodes.filter(node => node.kind === "InterfaceDeclaration" && node.name.text === "Shape");
  let rejectedFragmentReads = 0;
  const crossedFragment = useTypes({ ...verification, nodeOf: at => {
    if (at.kind !== "item" || at.value.owner !== secondFragment.tsonic.definition) return verification.nodeOf(at);
    rejectedFragmentReads += 1;
    return firstFragment;
  } });
  assert.equal(rejectedFragmentReads > 0, true);
  assert.equal(crossedFragment.violations.some(row => row.rule === "conversion-carried"), true);

  const analysis = accepted(analyzeTypedSource(input, typed, account));
  const mir = analysis.mir.get(instanceKey(body));
  const mirVerification = {
    source: body, bodyOf: instance => typed.bodies.get(instanceKey(instance)) ?? null,
    bodyOwner: id => checked.checked.bodies.get(id)?.owner ?? null, declarationOf: typed.declarationOf,
    types: viewTypes(checked.types), selectedNativeFacts: input.snapshot.nativeFacts, limits: input.limits.mirVerification, requiredEntries: [0],
  };
  const roundTrip = parseMir(printMir(mir));
  assert.equal(roundTrip.kind, "parsed");
  assert.equal(printMir(roundTrip.value), printMir(mir));
  assert.deepEqual(verifyMir(roundTrip.value, mirVerification).violations, []);
  const crossed = structuredClone(mir);
  const [first, second] = viewStatements(crossed);
  assert.equal(crossed.places[first.value.operand.place].storage, crossed.places[second.value.operand.place].storage);
  second.value.operand = first.value.operand;
  assert.equal(verifyMir(crossed, mirVerification).violations.some(row => row.rule === "operation-selected"), true);
});

test("a nominal interface argument requires the selected law and never uses structural lookalikes", async () => {
  const noLaw = await inputFor(source + "export function run(): boolean { return both(new Square(), new Square()); }", null);
  assert.throws(() => analyzeHostProgram(noLaw), /the actual inferred argument embedding contribution/u);
  const lookalike = await inputFor(source + "export function run(): boolean { return both(new Square(), new Peer()); }");
  assert.throws(() => analyzeHostProgram(lookalike), /the actual selected argument embedding contribution/u);
  const available = nativeFactsFixture({ interfaceReferenceView: "preserve-reference" });
  assert.deepEqual(verifyNativeFacts(available), []);
  assert.notEqual(nativeFactsKey(available), nativeFactsKey(nativeFactsFixture()));
  assert.equal(verifyNativeFacts({ ...available, interfaceReferenceView: "box" })
    .some(row => row.rule === "native-fact-value" && row.site.field === "interfaceReferenceView"), true);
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
