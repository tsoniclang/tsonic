import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeBodyId, decodeDefId, encodeKey } from "../../packages/host/dist/ids/index.js";
import { evaluate, resumeEvaluate } from "../../packages/host/dist/evaluate/index.js";
import { accountFailure, createAccount } from "../../packages/host/dist/dataflow/index.js";
import { InvocationAccount } from "../../packages/host/dist/dataflow/account.js";
import { instanceKey } from "../../packages/host/dist/ir-types/index.js";
import { parseModuleBodies, parseProgramIndex, printModuleBodies, printProgramIndex, tirReadyReadAdmission } from "../../packages/host/dist/ir-program/index.js";
import { parseTir, printTir, verifyTir } from "../../packages/host/dist/ir-tir/index.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { analyzeTypedSource } from "../../packages/host/dist/pipeline/analysis-barrier.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { typeSourceBarrier } from "../../packages/host/dist/pipeline/typed-barrier.js";
import { pipelineWiring } from "../../packages/host/dist/pipeline/wiring.js";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { layoutInput } from "./fixtures/front/layout-input.mjs";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";

const geometryOf = (word, half) => `import { stride } from "native:layout";
interface Header { count: ${word}; tag: ${half} }
const word = make<${word}>({ datalayout: Abi, bytesize: 4, bytealignment: 4, stride: 4, fields: [] });
const half = make<${half}>({ datalayout: Abi, bytesize: 2, bytealignment: 2, stride: 2, fields: [] });
const packedCount = field<Header, ${word}>({ select: (value: Header) => value.count, fieldlayout: word, byteoffset: 0, bytealignment: 2 });
const packedTag = field<Header, ${half}>({ select: (value: Header) => value.tag, fieldlayout: half, byteoffset: 4, bytealignment: 2 });
const paddedCount = field<Header, ${word}>({ select: (value: Header) => value.count, fieldlayout: word, byteoffset: 0, bytealignment: 4 });
const paddedTag = field<Header, ${half}>({ select: (value: Header) => value.tag, fieldlayout: half, byteoffset: 4, bytealignment: 2 });
const packed = make<Header>({ datalayout: Abi, bytesize: 6, bytealignment: 2, stride: 6, fields: [packedCount, packedTag] });
const padded = make<Header>({ datalayout: Abi, bytesize: 8, bytealignment: 4, stride: 8, fields: [paddedCount, paddedTag] });
const alias = padded;`;
const geometry = geometryOf("boolean", "boolean");

test("a target default carries its selected declaration and its own checked type operand, not a peer's equal type", async () => {
  const fixture = await loadFrontFixture();
  const { create } = layoutInput(fixture, { nativeFields: true, nativeDefaults: true });
  const input = create(`import { defaultvalue as targetDefault, type FixedArray, type uint32 } from "native:layout";
    const SIZE = 4;
    declare function defaultvalue<T>(): T;
    export function buffer(): FixedArray<uint32, typeof SIZE> { return targetDefault<FixedArray<uint32, typeof SIZE>>(); }
    export function peer(): FixedArray<uint32, typeof SIZE> { return targetDefault<FixedArray<uint32, typeof SIZE>>(); }
    export function ordinary(): FixedArray<uint32, typeof SIZE> { return defaultvalue<FixedArray<uint32, typeof SIZE>>(); }`);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const module = captured.value.modules.find(entry => entry.module.module === input.snapshot.entryPoint).module;
  const otherModules = captured.value.modules.map(entry => entry.module).filter(other => other !== module);
  const calls = module.tree.statements.nodes.filter(statement => statement.kind === "FunctionDeclaration" && statement.body !== null)
    .map(statement => statement.body.statements.nodes[0].expression);
  assert.equal(calls.length, 3);
  const marker = call => call.tsonic.core.markers.value;
  const [call, peer, ordinary] = calls;
  const first = marker(call);
  const second = marker(peer);
  assert.equal(first.application.kind, "available");
  assert.equal(first.application.value.role, "default-value");
  assert.equal(first.application.value.occurrence.node, call.id);
  assert.deepEqual(call.tsonic.core.provider, { kind: "available", value: first.application.value.declaration });
  assert.deepEqual(call.tsonic.observation, { kind: "available", value: null });
  assert.equal(first.application.value.declaration, fixture.types.readSignature(captured.value.types, call.tsonic.application.value.resolvedSignature.value).declaration);
  assert.equal(first.defaultValue.typeNode.value.node, call.typeArguments.nodes[0].id);
  assert.deepEqual(first.defaultValue.type, { kind: "available", value: call.tsonic.application.value.typeArguments[0] });
  assert.deepEqual(first.defaultValue.type, call.typeArguments.nodes[0].tsonic.type);
  assert.deepEqual(first.defaultValue.type, second.defaultValue.type);
  assert.notDeepEqual(first.defaultValue.typeNode, second.defaultValue.typeNode);
  assert.deepEqual(ordinary.tsonic.application.value.typeArguments, call.tsonic.application.value.typeArguments);
  const ordinarySignature = fixture.types.readSignature(captured.value.types, ordinary.tsonic.application.value.resolvedSignature.value);
  assert.notEqual(ordinarySignature.declaration, first.application.value.declaration);
  const ordinaryMarkers = ordinary.tsonic.core.markers;
  assert.ok(ordinaryMarkers.kind !== "available" || ordinaryMarkers.value.defaultValue === null);
  const verify = () => fixture.verifyChecked(module, captured.value.types, otherModules,
    definition => captured.value.descriptions.get(definition)?.generics ?? null);
  assert.deepEqual(verify(), []);
  assert.equal(fixture.hir.parseHir(fixture.hir.printHir(module)).kind, "parsed");
  const original = first.defaultValue;
  const retainedApplication = call.tsonic.application.value;
  const originalArguments = retainedApplication.typeArguments;
  const reportsOriginalCall = () => verify().some(row => row.rule === "core-capture-reference"
    && row.site.kind === "node" && row.site.node.kind === "body" && row.site.node.value.body === first.application.value.occurrence.body
    && row.site.node.value.node === call.id);
  try {
    first.defaultValue = second.defaultValue;
    assert.ok(reportsOriginalCall());
    const element = call.typeArguments.nodes[0].typeArguments.nodes[0].tsonic.type;
    assert.equal(element.kind, "available");
    assert.notEqual(element.value, original.type.value);
    first.defaultValue = { typeNode: original.typeNode, type: element };
    retainedApplication.typeArguments = [element.value];
    assert.ok(reportsOriginalCall());
  } finally {
    first.defaultValue = original;
    retainedApplication.typeArguments = originalArguments;
  }
});

