import assert from "node:assert/strict";
import { test } from "node:test";
import { chargeWork, createAccount } from "../../packages/host/dist/dataflow/index.js";
import { decodeBodyId, decodeDefId } from "../../packages/host/dist/ids/index.js";
import { analyzeTypedSource } from "../../packages/host/dist/pipeline/analysis-barrier.js";
import { analyzeHostProgram } from "../../packages/host/dist/pipeline/index.js";
import { captureSourceBarrier } from "../../packages/host/dist/pipeline/source-barrier.js";
import { typeSourceBarrier } from "../../packages/host/dist/pipeline/typed-barrier.js";
import { pipelineWiring } from "../../packages/host/dist/pipeline/wiring.js";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";

const prelude = 'import type {int32, float64} from "native-fixture";\n';
const library = prelude + `export function broken(): int32 { return missingName; }
export function templateBroken<T>(value: T): T { return value.absent; }
export function generic<T extends number>(value: T): int32 { return value; }`;
const main = prelude + `import { broken, generic, templateBroken } from "./lib.js";
export function caller(): int32 { return broken(); }
export function viaTemplate(): int32 { return templateBroken(1); }
export function instanceOk(): int32 { return generic<int32>(1); }
export function instanceBad(): float64 { return generic<float64>(1.5); }
export function loop(n: int32): int32 { return n === 0 ? broken() : loop(n - 1); }
export function independent(): int32 { return 7; }`;

function selectedInput(fixture) {
  const entries = ["caller", "viaTemplate", "instanceOk", "instanceBad", "loop", "independent"];
  const prepared = analysisInput(fixture, "sdk-minimal", main, entries);
  const root = "/project/node_modules/native-fixture";
  const reference = { package: fixture.packageOf("/semantics"), version: "1", moduleSpecifier: "./plugin.js", exportId: "semantics" };
  const semantics = { moduleSpecifier: "native-fixture", packageName: "native-fixture", packageVersion: "1.0.0",
    capabilities: ["primitive"], exports: [fixture.sdk.sourcePrimitive("int32", "int32", "number", true, 32),
      fixture.sdk.sourcePrimitive("float64", "float64", "number", true, 64)] };
  const snapshot = fixture.projectSnapshot({ sourceFiles: { "lib.ts": library, "main.ts": main },
    externalEntries: prepared.snapshot.contributions.externalEntries,
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }],
    providerPackages: [{ root: "/semantics", name: "semantics" }], semanticModules: [reference],
    otherPackages: [{ root, name: "native-fixture",
      modules: { "index.d.ts": ["declaration", "export type int32 = number; export type float64 = number;", true] } }],
    extraFiles: { [root + "/package.json"]: '{"name":"native-fixture","version":"1.0.0","types":"index.d.ts"}' } });
  const nativeFacts = { ...snapshot.nativeFacts, integerOverflow: [
    { carrier: "int32", operation: "subtract", result: "int32", law: "wrap" },
    ...snapshot.nativeFacts.integerOverflow.filter(row => row.carrier !== "int32" || row.operation !== "subtract"),
  ] };
  const extensions = fixture.front.createCheckerExtensions([{ reference, outputs: [{ kind: "semantics-module", value: semantics }] }]);
  return { ...prepared, snapshot: { ...snapshot, nativeFacts }, extensions };
}

function subject(body) {
  const decoded = decodeBodyId(body);
  assert.equal(decoded.kind, "decoded");
  const owner = decodeDefId(decoded.value.owner);
  assert.equal(owner.kind, "decoded");
  return owner.value.segments.at(-1)?.name ?? null;
}

