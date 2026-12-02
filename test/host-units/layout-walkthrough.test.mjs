import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeBodyId, decodeDefId, encodeKey } from "../../packages/host/dist/ids/index.js";
import { evaluate, resumeEvaluate } from "../../packages/host/dist/evaluate/index.js";
import { accountFailure, createAccount } from "../../packages/host/dist/dataflow/index.js";
import { InvocationAccount } from "../../packages/host/dist/dataflow/account.js";
import { instanceKey } from "../../packages/host/dist/ir-types/index.js";
import { parseModuleBodies, parseProgramIndex, printModuleBodies, printProgramIndex, tirReadyReadAdmission } from "../../packages/host/dist/ir-program/index.js";
import { verifyTir } from "../../packages/host/dist/ir-tir/index.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { typeSourceBarrier } from "../../packages/host/dist/pipeline/typed-barrier.js";
import { pipelineWiring } from "../../packages/host/dist/pipeline/wiring.js";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { layoutInput } from "./fixtures/front/layout-input.mjs";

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
  const { create } = layoutInput(fixture, { nativeFields: true });
  const baseline = create(`${geometryOf("uint32", "uint16")}
    import type { nativeUint, uint32, uint16 } from "native:layout";
    export const total: nativeUint = measure(packed) + measure(alias) + stride(padded);`);
  const facts = baseline.snapshot.nativeFacts;
  const nativeFacts = { ...facts, integerOverflow: [...facts.integerOverflow,
    { carrier: "native-uint", operation: "add", result: "native-uint", law: "wrap" }]
    .sort((left, right) => encodeKey([left.carrier, left.operation]) < encodeKey([right.carrier, right.operation]) ? -1 : 1),
    carrierHolding: [...facts.carrierHolding, ...["native-uint", "uint16", "uint32"].map(carrier => ({ carrier, holding: "in-place" }))]
      .sort((left, right) => left.carrier < right.carrier ? -1 : 1) };
  const input = { ...baseline, snapshot: { ...baseline.snapshot, nativeFacts } };
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const { index, modules } = result.value;
  const chapter = modules.find(row => row.module === input.snapshot.entryPoint);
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
  assert.equal(typed.value.required.provided.has(instanceKey(instance)), false);
  const { module, source, bindingScopesOf, ...semantic } = ready;
  const reads = [];
  const privateInput = {
    ...semantic, execution: { body, instance, checked, placed },
    selection: { call: descriptor.tsonic.call, property: property.id, descriptor: descriptor.id },
    source: {
      module: source.module,
      nodeAt: node => { reads.push("module node"); return original.nodes[node]; },
      bodyOf: body => { reads.push("checked body"); return captured.value.checked.bodies.get(body); },
    },
    bodyOf: instance => { reads.push("ready body"); return semantic.bodyOf(instance); },
    nodeOf: reference => { reads.push("qualified node"); return semantic.nodeOf(reference); },
    staticStorageOf: reference => { reads.push("static storage"); return semantic.staticStorageOf(reference); },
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
  assert.ok(complete.prefix.includes("static storage"));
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

test("a real enum/layout cycle returns the first owner's refusal before convergence", async () => {
  const { create } = layoutInput(await loadFrontFixture());
  const classify = pipelineWiring.decls.classifyCycle;
  const converge = pipelineWiring.summaries.convergeComponent;
  const enumeration = "export enum Width { Measured = measure(deck) }";
  const layout = `const deck: boolean = make<boolean>({ datalayout: Abi,
    bytesize: Width.Measured, bytealignment: 8, stride: 8, fields: [] });`;
  for (const declarations of [[enumeration, layout], [layout, enumeration]]) {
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