test("WT-7 default construction returns the requested fixed array, not a different same-extent native carrier", async () => {
  const fixture = await loadFrontFixture();
  const { create } = layoutInput(fixture, { nativeFields: true, nativeDefaults: true });
  const prepared = create(`import { defaultvalue, type FixedArray, type uint32, type uint16 } from "native:layout";
    const SIZE = 4;
    export function buffer(): FixedArray<uint32, typeof SIZE> { return defaultvalue<FixedArray<uint32, typeof SIZE>>(); }
    export function shortBuffer(): FixedArray<uint16, typeof SIZE> { return defaultvalue<FixedArray<uint16, typeof SIZE>>(); }`);
  const module = prepared.snapshot.entryPoint;
  const names = [["buffer", "uint32"], ["shortBuffer", "uint16"]];
  const input = { ...prepared, snapshot: { ...prepared.snapshot, contributions: { ...prepared.snapshot.contributions,
    externalEntries: names.map(([name]) => ({ module, name })) } } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", captured.diagnostics[0]?.message);
  const tree = captured.value.modules.find(row => row.module.module === module).module.tree;
  const answer = analyzeHostProgram(input);
  assert.equal(answer.kind, "ok", answer.diagnostics[0]?.message);
  const chapter = answer.value.modules.find(row => row.module === module);
  const table = answer.value.index.types;
  for (const [name, primitive] of names) {
    const selected = chapter.bodies.filter(row => row.kind === "selected" && nameOf(row.tir.owner) === name);
    assert.equal(selected.length, 1, name);
    const body = selected[0].tir;
    const requested = table.signatures[body.signature].result;
    const carrier = table.terms[requested];
    assert.equal(carrier.kind, "fixed-array");
    assert.deepEqual(carrier.extent, { runtimeBase: "number", length: 4n });
    assert.deepEqual(table.terms[carrier.element], { kind: "primitive", primitive });
    const returned = body.root.statements.nodes[0];
    assert.equal(returned.kind, "ReturnStatement");
    assert.equal(returned.expression.kind, "CallExpression");
    assert.equal(returned.expression.tsonic.convertedType, requested);
    const selectedCall = returned.expression.tsonic.application.decision.callee;
    assert.equal(selectedCall.activation, null);
    assert.equal(selectedCall.decision.result, requested);
    const actualCall = tree.statements.nodes.find(node => node.kind === "FunctionDeclaration" && node.name.text === name).body.statements.nodes[0].expression;
    assert.equal(table.signatures[selectedCall.decision.api.signature].declaration, actualCall.tsonic.core.provider.value);
    assert.equal(selectedCall.decision.bindings.methodBindings[0].type, requested);
    assert.equal(returned.expression.tsonic.operation, null);
  }
  roundTrip(answer.value, module);
});

test("the exact source-package target default publishes without a virtual declaration receipt", async () => {
  const fixture = await loadFrontFixture();
  const source = 'import { defaultvalue as construct, type uint32 } from "native-fixture"; export function value(): uint32 { return construct<uint32>(); } export function forward(): uint32 { return value(); }';
  const base = analysisInput(fixture, "sdk-minimal", source, ["forward"]);
  const root = "/project/node_modules/native-fixture";
  const reference = { package: fixture.packageOf("/semantics"), version: "1", moduleSpecifier: "./plugin.js", exportId: "semantics" };
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source }, libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }],
    externalEntries: base.snapshot.contributions.externalEntries, providerPackages: [{ root: "/semantics", name: "semantics" }],
    otherPackages: [{ root, name: "native-fixture", modules: { "index.d.ts": ["declaration",
      "export type uint32=number; export declare function defaultvalue<T>():T;", true] } }],
    extraFiles: { [root + "/package.json"]: '{"name":"native-fixture","version":"1.0.0","types":"index.d.ts"}' }, semanticModules: [reference] });
  const semantics = { moduleSpecifier: "native-fixture", packageName: "native-fixture", packageVersion: "1.0.0", capabilities: ["primitive", "call-marker"],
    exports: [fixture.sdk.sourcePrimitive("uint32", "uint32", "number", false, 32), { kind: "call-marker", exportName: "defaultvalue", marker: "default-value" }] };
  const input = { ...base, snapshot, extensions: fixture.front.createCheckerExtensions([{ reference, value: { kind: "semantics-module", value: semantics } }]) };
  const capture = captureSourceBarrier(input);
  assert.equal(capture.kind, "ok", capture.diagnostics[0]?.message);
  const tree = capture.value.modules.find(row => row.module.module === snapshot.entryPoint).module.tree;
  const occurrence = tree.statements.nodes[1].body.statements.nodes[0].expression;
  assert.deepEqual(occurrence.tsonic.core.provider, { kind: "available", value: null });
  const marker = occurrence.tsonic.core.markers.value.application.value;
  assert.equal(marker.role, "default-value");
  assert.equal(marker.occurrence.node, occurrence.id);
  const direct = tree.statements.nodes[2].body.statements.nodes[0].expression;
  assert.deepEqual(direct.tsonic.core.provider, { kind: "available", value: null });
  assert.deepEqual(direct.tsonic.observation, { kind: "available", value: null });
  assert.notEqual(fixture.types.readSignature(capture.value.types, direct.tsonic.application.value.resolvedSignature.value).declaration, marker.declaration);
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  const body = result.value.modules.find(row => row.module === snapshot.entryPoint).bodies.find(row => row.kind === "selected" && nameOf(row.tir.owner) === "value");
  const call = body.tir.root.statements.nodes[0].expression.tsonic;
  const decision = call.application.decision.callee.decision;
  assert.equal(result.value.index.types.signatures[decision.api.signature].declaration, marker.declaration);
  assert.equal(result.value.index.types.terms[decision.result].primitive, "uint32");
  assert.equal(call.operation, null);
  roundTrip(result.value, snapshot.entryPoint);
});

function nameOf(definition) {
  const decoded = decodeDefId(definition);
  assert.equal(decoded.kind, "decoded");
  return decoded.value.segments.map(segment => segment.name).join(".");
}

function roundTrip(program, module) {
  const wire = printProgramIndex(program.index);
  const index = parseProgramIndex(wire);
  assert.equal(index.kind, "parsed", JSON.stringify(index.diagnostics));
  assert.equal(printProgramIndex(index.value), wire);
  const chapter = program.modules.find(row => row.module === module);
  assert.ok(chapter);
  const chapterWire = printModuleBodies(program.index, chapter);
  const decoded = parseModuleBodies(index.value, chapterWire);
  assert.equal(decoded.kind, "parsed", JSON.stringify(decoded.diagnostics));
  assert.equal(printModuleBodies(index.value, decoded.value), chapterWire);
}

