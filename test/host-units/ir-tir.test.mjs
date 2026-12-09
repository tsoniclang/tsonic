import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { Session } from "node:inspector";
import { basename, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { after, test } from "node:test";
import { typeParameterDeclaration } from "./fixtures/type-parameter-declarations.mjs";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { productNames, sourceFiles } from "./fixtures/tir-owner-sources.mjs";
import { checkCoverage } from "../architecture/host/coverage.mjs";
import { parseSources } from "../architecture/host/import-graph.mjs";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const runtimeFiles = productNames.map(name => resolve(repository, `packages/host/dist/ir-tir/${name}.js`));
const profiler = new Session();
const post = (method, parameters = {}) => new Promise((accept, reject) => {
  profiler.post(method, parameters, (error, result) => error === null ? accept(result) : reject(error));
});
assert.equal(process.env.TSONIC_TEST_ADMISSION !== undefined, true, "the entire bank requires bounded aggregate admission");
profiler.connect();
await post("Debugger.enable");
await post("Profiler.enable");
await post("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
const product = await import("../../packages/host/dist/ir-tir/index.js");

async function captureDefault() {
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    export function choose(flag: boolean = !false): boolean { return !flag; }
  `, ["choose"]);
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok");
  const typed = typeSourceBarrier(input, checked.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const checkedModule = checked.value.modules.find(row => row.module.module === input.snapshot.entryPoint).module;
  const declaration = checkedModule.tree.statements.nodes[0];
  const select = identity => [...typed.value.bodies.values()].find(body => body.body === identity && body.bindings.kind === "instantiated");
  const selected = select(declaration.tsonic.body);
  const defaultBody = select(declaration.parameters.nodes[0].tsonic.initializer);
  assert.ok(selected && defaultBody);
  return { checkedModule, ready: typed.value, selected, defaultBody };
}

test("the selected operation inventory follows its actual body and does not open detached defaults", async () => {
  const { selected: chosen, defaultBody, ready } = await captureDefault();
  const source = { bodyOf: ready.checkedBodyOf, nodeOf: ready.sourceNodeOf };
  for (const body of [chosen, defaultBody]) {
    assert.ok(body);
    const returned = body === defaultBody ? body.root : body.root.statements.nodes.at(-1).expression;
    const selected = product.tirOperationsOf(body, source);
    const unary = selected.filter(({ operation }) => operation.decision.operation.kind === "native-operator"
      && operation.decision.operation.operator === "!" && operation.decision.operation.carrier === "bool");
    assert.equal(unary.length, 1);
    assert.deepEqual(unary[0].node, { body: body.body, node: returned.id });
    assert.equal(unary[0].operation === returned.tsonic.operation.decision, true);
  }
});

test("one Typed formal initializer slot admits its tag and only the reached phase root", async () => {
  const { chapterSyntaxSlots, admitDefaultInitializer } = await import("../../packages/host/dist/ir-tir/chapter-syntax.js");
  const { createInstantiationMeter, emitInstantiationRecord, chargeInstantiationWork } = await import("../../packages/host/dist/ir-program/work.js");
  const { accountFailure } = await import("../../packages/host/dist/dataflow/index.js");
  const initial = await captureDefault();
  const formal = { ...initial.selected.params[0] };
  const typed = initial.defaultBody.root;
  const checked = initial.checkedModule.tree.statements.nodes[0].parameters.nodes[0].initializer;
  const limits = (maximumWork, maximumCreatedRecords) => ({ maximumWork, maximumCreatedRecords,
    typeExpansion: { maximumDepth: 10, maximumVisits: 1000, maximumUnionMembers: 100, maximumIntersectionMembers: 100 } });
  const reads = [];
  const invoke = (kind, root, maximumWork, maximumRecords, borrow = null) => {
    reads.length = 0;
    Object.defineProperty(formal, "initializer", { configurable: true, get() {
      reads.push("tag");
      if (kind === "none") return { kind, get root() { assert.fail("none has no child"); } };
      return { kind, get root() { reads.push("root"); return root; } };
    } });
    const slot = [...chapterSyntaxSlots({ kind: "formal", node: formal })].find(row => row.kind === "default-initializer");
    assert.deepEqual(reads, []);
    const meter = createInstantiationMeter(limits(maximumWork, maximumRecords));
    const selected = admitDefaultInitializer(slot, () => emitInstantiationRecord(meter), () => chargeInstantiationWork(meter),
      borrow === null ? null : () => { reads.push("checked"); return borrow(meter); });
    return { selected, stop: meter.failure ?? accountFailure(meter.account) };
  };
  for (const [kind, root] of [["ready-default", typed], ["checked-default", checked]]) {
    for (const [work, records, prefix] of [[0, 0, []], [1, 0, []], [1, 1, ["tag"]]]) {
      const { selected, stop } = invoke(kind, root, work, records);
      assert.equal(selected.kind === "refused" && selected.stop === stop, true);
      assert.deepEqual(Object.keys(selected), ["kind", "stop"]);
      assert.deepEqual(reads, prefix);
    }
    const { selected } = invoke(kind, root, 2, 1);
    assert.equal(selected.kind, "complete");
    assert.equal(selected.value.kind, kind);
    assert.equal(selected.value.root === root, true);
    assert.deepEqual(reads, ["tag", "root"]);
  }
  const { selected } = invoke("none", null, 1, 1);
  assert.equal(selected.kind, "complete");
  assert.deepEqual(selected.value, { kind: "none" });
  assert.deepEqual(reads, ["tag"]);
  const borrow = () => ({ kind: "complete", value: checked });
  const afterEdge = invoke("ready-default", typed, 2, 1, borrow);
  assert.equal(afterEdge.selected.kind === "complete" && afterEdge.selected.value.kind === "checked-default"
    && afterEdge.selected.value.root === checked, true);
  assert.deepEqual(reads, ["tag", "checked"]);
  const beforeEdge = invoke("ready-default", typed, 1, 1, borrow);
  assert.equal(beforeEdge.selected.kind === "refused" && beforeEdge.selected.stop === beforeEdge.stop, true);
  assert.deepEqual(reads, ["tag"]);
  const afterRead = invoke("ready-default", typed, 2, 1, meter => ({ kind: "refused", stop: chargeInstantiationWork(meter) }));
  assert.equal(afterRead.selected.kind === "refused" && afterRead.selected.stop === afterRead.stop, true);
  assert.deepEqual(reads, ["tag", "checked"]);
});

test("the published Typed chapter leaves actual unopened declarations and supplied defaults checked", async () => {
  const fixture = await loadFrontFixture();
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const root = "/project/node_modules/dependency";
  const module = fixture.moduleOf(fixture.packageOf(root), "index.ts");
  const source = 'import { choose } from "dependency"; '
    + "export function supplied(value:boolean):boolean { return choose(value, value); }";
  const input = analysisInput(fixture, "sdk-minimal", source, ["supplied"]);
  input.snapshot = fixture.projectSnapshot({ sourceFiles: { "main.ts": source },
    externalEntries: input.snapshot.contributions.externalEntries,
    libraries: [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }],
    extraFiles: { [root + "/package.json"]: JSON.stringify({ name: "dependency", version: "1.0.0", types: "index.ts" }) },
    otherPackages: [{ root, name: "dependency", modules: { "index.ts": ["source",
      "export function choose<T>(value:T, fallback:T=value):T { return fallback; } "
      + "export function latent(value:boolean):boolean { return value; }", false] } }] });
  const result = analyzeHostProgram(input);
  assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
  const chapter = result.value.modules.find(row => row.module === module);
  const initializer = chapter.bodies.find(row => row.tir.root.kind === "SourceFile");
  const selection = chapter.bodies.find(row => row.kind === "selected" && row.tir.params.length === 2);
  const unopened = initializer.tir.root.statements.nodes.find(slot => slot.node.name?.text === "latent");
  assert.equal(unopened.kind, "checked-declaration");
  assert.equal(selection.tir.params[1].initializer.kind, "checked-default");
  assert.equal(chapter.bodies.some(row => row.kind === "selected" && row.tir.body === unopened.node.tsonic.body), false);
  assert.equal(selection.tir.params[1].initializer.root.kind, "Identifier");
  assert.equal(selection.tir.params[1].initializer.root.text, "value");
});

test("the member selection key separates two selections that differ in any one field, and is total over lists with holes", () => {
  const owner = "D[M[P[p];m];owner]";
  const other = "D[M[P[p];m];other]";
  const body = "B[D[M[P[p];m];owner];function;0]";
  const endpoint = { declaration: owner, role: "advertised", signature: 0, body };
  const rigid = { kind: "rigid", parameter: typeParameterDeclaration(owner, 0) };
  const vector = changes => ({ classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [], ...changes });
  const accessor = { signature: 0, bindings: vector({}) };
  const base = { decision: { key: { kind: "text", value: "x" }, origins: [{ kind: "declared", declaration: owner }],
    selectedDeclarations: [owner], primary: owner, read: 0, write: 0, getter: null, setter: null, bindings: vector({}),
    location: { kind: "data", check: { kind: "none" }, receiver: "in-place" } }, getter: accessor, setter: null };
  const decisionChanges = [
    { key: { kind: "text", value: "y" } }, { key: { kind: "symbol", declaration: owner } },
    { key: { kind: "number", value: { numerator: 0n, denominator: 1n, negativeZero: false } } },
    { key: { kind: "number", value: { numerator: 0n, denominator: 1n, negativeZero: true } } },
    { origins: [] }, { origins: [{ kind: "declared", declaration: other }] }, { origins: [{ kind: "class-prototype", owner }] },
    { origins: [{ kind: "mapped", owner: { kind: "body", value: { body, node: 0 } }, key: { kind: "text", value: "x" } }] },
    { origins: [{ kind: "mapped", owner: { kind: "item", value: { owner, node: 0 } }, key: { kind: "text", value: "x" } }] },
    { selectedDeclarations: [] }, { selectedDeclarations: [other] }, { primary: null }, { read: null }, { read: 1 }, { write: null }, { write: 1 },
    { getter: endpoint }, { setter: endpoint }, { bindings: vector({ classBindings: [rigid] }) }, { bindings: vector({ methodBindings: [rigid] }) },
    { bindings: vector({ capturedBindings: [rigid] }) }, { bindings: vector({ selfBindings: [{ kind: "rigid", owner }] }) },
    { location: { kind: "accessor", receiver: "by-reference" } }, { location: { kind: "accessor", receiver: "in-place" } },
    { location: { kind: "data", check: { kind: "none" }, receiver: "by-reference" } },
    { location: { kind: "data", check: { kind: "required", failure: "unwind" }, receiver: "in-place" } },
    { location: { kind: "data", check: { kind: "required", failure: "abort" }, receiver: "in-place" } },
  ];
  const accessorChanges = [
    { signature: 1 }, { bindings: vector({ classBindings: [rigid] }) }, { bindings: vector({ methodBindings: [rigid] }) },
    { bindings: vector({ capturedBindings: [rigid] }) }, { bindings: vector({ selfBindings: [{ kind: "rigid", owner }] }) },
  ];
  const variants = [
    ...decisionChanges.map(change => ({ ...base, decision: { ...base.decision, ...change } })),
    ...accessorChanges.map(change => ({ ...base, getter: { ...accessor, ...change } })),
    { ...base, getter: null }, { ...base, setter: accessor }, { ...base, getter: null, setter: accessor },
  ];
  const keys = [base, ...variants].map(member => JSON.stringify(product.memberSelectionKey(member),
    (_name, value) => typeof value === "bigint" ? `${value}n` : value));
  assert.equal(new Set(keys).size, keys.length, "every one-field change gives a different key");
  assert.equal(keys.length, 1 + decisionChanges.length + accessorChanges.length + 3);
  assert.deepEqual(product.memberSelectionKey(structuredClone(base)), product.memberSelectionKey(base));
  const holes = structuredClone(base);
  holes.decision.origins = new Array(2);
  holes.decision.selectedDeclarations = new Array(1);
  holes.getter.bindings = vector({ classBindings: new Array(1) });
  const holed = product.memberSelectionKey(holes);
  assert.deepEqual(holed[0][1], [null, null]);
  assert.deepEqual(holed[0][2], [null]);
  assert.deepEqual(holed[6][1], [[null], [], [], []]);
  assert.equal(holed[6].length, 2);
});

after(async () => {
  try {
    const capture = await post("Profiler.takePreciseCoverage");
    const urls = new Set(runtimeFiles.map(path => pathToFileURL(path).href));
    const result = capture.result.filter(script => urls.has(script.url));
    const sources = [];
    for (const script of result) {
      const actual = await post("Debugger.getScriptSource", { scriptId: script.scriptId });
      sources.push({ scriptId: script.scriptId, url: script.url, text: actual.scriptSource });
    }
    await post("Profiler.stopPreciseCoverage");
    const raw = [{ ...capture, result, sources }];
    const report = checkCoverage({ canonical: realpathSync, readText: path => readFileSync(path, "utf8"), parse: parseSources,
      project: (url, text) => ({ path: fileURLToPath(url), text }) },
    [...runtimeFiles, resolve(repository, "packages/host/src/ir-tir/contract.ts")], raw);
    const directory = resolve(repository, ".temp/ir-tir-coverage");
    mkdirSync(directory, { recursive: true });
    writeFileSync(resolve(directory, "raw-v8.json"), `${JSON.stringify(raw)}\n`);
    writeFileSync(resolve(directory, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
    writeFileSync(resolve(directory, "source-inputs.json"), `${JSON.stringify(sourceFiles.map(path => ({ path,
      hash: createHash("sha256").update(readFileSync(resolve(repository, path))).digest("hex") })), null, 2)}\n`);
    assert.deepEqual(result.map(script => script.url).sort(), [...urls].sort(),
      "all current actual runtime owners need distinct source-identified raw V8 evidence");
    assert.equal(report.status, "passed", JSON.stringify(report.findings).slice(0, 6000));
    assert.equal(report.files.filter(file => file.status === "covered").length, productNames.length);
    assert.equal(report.files.filter(file => file.status === "not-applicable").length, 1);
    for (const file of report.files.filter(file => file.status === "covered")) {
      assert.equal(file.lines, 100, basename(file.path));
      assert.equal(file.branches, 100, basename(file.path));
      assert.equal(file.functions, 100, basename(file.path));
    }
  } finally { profiler.disconnect(); }
});
