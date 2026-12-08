import assert from "node:assert/strict";
import test from "node:test";
import * as host from "@tsonic/host";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { nativeInt32Input } from "./fixtures/native-int32-input.mjs";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { createAccount } from "../../packages/host/dist/dataflow/index.js";
import { InvocationAccount } from "../../packages/host/dist/dataflow/account.js";
import { captureSelection } from "../../packages/host/dist/pipeline/capture-selection.js";

test("the Host package prepares source and hands off only the completed selected program", async () => {
  assert.deepEqual(Object.keys(host).sort(), [
    "analyzeHostProgram", "bindingVectorKey", "compilePreparedTarget", "createCheckerExtensions", "fixedFormalCount", "hostDiagnosticCode",
    "importPreparationOf", "instanceKey", "optionalValueDomainOf", "prepareImports",
  ]);
  await assert.rejects(import("@tsonic/host/dist/pipeline/index.js"), { code: "ERR_PACKAGE_PATH_NOT_EXPORTED" });
  const fixtures = await loadFrontFixture();
  const fixture = { ...fixtures, front: { ...fixtures.front, createCheckerExtensions: host.createCheckerExtensions } };
  for (const [source, positive] of [
    ["export const answer = 42;\n"
      + "export function add(left: Native, right: Native): Native { return left + right; }\n"
      + "export function total(): Native { return add(20, 22); }", true],
    ["export function total(): Native { return missing; }", false],
  ]) {
    const input = await nativeInt32Input(fixture, source, true, ["total"]);
    const prepared = host.prepareImports({ navigationCapture: input.limits.navigationCapture }, input.snapshot.source.input);
    assert.equal(prepared.kind, "ok", prepared.diagnostics[0]?.message);
    const imports = host.importPreparationOf(prepared.value.receipt);
    assert.equal(imports.files.find(file => file.fileName === "/project/src/main.ts").references[0].resolution.kind, "resolved");
    const previous = input.snapshot.nativeFacts;
    const nativeFacts = { ...previous, integerOverflow: [
      { carrier: "int32", operation: "add", result: "int32", law: "wrap" },
      ...previous.integerOverflow.filter(row => row.carrier !== "int32" || row.operation !== "add"),
    ] };
    let handoffs = 0;
    let selections = 0;
    const { selection, ...snapshot } = input.snapshot;
    const options = selection.target.options;
    const inputs = {
      snapshot: { ...snapshot, source: prepared.value, nativeFacts,
        get selection() {
          selections += 1;
          assert.equal(selections, 1, "the target must reuse the selection captured for analysis");
          return selection;
        },
      }, limits: input.limits,
      extensions: input.extensions,
    };
    const emitted = { kind: "ok", value: { artifacts: [], roots: [], contracts: [] }, diagnostics: [] };
    const result = host.compilePreparedTarget(inputs, (program, selectedOptions) => {
      handoffs += 1;
      assert.equal(positive, true, "source refusal must not enter the target");
      assert.deepEqual(selectedOptions, options);
      assert.equal(selectedOptions === options, false);
      const actual = program.modules.find(chapter => chapter.module === input.snapshot.entryPoint);
      const total = program.index.initialization.external.find(entry => entry.name === "total");
      const body = actual.bodies.find(row => row.kind === "selected" && total.definitions.includes(row.tir.owner));
      const calls = body.mir.blocks.map(block => block.terminator).filter(terminator => terminator.kind === "call");
      assert.equal(calls.length, 1);
      const [terminator] = calls;
      assert.equal(terminator.callee.kind, "direct");
      const activation = host.instanceKey(terminator.callee.resolution.activation);
      const add = actual.bodies.find(row => row.kind === "selected" && host.instanceKey(row.instance) === activation);
      const signature = program.index.types.signatures[add.tir.signature];
      assert.deepEqual(signature.parameters.map(formal => program.index.types.terms[formal.type].primitive), ["int32", "int32"]);
      assert.equal(program.index.types.terms[body.mir.result].primitive, "int32");
      assert.deepEqual(terminator.arguments.map(argument => {
        assert.equal(argument.kind, "value");
        assert.equal(argument.operand.kind, "constant");
        const constant = body.mir.constants[argument.operand.constant];
        assert.equal(program.index.types.terms[constant.type].primitive, "int32");
        return constant.value.value.value.numerator;
      }), [20n, 22n]);
      return emitted;
    });
    assert.equal(selections, 1);
    assert.equal(handoffs, positive ? 1 : 0);
    if (positive) {
      assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
      assert.equal(result.value === emitted.value, true);
    } else {
      assert.equal(result.kind, "refused");
      assert.deepEqual(result.diagnostics.map(item => item.code.rendered), ["TS2304"]);
      const text = prepared.value.input.packages.files.find(file => file.path === "/project/src/main.ts").text;
      assert.equal(result.diagnostics[0].site.origin.start, text.indexOf("missing"));
    }
  }
});