test("actual native fields and unsigned layout observations evaluate the authored sum", async () => {
  const fixture = await loadFrontFixture();
  const { create } = layoutInput(fixture, { nativeFields: true, nativeDefaults: true });
  const baseline = create(`${geometryOf("uint32", "uint16")}
    import { defaultvalue, type FixedArray, type nativeUint, type uint32, type uint16 } from "native:layout";
    export enum Level { Low = 1, High = Low + 1 }
    const SIZE = 4;
    export const total: nativeUint = measure(packed) + measure(alias) + stride(padded);
    export function buffer(): FixedArray<uint32, typeof SIZE> { return defaultvalue<FixedArray<uint32, typeof SIZE>>(); }`);
  const facts = baseline.snapshot.nativeFacts;
  const nativeFacts = { ...facts, integerOverflow: [...facts.integerOverflow,
    { carrier: "native-uint", operation: "add", result: "native-uint", law: "wrap" }]
    .sort((left, right) => encodeKey([left.carrier, left.operation]) < encodeKey([right.carrier, right.operation]) ? -1 : 1),
    carrierHolding: [...facts.carrierHolding, ...["native-uint", "uint16", "uint32"].map(carrier => ({ carrier, holding: "in-place" }))]
      .sort((left, right) => left.carrier < right.carrier ? -1 : 1) };
  const input = { ...baseline, snapshot: { ...baseline.snapshot, nativeFacts, contributions: { ...baseline.snapshot.contributions,
    externalEntries: [{ module: baseline.snapshot.entryPoint, name: "buffer" }] } } };
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const { index, modules } = result.value;
  const chapter = modules.find(row => row.module === input.snapshot.entryPoint);
  const constants = index.constants.filter(row => row.reference.context === "enum-member");
  assert.deepEqual(constants.map(({ reference, value }) => [nameOf(reference.member), index.types.terms[value.type].primitive, value.value.numerator])
    .sort(([first], [second]) => first.localeCompare(second)), [["Level.High", "int64", 2n], ["Level.Low", "int64", 1n]]);
  const buffer = chapter.bodies.find(row => row.kind === "selected" && nameOf(row.tir.owner) === "buffer");
  const requested = buffer.tir.root.statements.nodes[0].expression.tsonic.application.decision.callee.decision.result;
  assert.equal(index.types.signatures[buffer.tir.signature].result, requested);
  assert.deepEqual(index.types.terms[requested].extent, { runtimeBase: "number", length: 4n });
  assert.equal(index.types.terms[index.types.terms[requested].element].primitive, "uint32");
  const total = chapter.bodies.find(row => row.kind === "selected" && row.observations.rows.length === 3);
  assert.ok(total);
  const { instance, mir } = total;
  const type = total.tir.completion;
  assert.deepEqual(index.types.terms[type], { kind: "primitive", primitive: "native-uint" });
  assert.deepEqual(total.observations.rows.map(row => [row.operation, row.result, row.value]), [
    ["size", type, 6n], ["size", type, 8n], ["stride", type, 8n],
  ]);
  assert.deepEqual(total.observations.rows[1].layout.metadata, total.observations.rows[2].layout.metadata);
  for (const [ordinal, alignment] of [2n, 4n].entries()) {
    const key = total.observations.rows[ordinal].layout.metadata;
    const value = index.metadata.find(row => row.kind === "memory-layout" && row.key.definition === key.definition);
    assert.deepEqual(value.key, key);
    const root = value.layouts[value.root];
    assert.equal(root.kind, "value");
    assert.deepEqual(root.fields.map(id => {
      const field = value.fields[id];
      return [index.types.terms[field.value].primitive, field.byteOffset, field.byteAlignment];
    }), [["uint32", 0n, alignment], ["uint16", 4n, 2n]]);
  }
  const { types } = index;
  const deps = { types, typeOf: type => types.terms[type], signatureOf: signature => types.signatures[signature],
    selectedNativeFacts: nativeFacts, limits: input.limits.evaluation };
  let step = evaluate(deps, instance, mir, [], "compile-time", { query: "constValue", key: [instanceKey(instance)] });
  const evaluated = [];
  while (step.kind === "paused") {
    const answers = step.requests.map(request => {
      assert.equal(request.kind, "observation-value");
      assert.deepEqual(request.instance, instance);
      const row = total.observations.rows.find(candidate => candidate.node === request.at.node);
      assert.ok(row);
      evaluated.push(row.node);
      const position = { kind: "result" };
      const unit = { request: { query: "observationOf", key: [instanceKey(request.instance), request.at.node] }, position };
      return { kind: "observation-value", unit, value: { value: { kind: "value", value: row.value }, positions: [{ position, error: null }] } };
    });
    step = resumeEvaluate(deps, step.paused, answers);
  }
  assert.deepEqual(evaluated, total.observations.rows.map(row => row.node));
  assert.equal(step.value.kind, "ok");
  assert.deepEqual(step.value.value, { kind: "value", value: { kind: "number", type,
    value: { numerator: 22n, denominator: 1n, negativeZero: false } } });
  roundTrip(result.value, input.snapshot.entryPoint);
});

