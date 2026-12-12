import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import { Session } from "node:inspector";
import { fileURLToPath, pathToFileURL } from "node:url";
import test, { after, before } from "node:test";
import { hostCatalogue } from "../architecture/host/catalogue.mjs";
import { checkCoverage } from "../architecture/host/coverage.mjs";
import { parseSources } from "../architecture/host/import-graph.mjs";
import { compileIsolated, isolationDeps } from "../architecture/host/isolation.mjs";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const tooling = process.env.TSONIC_HOST_TOOLING_ROOT ?? repository;
const owner = "packages/host/src/ir-infer";
const emitted = resolve(repository, "packages/host/dist/ir-infer");
const runtimeNames = ["index", "contribution-order", "inferred-parts", "capture-law", "embedding", "suspension"];
const runtimeFiles = runtimeNames.map(name => resolve(emitted, `${name}.js`));
const ownedSources = ["contract", ...runtimeNames].map(name => `${owner}/${name}.ts`).sort();
const dependencies = ["ids", "diag", "ir-types", "ir-hir", "step"];
const coverageSession = new Session();
const packageIdentity = "P[project]";
const moduleIdentity = `M[${packageIdentity};source.ts]`;
const definition = `D[${moduleIdentity};run]`;
const body = `B[${definition};function;0]`;
const group = `G[${body}]`;
const occurrence = { body, node: 0 };
let product;
let evidenceDirectory;

const post = (method, parameters = {}) => new Promise((done, reject) => {
  coverageSession.post(method, parameters, (error, value) => error === null ? done(value) : reject(error));
});

