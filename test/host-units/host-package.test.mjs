import assert from "node:assert/strict";
import test from "node:test";
import * as host from "@tsonic/host";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { nativeInt32Input } from "./fixtures/native-int32-input.mjs";

test("the Host package prepares source and hands off only the completed selected program", async () => {
  assert.deepEqual(Object.keys(host).sort(), [
    "analyzeHostProgram", "compilePreparedTarget", "createCheckerExtensions", "hostDiagnosticCode", "importPreparationOf", "instanceKey", "optionalValueDomainOf", "prepareImports",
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