test("the early enum producer observes the two actual layout descriptors, including immutable alias and stride", async () => {
  const { create } = layoutInput(await loadFrontFixture());
  const input = create(`${geometry}
    export enum Level { Low = 1, High = Low + 1, Next }
    export enum Bytes { Packed = measure(packed), Padded = measure(alias), Stride = stride(padded) }`);
  const observe = pipelineWiring.metadata.observeLayout;
  const liveness = pipelineWiring.liveness.analyzeStorageUse;
  const converge = pipelineWiring.summaries.convergeComponent;
  const events = [];
  pipelineWiring.metadata.observeLayout = (...args) => {
    const result = observe(...args);
    if (result.kind === "complete") events.push({ kind: "observed", operation: args[2].kind, value: result.value });
    return result;
  };
  pipelineWiring.liveness.analyzeStorageUse = (...args) => {
    events.push({ kind: "liveness" });
    return liveness(...args);
  };
  pipelineWiring.summaries.convergeComponent = (...args) => {
    events.push({ kind: "flow" });
    return converge(...args);
  };
  let result;
  try {
    result = analyzeHostProgram(input);
  } finally {
    pipelineWiring.metadata.observeLayout = observe;
    pipelineWiring.liveness.analyzeStorageUse = liveness;
    pipelineWiring.summaries.convergeComponent = converge;
  }
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  assert.equal(events.some(event => event.kind === "flow"), true);
  assert.equal(events.some(event => event.kind === "liveness"), true);
  const observations = events.slice(0, events.findIndex(event => event.kind !== "observed"));
  assert.deepEqual(observations.map(row => [row.kind, row.operation, row.value.value]), [
    ["observed", "size", 6n], ["observed", "size", 8n], ["observed", "stride", 8n],
  ]);
  assert.equal(events.filter(event => event.kind === "observed").length, observations.length);
  const [first, second, third] = observations.map(row => row.value.layout);
  assert.equal(first.source, second.source);
  assert.equal(first.abi === second.abi, true);
  assert.notEqual(first.key.definition, second.key.definition);
  assert.equal(second === third, true);
  assert.notEqual(first.fields[0].key.definition, second.fields[0].key.definition);
  assert.notEqual(first.fields[1].key.definition, second.fields[1].key.definition);
  assert.deepEqual([first, second].map(row => [row.byteSize, row.byteAlignment, row.stride,
    row.fields.map(field => [field.byteOffset, field.byteAlignment])]), [
    [6n, 2n, 6n, [[0n, 2n], [4n, 2n]]], [8n, 4n, 8n, [[0n, 4n], [4n, 2n]]],
  ]);
  const { index } = result.value;
  const constants = index.constants.filter(row => row.reference.context === "enum-member");
  const actual = new Map(constants.map(({ reference, value }) => [nameOf(reference.member), [value.kind,
    index.types.terms[value.type].primitive, value.kind === "floating" ? value.bits : value.value]]));
  assert.equal(constants.length, 6);
  assert.deepEqual(actual, new Map([
    ...["Level.Low", "Level.High", "Level.Next"].map((name, ordinal) => [name, ["number", "int64",
      { numerator: BigInt(ordinal + 1), denominator: 1n, negativeZero: false }]]),
    ["Bytes.Packed", ["floating", "float64", 0x4018000000000000n]],
    ["Bytes.Padded", ["floating", "float64", 0x4020000000000000n]],
    ["Bytes.Stride", ["floating", "float64", 0x4020000000000000n]],
  ]));
  assert.equal(index.dependencyInventory.operations.some(operation => operation.kind === "body" &&
    decodeBodyId(operation.execution.instance.body).value.role === "enum-member-initializer"), false);
  roundTrip(result.value, input.snapshot.entryPoint);
});

test("the selected layout constructor consumes the checked typeof extent and independently evaluated length", async () => {
  const { create } = layoutInput(await loadFrontFixture());
  const input = bytes => create(`const SIZE = 4;
    const word = make<boolean>({ datalayout: Abi, bytesize: 4, bytealignment: 4, stride: 4, fields: [] });
    export const measured = measure(makeArray<boolean, typeof SIZE>({ datalayout: Abi,
      elementlayout: word, length: 4, bytesize: ${bytes}, bytealignment: 4, stride: 16 }));`);
  const selected = input("16");
  const result = analyzeHostProgram(selected);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const { index } = result.value;
  const layout = index.metadata.find(record => record.kind === "memory-layout" && record.layouts[record.root].kind === "array");
  assert.ok(layout);
  const array = layout.layouts[layout.root];
  const child = layout.layouts[array.element];
  assert.deepEqual(index.types.terms[array.source], { kind: "fixed-array", element: child.source,
    extent: { length: 4n, runtimeBase: "number" } });
  assert.deepEqual([array.byteSize, array.byteAlignment, array.stride], [16n, 4n, 16n]);
  const extent = index.constants.find(row => row.reference.context === "fixed-array-extent");
  assert.ok(extent);
  assert.equal(decodeBodyId(extent.reference.initializer.body).value.role, "layout-operand");
  assert.deepEqual(extent.value, { kind: "floating", type: extent.value.type, bits: 0x4010000000000000n });
  roundTrip(result.value, selected.snapshot.entryPoint);
  const crossed = analyzeHostProgram(input("12"));
  assert.equal(crossed.kind, "refused");
  assert.equal("value" in crossed, false);
  assert.deepEqual(crossed.diagnostics.map(row => [row.source, row.message]),
    [["metadata", "An array must contain its actual element layout in the same selected platform descriptor."]]);
});

