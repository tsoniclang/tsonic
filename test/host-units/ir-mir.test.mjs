import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { Session } from "node:inspector";
import { basename, dirname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { serialize } from "node:v8";
import { after, before, test } from "node:test";
import { checkCoverage } from "../architecture/host/coverage.mjs";
import { parseSources } from "../architecture/host/import-graph.mjs";
import { hostCatalogue } from "../architecture/host/catalogue.mjs";
import { compileIsolated, isolationDeps } from "../architecture/host/isolation.mjs";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { nativeArrayInitialization } from "./fixtures/native-array-initialization.mjs";
import { nativeInt32Input } from "./fixtures/native-int32-input.mjs";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const tooling = process.env.TSONIC_HOST_TOOLING_ROOT ?? repository;
const quarantineRoots = JSON.parse(readFileSync(resolve(repository, "test/architecture/quarantine/areas.json"), "utf8")).areas.map(area => area.directory);
const names = ["index", "control", "completion", "constant-projection", "local-ownership",
  "operation-failure", "project-values", "storage-exposures"];
const runtimeFiles = names.map(name => resolve(repository, `packages/host/dist/ir-mir/${name}.js`));
const sourceFiles = [...names, "contract"].map(name => `packages/host/src/ir-mir/${name}.ts`);
const evidenceDirectory = resolve(repository, ".analysis/20261111-f-ir-mir/unit-proof");
const session = new Session();
const post = (method, parameters = {}) => new Promise((done, reject) => {
  session.post(method, parameters, (error, result) => error === null ? done(result) : reject(error));
});
let product;

before(async () => {
  assert.equal(process.env.TSONIC_TEST_ADMISSION !== undefined, true, "MIR cases require an actual aggregate guarded admission");
  mkdirSync(evidenceDirectory, { recursive: true });
  session.connect();
  await post("Debugger.enable");
  await post("Profiler.enable");
  await post("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
  product = await import("../../packages/host/dist/ir-mir/index.js");
});

const bodyIdentity = "B[D[M[P[p];m];run];function;0]";
const emptyValue = { body: bodyIdentity, bindings: { kind: "parametric" }, entries: [], locals: [], constants: [], places: [], blocks: [], result: 0 };
const nodeRef = { body: bodyIdentity, node: 0 };
const origin = { module: "M[P[p];m]", start: 0, length: 0, derived: [] };
const bindingVector = { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] };
const instance = { body: bodyIdentity, bindings: { kind: "parametric" } };
const site = { origin, tir: nodeRef };
const endpoint = { declaration: "D[M[P[p];m];run]", role: "advertised", signature: 0, body: bodyIdentity };
const apiEndpoint = { ...endpoint, role: "api-signature" };
const application = { candidate: 0, advertised: endpoint, api: apiEndpoint, bindings: bindingVector,
  implementationBindings: bindingVector, parameters: [], completion: { signature: 0, completion: 0, yielded: null, sent: null }, result: 0, activation: null };
const callee = { decision: application, activation: instance };
const indirectResolution = { decision: application, operand: nodeRef.node };
const member = { decision: { key: { kind: "text", value: "x" }, origins: [], selectedDeclarations: [], primary: null,
  read: 0, write: 0, getter: null, setter: null, bindings: bindingVector, location: { kind: "data", check: { kind: "none" }, receiver: "in-place" } }, getter: null, setter: null };
const operation = { decision: { kind: "selected", operation: { kind: "native-operator", operator: "+", carrier: "int32" }, operands: [0], result: 0, execution: { kind: "pure" } }, permissionScope: null };
const placeOperand = { kind: "place", place: 0 };
const constantOperand = { kind: "constant", constant: 0 };


function same(actual, expected, label) {
  comparison(actual, expected, isDeepStrictEqual(actual, expected), label);
}

function comparison(actual, expected, matches, label) {
  if (!matches) {
    const directory = mkdtempSync(resolve(evidenceDirectory, "comparison-"));
    const actualPath = resolve(directory, "actual.v8");
    const expectedPath = resolve(directory, "expected.v8");
    writeFileSync(actualPath, serialize(actual));
    writeFileSync(expectedPath, serialize(expected));
    label = `${label}; complete actual (node:v8): ${actualPath}; complete expected (node:v8): ${expectedPath}`;
  }
  assert.equal(matches, true, label);
}


test("MIR native array lowering reserves complete records before producing its graph", async () => {
  const { instanceKey } = await import("../../packages/host/dist/ir-types/index.js");
  const { resourceLimitDiagnostic } = await import("../../packages/host/dist/diag/index.js");
  const { ranged, empty, lower } = await nativeArrayInitialization();
  for (const tir of [ranged, empty]) {
    const lowered = lower(tir);
    assert.equal(lowered.kind, "ok", JSON.stringify(lowered.diagnostics));
    const body = lowered.value;
    const ranges = body.blocks.filter(({ terminator }) => terminator.kind === "array-start" && terminator.range !== null);
    assert.equal(ranges.length, tir === ranged ? 1 : 0);
    const parts = new Set(body.blocks.flatMap(block => block.tryPart === null ? [] : [block.tryPart]));
    const records = body.locals.length + body.constants.length + body.places.length + ranges.length
      + body.tryRegions.length + parts.size
      + body.blocks.reduce((sum, block) => sum + 1 + block.statements.length, 0);
    const key = instanceKey({ body: tir.body, bindings: tir.bindings });
    const unit = { request: { query: "mirBody", key }, position: { kind: "result" } };
    for (let maximum = 0; maximum < records; maximum += 1) {
      const diagnostic = resourceLimitDiagnostic({ owner: "lower-mir", limit: "lower-mir.maximumRecords", maximum,
        site: { kind: "source", origin: tir.root.origin }, unit });
      assert.deepEqual(lower(tir, maximum), { kind: "refused", diagnostics: [diagnostic] }, `lowering records ${maximum}/${records}`);
    }
    const exact = lower(tir, records);
    assert.equal(exact.kind, "ok", `lowering exact records ${records}`);
    assert.deepEqual(exact.value, body);
  }
});

test("MIR constant identity preserves authored tokens and distinct wide values", () => {
  const wide = 1n << 129n;
  const key = (token, value) => product.constantKeyOfMir(0, { kind: "literal", value: { kind: "bigint", token, value } });
  assert.equal(key("wide", wide), key("wide", wide));
  assert.notEqual(key("wide", wide), key("wide", -wide));
  assert.notEqual(key("wide", wide), key("other", wide));
  const rational = negativeZero => product.constantKeyOfMir(0, { kind: "literal",
    value: { kind: "number", token: "0", value: { numerator: 0n, denominator: 1n, negativeZero } } });
  assert.notEqual(rational(false), rational(true));
});

test("one MIR ordinal image follows all operand roles and restores actual switch order", async () => {
  const { accountFailure, chargeWork, remainingWork } = await import("../../packages/host/dist/dataflow/index.js");
  const { createInstantiationMeter } = await import("../../packages/host/dist/ir-program/work.js");
  const { createProjectionInventory, followingProjection, orderProjection, projectRead, projectRecord, projectRows } =
    await import("../../packages/host/dist/ir-program/program-values.js");
  const copies = value => ({ kind: "copied", value });
  const limits = { maximumWork: 100000, maximumCreatedRecords: 100000,
    typeExpansion: { maximumDepth: 8, maximumVisits: 16, maximumUnionMembers: 4, maximumIntersectionMembers: 4 } };
  const setup = bounded => {
    const meter = createInstantiationMeter(bounded);
    const scan = createProjectionInventory(meter, { parameterBinding: value => value, selfBinding: value => value },
      path => assert.fail(path), null);
    const ops = {
      read: build => projectRead(scan, build), record: (fields, build) => projectRecord(scan, fields, build),
      rows: (source, row) => projectRows(scan, source, row),
      orderedRows: (source, row, compare) => followingProjection(projectRows(scan, source, row),
        rows => orderProjection(scan, rows, compare)),
      work: count => { const stop = meter.failure ?? chargeWork(meter.account, count); return stop === null ? null : { kind: "refused", stop }; },
      type: type => type + 10, member: copies, instance: copies, operation: copies, callee: copies, indirectCallee: copies,
    };
    let missing = 0;
    const ordinals = rows => product.projectMirConstantOrdinals(compare => orderProjection(scan, rows, compare), ops, () => {
      missing += 1;
      return { owner: "ir-mir", query: null, origin: null, message: "A constant use has no admitted ordinal image." };
    });
    return { meter, ops, ordinals, missingReads: () => missing };
  };
  const first = { kind: "literal", value: { kind: "boolean", value: false } };
  const second = { kind: "literal", value: { kind: "boolean", value: true } };
  const rows = [{ id: 0, type: 2, value: first, key: product.constantKeyOfMir(2, first) },
    { id: 1, type: 1, value: second, key: product.constantKeyOfMir(1, second) }];
  const oldFirst = constantOperand;
  const oldSecond = { kind: "constant", constant: 1 };
  const finalFirst = oldSecond;
  const finalSecond = oldFirst;
  const switchUses = { ...site, kind: "switch", operand: oldFirst, targets: [{ constant: 0, target: 2 }, { constant: 1, target: 3 }],
    otherwise: 4, step: null };
  const switchImage = { ...switchUses, operand: finalFirst, targets: [{ constant: 0, target: 3 }, { constant: 1, target: 2 }] };
  const run = bounded => {
    const reads = [];
    const targets = [];
    for (const [ordinal, target] of switchUses.targets.entries())
      Object.defineProperty(targets, ordinal, { get() { reads.push(ordinal); return target; } });
    const { meter, ops, ordinals } = setup(bounded);
    const image = ordinals(rows.slice());
    const result = image.kind === "refused" ? image : product.projectMirValues(ops, image.value.constantOf).terminator(
      () => ({ ...switchUses, targets }), "switch");
    return { result, reads, meter };
  };
  const needed = { ...limits, maximumWork: 40 + rows[0].key.length + rows[1].key.length, maximumCreatedRecords: 14 };
  const exact = run(needed);
  same(exact.result, copies(switchImage), "exact ConstId switch association and original block targets");
  assert.deepEqual(exact.reads, [0, 1]);
  assert.equal(remainingWork(exact.meter.account), 0);
  assert.equal(exact.meter.created, needed.maximumCreatedRecords);
  for (const field of ["maximumWork", "maximumCreatedRecords"]) {
    for (let maximum = 0; maximum < needed[field]; maximum += 1) {
      const cut = run({ ...needed, [field]: maximum });
      assert.equal(cut.result.kind, "refused");
      assert.equal(cut.result.stop === (cut.meter.failure ?? accountFailure(cut.meter.account)), true);
      assert.deepEqual(cut.reads, exact.reads.slice(0, cut.reads.length));
      if (field === "maximumCreatedRecords" && maximum === 12) assert.deepEqual(cut.reads, [0]);
    }
  }
  const { ops, ordinals, missingReads } = setup(limits);
  const image = ordinals(rows.slice());
  same(image.value.constants, [{ id: 0, type: 1, value: second }, { id: 1, type: 2, value: first }], "dense final table");
  same(ordinals([rows[1], rows[0]]).value.constants, image.value.constants, "already canonical input");
  assert.deepEqual(ordinals([rows[0], { ...rows[0], id: 1 }]).value.constants.map(row => row.id), [0, 1],
    "malformed equal keys are never silently coalesced");
  assert.equal(image.value.constantOf(1), 0);
  assert.equal(missingReads(), 0);
  assert.throws(() => image.value.constantOf(2), { message: "A constant use has no admitted ordinal image." });
  assert.equal(missingReads(), 1);
  assert.throws(() => ordinals([rows[0], { ...rows[1], id: 0 }]),
    { message: "A constant ordinal is published more than once." });
  const values = product.projectMirValues(ops, image.value.constantOf);
  for (const kind of ["place", "checked"]) {
    const base = { kind, place: 1, tir: nodeRef, projection: { kind: "index", operand: oldFirst } };
    same(values.placeBase(() => base), copies({ ...base, projection: { kind: "index", operand: finalFirst } }), kind);
  }
  const field = { kind: "place", place: 1, tir: nodeRef, projection: { kind: "field", member } };
  same(values.placeBase(() => field), copies(field), "already selected field authority");
  for (const base of [{ kind: "local", local: 0 }, { kind: "static", definition: endpoint.declaration },
    ...[{ kind: "deref" }, { kind: "refined" }, { kind: "capture", index: 0 }, { kind: "element", index: 1 }]
      .map(projection => ({ ...field, projection }))]) assert.equal(values.placeBase(() => base).value === base, true);
  function assign(value, expected) {
    const statement = { ...site, kind: "assign", place: 1, value, step: null };
    same(values.statement(() => statement, "statement"), copies({ ...statement, value: expected }), value.kind);
  }
  assign({ kind: "use", operand: oldFirst }, { kind: "use", operand: finalFirst });
  assign({ kind: "unary", operation, operand: oldFirst }, { kind: "unary", operation, operand: finalFirst });
  assign({ kind: "binary", operation, left: oldFirst, right: oldSecond },
    { kind: "binary", operation, left: finalFirst, right: finalSecond });
  assign({ kind: "convert", operation, operand: oldFirst, to: 1 }, { kind: "convert", operation, operand: finalFirst, to: 11 });
  assign({ kind: "address-of", place: 0, type: 1 }, { kind: "address-of", place: 0, type: 11 });
  const closure = { kind: "closure", instance, captures: [] };
  assign(closure, closure);
  for (const kind of ["array", "tuple", "fixed-array"]) {
    assign({ kind: "aggregate", type: 2, aggregate: { kind, elements: [oldSecond, placeOperand, oldFirst] } },
      { kind: "aggregate", type: 12, aggregate: { kind, elements: [finalSecond, placeOperand, finalFirst] } });
  }
  for (const kind of ["object", "record"]) {
    assign({ kind: "aggregate", type: 2, aggregate: { kind, fields: [{ member, value: oldFirst }] } },
      { kind: "aggregate", type: 12, aggregate: { kind, fields: [{ member, value: finalFirst }] } });
  }
  for (const kind of ["storage-live", "storage-dead"]) {
    const statement = { ...site, kind, local: 1 };
    assert.equal(values.statement(() => statement, "storage").value === statement, true);
  }
  const unwind = { kind: "escape" };
  const indirect = { kind: "indirect", resolution: indirectResolution, operand: oldSecond };
  const args = [{ kind: "value", passing: "move", operand: oldFirst }, { kind: "omitted" }, { kind: "place", passing: "byref-readwrite", place: 1 }];
  const call = { ...site, kind: "call", callee: indirect, receiver: oldFirst, arguments: args, destination: 1, next: 2, unwind, step: null };
  same(values.terminator(() => call, "call"), copies({ ...call, callee: { ...indirect, operand: finalSecond }, receiver: finalFirst,
    arguments: [{ ...args[0], operand: finalFirst }, args[1], args[2]] }), "call receiver, indirect callee and actual argument order");
  for (const selected of [{ kind: "direct", resolution: callee }, { kind: "body", instance, captures: [], completion: "immediate" }]) {
    const direct = { ...call, callee: selected, receiver: null, arguments: [] };
    same(values.terminator(() => direct, "call"), copies(direct), selected.kind);
  }
  const common = { ...site, destination: 1, resume: 2, unwind, step: null };
  for (const [source, expected] of [
    [{ ...site, kind: "invoke", operation, operands: [oldFirst, oldSecond], destination: 1, next: 2, unwind, step: null },
      { operands: [finalFirst, finalSecond] }],
    [{ ...common, kind: "await", route: "native-promise", operand: oldFirst }, { operand: finalFirst }],
    [{ ...common, kind: "yield", operand: oldFirst, return: { destination: 2, target: 3 } }, { operand: finalFirst }],
    [{ ...common, kind: "yield", operand: null, return: { destination: 2, target: 3 } }, {}],
    [{ ...common, kind: "delegate", iterator: oldSecond, return: { destination: 2, target: 3 } }, { iterator: finalSecond }],
    [{ ...site, kind: "return", value: oldFirst }, { value: finalFirst }],
    [{ ...site, kind: "return", value: null }, {}],
    [{ ...site, kind: "throw", operand: oldSecond, unwind }, { operand: finalSecond }],
  ]) same(values.terminator(() => source, source.kind), copies({ ...source, ...expected }), source.kind);
  for (const term of [{ ...site, kind: "goto", target: 2 }, { ...site, kind: "check", place: 1, next: 2, unwind },
    { ...site, kind: "unreachable" }]) assert.equal(values.terminator(() => term, term.kind).value === term, true);
});

test("MIR public index has exactly the current execution and projection ports", () => {
  same(Object.keys(product).sort(), ["constantKeyOfMir", "isMirCompletionControl", "localOwnershipOfMir", "mirDispatchRoleOf", "mirInvocationFailureOf", "prepareMirExecutionGraph",
    "projectMirConstantOrdinals", "projectMirValues", "transferMirCompletion", "visitMirControlEdges",
    "visitMirStorageExposures"],
  "exact public value inventory");
});

test("MIR storage modes retain one ownership projection", () => {
  for (const [mode, ownership] of [["local", "body"], ["by-value", "body"], ["move", "body"], ["captured-value", "body"],
    ["byref-readonly", "external"], ["byref-readwrite", "external"], ["byref-writeonly-must-init", "external"],
    ["borrow-shared", "external"], ["borrow-mut", "external"], ["captured-location", "external"], [null, "undecided"]]) {
    assert.equal(product.localOwnershipOfMir(mode), ownership);
  }

});


test("MIR constant identity separates the exact producer contexts", () => {
  const values = [
    { context: "enum-member", member: "D[M[P[p];m];Code/Next]", bindings: instance.bindings },
    ...["fixed-array-extent", "compile-time"].map(context => ({ initializer: instance, context })),
  ].map(reference => product.constantKeyOfMir(0, { kind: "constant", reference }));
  assert.equal(new Set(values).size, 3, "MIR interning consumes the canonical context-bearing reference identity");
});


test("MIR projects the same ordered suspension successors without reading an unrequested destination", () => {
  const terminator = { ...site, kind: "yield", step: null, operand: null, destination: 0, resume: 1,
    return: { destination: 2, target: 3 }, unwind: { kind: "handler", exception: 4, target: 5 } };
  const selected = terminator;
  for (const stoppedAt of ["resume", "suspension-return"]) {
    const stop = { kind: "transfer-refused", stoppedAt };
    const seen = [];
    const result = product.visitMirControlEdges({ ...selected,
      get return() {
        assert.notEqual(stoppedAt, "resume", "consumer return read after resume transfer refused");
        return selected.return;
      },
      get unwind() { assert.fail("unwind read after suspension transfer refused"); },
    }, { kind: "edges", admit: () => null, visit: kind => {
      seen.push(kind);
      return kind === stoppedAt ? stop : null;
    } });
    assert.equal(result, stop);
    assert.deepEqual(seen, stoppedAt === "resume" ? ["resume"] : ["resume", "suspension-return"]);
  }
  const edges = [];
  assert.equal(product.visitMirControlEdges(selected, { kind: "edges", admit: () => null,
    visit: (kind, target, destination) => { edges.push([kind, target, destination]); return null; } }), null);
  assert.deepEqual(edges, [["resume", 1, 0], ["suspension-return", 3, 2], ["unwind", 5, 4]]);
  const reject = () => { assert.fail("A destination is not part of a target-only projection."); };
  Object.defineProperty(selected, "destination", { get: reject });
  Object.defineProperty(selected.return, "destination", { get: reject });
  Object.defineProperty(selected.unwind, "exception", { get: reject });
  for (let maximum = 0; maximum <= edges.length; maximum += 1) {
    const refusal = { kind: "work-stop", maximum };
    const targets = [];
    let admitted = 0;
    const result = product.visitMirControlEdges(selected, { kind: "targets", admit: () => admitted++ === maximum ? refusal : null,
      visit: target => { targets.push(target); return null; } });
    assert.equal(result, maximum < edges.length ? refusal : null);
    assert.deepEqual(targets, [1, 3, 5].slice(0, maximum));
    assert.equal(admitted, Math.min(maximum + 1, edges.length));
  }
});

test("MIR storage exposure admits actual call operands and preserves the original early stop", () => {
  const body = { ...emptyValue, blocks: [{ id: 0, ...site, statements: [], terminator: {
    ...site, kind: "call", callee: { kind: "direct", resolution: callee }, receiver: null,
    arguments: [{ kind: "place", passing: "borrow-shared", place: 0 }], destination: null,
  } }] };
  const visited = [];
  const visitor = { admit: () => null, address: place => { visited.push(place); return null; },
    capture: () => assert.fail("an ordinary call is not a closure capture") };
  assert.equal(product.visitMirStorageExposures(body, visitor), null);
  assert.deepEqual(visited, [body.blocks[0].terminator.arguments[0].place]);

  const counter = { admitted: 0 };
  const stop = { kind: "resource-limit" };
  const original = body.blocks[0].terminator;
  const guarded = { ...body, blocks: [{ ...body.blocks[0], terminator: { ...original,
    arguments: [{ get kind() { assert.fail("the first refused operand is not read"); } }] } }] };
  assert.equal(product.visitMirStorageExposures(guarded, {
    ...visitor, admit: () => counter.admitted++ === 1 ? stop : null,
  }) === stop, true);
  assert.deepEqual(visited, [0]);
});

test("a bound receiver call uses its native applied formal for the physical argument", async () => {
  const fixture = await loadFrontFixture();
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  for (const [formal, source, conversion] of [["T", "other", null], ["number", "other", "integer-to-float"], ["number", "1.25", "literal-fit"]]) {
    const library = fixture.sdk.barebonesLibContent.replace("length: number;", `length: number; choose(input: ${formal}): T;`);
    const input = await nativeInt32Input(fixture, `export function run(values: Native[], other: Native): Native { return values.choose(${source}); }`,
      true, ["run"], {}, [{ name: "lib.es5.d.ts", text: library }]);
    const published = analyzeHostProgram(input);
    assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
    const chapter = published.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const caller = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";run]"));
    const call = caller.mir.blocks.find(block => block.terminator.kind === "call").terminator;
    const decision = call.callee.resolution.decision;
    const mapping = decision.parameters[0];
    const parameter = published.value.index.types.signatures[decision.completion.signature].parameters[0];
    assert.equal(mapping.kind, conversion === null ? "argument" : "converted-argument");
    if (conversion !== null) {
      assert.equal(mapping.conversion.kind, conversion);
      assert.equal(mapping.conversion.to, parameter.type);
    }
    assert.equal(call.receiver.kind, "place");
    assert.equal(call.arguments[0].operand.kind, "place");
    assert.equal(caller.mir.places[call.arguments[0].operand.place].storage, parameter.type);
  }
});