before(async () => {
  assert.equal(process.env.TSONIC_TEST_ADMISSION !== undefined && process.env.TSONIC_TEST_ADMISSION_OWNER !== undefined,
    true, "all owner tests and compiler children require the admitted aggregate process-group guard");
  mkdirSync(resolve(repository, ".temp/host-f-ir-infer"), { recursive: true });
  evidenceDirectory = mkdtempSync(resolve(repository, ".temp/host-f-ir-infer/proof-"));
  coverageSession.connect();
  await post("Debugger.enable");
  await post("Profiler.enable");
  await post("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
  product = await import(pathToFileURL(resolve(emitted, "index.js")).href);
});

after(async () => {
  try {
    const captured = await post("Profiler.takePreciseCoverage");
    const urls = new Set(runtimeFiles.map(path => pathToFileURL(path).href));
    const result = captured.result.filter(script => urls.has(script.url));
    const sources = [];
    for (const script of result) {
      const response = await post("Debugger.getScriptSource", { scriptId: script.scriptId });
      sources.push({ scriptId: script.scriptId, url: script.url, text: response.scriptSource });
    }
    await post("Profiler.stopPreciseCoverage");
    const report = checkCoverage({ canonical: realpathSync, readText: path => readFileSync(path, "utf8"), parse: parseSources,
      project: (url, text) => url.startsWith("file:") ? { path: fileURLToPath(url), text } : null,
    }, runtimeFiles, [{ result, sources }]);
    const inputs = [...ownedSources.map(path => resolve(repository, path)), ...runtimeFiles].map(path => ({
      path, sha256: createHash("sha256").update(readFileSync(path)).digest("hex"),
    }));
    writeFileSync(resolve(evidenceDirectory, "coverage.json"), `${JSON.stringify(report, null, 2)}\n`);
    writeFileSync(resolve(evidenceDirectory, "source-inputs.json"), `${JSON.stringify(inputs, null, 2)}\n`);
    console.log(`F.ir-infer actual product coverage: ${evidenceDirectory}`);
    assert.equal(result.length, runtimeFiles.length, "every actual runtime owner has nonempty source-identified raw V8 evidence");
    assert.equal(report.status, "passed", JSON.stringify(report.findings));
    assert.deepEqual(report.findings, []);
    assert.equal(report.files.length, runtimeFiles.length);
    for (const file of report.files) {
      assert.equal(file.status, "covered", file.path);
      assert.equal(file.lines, 100, file.path);
      assert.equal(file.branches, 100, file.path);
      assert.equal(file.functions, 100, file.path);
    }
  } finally { coverageSession.disconnect(); }
});

test("authored native callable offers use the first fit and retain the physical implementation", async () => {
  const { loadFrontFixture } = await import("./fixtures/front/checked-module.mjs");
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const fixture = await loadFrontFixture();
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  for (const [types, expected, argument] of [
    [["boolean", "true", "boolean"], 0, "flag"], [["true", "boolean", "boolean"], 1, "flag"],
    [["boolean", "true", "boolean"], 0, "true"], [["number", "1", "number"], 0, "1"],
  ]) {
    const source = types.map(type => `function choose(flag: ${type}): boolean;`).join("\n")
      + `\nfunction choose(flag: ${types[2]}): boolean { return ${types[2] === "number" ? "true" : "flag"}; }`
      + `\nexport function use(flag: boolean): boolean { return ${expected === 0 ? "choose" : "(choose)"}(${argument}); }`;
    const input = analysisInput(fixture, "sdk-minimal", source, ["use"]);
    const checked = captureSourceBarrier(input);
    assert.equal(checked.kind, "ok", JSON.stringify(checked.diagnostics));
    const written = checked.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
    const [first, second, third, implementation, use] = written.tree.statements.nodes;
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const module = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const body = module.bodies.find(row => row.kind === "selected" && row.tir.owner === use.tsonic.definition);
    const call = body.mir.blocks.find(row => row.terminator.kind === "call").terminator;
    const native = call.callee;
    assert.equal(native.kind, "direct");
    const { decision, activation } = native.resolution;
    assert.equal(decision.candidate, expected);
    assert.equal(decision.advertised.declaration, [first, second, third][expected].tsonic.definition);
    assert.equal(decision.advertised.role, "advertised");
    assert.equal(decision.advertised.body, null);
    assert.equal(decision.api.declaration, implementation.tsonic.definition);
    assert.equal(decision.api.role, "api-body");
    assert.equal(activation.body, implementation.tsonic.body);
    assert.equal(decision.completion.signature, decision.api.signature);
    if (argument === "flag") {
      assert.deepEqual(decision.parameters, [{ kind: "argument", parameter: 0, argument: 0, component: null, passing: "by-value" }]);
    } else {
      const [mapping] = decision.parameters;
      const { index } = result.value;
      const formal = index.types.signatures[decision.completion.signature].parameters[0];
      const from = index.types.terms[mapping.conversion.from];
      assert.equal(from.kind, "literal");
      assert.deepEqual(mapping, { kind: "converted-argument", parameter: 0, argument: 0, component: null,
        passing: "by-value", conversion: { from: mapping.conversion.from, to: formal.type, kind: "literal-fit" } });
      const value = call.arguments[0];
      assert.equal(value.kind, "value");
      assert.equal(value.operand.kind, "place");
      const conversion = body.mir.blocks.flatMap(row => row.statements).find(statement =>
        statement.kind === "assign" && statement.place === value.operand.place && statement.value.kind === "convert");
      assert.equal(conversion?.value.to, formal.type);

    }
    assert.equal(decision.advertised.declaration === third.tsonic.definition, false);
    assert.equal(result.value.modules.some(chapter => chapter.bodies.some(row => row.tir.owner === first.tsonic.definition
      || row.tir.owner === second.tsonic.definition || row.tir.owner === third.tsonic.definition)), false);
  }
});

test("the complete actual producer is strict-isolated against genuine allowed public declarations", async () => {
  const areas = JSON.parse(readFileSync(resolve(repository, "test/architecture/quarantine/areas.json"), "utf8"));
  const deps = isolationDeps(tooling, areas.areas.map(area => area.directory));
  const interfaceSources = dependencies.map(name => `packages/host/src/${name}/contract.ts`)
    .concat(["packages/host/src/ids/index.ts", "packages/host/src/diag/index.ts", "packages/host/src/ir-types/index.ts",
      "packages/host/src/ir-hir/index.ts"]);
  const inventory = dependencies.flatMap(name => deps.enumerate(resolve(repository, `packages/host/src/${name}`)))
    .filter(path => path.endsWith(".ts")).map(path => relative(repository, path).split(sep).join("/"));
  const graph = await deps.graph(new Map(inventory.map(path => [path, readFileSync(resolve(repository, path), "utf8")])));
  const edges = new Map();
  for (const edge of graph) if (edge.target !== null) {
    const targets = edges.get(edge.source) ?? [];
    targets.push(edge.target); edges.set(edge.source, targets);
  }
  const closure = new Set(interfaceSources);
  for (const path of closure) for (const target of edges.get(path) ?? []) closure.add(target);
  assert.equal([...closure].every(path => inventory.includes(path)), true, "no source outside the actual admitted dependency owners");
  const report = await compileIsolated(deps, hostCatalogue.find(module => module.name === "ir-infer"), {
    root: repository, sourceFiles: ownedSources, interfaceSources, declarationSources: [...closure].sort(),
    outputDirectory: ".temp/host-f-ir-infer/isolation",
  });
  writeFileSync(resolve(evidenceDirectory, "isolation.json"), `${JSON.stringify(report, null, 2)}\n`);
  assert.equal(report.status, "passed", `${JSON.stringify(report.findings)}\n${report.diagnostics.join("\n")}`);
  assert.deepEqual(report.findings, []);
  assert.equal(report.diagnostics.length, 2);
  assert.equal(report.sourceInventory.length, ownedSources.length + closure.size);
  assert.equal(report.loadedInventory.every(path => report.expectedInventory.includes(path)), true);
  assert.equal(report.provenance.length >= interfaceSources.length, true, "public declaration closure has actual complete producer provenance");
  assert.equal(report.loadedInventory.some(path => path.endsWith("/isolated/packages/host/src/ids/contract.ts")), false);
  assert.equal(report.loadedInventory.some(path => path.endsWith("/isolated/packages/host/src/ir-types/contract.d.ts")), true);
});

test("the public runtime index contains exactly its approved canonical own-contract ports", () => {
  for (const [route, result] of [["immediate", 3], ["native-promise", 4]]) {
    const step = { role: "await", operation: { kind: "await", route }, operands: [3], result };
    const operation = { kind: "protocol", protocol: "await", asynchronous: true, value: result, completion: result,
      sent: null, yielded: null, thrown: 1, steps: [step] };
    const decision = { kind: "selected", operation, result, operands: [3], execution: { kind: "suspension" } };
    assert.equal(product.intrinsicAwaitRouteOf(decision), route);
    for (const changes of [{ steps: [] }, { asynchronous: false }, { sent: 3 }, { yielded: 3 },
      { completion: 8 }, { steps: [{ ...step, operands: [1] }] }, { steps: [{ ...step, role: "next" }] },
      { steps: [{ ...step, operation: { kind: "completion" } }] }])
      assert.equal(product.intrinsicAwaitRouteOf({ ...decision, operation: { ...operation, ...changes } }), null);
    assert.equal(product.intrinsicAwaitRouteOf({ ...decision, execution: { kind: "pure" } }), null);
    if (route === "native-promise")
      assert.equal(product.intrinsicAwaitRouteOf({ ...decision, operation: { ...operation,
        steps: [{ ...step, operation: { kind: "await", route: "immediate" } }] } }), null);
  }
  for (const [flow, fit] of [[{ kind: "fits" }, "integer-widen"], [{ kind: "checked", failure: "unwind" }, "integer-check-unwind"],
    [{ kind: "checked", failure: "abort" }, "integer-check-abort"]]) {
    assert.equal(product.integerArgumentFitOf(flow), fit);
    assert.equal(product.isIntegerArgumentFit(fit), true);
    const selected = product.scalarEmbeddingOf(fit, "value");
    assert.equal(selected.conversion, "numeric");
    assert.equal(product.integerEmbeddingMatches(flow, selected.check), true);
    assert.deepEqual(Object.keys(selected).sort(), ["check", "conversion", "kind"]);
    assert.equal(product.integerEmbeddingMatches({ kind: "unavailable" }, selected.check), false);
  }
  for (const transport of ["value", "tuple-argument"])
    assert.deepEqual(product.scalarEmbeddingOf("absence", transport),
      { kind: "conversion", conversion: "absence", transport, check: { kind: "none" } });
  assert.equal(product.integerArgumentFitOf({ kind: "lossy" }), "lossy-numeric");
  assert.equal(product.integerArgumentFitOf({ kind: "unavailable" }), null);
  assert.deepEqual(Object.keys(product).sort(), ["inferredPartsOf", "inferredPartKey", "compareContributionKeys",
    "captureRequiresLocation", "sameCaptureSource", "integerArgumentFitOf", "isIntegerArgumentFit", "integerEmbeddingMatches",
    "scalarEmbeddingOf", "intrinsicAwaitRouteOf"].sort(), "Only the operational ports remain.");
  assert.deepEqual(readdirSync(resolve(repository, owner)).filter(name => name.endsWith(".ts")).sort(),
    ["contract.ts", ...runtimeNames.map(name => `${name}.ts`)].sort());
});

test("the shared inferred-part inventory retains authored roles, default offsets and qualified identity", () => {
  const parameter = (name, type, initializer) => ({ name: { kind: "Identifier", text: name }, type, initializer });
  const parameters = { nodes: [parameter("this", 0, null), parameter("first", null, {}), parameter("known", 0, {}), parameter("last", null, null)] };
  const callable = { body: {}, type: null, asteriskToken: null, parameters };
  const part = kind => ({ definition, part: { kind } });
  const defaultPart = { definition, part: { kind: "parameter-initializer", index: 0 } };
  for (const kind of ["FunctionDeclaration", "FunctionExpression", "ArrowFunction", "MethodDeclaration", "GetAccessor"]) {
    assert.deepEqual(product.inferredPartsOf(definition, { ...callable, kind }), [part("return"), defaultPart], kind);
    assert.deepEqual(product.inferredPartsOf(definition, { ...callable, kind, asteriskToken: {} }), [part("return"), part("yield"), defaultPart], `${kind} generator`);
    assert.deepEqual(product.inferredPartsOf(definition, { ...callable, kind, type: {} }), [defaultPart], `${kind} annotated`);
    assert.deepEqual(product.inferredPartsOf(definition, { ...callable, kind, body: null }), [], `${kind} bodyless`);
  }
  for (const kind of ["Constructor", "SetAccessor"]) {
    assert.deepEqual(product.inferredPartsOf(definition, { ...callable, kind }), [defaultPart], kind);
    assert.deepEqual(product.inferredPartsOf(definition, { ...callable, kind, body: null }), [], `${kind} bodyless`);
  }
  for (const [kind, role] of [["VariableDeclaration", "variable"], ["PropertyDeclaration", "field"]]) {
    assert.deepEqual(product.inferredPartsOf(definition, { kind, type: null, initializer: {} }), [part(role)], kind);
    assert.deepEqual(product.inferredPartsOf(definition, { kind, type: {}, initializer: {} }), [], `${kind} annotated`);
    assert.deepEqual(product.inferredPartsOf(definition, { kind, type: null, initializer: null }), [], `${kind} uninitialized`);
  }
  assert.deepEqual(product.inferredPartsOf(definition, { kind: "EnumMember", initializer: {} }), [part("enum-member-value")], "authored enumerator body");
  assert.deepEqual(product.inferredPartsOf(definition, { kind: "EnumMember", initializer: null }), [], "implicit enumerator has no inferred body part");
  assert.deepEqual(product.inferredPartsOf(definition, { ...callable, kind: "FunctionDeclaration", parameters: { nodes: [] } }), [part("return")], "no receiver");
  assert.deepEqual(product.inferredPartsOf(definition, { ...callable, kind: "FunctionDeclaration", parameters: { nodes: [parameter("value", null, {})] } }),
    [part("return"), defaultPart], "ordinary first parameter");
  assert.deepEqual(product.inferredPartsOf(definition, { ...callable, kind: "FunctionDeclaration", parameters: { nodes: [{ name: { kind: "ObjectBindingPattern" }, type: null, initializer: {} }] } }),
    [part("return"), defaultPart], "pattern is not a receiver");
  assert.deepEqual(product.inferredPartsOf(definition, { kind: "SourceFile" }), [], "module is not an inferred signature part");
  const inventory = [part("return"), part("yield"), part("variable"), part("field"), part("enum-member-value"), defaultPart,
    { ...defaultPart, part: { kind: "parameter-initializer", index: 1 } }, { definition: `${definition}/other`, part: { kind: "return" } }];
  assert.equal(new Set(inventory.map(product.inferredPartKey)).size, inventory.length, "kind, definition and ordinal each retain identity");
  assert.equal(product.inferredPartKey({ ...defaultPart }), product.inferredPartKey(defaultPart));
});

test("capture storage distinguishes locations from values and actual passing modes", () => {
  const incoming = [{ kind: "binding" },
    ...["by-value", "byref-readonly", "byref-readwrite", "byref-writeonly-must-init", "borrow-shared", "borrow-mut", "move"]
      .map(passing => ({ kind: "parameter", passing })),
    ...["captured-value", "captured-location"].map(capture => ({ kind: "capture", capture }))];
  for (const [index, source] of incoming.entries()) {
    assert.equal(product.captureRequiresLocation(false, source), [2, 3, 4, 5, 6, 9].includes(index));
    assert.equal(product.captureRequiresLocation(true, source), true);
    for (const [otherIndex, other] of incoming.entries())
      assert.equal(product.sameCaptureSource(source, other), index === otherIndex);
  }
});

test("public contribution ordering uses the same complete qualified comparison", () => {
  const key = { node: occurrence, candidate: null, role: { kind: "flow" } };
  const variants = [{ ...key, node: { ...occurrence, body: `${body}z` } }, { ...key, node: { ...occurrence, node: 1 } },
    { ...key, candidate: 0 }, { ...key, role: { kind: "selection" } }];
  assert.equal(product.compareContributionKeys(key, key), 0);
  for (const variant of variants) {
    assert.equal(product.compareContributionKeys(key, variant) < 0, true);
    assert.equal(product.compareContributionKeys(variant, key) > 0, true);
  }
  const roles = [
    { kind: "equality", direction: "left-to-right" }, { kind: "equality", direction: "right-to-left" },
    { kind: "flow" }, { kind: "selection" },
    { kind: "argument-flow", argument: 0, component: 0 }, { kind: "argument-flow", argument: 0, component: 1 },
    { kind: "argument-flow", argument: 1, component: 0 }, { kind: "receiver-flow" },
    { kind: "context-flow", argument: 1, parameter: 0 }, { kind: "context-flow", argument: 1, parameter: 1 },
    { kind: "closure-result-flow", argument: 1, result: 0 }, { kind: "closure-result-flow", argument: 1, result: 1 },
    ...["application-result", "member", "index", "operator", "literal", "protocol", "refinement", "default", "construction"]
      .map(kind => ({ kind })),
  ];
  const keys = roles.map(role => ({ ...key, role }));
  assert.deepEqual([...keys].reverse().sort(product.compareContributionKeys), keys);
  for (const [left, right] of [[-Infinity, 0], [-1, 0], [-0, 0], [0, 0.5], [0, Infinity], [0, NaN]]) {
    assert.equal(product.compareContributionKeys({ ...key, candidate: left }, { ...key, candidate: right }), -1);
    assert.equal(product.compareContributionKeys({ ...key, candidate: right }, { ...key, candidate: left }), 1);
  }
});