test("a selected named extent evaluates the actual immutable initializer through its private Query dependency", async () => {
  const { create } = layoutInput(await loadFrontFixture());
  const inputOf = (binding, operand, observed = true, alignment = "4") => create(`${binding}
    const word = make<boolean>({ datalayout: Abi, bytesize: 4, bytealignment: 4, stride: 4, fields: [] });
    ${observed ? "export const measured = measure(" : "const dormant = "}makeArray<boolean, typeof SIZE>({
      datalayout: Abi, elementlayout: word, length: ${operand}, bytesize: 16, bytealignment: ${alignment}, stride: 16
    })${observed ? ");" : "; export const control = true;"}`);
  const evaluate = pipelineWiring.evaluate.evaluate;
  const resume = pipelineWiring.evaluate.resumeEvaluate;
  const elaborate = pipelineWiring.elaborate.elaborate;
  const lower = pipelineWiring.lowerMir.lowerToMir;
  const dependenciesOf = pipelineWiring.summaries.dependenciesOf;
  const entered = [];
  const resumed = [];
  const prepared = [];
  const runtimeBodies = [];
  const lowered = [];
  try {
    pipelineWiring.elaborate.elaborate = (deps, input) => {
      const result = elaborate(deps, input);
      if (input.constantExecution?.kind === "initializer") prepared.push({ input, result });
      return result;
    };
    pipelineWiring.evaluate.evaluate = (...args) => {
      const step = evaluate(...args);
      const [, instance, body, , context, unit] = args;
      entered.push({ instance, body, context, unit, step });
      return step;
    };
    pipelineWiring.evaluate.resumeEvaluate = (...args) => {
      resumed.push(args.slice(1));
      return resume(...args);
    };
    pipelineWiring.lowerMir.lowerToMir = (...args) => {
      const result = lower(...args);
      if (result.kind === "ok") lowered.push({ typed: args[1], mir: result.value });
      return result;
    };
    pipelineWiring.summaries.dependenciesOf = (...args) => {
      runtimeBodies.push(args[1].tir);
      return dependenciesOf(...args);
    };
    const input = inputOf("const SIZE = 4; export const runtime = SIZE;", "SIZE");
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const extent = entered.find(row => row.context === "fixed-array-extent");
    assert.equal(extent.step.kind, "paused");
    const [request] = extent.step.requests;
    assert.equal(request.kind, "const-value");
    assert.ok(extent.step.paused.witness.request === request);
    assert.equal(request.reference.context, "compile-time");
    const target = entered.find(row => row.instance.body === request.reference.initializer.body);
    assert.equal(decodeBodyId(target.instance.body).value.role, "initializer");
    assert.equal(target.context, request.reference.context);
    assert.equal(instanceKey(target.instance), instanceKey(request.reference.initializer));
    assert.equal(prepared.length, 1);
    assert.equal(prepared[0].result.kind, "ok");
    assert.ok(prepared[0].input.instance === request.reference.initializer);
    assert.equal(prepared[0].input.body.root.kind, "NumericLiteral");
    assert.deepEqual(prepared[0].input.typing.template, null);
    const continuation = resumed.find(([paused]) => paused === extent.step.paused);
    assert.deepEqual(continuation[1].map(answer => answer.unit.request), [target.unit]);
    assert.ok(extent.body.constants.some(row => row.value.kind === "constant" && row.value.reference === request.reference));
    const array = result.value.index.metadata.find(record => record.kind === "memory-layout" && record.layouts[record.root].kind === "array");
    assert.ok(array);
    assert.deepEqual(result.value.index.types.terms[array.layouts[array.root].source].extent,
      { length: 4n, runtimeBase: "number" });
    assert.equal(result.value.index.constants.filter(row => row.reference.context === "fixed-array-extent").length, 1);
    assert.equal(result.value.index.constants.some(row => row.reference.context === "compile-time" &&
      row.reference.initializer.body === target.instance.body), false);
    assert.ok(lowered.some(row => row.typed === prepared[0].result.value && row.mir === target.body));
    assert.equal(runtimeBodies.includes(prepared[0].result.value), false);
    const runtimeRead = runtimeBodies.find(row => row.root.kind === "Identifier" && row.root.text === "SIZE");
    assert.equal(runtimeRead.root.tsonic.resolution.kind, "static");
    const extentBody = lowered.find(row => row.mir === extent.body).typed;
    const text = printTir(extentBody);
    const decoded = parseTir(text);
    assert.equal(decoded.kind, "parsed", JSON.stringify(decoded.diagnostics));
    assert.equal(printTir(decoded.value), text);
    roundTrip(result.value, input.snapshot.entryPoint);

    entered.length = 0;
    prepared.length = 0;
    const chained = analyzeHostProgram(inputOf("const BASE = 4; const SIZE = BASE;", "SIZE", true, "SIZE"));
    assert.equal(chained.kind, "ok", JSON.stringify(chained.diagnostics));
    assert.deepEqual(prepared.map(row => row.input.body.root.kind), ["Identifier", "NumericLiteral"]);
    const chainedTargets = entered.filter(row => decodeBodyId(row.instance.body).value.role === "initializer");
    assert.equal(chainedTargets.length, 2, "the same named value is evaluated once across alignment and extent demands");
    assert.ok(chainedTargets.every(target => target.context === "compile-time"));
    assert.equal(chained.value.index.constants.filter(row => row.reference.context === "fixed-array-extent").length, 1);

    entered.length = 0;
    prepared.length = 0;
    const mutable = analyzeHostProgram(inputOf("let SIZE: 4 = 4;", "SIZE"));
    assert.equal(mutable.kind, "refused");
    assert.deepEqual(mutable.diagnostics.map(row => row.code.rendered), ["TSONIC_CONSTANT_EVALUATION_FAILED"]);
    assert.equal(prepared.length, 0);
    assert.ok(entered.every(row => row.step.kind !== "paused" || row.step.requests.every(request => request.kind !== "const-value")));

    entered.length = 0;
    const unopened = analyzeHostProgram(inputOf("const SIZE = 4;", "SIZE", false));
    assert.equal(unopened.kind, "ok", JSON.stringify(unopened.diagnostics));
    assert.equal(prepared.length, 0);
    assert.equal(entered.length, 0);
  } finally {
    pipelineWiring.evaluate.evaluate = evaluate;
    pipelineWiring.evaluate.resumeEvaluate = resume;
    pipelineWiring.elaborate.elaborate = elaborate;
    pipelineWiring.lowerMir.lowerToMir = lower;
    pipelineWiring.summaries.dependenciesOf = dependenciesOf;
  }
});