test("WT-5 keeps three original detectors and completes only independent demanded executions", async tester => {
  const fixture = await loadFrontFixture();
  const input = selectedInput(fixture);
  const lowered = [];
  const analyzed = [];
  const lower = pipelineWiring.lowerMir.lowerToMir;
  const round = pipelineWiring.bodyAnalysis.analyzeBodyRound;
  tester.mock.method(pipelineWiring.lowerMir, "lowerToMir", (deps, body, ...rest) => {
    assert.equal(body.bindings.kind, "instantiated");
    const bindings = body.bindings.bindings.methodBindings;
    lowered.push([subject(body.body), bindings.map(binding => binding.kind === "bound" ? deps.typeOf(binding.type) : binding.kind)]);
    return lower(deps, body, ...rest);
  });
  tester.mock.method(pipelineWiring.bodyAnalysis, "analyzeBodyRound", (deps, body) => {
    analyzed.push(subject(body.execution.instance.body));
    return round(deps, body);
  });
  const attempt = analyzeHostProgram(input);
  assert.equal(attempt.kind, "refused");
  assert.equal("value" in attempt, false);
  assert.deepEqual(attempt.diagnostics.map(row => [row.code.rendered, row.site.origin.start]), [
    ["TS2304", library.indexOf("missingName")],
    ["TS2339", library.indexOf("absent")],
    ["TSONIC_INCOMPATIBLE_NATIVE_FLOW", library.lastIndexOf("value;")],
  ]);
  const refused = new Set(["broken", "templateBroken", "caller", "viaTemplate", "instanceBad", "loop"]);
  assert.equal(lowered.some(([name]) => refused.has(name)), false);
  assert.equal(analyzed.some(name => refused.has(name)), false);
  for (const ready of ["generic", "instanceOk", "independent"]) {
    assert.equal(lowered.filter(([name]) => name === ready).length, 1, ready);
    assert.equal(analyzed.includes(ready), true, ready);
  }
  const [[, bindings]] = lowered.filter(([name]) => name === "generic");
  assert.deepEqual(bindings, [{ kind: "primitive", primitive: "int32" }]);

  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const diagnosed = typeSourceBarrier(input, captured.value, createAccount(input.limits.dataflow));
  assert.equal(diagnosed.kind, "diagnosed");
  assert.equal("programEvidence" in diagnosed.value, false);
  assert.equal("initializationRoots" in diagnosed.value, false);
  const watched = [lowered.length, analyzed.length];
  const account = createAccount({ maximumWork: 0, maximumResultEntries: 0 });
  const stop = chargeWork(account, 1);
  const stopped = analyzeTypedSource(input, diagnosed.value, account);
  assert.equal(stopped.kind, "refused");
  assert.equal("value" in stopped, false);
  assert.equal(chargeWork(account, 1), stop);
  assert.deepEqual([lowered.length, analyzed.length], watched);
  assert.equal(stopped.diagnostics.length, 4);
  assert.equal(stopped.diagnostics.filter(row => diagnosed.diagnostics.includes(row)).length, 3);
  const extra = stopped.diagnostics.find(row => !diagnosed.diagnostics.includes(row));
  assert.equal(extra.code.rendered, "TSONIC_COMPILER_RESOURCE_LIMIT");
  assert.deepEqual(extra.arguments.map(argument => argument.value), ["work", 0]);
});

test("a diagnosed ready cut distinguishes two reached code inputs to one physical entry", async tester => {
  const fixture = await loadFrontFixture();
  const source = `
    function through(value: boolean, code: (input: boolean) => boolean): boolean { return code(value); }
    function unavailable(value: boolean): boolean { return missing; }
    export function safe(value: boolean): boolean { return through(value, input => !input); }
    export function blocked(value: boolean): boolean { return through(value, input => unavailable(input)); }
  `;
  const original = analysisInput(fixture, "sdk-minimal", source, ["safe", "blocked"]);
  const input = { ...original, snapshot: { ...original.snapshot, nativeFacts: {
    ...original.snapshot.nativeFacts, captureFreeCallableCreation: "native-value",
  } } };
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok");
  const checked = captured.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const [through, unavailable, safe, blocked] = checked.tree.statements.nodes;
  const safeCode = safe.body.statements.nodes[0].expression.arguments.nodes[1].tsonic.body;
  const blockedCode = blocked.body.statements.nodes[0].expression.arguments.nodes[1].tsonic.body;
  const active = [];
  const round = pipelineWiring.bodyAnalysis.analyzeBodyRound;
  tester.mock.method(pipelineWiring.bodyAnalysis, "analyzeBodyRound", (deps, body) => {
    active.push(body.execution);
    return round(deps, body);
  });
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "refused");
  assert.equal("value" in result, false);
  assert.deepEqual(result.diagnostics.map(row => [row.code.rendered, row.site.origin.start]), [["TS2304", source.indexOf("missing")]]);
  const throughRows = active.filter(row => row.instance.body === through.tsonic.body);
  assert.equal(throughRows.length > 0, true);
  assert.equal(throughRows.every(row => row.provided === 2 && row.environment.formals.length === 1
    && row.environment.formals[0].kind === "code" && row.environment.formals[0].reached.instance.body === safeCode), true);
  assert.equal(active.some(row => row.instance.body === safeCode), true);
  assert.equal(active.some(row => row.instance.body === safe.tsonic.body), true);
  assert.equal(active.some(row => row.instance.body === blockedCode || row.instance.body === unavailable.tsonic.body
    || row.instance.body === blocked.tsonic.body), false);
});
