import assert from "node:assert/strict";
import test from "node:test";
import * as host from "@tsonic/host";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { nativeInt32Input } from "./fixtures/native-int32-input.mjs";

test("the Host package serves one public source preparation and analysis entry", async () => {
  assert.deepEqual(Object.keys(host).sort(), [
    "analyzeHostProgram", "createCheckerExtensions", "importPreparationOf", "prepareImports",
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
    const result = host.analyzeHostProgram({
      snapshot: { ...input.snapshot, source: prepared.value, nativeFacts }, limits: input.limits,
      extensions: input.extensions,
    });
    if (positive) {
      assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
      const actual = result.value.modules.find(chapter => chapter.module === input.snapshot.entryPoint);
      const total = result.value.index.initialization.external.find(entry => entry.name === "total");
      const body = actual.bodies.find(row => row.kind === "selected" && total.definitions.includes(row.tir.owner));
      const calls = body.mir.blocks.map(block => block.terminator).filter(terminator => terminator.kind === "call");
      assert.equal(calls.length, 1);
      const [terminator] = calls;
      assert.equal(terminator.callee.kind, "direct");
      const add = actual.bodies.find(row => row.kind === "selected" && row.instance.body === terminator.callee.resolution.activation.body);
      const signature = result.value.index.types.signatures[add.tir.signature];
      assert.deepEqual(signature.parameters.map(formal => result.value.index.types.terms[formal.type].primitive), ["int32", "int32"]);
      assert.equal(result.value.index.types.terms[body.mir.result].primitive, "int32");
      assert.deepEqual(terminator.arguments.map(argument => {
        assert.equal(argument.kind, "value");
        assert.equal(argument.operand.kind, "constant");
        const constant = body.mir.constants[argument.operand.constant];
        assert.equal(result.value.index.types.terms[constant.type].primitive, "int32");
        return constant.value.value.value.numerator;
      }), [20n, 22n]);
    } else {
      assert.equal(result.kind, "refused");
      assert.deepEqual(result.diagnostics.map(item => item.code.rendered), ["TS2304"]);
      const text = prepared.value.input.packages.files.find(file => file.path === "/project/src/main.ts").text;
      assert.equal(result.diagnostics[0].site.origin.start, text.indexOf("missing"));
    }
  }
});