test("private Typed geometry verifies the actual named extent before chapter assembly", async () => {
  const { create } = layoutInput(await loadFrontFixture());
  const inputs = create(`const SIZE = 4;
    const word = make<boolean>({ datalayout: Abi, bytesize: 4, bytealignment: 4, stride: 4, fields: [] });
    export const measured = measure(makeArray<boolean, typeof SIZE>({ datalayout: Abi,
      elementlayout: word, length: SIZE, bytesize: 16, bytealignment: 4, stride: 16 }));`);
  const captured = captureSourceBarrier(inputs);
  assert.equal(captured.kind, "ok");
  const account = createAccount(inputs.limits.dataflow);
  const typed = typeSourceBarrier(inputs, captured.value, account);
  assert.equal(typed.kind, "ok");
  const original = captured.value.modules.find(row => row.module.module === inputs.snapshot.entryPoint);
  const checked = original.module.bodies.find(body => captured.value.layoutOperands.has(body.body) && body.root.kind === "Identifier");
  assert.equal(checked.root.text, "SIZE");
  const property = captured.value.checked.parentOf(checked.root);
  const descriptor = captured.value.checked.parentOf(property);
  const ready = typed.value.verifierOf(original.module.module);
  const body = [...typed.value.bodies.values()].find(body => body.body === checked.body && body.bindings.kind === "instantiated");
  const instance = { body: checked.body, bindings: body.bindings };
  const placed = typed.value.placedSignatureOf(instance);
  assert.equal(placed.request, null);
  assert.equal(ready.module.bodies.includes(body), false);
  assert.equal(typed.value.required.entriesByInstance.has(instanceKey(instance)), false);
  const { module, source, bindingScopesOf, ...semantic } = ready;
  const reads = [];
  const privateInput = {
    ...semantic, execution: { body, instance, checked, placed },
    selection: { kind: "geometry", call: descriptor.tsonic.call, property: property.id, descriptor: descriptor.id },
    source: {
      module: source.module,
      nodeAt: node => { reads.push("module node"); return original.nodes[node]; },
      bodyOf: body => { reads.push("checked body"); return captured.value.checked.bodies.get(body); },
    },
    bodyOf: instance => { reads.push("ready body"); return semantic.bodyOf(instance); },
    nodeOf: reference => { reads.push("qualified node"); return semantic.nodeOf(reference); },
    immutableInitializerOf: (declaration, admit) => semantic.immutableInitializerOf(declaration, (work, records) => {
      const stopped = admit(work, records);
      if (stopped === null) reads.push("initializer admission");
      return stopped;
    }),
    staticStorageOf: reference => { reads.push("completed declaration type"); return semantic.staticStorageOf(reference); },
    bindingScopesOf: (target, subject, visit) => {
      reads.push("owned binding scopes");
      return bindingScopesOf({ kind: "body", instance: target }, subject, visit);
    },
  };
  const verify = (limits, input = privateInput, subject = body) => {
    const meter = createAccount(limits);
    reads.length = 0;
    const check = verifyTir(input, tirReadyReadAdmission(meter));
    const value = check(subject);
    const prefix = [...reads];
    if (value.kind === "resource-stop") {
      assert.ok(value.stop === accountFailure(meter));
      assert.ok(check(subject).stop === value.stop);
      assert.deepEqual(reads, prefix);
    }
    return { value, prefix, spending: InvocationAccount.stateOf(meter) };
  };
  const complete = verify(inputs.limits.dataflow);
  assert.deepEqual(complete.value, { kind: "complete", violations: [] });
  assert.ok(complete.prefix.includes("initializer admission"));
  assert.ok(complete.prefix.indexOf("initializer admission") < complete.prefix.indexOf("completed declaration type"));
  const maxima = { maximumWork: complete.spending.work, maximumResultEntries: complete.spending.entries };
  assert.deepEqual(verify(maxima).value, complete.value);
  for (const dimension of ["maximumWork", "maximumResultEntries"]) {
    for (let maximum = 0; maximum < maxima[dimension]; maximum += 1) {
      const stopped = verify({ ...maxima, [dimension]: maximum });
      assert.equal(stopped.value.kind, "resource-stop");
      assert.deepEqual(stopped.prefix, complete.prefix.slice(0, stopped.prefix.length));
    }
  }
  assert.equal(verify(maxima, privateInput, { ...body, get root() { assert.fail("crossed subject root was read"); } })
    .value.violations[0].rule, "body-owner");
  const copied = { ...body, get root() { assert.fail("a replacement producer opened its root"); } };
  const replacement = verify(maxima, { ...privateInput, execution: { ...privateInput.execution, body: copied } }, copied);
  assert.equal(replacement.value.violations[0].rule, "body-owner");
  assert.deepEqual(replacement.prefix, ["ready body"]);
  const sibling = [...typed.value.bodies.values()].find(row => row.body !== body.body && row.bindings.kind === "instantiated"
    && captured.value.layoutOperands.has(row.body));
  const otherPlacement = typed.value.placedSignatureOf({ body: sibling.body, bindings: sibling.bindings });
  assert.equal(verify(maxima, { ...privateInput, execution: { ...privateInput.execution, placed: otherPlacement } })
    .value.violations[0].rule, "completion-endpoint");
  assert.equal(verify(maxima, { ...privateInput, selection: { ...privateInput.selection,
    property: captured.value.checked.parentOf(captured.value.checked.bodies.get(sibling.body).root).id } })
    .value.violations[0].rule, "body-owner");
  const independent = captureSourceBarrier(inputs);
  assert.equal(independent.kind, "ok");
  const crossedInitializer = verify(maxima, { ...privateInput, immutableInitializerOf: (item, admit) => {
    const qualified = privateInput.immutableInitializerOf(item, admit);
    if (qualified.kind === "resource-stop" || qualified.value === null) return qualified;
    const crossedRoot = independent.value.checked.bodies.get(qualified.value.body).root;
    assert.equal(crossedRoot.id, qualified.value.root.id);
    assert.ok(crossedRoot !== qualified.value.root);
    return { kind: "complete", value: { ...qualified.value, root: crossedRoot } };
  } });
  assert.equal(crossedInitializer.value.violations[0].rule, "initializer-reference-exact");
  const noAuthority = verify(maxima, { ...privateInput,
    immutableInitializerOf: () => ({ kind: "complete", value: null }),
    staticStorageOf: () => assert.fail("the declaration type cannot authorize a missing initializer"),
  });
  assert.equal(noAuthority.value.violations[0].rule, "initializer-reference-exact");

  const elaborate = pipelineWiring.elaborate.elaborate;
  let corrupted = 0;
  try {
    pipelineWiring.elaborate.elaborate = (...args) => {
      const result = elaborate(...args);
      if (result.kind === "no-result" || args[1].instance.bindings.kind !== "instantiated"
        || args[1].body.body !== checked.body) return result;
      const root = result.value.root;
      corrupted += 1;
      return { ...result, value: { ...result.value, root: { ...root, origin: { ...root.origin, length: root.origin.length + 1 } } } };
    };
    const fresh = captureSourceBarrier(inputs);
    assert.equal(fresh.kind, "ok");
    assert.throws(() => typeSourceBarrier(inputs, fresh.value, createAccount(inputs.limits.dataflow)),
      { message: "The actual private geometry body violates origin-range." });
    assert.equal(corrupted, 1);
  } finally {
    pipelineWiring.elaborate.elaborate = elaborate;
  }
});