const dependencyNames = ["ids", "diag", "ir-types", "ir-hir", "ir-infer", "ir-tir", "step"];
const interfaceSources = ["ids/contract", "ids/index", "diag/contract", "diag/index", "ir-types/contract", "ir-types/index", "ir-hir/contract", "ir-hir/index", "ir-infer/contract", "ir-infer/index", "ir-tir/contract", "ir-tir/index"]
  .map(name => `packages/host/src/${name}.ts`);

test("MIR complete module isolates against real original public dependency values and actual strict declaration closure", async () => {
  const deps = isolationDeps(tooling, quarantineRoots);
  const available = dependencyNames.flatMap(name => deps.enumerate(resolve(repository, `packages/host/src/${name}`)))
    .filter(path => path.endsWith(".ts")).map(path => relative(repository, path).split("\\").join("/")).sort();
  const sources = new Map(available.map(path => [path, readFileSync(resolve(repository, path), "utf8")]));
  const graph = await deps.graph(sources);
  const adjacency = new Map(available.map(path => [path, []]));
  for (const edge of graph) if (edge.target !== null) adjacency.get(edge.source).push(edge.target);
  const closure = new Set(interfaceSources);
  for (const path of closure) {
    assert.equal(adjacency.has(path), true, `actual accepted dependency source is required: ${path}`);
    for (const target of adjacency.get(path)) closure.add(target);
  }
  const report = await compileIsolated(deps, hostCatalogue.find(module => module.name === "ir-mir"), {
    root: repository, sourceFiles, interfaceSources, declarationSources: [...closure].sort(), outputDirectory: ".temp/ir-mir-isolation",
  });
  writeFileSync(resolve(evidenceDirectory, "isolation.json"), `${JSON.stringify(report, null, 2)}\n`);
  assert.equal(report.status, "passed", JSON.stringify(report.findings).slice(0, 6000));
  same(report.sourceInventory.map(item => relative(repository, item.path)).sort(), [...sourceFiles, ...closure].sort(), "complete real source provenance");
  assert.equal(report.loadedInventory.length > sourceFiles.length, true, "nonempty actual language and public dependency declarations");
  assert.equal(report.loadedInventory.every(path => report.expectedInventory.includes(path)), true, "no implicit peer source or private declaration fallback");
  for (const path of interfaceSources) assert.equal(report.provenance.some(item => item.source === resolve(repository, path)), true, `real interface producer ${path}`);
});