test("public Host input capture refuses before the first unpaid configuration pull", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", "export function echo(value:boolean):boolean { return value; }", ["echo"]);
  for (const compile of [host.analyzeHostProgram, request => host.compilePreparedTarget(request, () => assert.fail("refusal entered receiver"))]) {
    for (const width of [1, 1024]) {
      let reads = 0;
      const fields = Array.from({ length: width }, (_, index) => {
        const pair = [`option${index}`, "value"];
        Object.defineProperty(pair, 1, { enumerable: true, get() { reads += 1; return "value"; } });
        return pair;
      });
      const { selection } = input.snapshot;
      const snapshot = { ...input.snapshot, selection: { ...selection, target: { ...selection.target, options: { kind: "record", fields } } } };
      for (const dataflow of [{ maximumWork: 0, maximumResultEntries: 1000 }, { maximumWork: 1000, maximumResultEntries: 0 }]) {
        const result = compile({ ...input, snapshot, limits: { ...input.limits, dataflow } });
        assert.equal(result.kind, "refused");
        assert.deepEqual(result.diagnostics.map(row => row.code.rendered), ["TSONIC_COMPILER_RESOURCE_LIMIT"]);
        assert.equal(reads, 0);
        assert.equal("value" in result, false);
      }
    }
  }
});

test("the Host owns the same completed option values through a stack-safe handoff", async () => {
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", "export function echo(value:boolean):boolean { return value; }", ["echo"]);
  const leaf = ["original"];
  let nested = leaf;
  for (let depth = 0; depth < 4096; depth += 1) nested = [nested];
  let pulls = 0;
  const pair = ["deep", nested];
  Object.defineProperty(pair, 1, { enumerable: true, get() { pulls += 1; return nested; } });
  const shared = { kind: "record", fields: [["owned", true]] };
  const options = { kind: "record", fields: [pair, ["left", shared], ["right", shared]] };
  const { selection } = input.snapshot;
  const snapshot = { ...input.snapshot, selection: { ...selection, target: { ...selection.target, options } } };
  const result = host.compilePreparedTarget({ ...input, snapshot }, (_, selected) => {
    leaf[0] = "changed after capture";
    let value = selected.fields[0][1];
    for (let depth = 0; depth <= 4096; depth += 1) {
      assert.equal(Array.isArray(value), true);
      value = value[0];
    }
    assert.equal(value, "original");
    assert.deepEqual(selected.fields.slice(1), [["left", shared], ["right", shared]]);
    return { kind: "ok", value: { artifacts: [], roots: [], contracts: [] }, diagnostics: [] };
  });
  assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
  assert.equal(pulls, 1);
  shared.fields.push(["cycle", shared]);
  const invalid = host.analyzeHostProgram({ ...input, snapshot });
  assert.equal(invalid.kind, "refused");
  assert.equal(invalid.diagnostics[0].code.rendered, "TSONIC_PROJECT_SNAPSHOT_INVALID");
  assert.match(invalid.diagnostics[0].message, /cyclic target options/u);
});

test("configuration capture pays both resource axes before pulling the next option or native fact", async () => {
  const fixture = await loadFrontFixture();
  const { snapshot } = analysisInput(fixture, "sdk-minimal");
  let meter;
  const order = [];
  const read = (label, value) => {
    const { work, entries } = InvocationAccount.stateOf(meter);
    order.push({ label, work, entries });
    return value;
  };
  const { selection, nativeFacts } = snapshot;
  const request = { ...snapshot, selection: { ...selection, target: { ...selection.target,
    options: { kind: "record", fields: [
      ["first", "one"],
      ["second", "two"],
    ].map(([key, value]) => Object.defineProperty([key, value], 1, { get: () => read(key, value) })) },
  } }, get nativeFacts() { return read("native facts", nativeFacts); } };
  meter = createAccount({ maximumWork: 1000000, maximumResultEntries: 1000000 });
  assert.equal(captureSelection(meter, request).kind, "complete");
  const { work, entries } = InvocationAccount.stateOf(meter);
  const paid = order.splice(0);
  assert.deepEqual(paid.map(row => row.label), ["first", "second", "native facts"]);
  for (const field of ["work", "entries"]) {
    for (const { [field]: frontier } of paid) {
      for (const cap of [frontier - 1, frontier]) {
        meter = createAccount({
          maximumWork: field === "work" ? cap : work,
          maximumResultEntries: field === "entries" ? cap : entries,
        });
        const result = captureSelection(meter, request);
        assert.equal(result.kind, "resource-limit");
        assert.equal(result.dimension, field === "work" ? "work" : "result-entries");
        assert.equal(captureSelection(meter, request) === result, true);
        assert.deepEqual(order.splice(0), paid.filter(row => row[field] <= cap));
      }
    }
  }
  meter = createAccount({ maximumWork: work, maximumResultEntries: entries });
  assert.equal(captureSelection(meter, request).kind, "complete");
  assert.deepEqual(order, paid);
});