test("the original shared work stop at a named constant request leaves its initializer and later geometry unopened", async () => {
  const { create } = layoutInput(await loadFrontFixture());
  const inputs = create(`const SIZE = 4;
    const word = make<boolean>({ datalayout: Abi, bytesize: 4, bytealignment: 4, stride: 4, fields: [] });
    export const measured = measure(makeArray<boolean, typeof SIZE>({ datalayout: Abi,
      elementlayout: word, length: SIZE, bytesize: 16, bytealignment: 4, stride: 16 }));`);
  const elaborate = pipelineWiring.elaborate.elaborate;
  const prepared = [];
  const analyze = maximumWork => {
    const captured = captureSourceBarrier(inputs);
    assert.equal(captured.kind, "ok");
    const account = createAccount({ ...inputs.limits.dataflow, maximumWork });
    const typed = typeSourceBarrier(inputs, captured.value, account);
    assert.equal(typed.kind, "ok");
    const requests = [];
    const result = analyzeTypedSource(inputs, { ...typed.value, namedInitializerOf: instance => {
      const before = InvocationAccount.stateOf(account).work;
      const read = typed.value.namedInitializerOf(instance);
      requests.push({ instance, before, read, stop: accountFailure(account) });
      return read;
    } }, account);
    return { result, account, requests };
  };
  try {
    pipelineWiring.elaborate.elaborate = (deps, input) => {
      if (input.constantExecution?.kind === "initializer") prepared.push(input.instance);
      return elaborate(deps, input);
    };
    const complete = analyze(inputs.limits.dataflow.maximumWork);
    assert.equal(complete.result.kind, "ok");
    assert.equal(complete.requests.length, 1);
    assert.equal(prepared.length, 1);
    assert.ok(prepared[0] === complete.requests[0].instance);

    prepared.length = 0;
    const cut = analyze(complete.requests[0].before);
    assert.equal(cut.result.kind, "refused");
    assert.equal("value" in cut.result, false);
    assert.equal(cut.requests.length, 1);
    assert.equal(prepared.length, 0);
    const first = cut.requests[0];
    assert.equal(first.read.kind, "refused");
    assert.equal(instanceKey(first.instance), instanceKey(complete.requests[0].instance));
    assert.ok(first.stop !== null && accountFailure(cut.account) === first.stop);
    assert.deepEqual(cut.result.diagnostics.map(row => row.arguments), [[
      { kind: "text", value: "work" }, { kind: "number", value: first.before },
    ]]);
    assert.ok(cut.result.diagnostics[0] === first.read.diagnostics[0]);
  } finally {
    pipelineWiring.elaborate.elaborate = elaborate;
  }
});

test("a layout value demand on two immutable int32 initializers reports their one original constant cycle", async () => {
  const { create } = layoutInput(await loadFrontFixture(), { additionalPrimitives: [
    { exportName: "int32", primitive: "int32", width: 32, signed: true },
  ] });
  const inputOf = declarations => {
    const input = create(`import type { int32 } from "native:layout";
      ${declarations}
      const deck = make<boolean>({ datalayout: Abi, bytesize: loopA, bytealignment: 4, stride: 4, fields: [] });
      export const measured = measure(deck);`);
    const facts = input.snapshot.nativeFacts;
    return { ...input, snapshot: { ...input.snapshot, nativeFacts: { ...facts,
      integerOverflow: [{ carrier: "int32", operation: "add", result: "int32", law: "wrap" }, ...facts.integerOverflow],
      carrierHolding: [...facts.carrierHolding, { carrier: "int32", holding: "in-place" }]
        .sort((first, second) => first.carrier < second.carrier ? -1 : first.carrier > second.carrier ? 1 : 0),
    } } };
  };
  const first = "const loopA: int32 = loopB + 1;";
  const second = "const loopB: int32 = loopA + 1;";
  const repaired = analyzeHostProgram(inputOf(`const loopB: int32 = 3; ${first}`));
  assert.equal(repaired.kind, "ok", repaired.diagnostics[0]?.message);
  assert.ok(repaired.value.index.metadata.some(row => row.kind === "memory-layout" && row.layouts[row.root].byteSize === 4n));

  const classify = pipelineWiring.decls.classifyCycle;
  const converge = pipelineWiring.summaries.convergeComponent;
  const evaluate = pipelineWiring.evaluate.evaluate;
  for (const declarations of [[first, second], [second, first]]) {
    let original;
    let members;
    const initializers = [];
    pipelineWiring.evaluate.evaluate = (...args) => {
      const [, instance, , , context, unit] = args;
      const body = decodeBodyId(instance.body);
      if (context === "compile-time" && body.kind === "decoded" && body.value.role === "initializer")
        initializers.push({ owner: nameOf(body.value.owner), unit });
      return evaluate(...args);
    };
    pipelineWiring.decls.classifyCycle = (deps, cycle) => {
      const result = classify(deps, cycle);
      assert.equal(original, undefined);
      original = result[0].diagnostic;
      members = cycle.map(row => row.unit);
      assert.ok(result.every(row => row.kind === "refused" && row.diagnostic === original));
      return result;
    };
    pipelineWiring.summaries.convergeComponent = () => assert.fail("a demanded constant cycle cannot need execution summaries");
    try {
      const result = analyzeHostProgram(inputOf(declarations.join("\n")));
      assert.equal(result.kind, "refused");
      assert.equal("value" in result, false);
      assert.equal(result.diagnostics.length, 1);
      assert.equal(result.diagnostics[0] === original, true);
      assert.equal(original.code.rendered, "TSONIC_CONSTANT_EVALUATION_FAILED");
      assert.equal(original.message, "The constant value depends on its own completion.");
      assert.equal(members.length, 2);
      assert.deepEqual(initializers.map(row => row.owner.split(".").at(-1)).sort(), ["loopA", "loopB"]);
      for (const { unit } of initializers) assert.ok(members.some(member =>
        member.query === unit.query && encodeKey(member.key) === encodeKey(unit.key)));
    } finally {
      pipelineWiring.decls.classifyCycle = classify;
      pipelineWiring.summaries.convergeComponent = converge;
      pipelineWiring.evaluate.evaluate = evaluate;
    }
  }
});

test("a real enum/layout cycle returns the first owner's refusal before convergence", async () => {
  const { create } = layoutInput(await loadFrontFixture());
  const classify = pipelineWiring.decls.classifyCycle;
  const converge = pipelineWiring.summaries.convergeComponent;
  const enumeration = "export enum Width { Measured = measure(deck) }";
  const layout = `const deck: boolean = make<boolean>({ datalayout: Abi,
    bytesize: Width.Measured, bytealignment: 8, stride: 8, fields: [] });`;
  const named = "const width: number = Width.Measured;";
  const namedLayout = `const deck: boolean = make<boolean>({ datalayout: Abi,
    bytesize: width, bytealignment: 8, stride: 8, fields: [] });`;
  for (const declarations of [[enumeration, layout], [layout, enumeration],
    [enumeration, named, namedLayout], [namedLayout, named, enumeration]]) {
    let diagnostic;
    pipelineWiring.decls.classifyCycle = (...args) => {
      const outcomes = classify(...args);
      assert.equal(diagnostic, undefined);
      assert.equal(args[1][0].unit.query, "enumOf");
      assert.ok(outcomes.length > 1);
      diagnostic = outcomes[0].diagnostic;
      assert.ok(outcomes.every(row => row.kind === "refused" && row.diagnostic === diagnostic));
      return outcomes;
    };
    pipelineWiring.summaries.convergeComponent = () => assert.fail("a constant cycle cannot request converged flow");
    let result;
    try {
      result = analyzeHostProgram(create([...declarations, "export const size = measure(deck);"].join("\n")));
    } finally {
      pipelineWiring.decls.classifyCycle = classify;
      pipelineWiring.summaries.convergeComponent = converge;
    }
    assert.equal(result.kind, "refused");
    assert.equal("value" in result, false);
    assert.equal(result.diagnostics.length, 1);
    assert.equal(result.diagnostics[0] === diagnostic, true);
    assert.equal(diagnostic.code.rendered, "TSONIC_CONSTANT_EVALUATION_FAILED");
    assert.equal(diagnostic.message, "The constant value depends on its own completion.");
  }
});