test("MIR actual fresh public declarations accept control ports and reject the removed forms", () => {
  const deps = isolationDeps(tooling, quarantineRoots);
  const parent = resolve(repository, ".temp/ir-mir-consumer");
  mkdirSync(parent, { recursive: true });
  const stage = mkdtempSync(resolve(parent, "case-"));
  const declarations = [];
  for (const name of ["ir-mir", ...dependencyNames]) {
    const original = resolve(repository, `packages/host/dist/${name}`);
    for (const path of deps.enumerate(original).filter(path => path.endsWith(".d.ts"))) {
      const destination = resolve(stage, name, relative(original, path));
      mkdirSync(dirname(destination), { recursive: true });
      copyFileSync(path, destination);
      declarations.push(destination);
    }
  }
  writeFileSync(resolve(stage, "package.json"), '{"type":"module","private":true}\n');
  const positive = resolve(stage, "positive.mts");
  writeFileSync(positive, `import * as Mir from "./ir-mir/index.js";
import { encodePackageId, encodeModuleId, encodeDefId, encodeBodyId, nodeId, blockId, tyId } from "./ids/index.js";
import type { MirBody } from "./ir-mir/contract.js";
const module = encodeModuleId({ package: encodePackageId("p"), path: "m" });
const definition = encodeDefId({ module, segments: [{ name: "run", ordinal: 0 }] });
const identity = encodeBodyId({ owner: definition, role: "function", ordinal: 0 });
const origin = { module, start: 0, length: 0, derived: [] };
export const body: MirBody = { body: identity, bindings: { kind: "parametric" }, entries: [{ provided: 0, block: blockId(0) }],
  locals: [], constants: [], places: [], tryRegions: [], result: tyId(0),
  blocks: [{ origin, tir: { body: identity, node: nodeId(0) }, id: blockId(0), tryPart: null, statements: [],
    terminator: { origin, tir: { body: identity, node: nodeId(1) }, kind: "return", value: null } }] };
const visit: import("./ir-mir/contract.js").VisitMirControlEdges = Mir.visitMirControlEdges;
void visit(body.blocks[0]!.terminator, { kind: "targets", admit: () => null, visit: target => { void target; return null; } });
`);
  const expected = [];
  const files = [positive];
  const legacy = resolve(stage, "removed-call.mts");
  writeFileSync(legacy, 'import { verifyMir } from "./ir-mir/index.js";\nexport type Removed = typeof verifyMir;\n');
  files.push(legacy);
  expected.push({ file: "removed-call.mts", line: 1, column: 10, code: 2305 });
  const dropped = "dropped-edge-stop.mts";
  writeFileSync(resolve(stage, dropped), `import type { MirControlProjection } from "./ir-mir/contract.js";\nconst wrong: Extract<MirControlProjection<{ readonly kind: "stopped" }>, { kind: "edges" }>["visit"] = () => {};\nvoid wrong;\n`);
  files.push(resolve(stage, dropped));
  expected.push({ file: dropped, line: 2, column: 7, code: 2322 });
  const config = resolve(stage, "tsconfig.json");
  writeFileSync(config, JSON.stringify({ compilerOptions: { strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true,
    noUnusedLocals: true, noUnusedParameters: true, noImplicitReturns: true, noFallthroughCasesInSwitch: true, noEmit: true,
    skipLibCheck: false, target: "es2022", lib: ["es2022"], module: "nodenext", moduleResolution: "nodenext", types: [] }, files }));
  const result = spawnSync(process.execPath, [deps.compiler, "--project", config, "--listFiles", "--pretty", "false"], {
    cwd: stage, encoding: "utf8", timeout: 90_000, maxBuffer: 4_194_304,
  });
  assert.equal(result.error === undefined && result.signal === null, true, "actual strict consumer terminated normally");
  const output = `${result.stdout}${result.stderr}`;
  writeFileSync(resolve(stage, "diagnostics.log"), output);
  const actual = [...output.matchAll(/^(.+)\((\d+),(\d+)\): error TS(\d+):/gmu)].map(match => ({ file: relative(stage, resolve(stage, match[1])),
    line: Number(match[2]), column: Number(match[3]), code: Number(match[4]) }));
  const ordering = (left, right) => left.file < right.file ? -1 : left.file > right.file ? 1 : left.line - right.line || left.column - right.column || left.code - right.code;
  same(actual.sort(ordering), expected.sort(ordering), "complete independently pinned consumer diagnostic vector; positive source clean");
  assert.equal(result.status, 1, "only the exact authored negative declarations fail");
  const loaded = result.stdout.split(/\r?\n/u).filter(isAbsolute).map(path => realpathSync(path));
  const permitted = new Set([...files, ...declarations, ...deps.platform.language].map(path => realpathSync(path)));
  assert.equal(loaded.length > files.length, true, "actual fresh declaration and compiler inventory");
  assert.equal(loaded.every(path => permitted.has(path)), true, "strict consumer cannot reach peer source, workspace node_modules or fake public indices");
  writeFileSync(resolve(evidenceDirectory, "consumer.json"), `${JSON.stringify({ stage, expected, actual, loaded, sourceFiles: files,
    declarations: declarations.map(path => ({ path, hash: createHash("sha256").update(readFileSync(path)).digest("hex") })) }, null, 2)}\n`);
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
    [...runtimeFiles, resolve(repository, "packages/host/src/ir-mir/contract.ts")], raw);
    writeFileSync(resolve(evidenceDirectory, "raw-v8.json"), `${JSON.stringify(raw)}\n`);
    writeFileSync(resolve(evidenceDirectory, "coverage.json"), `${JSON.stringify(report, null, 2)}\n`);
    writeFileSync(resolve(evidenceDirectory, "source-inputs.json"), `${JSON.stringify(sourceFiles.map(path => ({ path,
      hash: createHash("sha256").update(readFileSync(resolve(repository, path))).digest("hex") })), null, 2)}\n`);
    assert.deepEqual(result.map(script => script.url).sort(), [...urls].sort(),
      "every runtime owner needs distinct source-identified raw evidence");
    assert.equal(report.status, "passed", JSON.stringify(report.findings).slice(0, 6000));
    assert.equal(report.files.filter(file => file.status === "covered").length, runtimeFiles.length);
    assert.equal(report.files.filter(file => file.status === "not-applicable").length, 1, "only the actual type-only contract is N/A");
    for (const file of report.files.filter(file => file.status === "covered")) {
      assert.equal(file.lines, 100, basename(file.path));
      assert.equal(file.branches, 100, basename(file.path));
      assert.equal(file.functions, 100, basename(file.path));
    }
  } finally { session.disconnect(); }
});