test("the first static value demand lowers only its verified initializer", async () => {
  const { create, baseline } = layoutInput(await loadFrontFixture());
  const source = `export const unrelated: boolean = true;
    export enum First { Item = 2 }
    export enum Later { Item = 3 }`;
  const originalSafety = pipelineWiring.validate.safetyDiagnostics;
  const originalLower = pipelineWiring.lowerMir.lowerToMir;
  const originalEvaluate = pipelineWiring.evaluate.evaluate;
  const events = [];
  const graphs = new Map();
  const safeBodies = new Set();
  const run = (maximumSteps, mirVerification = baseline.limits.mirVerification) => {
    const input = create(source, { ...baseline, limits: { ...baseline.limits,
      evaluation: { ...baseline.limits.evaluation, maximumSteps }, mirVerification } });
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const account = createAccount(input.limits.dataflow);
    const typed = typeSourceBarrier(input, captured.value, account);
    assert.equal(typed.kind, "ok");
    const result = analyzeTypedSource(input, typed.value, account);
    return { result, database: typed.value.database };
  };
  let stop;
  pipelineWiring.validate.safetyDiagnostics = (...args) => {
    const result = originalSafety(...args);
    if (result.kind === "ok" && result.value === null) safeBodies.add(args[1]);
    return result;
  };
  pipelineWiring.lowerMir.lowerToMir = (deps, body, children, entries) => {
    const owner = nameOf(body.owner);
    assert.equal(safeBodies.has(body), true, owner);
    events.push(["lower", owner]);
    const lowered = originalLower(deps, body, children, entries);
    if (lowered.kind === "ok") {
      assert.equal(graphs.has(body.body), false, owner);
      graphs.set(body.body, lowered.value);
    }
    return lowered;
  };
  pipelineWiring.evaluate.evaluate = (...args) => {
    assert.equal(graphs.get(args[2].body) === args[2], true);
    const result = originalEvaluate(...args);
    events.push(["evaluate", nameOf(decodeBodyId(args[2].body).value.owner)]);
    if (result.kind === "done" && result.value.kind === "refused") stop = result.value.diagnostics[0];
    return result;
  };
  try {
    const cut = run(0);
    assert.equal(cut.result.kind, "refused");
    assert.equal("value" in cut.result, false);
    assert.equal(cut.result.diagnostics.length, 1);
    assert.equal(cut.result.diagnostics[0] === stop, true);
    assert.deepEqual(events, [["lower", "First.Item"], ["evaluate", "First.Item"]]);

    events.length = 0;
    graphs.clear();
    safeBodies.clear();
    const unverified = run(baseline.limits.evaluation.maximumSteps, { maximumWork: 0 });
    assert.equal(unverified.result.kind, "refused");
    assert.equal("value" in unverified.result, false);
    assert.deepEqual(unverified.result.diagnostics.map(row => row.arguments), [[
      { kind: "text", value: "work" }, { kind: "number", value: 0 },
    ]]);
    assert.deepEqual(events, [["lower", "First.Item"]]);

    events.length = 0;
    graphs.clear();
    safeBodies.clear();
    const ready = run(baseline.limits.evaluation.maximumSteps);
    assert.equal(ready.result.kind, "ok");
    assert.deepEqual(events.slice(0, 4), [
      ["lower", "First.Item"], ["evaluate", "First.Item"],
      ["lower", "Later.Item"], ["evaluate", "Later.Item"],
    ]);
    assert.deepEqual(events.slice(4).filter(([event]) => event === "lower").map(([, owner]) => owner), ["unrelated", ""]);
    assert.deepEqual([...ready.result.value.mir.values()].map(body => nameOf(decodeBodyId(body.body).value.owner)),
      ["unrelated", ""]);
    assert.deepEqual(ready.result.value.constants.map(({ reference, value }) => [nameOf(reference.member), value.value.numerator]),
      [["First.Item", 2n], ["Later.Item", 3n]]);
    assert.equal(ready.database.stats().find(row => row.name === "evaluateConstant")?.computed, 2);
  } finally {
    pipelineWiring.validate.safetyDiagnostics = originalSafety;
    pipelineWiring.lowerMir.lowerToMir = originalLower;
    pipelineWiring.evaluate.evaluate = originalEvaluate;
  }
});

test("a real early evaluator work cut escapes unchanged without entering geometry or convergence", async () => {
  const { create, baseline } = layoutInput(await loadFrontFixture());
  const input = create(`${geometry} export enum Bytes { Packed = measure(packed) }`, {
    ...baseline, limits: { ...baseline.limits, evaluation: { ...baseline.limits.evaluation, maximumSteps: 0 } },
  });
  const evaluate = pipelineWiring.evaluate.evaluate;
  const layout = pipelineWiring.metadata.layoutOf;
  const converge = pipelineWiring.summaries.convergeComponent;
  let diagnostic;
  pipelineWiring.evaluate.evaluate = (...args) => {
    assert.equal(diagnostic, undefined);
    assert.equal(args[4], "enum-member");
    const step = evaluate(...args);
    assert.equal(step.kind, "done");
    assert.equal(step.value.kind, "refused");
    diagnostic = step.value.diagnostics[0];
    return step;
  };
  pipelineWiring.metadata.layoutOf = () => assert.fail("the first evaluator step cut cannot open Layout");
  pipelineWiring.summaries.convergeComponent = () => assert.fail("the first evaluator step cut cannot open flow");
  let result;
  try {
    result = analyzeHostProgram(input);
  } finally {
    pipelineWiring.evaluate.evaluate = evaluate;
    pipelineWiring.metadata.layoutOf = layout;
    pipelineWiring.summaries.convergeComponent = converge;
  }
  assert.equal(result.kind, "refused");
  assert.equal("value" in result, false);
  assert.equal(result.diagnostics.length, 1);
  assert.equal(result.diagnostics[0] === diagnostic, true);
  assert.equal(diagnostic.source, "evaluate");
  assert.deepEqual(diagnostic.arguments, [{ kind: "text", value: "evaluation.maximumSteps" }, { kind: "number", value: 0 }]);
});
