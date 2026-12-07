import { typeParameterDeclaration } from "./fixtures/type-parameter-declarations.mjs";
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
import { runCase } from "../host-cases/case.mjs";
import { checkCoverage } from "../architecture/host/coverage.mjs";
import { parseSources } from "../architecture/host/import-graph.mjs";
import { hostCatalogue } from "../architecture/host/catalogue.mjs";
import { compileIsolated, isolationDeps } from "../architecture/host/isolation.mjs";
import { checkedIntegerLaw, nativeFactsFixture } from "./fixtures/native-facts.mjs";
import { analysisInput } from "./fixtures/front/analysis-input.mjs";
import { loadFrontFixture } from "./fixtures/front/checked-module.mjs";
import { checkNativeArrayVerification, nativeArrayInitialization } from "./fixtures/native-array-initialization.mjs";
import { nativeInt32Input } from "./fixtures/native-int32-input.mjs";
import { selectedMirOwner } from "./fixtures/front/selected-mir.mjs";

test("staged native array verification rejects an incomplete or crossed backing", checkNativeArrayVerification);

test("decoded MIR iterator callees preserve each actual method but cannot execute at another call site", async () => {
  const { selected, lower } = await selectedMirOwner(`
    interface Value {done:false; value:boolean} interface End {done:true; value:undefined}
    interface Cursor {next():Value|End; return?():End} interface Stream {[Symbol.iterator]():Cursor}
    export function consume(stream:Stream):boolean {for(const value of stream){return value;} return false;}
    function echo(flag:boolean):boolean {return flag;}
    export function plain(flag:boolean):boolean {return echo(flag);}
  `, ["consume", "plain"]);
  const loop = selected("consume").root.statements.nodes.find(row => row.kind === "ForOfStatement");
  assert.equal(loop.tsonic.role, "iterator");
  const { body, context } = lower("plain");
  const block = body.blocks.find(row => row.terminator.kind === "call");
  assert.equal(block.terminator.callee.kind, "direct");
  for (const role of ["acquire", "next", "close"]) {
    const calls = loop.tsonic.calls;
    const selection = role === "close" ? calls.close.call : calls[role];
    const callee = { kind: "iterator", role, selection };
    const crossed = { ...body, blocks: body.blocks.map(row => row === block ? { ...row, terminator: { ...row.terminator, callee } } : row) };
    const text = product.printMir(crossed);
    const decoded = product.parseMir(text);
    assert.equal(decoded.kind, "parsed");
    assert.equal(product.printMir(decoded.value), text);
    assert.deepEqual(decoded.value.blocks[block.id].terminator.callee, callee);
    const result = product.verifyMir(decoded.value, context);
    assert.equal(result.kind, "complete");
    assert.equal(result.violations.some(row => row.rule === "operation-selected" && row.site.block === block.id), true, role);
  }
});

test("iterator methods and result getters require their own successful producer across equal-typed nested loops", async () => {
  const owner = await selectedMirOwner(`
    interface Value {get done():false; get value():boolean} interface End {done:true; value:undefined}
    interface Cursor {next():Value; return():End} interface Stream {[Symbol.iterator]():Cursor}
    export function pair(left:Stream,right:Stream,flag:boolean):boolean {
      for (const first of left) { for (const second of right) { return flag; } } return flag;
    }`, ["pair"]);
  const context = owner.verification("pair");
  const tir = context.source;
  const [outer, returned] = tir.root.statements.nodes;
  const [inner] = outer.statement.statements.nodes;
  assert.equal(outer.tsonic.role, "iterator");
  assert.equal(inner.tsonic.role, "iterator");
  const locals = tir.params.map((formal, index) => {
    const { local, passing } = formal.tsonic;
    return { id: index, storage: tir.locals[local.local].storage, role: { kind: "parameter", index },
      mode: passing, source: local, origin: formal.origin };
  });
  const places = locals.map(local => ({ id: local.id, storage: local.storage, base: { kind: "local", local: local.id }, origin: local.origin }));
  const blocks = [];
  const site = node => ({ tir: { body: tir.body, node: node.id }, origin: node.origin });
  const emit = (loop, role, receiver) => {
    const selection = typeof role !== "string" ? loop.tsonic.calls.reads.find(read => read.arm === role.arm && read.member === role.member).getter
      : role === "close" ? loop.tsonic.calls.close.call : loop.tsonic.calls[role];
    const storage = context.types.signatures[selection.signature].result;
    const destination = role === "close" ? null : places.length;
    if (destination !== null) {
      locals.push({ id: destination, storage, role: { kind: "temporary" }, mode: "local", source: null, origin: loop.origin });
      places.push({ id: destination, storage, base: { kind: "local", local: destination }, origin: loop.origin });
    }
    const id = blocks.length;
    const statements = destination === null ? [] : [{ ...site(loop), kind: "storage-live", local: destination }];
    blocks.push({ id, ...site(loop), statements, terminator: { ...site(loop), kind: "call", callee: { kind: "iterator", role, selection },
      receiver: { kind: "place", place: receiver }, arguments: [], destination, next: id + 1, unwind: { kind: "escape" }, step: null } });
    return destination;
  };
  const outerCursor = emit(outer, "acquire", 0);
  const outerResult = emit(outer, "next", outerCursor);
  const innerCursor = emit(inner, "acquire", 1);
  const innerResult = emit(inner, "next", innerCursor);
  const done = { arm: 0, member: "done" };
  const value = { arm: 0, member: "value" };
  emit(inner, done, innerResult);
  emit(inner, value, innerResult);
  emit(inner, "close", innerCursor);
  emit(outer, "close", outerCursor);
  blocks.push({ ...site(returned), id: blocks.length, statements: [],
    terminator: { ...site(returned), kind: "return", value: { kind: "place", place: 2 } } });
  const image = { body: tir.body, bindings: tir.bindings, result: tir.completion, locals, places, constants: [], blocks,
    entries: [{ provided: 3, block: 0 }] };
  assert.equal(places[innerCursor].storage, places[outerCursor].storage);
  const verify = candidate => {
    const parsed = product.parseMir(product.printMir(candidate));
    assert.equal(parsed.kind, "parsed");
    const result = product.verifyMir(parsed.value, context);
    assert.equal(result.kind, "complete");
    return result.violations;
  };
  assert.deepEqual(verify(image), []);
  for (const [id, peer] of [[0, 1], [2, 0]]) {
    const crossed = blocks.map(row => row.id !== id ? row : { ...row,
      terminator: { ...row.terminator, receiver: { kind: "place", place: peer } } });
    assert.equal(verify({ ...image, blocks: crossed }).some(row => row.rule === "operation-selected" && row.site.block === id), true,
      `authored iterable at block ${id}`);
  }
  for (const [id, peer] of [[1, innerCursor], [3, outerCursor], [4, outerResult], [5, outerResult], [6, outerCursor], [7, innerCursor]]) {
    const crossed = blocks.map(row => row.id !== id ? row : { ...row,
      terminator: { ...row.terminator, receiver: { kind: "place", place: peer } } });
    assert.equal(verify({ ...image, blocks: crossed }).some(row => row.rule === "call-receiver-exact" && row.site.block === id), true, `role at block ${id}`);
  }
  const replace = { ...site(inner), kind: "assign", place: innerCursor, value: { kind: "use", operand: { kind: "place", place: outerCursor } }, step: null };
  const overwritten = blocks.map(row => row.id === 3 ? { ...row, statements: [...row.statements, replace] } : row);
  assert.equal(verify({ ...image, blocks: overwritten }).some(row => row.rule === "receiver-stable" && row.site.block === 2), true);
  const duplicate = blocks.map(row => row.id === 2 ? { ...row, ...site(outer),
    terminator: { ...row.terminator, ...site(outer), callee: blocks[0].terminator.callee } } : row);
  const missing = verify({ ...image, blocks: duplicate });
  assert.equal(missing.some(row => row.rule === "effect-site-unique" && row.site.block === 2), true);
  assert.equal(missing.some(row => row.rule === "call-receiver-exact" && row.site.block === 3), true);
  for (const [id, consumer] of [[0, 1], [2, 3], [3, 4]]) {
    const converged = blocks.map(row => row.id !== id ? row : { ...row,
      terminator: { ...row.terminator, unwind: { kind: "handler", target: consumer, exception: null } } });
    assert.equal(verify({ ...image, blocks: converged }).some(row => row.rule === "call-receiver-exact" && row.site.block === consumer),
      true, `failed iterator producer at block ${id}`);
  }
  for (const role of [value, { ...done, arm: 1 }, { ...done, arm: -0 }]) {
    const wrong = blocks.map(row => row.id !== 4 ? row : { ...row, terminator: { ...row.terminator,
      callee: { ...row.terminator.callee, role } } });
    assert.equal(verify({ ...image, blocks: wrong }).some(issue => issue.rule === "operation-selected" && issue.site.block === 4), true);
  }
});

test("MIR stages a native array through its actual extent, allocation and completion boundaries", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { instanceKey, internType, viewTypes } = await import("../../packages/host/dist/ir-types/index.js");
  const { lowerToMir } = await import("../../packages/host/dist/lower-mir/index.js");
  const { lowerMirDeps } = await import("../../packages/host/dist/pipeline/lower-mir-step.js");
  const fixture = await loadFrontFixture();
  const input = await nativeInt32Input(fixture, `
    export function caught(values: Native[], tail: Native): Native {
      try { return [0, ...values, tail].length; }
      catch (error) { return tail; }
    }
    export function carried(values: Native[], tail: Native): Native {
      try { return [0, ...values, tail].length; }
      finally { tail = tail; }
    }
    export function empty(): Native[] { return []; }
  `, true, ["caught", "carried", "empty"]);
  const prefixes = [];
  for (const extentFailure of ["abort", "unwind"]) {
    const original = input.snapshot.nativeFacts;
    const selectedNativeFacts = { ...original,
      arrayConstruction: { kind: "exact-length", extentFailure, rangeCopy: "contiguous" },
      arrayExtents: original.arrayExtents.map(row => row.carrier === "array" ? { ...row, result: "int32" } : row) };
    const selected = { ...input, snapshot: { ...input.snapshot, nativeFacts: selectedNativeFacts } };
    const checked = captureSourceBarrier(selected);
    assert.equal(checked.kind, "ok", JSON.stringify(checked.diagnostics));
    const typed = typeSourceBarrier(selected, checked.value, createAccount(input.limits.dataflow));
    assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
    let staged;
    let types;
    if (extentFailure === "abort") {
      const publication = analyzeHostProgram(selected);
      assert.equal(publication.kind, "ok", JSON.stringify(publication.diagnostics));
      types = publication.value.index.types;
      const chapter = publication.value.modules.find(row => row.module === input.snapshot.entryPoint);
      staged = chapter.bodies.filter(row => row.kind === "selected" && row.mir.blocks.some(block => block.terminator.kind === "array-start"));
    } else {
      const interner = checked.value.types;
      const defs = { completionSelector: internType(interner, { kind: "primitive", primitive: "int32" }),
        exceptionStorage: internType(interner, { kind: "intrinsic", intrinsic: "unknown" }) };
      types = viewTypes(interner);
      staged = [];
      for (const [key, { provided }] of typed.value.required.entriesByInstance) {
        const tir = typed.value.bodies.get(key);
        assert.equal(tir !== undefined, true, key);
        const unit = { request: { query: "mirBody", key }, position: { kind: "result" } };
        const lowered = lowerToMir(lowerMirDeps({ defs, interner, lowering: input.limits.lowering }, unit), tir, [], provided);
        assert.equal(lowered.kind, "ok", JSON.stringify(lowered.diagnostics));
        if (lowered.value.blocks.some(block => block.terminator.kind === "array-start"))
          staged.push({ instance: { body: tir.body, bindings: tir.bindings }, tir, mir: lowered.value });
      }
    }
    assert.equal(staged.length, 3);
    for (const { instance, tir, mir } of staged) {
      const [bodyStart] = mir.blocks.filter(block => block.terminator.kind === "array-start");
      const start = bodyStart.terminator;
      const context = { selectedNativeFacts, source: tir, types, limits: input.limits.mirVerification,
        requiredEntries: mir.entries.map(row => row.provided), declarationOf: typed.value.declarationOf,
        bodyOwner: identity => fixture.ids.decodeBodyId(identity).value.owner, bodyOf: selected => typed.value.bodies.get(instanceKey(selected)) ?? null };
      const verifies = body => product.verifyMir(body, context);
      assert.deepEqual(verifies(mir), { kind: "complete", violations: [] });
      if (tir.root.kind !== "Block" || tir.root.statements.nodes[0]?.kind !== "TryStatement") {
        assert.equal(start.range, null);
        assert.equal(start.allocationFailure.kind, "escape");
        assert.deepEqual(mir.blocks[start.next].statements.filter(row => "start" in row).map(row => row.kind), ["array-finish"]);
        prefixes.push({ tir, mir, bodyStart, types, parts: 0, prefix: 0, successors: [] });
        continue;
      }
      const [statement] = tir.root.statements.nodes;
      const source = statement.tryBlock.statements.nodes[0].expression.expression;
      const [first, spread, last] = source.elements.nodes;
      assert.equal(spread.kind, "SpreadElement");
      assert.deepEqual(start.tir, { body: instance.body, node: source.id });
      assert.equal(start.range.kind, "place");
      const backing = mir.places[start.place];
      assert.equal(backing.base.kind, "local");
      const local = mir.locals[backing.base.local];
      assert.deepEqual([local.role.kind, local.mode, local.source], ["temporary", "local", null]);
      assert.deepEqual(mir.blocks.flatMap(block => block.statements).filter(row => row.kind === "storage-live"
        && row.local === local.id), []);
      const normal = mir.blocks[start.next];
      const steps = normal.statements.filter(row => "start" in row);
      assert.deepEqual(steps.map(row => [row.kind, row.part ?? null, row.tir.node, row.start]), [
        ["array-element", 0, first.id, bodyStart.id], ["array-range", 1, spread.expression.id, bodyStart.id],
        ["array-element", 2, last.id, bodyStart.id], ["array-finish", null, source.id, bodyStart.id],
      ]);
      assert.equal(start.allocationFailure.kind, statement.catchClause === null ? "carry" : "handler");
      assert.ok(start.allocationFailure.target !== start.next);
      assert.deepEqual(start.extentFailure, extentFailure === "abort" ? { kind: "abort" } : start.allocationFailure);
      assert.equal(mir.blocks[start.allocationFailure.target].statements.some(row => row.kind === "array-finish"), false);
      prefixes.push({ tir, mir, bodyStart, types, parts: 3, prefix: 2,
        successors: extentFailure === "abort" ? [start.allocationFailure] : [start.extentFailure, start.allocationFailure] });
      const stepAt = row => normal.statements.indexOf(row);
      const [prefix, , final, finish] = steps;
      const replace = (from, to) => ({ ...mir, blocks: mir.blocks.map(block => block !== normal ? block : { ...block,
        statements: block.statements.map(row => row === from ? to : row) }) });
      const expects = (body, block, statement, rule, detail) => {
        const result = verifies(body);
        assert.equal(result.kind, "complete");
        assert.equal(result.violations.some(found => found.rule === rule && found.site.kind === "instruction"
          && found.site.body === instance.body && found.site.block === block && found.site.statement === statement
          && found.detail[0]?.value === detail), true, JSON.stringify(result.violations));
      };
      expects(replace(final, { ...final, tir: prefix.tir }), normal.id, stepAt(final), "array-initialization-exact", "part");
      expects(replace(prefix, { ...prefix, operand: { kind: "place", place: start.place } }),
        normal.id, stepAt(prefix), "storage-live-before-use", local.id);
      const missingFinal = { ...mir, blocks: mir.blocks.map(block => block !== normal ? block : { ...block,
        statements: block.statements.filter(row => row !== final) }) };
      expects(missingFinal, normal.id, stepAt(finish) - 1, "array-initialization-exact", "incomplete");
      const extent = extentFailure === "abort" ? start.allocationFailure : { kind: "escape" };
      if (statement.catchClause !== null)
        expects({ ...mir, blocks: mir.blocks.map(block => block !== bodyStart ? block : { ...block,
          terminator: { ...start, extentFailure: extent } }) }, bodyStart.id, null, "array-initialization-exact", "failure");
    }
  }
  assert.equal(prefixes.length, 6);
  for (const { tir, mir, bodyStart, types, parts, prefix, successors } of prefixes)
    await checkArrayPrefixAdmission(tir, mir, bodyStart, types, parts, prefix, successors);
});

async function checkArrayPrefixAdmission(tir, body, start, types, partCount, prefix, successors) {
  const { verifyArrayInitialization } = await import("../../packages/host/dist/ir-mir/verify-array-initialization.js");
  const { placeLocations } = await import("../../packages/host/dist/ir-mir/verify-storage.js");
  const { sourceNodes, createWireTexts, verifyEdges, verifyCompletionControl } =
    await import("../../packages/host/dist/ir-mir/verify-control.js");
  const { createDecisionWires } = await import("../../packages/host/dist/ir-mir/text-decisions.js");
  const { createScalarWires } = await import("../../packages/host/dist/ir-mir/text.js");
  const texts = createWireTexts(createDecisionWires(createScalarWires()));
  const { nodes, cleanup } = sourceNodes(tir, texts, preparationMeter(), false);
  const places = placeLocations(body, preparationMeter());
  const target = body.blocks[start.terminator.next];
  assert.ok(target.id > start.id);
  const reads = [];
  const terminator = { ...start.terminator, get next() { reads.push("raw-next"); return target.id; } };
  const rows = [...body.blocks];
  rows[start.id] = { ...start, terminator };
  const candidate = { ...body, blocks: rows };
  const edges = verifyEdges(candidate, preparationMeter());
  assert.deepEqual(edges.violations, []);
  assert.deepEqual(reads, ["raw-next"], "edge admission reads the raw successor once");
  assert.deepEqual(edges.control[start.id], [{ kind: "normal", target: target.id, destination: null },
    ...successors.map(edge => ({ kind: edge.kind === "handler" ? "unwind" : "carry", target: edge.target,
      destination: edge.kind === "handler" ? edge.exception : null }))]);
  const control = cleanup || edges.completion ? verifyCompletionControl(candidate, edges.control, nodes, preparationMeter()).control : edges.ordinary;
  assert.equal(control !== undefined, true);
  assert.deepEqual(reads, ["raw-next"], "execution-point preparation borrows retained edges");
  const run = (input, owned, meter) => verifyArrayInitialization(input, nodes, types, places, owned, texts, meter);
  const measured = preparationMeter();
  assert.deepEqual(run(body, control, measured), []);
  const statements = [...target.statements];
  for (let position = 0; position < statements.length; position += 1)
    Object.defineProperty(statements, position, { get() { reads.push(position); return target.statements[position]; } });
  const observedTarget = { ...target, get statements() { reads.push("statements"); return statements; } };
  Object.defineProperty(rows, target.id, { get() { reads.push("block"); return observedTarget; } });
  const fixed = [...control.fixed];
  const originalSuccessors = fixed[start.id];
  const admittedSuccessors = [...originalSuccessors];
  const originalSuccessor = originalSuccessors[0];
  const observedSuccessor = { ...originalSuccessor, get target() { reads.push("edge-target"); return originalSuccessor.target; } };
  Object.defineProperty(admittedSuccessors, 0, { get() { reads.push("successor"); return observedSuccessor; } });
  fixed[start.id] = admittedSuccessors;
  const observed = { ...control, fixed };
  const firstPrefix = 3 + start.id + 1 + 1 + partCount;
  const boundaries = [0, ...Array.from({ length: prefix + 1 }, (_, admitted) => firstPrefix + admitted)];
  for (const maximum of boundaries) {
    reads.length = 0;
    const meter = { maximum, spent: 0, exhausted: false };
    assert.deepEqual(run(candidate, observed, meter), []);
    assert.equal(meter.exhausted, true);
    const admitted = Math.max(0, maximum - firstPrefix);
    const expected = admitted === 0 ? [] : ["successor", "edge-target", "block", "statements",
      ...Array.from({ length: admitted }, (_, ordinal) => ordinal)];
    assert.deepEqual(reads, expected, `prefix cap ${maximum}`);
    assert.deepEqual(run(candidate, observed, meter), []);
    assert.deepEqual(reads, expected, "sticky exhaustion is unread");
  }
  for (let maximum = 0; maximum < measured.spent; maximum += 1) {
    const meter = { maximum, spent: 0, exhausted: false };
    assert.deepEqual(run(body, control, meter), []);
    assert.equal(meter.exhausted, true, `verification work ${maximum}/${measured.spent}`);
  }
  const exact = { maximum: measured.spent, spent: 0, exhausted: false };
  reads.length = 0;
  assert.deepEqual(run(candidate, observed, exact), []);
  assert.deepEqual([exact.spent, exact.exhausted], [exact.maximum, false]);
  assert.equal(reads.includes("raw-next"), false, "the retained input is the only successor authority");
  assert.equal(reads.filter(read => read === "successor").length, prefix === 0 ? 0 : 1);
}

test("MIR native array lowering reserves complete records before independent verification", async () => {
  const { instanceKey } = await import("../../packages/host/dist/ir-types/index.js");
  const { resourceLimitDiagnostic } = await import("../../packages/host/dist/diag/index.js");
  const { ranged, empty, lower, verify } = await nativeArrayInitialization();
  for (const tir of [ranged, empty]) {
    const lowered = lower(tir);
    assert.equal(lowered.kind, "ok", JSON.stringify(lowered.diagnostics));
    const body = lowered.value;
    assert.deepEqual(verify(tir, body), { kind: "complete", violations: [] });
    const records = body.locals.length + body.constants.length + body.places.length
      + body.blocks.reduce((sum, block) => sum + 1 + block.statements.length, 0);
    const key = instanceKey({ body: tir.body, bindings: tir.bindings });
    const unit = { request: { query: "mirBody", key }, position: { kind: "result" } };
    for (let maximum = 0; maximum < records; maximum += 1) {
      const diagnostic = resourceLimitDiagnostic({ owner: "lower-mir", limit: "lower-mir.maximumRecords", maximum,
        site: { kind: "source", origin: tir.root.origin }, unit });
      assert.deepEqual(lower(tir, maximum), { kind: "refused", diagnostics: [diagnostic] }, `lowering records ${maximum}/${records}`);
    }
    assert.equal(product.printMir(lower(tir, records).value), product.printMir(body));
  }
});

const preparationMeter = () => ({ spent: 0, maximum: Number.MAX_SAFE_INTEGER, exhausted: false });
const repository = fileURLToPath(new URL("../../", import.meta.url));
const tooling = process.env.TSONIC_HOST_TOOLING_ROOT ?? repository;
const quarantineRoots = JSON.parse(readFileSync(resolve(repository, "test/architecture/quarantine/areas.json"), "utf8")).areas.map(area => area.directory);
const names = ["index", "print", "parse", "verify", "verify-control", "verify-laws", "verify-storage", "verify-types", "local-ownership", "text", "text-decisions",
  "completion", "constant-projection", "operation-failure", "project-values", "verify-accessor-results", "verify-accessors", "verify-array-initialization",
  "verify-departure", "storage-exposures"];
const runtimeFiles = names.map(name => resolve(repository, `packages/host/dist/ir-mir/${name}.js`));
const sourceFiles = [...names, "contract"].map(name => `packages/host/src/ir-mir/${name}.ts`);
const evidenceDirectory = resolve(repository, ".analysis/20261111-f-ir-mir/unit-proof");
const session = new Session();
const post = (method, parameters = {}) => new Promise((done, reject) => {
  session.post(method, parameters, (error, result) => error === null ? done(result) : reject(error));
});
let product;
let identities;

before(async () => {
  assert.equal(process.env.TSONIC_TEST_ADMISSION !== undefined, true, "MIR cases require an actual aggregate guarded admission");
  mkdirSync(evidenceDirectory, { recursive: true });
  session.connect();
  await post("Debugger.enable");
  await post("Profiler.enable");
  await post("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
  product = await import("../../packages/host/dist/ir-mir/index.js");
  identities = await import("../../packages/host/dist/ids/index.js");
});

// The cases of the graph laws (S2-18) are part of this bank, so that the coverage this bank requires of every
// runtime file of the module is measured over them too. They are loaded here, after the hook above is registered:
// their own hook then runs second, when coverage is already being recorded and the module is loaded.
await import("./ir-mir-laws.cases.mjs");
// The cases of storage liveness (ir-mir/verify-storage.ts), loaded the same way.
await import("./ir-mir-storage.cases.mjs");
await import("./ir-mir-memory-backing.cases.mjs");

const bodyIdentity = "B[D[M[P[p];m];run];function;0]";
const emptyValue = { body: bodyIdentity, bindings: { kind: "parametric" }, entries: [], locals: [], constants: [], places: [], blocks: [], result: 0 };
const emptyText = 'MirBody(body=body:"B[D[M[P[p];m];run];function;0]", bindings=parametric(), entries=[], locals=[], constants=[], places=[], blocks=[], result=t:0)\n';
const fieldPrefix = 'MirBody(body=body:"B[D[M[P[p];m];run];function;0]", ';
const finalPrefix = `${emptyText.slice(0, -2)}, `;
const nodeRef = { body: bodyIdentity, node: 0 };
const nodeText = `NodeRef(body=body:${JSON.stringify(bodyIdentity)}, node=n:0)`;
const origin = { module: "M[P[p];m]", start: 0, length: 0, derived: [] };
const originText = 'Origin(module=mod:"M[P[p];m]", start=0, length=0, derived=[])';
const bindingVector = { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] };
const bindingText = "BindingVector(classBindings=[], methodBindings=[], capturedBindings=[], selfBindings=[])";
const instance = { body: bodyIdentity, bindings: { kind: "parametric" } };
const instanceText = `BodyInstance(body=body:${JSON.stringify(bodyIdentity)}, bindings=parametric())`;
const site = { origin, tir: nodeRef };
const siteText = `origin=${originText}, tir=${nodeText}`;
const endpoint = { declaration: "D[M[P[p];m];run]", role: "advertised", signature: 0, body: bodyIdentity };
const endpointText = `HirCallableEndpoint(declaration=def:"D[M[P[p];m];run]", role="advertised", signature=sig:0, body=body:${JSON.stringify(bodyIdentity)})`;
const apiEndpoint = { ...endpoint, role: "api-signature" };
const apiText = endpointText.replace('role="advertised"', 'role="api-signature"');
const application = { candidate: 0, advertised: endpoint, api: apiEndpoint, bindings: bindingVector,
  implementationBindings: bindingVector, parameters: [], completion: { signature: 0, completion: 0, yielded: null, sent: null }, result: 0, activation: null };
const applicationText = `ApplicationDecision(candidate=0, advertised=${endpointText}, api=${apiText}, bindings=${bindingText}, implementationBindings=${bindingText}, parameters=[], completion=CompletionEndpoint(signature=sig:0, completion=t:0, yielded=null, sent=null), result=t:0, activation=null)`;
const callee = { decision: application, activation: instance };
const calleeText = `ResolvedCallee(decision=${applicationText}, activation=${instanceText})`;
const indirectResolution = { decision: application, operand: nodeRef.node };
const indirectResolutionText = `TirIndirectCallee(decision=${applicationText}, operand=n:${nodeRef.node})`;
const member = { decision: { key: { kind: "text", value: "x" }, origins: [], selectedDeclarations: [], primary: null,
  read: 0, write: 0, getter: null, setter: null, bindings: bindingVector, location: { kind: "data", check: { kind: "none" }, receiver: "in-place" } }, getter: null, setter: null };
const memberText = `MemberSelection(decision=MemberDecision(key=text(value="x"), origins=[], selectedDeclarations=[], primary=null, read=t:0, write=t:0, getter=null, setter=null, bindings=${bindingText}, location=data(check=none(), receiver="in-place")), getter=null, setter=null)`;
const operation = { decision: { kind: "selected", operation: { kind: "native-operator", operator: "+", carrier: "int32" }, operands: [0], result: 0, execution: { kind: "pure" } }, permissionScope: null };
const operationText = 'TypedOperation(decision=selected(operation=native-operator(operator="+", carrier="int32"), operands=[t:0], result=t:0, execution=pure()), permissionScope=null)';
const placeOperand = { kind: "place", place: 0 };
const constantOperand = { kind: "constant", constant: 0 };
const operandText = "place(place=p:0)";
const constantOperandText = "constant(constant=c:0)";

// A body's text. `entries` is empty for the cases that only print and parse; a body that is verified has the one
// entry of a body without parameters (`entryText`).
const entryText = "MirEntry(provided=0, block=b:0)";
function document(locals, constants, places, blocks, bindings = "parametric()", result = "t:0", entries = "") {
  return `MirBody(body=body:${JSON.stringify(bodyIdentity)}, bindings=${bindings}, entries=[${entries}], locals=[${locals}], constants=[${constants}], places=[${places}], blocks=[${blocks}], result=${result})\n`;
}

function roundtrip(expected, text, label) {
  const parsed = product.parseMir(text);
  same(parsed, { kind: "parsed", value: expected }, `${label}: complete independent typed value`);
  const actualText = product.printMir(parsed.value);
  comparison(actualText, text, actualText === text, `${label}: complete independent declared-order text`);
}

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

function invalidText(text, offset, expected, found, line = 1, column = offset + 1) {
  same(product.parseMir(text), { kind: "invalid-text", offset, line, column, expected, found }, `complete invalid-text result for ${JSON.stringify(text)}`);
}

test("MIR keys admit the complete signed width before encoding their actual immutable payload", async () => {
  const { accountFailure, chargeWork, createAccount, remainingWork } = await import("../../packages/host/dist/dataflow/index.js");
  const { admitArtifactIdentity } = await import("../../packages/host/dist/ir-facts/index.js");
  const { createProgramVerificationWork } = await import("../../packages/host/dist/ir-program/index.js");
  const { ProgramWork } = await import("../../packages/host/dist/ir-program/work.js");
  const { createProjectionInventory, finishProjection, prepareBindingsProjection, prepareMirBindingsProjection, projectRecord } =
    await import("../../packages/host/dist/ir-program/program-values.js");
  const create = maximumWork => createAccount({ maximumWork, maximumResultEntries: 128 });
  const limits = { maximumCreatedRecords: 10000, maximumBindingVectorsPerArtifact: 8,
    typeExpansion: { maximumDepth: 8, maximumVisits: 16, maximumUnionMembers: 4, maximumIntersectionMembers: 4 } };
  const expected = value => ({ kind: "copied", value: { type: 0, value, key: product.constantKeyOfMir(0, value) } });
  const key = (value, account, maximumCreatedRecords = limits.maximumCreatedRecords, readType = () => 0) => {
    const meter = ProgramWork.state(createProgramVerificationWork({ ...limits, maximumCreatedRecords }, account));
    const scan = createProjectionInventory(meter, { parameterBinding: value => value, selfBinding: value => value },
      path => assert.fail(path), null);
    const refusal = stop => stop === null ? null : { kind: "refused", stop };
    return product.projectMirConstantKey(readType, () => value, {
      work: count => refusal(chargeWork(account, count)), record: (fields, build) => projectRecord(scan, fields, build),
      bindings: bindings => finishProjection(scan, prepareMirBindingsProjection(scan, bindings), { type: value => value, signature: value => value }),
      artifact: bindings => refusal(admitArtifactIdentity(bindings, account)),
    });
  };
  for (const [integer, widths] of [
    [-129n, [8, 16]], [-128n, [8]], [127n, [8]], [128n, [8, 16]],
    [-(1n << 256n), [8, 16, 32, 64, 128, 256, 512]], [1n << 256n, [8, 16, 32, 64, 128, 256, 512]],
  ]) {
    const token = integer.toString() + "n";
    const value = { kind: "literal", value: { kind: "bigint", token, value: integer } };
    const required = 6 + token.length + widths.reduce((sum, width) => sum + width, 0) + widths.at(-1) + 8 + 3;
    const exact = create(required);
    same(key(value, exact), expected(value), "exact signed magnitude key");
    assert.equal(remainingWork(exact), 0);
    for (let maximum = 0; maximum < required; maximum += 1) {
      const account = create(maximum);
      const refusal = key(value, account);
      assert.equal(refusal.kind, "refused");
      assert.equal(refusal.stop === accountFailure(account), true);
    }
  }
  const denominator = 10n ** 200n;
  const token = "-1e-200";
  const complete = { numerator: -1n, denominator, negativeZero: false };
  const value = { kind: "literal", value: { kind: "number", token, value: complete } };
  const numeratorCharge = 5 + token.length + 1 + 8 + 8 + 8;
  const denominatorCharge = 1 + (8 + 16 + 32 + 64 + 128 + 256 + 512 + 1024) + 1024 + 8;
  const reads = [];
  const traced = { ...value, value: { ...value.value, value: { ...complete,
    get numerator() { reads.push("numerator"); return complete.numerator; },
    get denominator() { reads.push("denominator"); return complete.denominator; },
    get negativeZero() { reads.push("negativeZero"); return complete.negativeZero; },
  } } };
  for (const [maximum, expected] of [[numeratorCharge - 1, ["numerator"]], [numeratorCharge, ["numerator"]],
    [numeratorCharge + 1, ["numerator", "denominator"]],
    [numeratorCharge + denominatorCharge, ["numerator", "denominator"]]]) {
    reads.length = 0;
    const account = create(maximum);
    const stopped = key(traced, account);
    assert.equal(stopped.stop === accountFailure(account), true);
    assert.deepEqual(reads, expected);
  }
  const exact = create(numeratorCharge + denominatorCharge + 1 + 1 + 4);
  same(key(value, exact), expected(value), "same canonical rational");
  assert.equal(remainingWork(exact), 0);
  const ordinary = { kind: "literal", value: { kind: "number", token: "0.125", value: { numerator: 1n, denominator: 8n, negativeZero: false } } };
  let rawToken = 0;
  let rawNumerator = 0;
  const crossed = { kind: "literal", value: { kind: "number", get token() {
    if (++rawToken !== 1) assert.fail("the encoder must not read the raw token again");
    return ordinary.value.token;
  }, value: { ...ordinary.value.value, get numerator() {
    return ++rawNumerator === 1 ? 1n : 1n << 4096n;
  } } } };
  same(key(crossed, create(200)), expected(ordinary), "the retained admitted numeric value is the exact encoded value");
  assert.equal(rawToken, 1);
  assert.equal(rawNumerator, 1);
  const bindingSource = { kind: "instantiated", bindings: bindingVector };
  for (const other of [{ kind: "literal", value: { kind: "absence" } }, { kind: "literal", value: { kind: "boolean", value: true } },
    { kind: "literal", value: { kind: "string", value: "Ω𐐀" } }, { kind: "literal", value: { kind: "unique-symbol", declaration: endpoint.declaration } },
    { kind: "definition", definition: endpoint.declaration, bindings: bindingSource },
    { kind: "definition", definition: endpoint.declaration, bindings: { kind: "parametric" } },
    { kind: "metadata", definition: endpoint.declaration, bindings: bindingSource }, { kind: "observation", at: nodeRef },
    { kind: "constant", reference: { initializer: { ...instance, bindings: bindingSource }, context: "compile-time" } },
    { kind: "constant", reference: { context: "enum-member", member: "D[M[P[p];m];Code/Next]", bindings: bindingSource } },
  ]) {
    const accounted = create(10000);
    same(key(other, accounted), expected(other), `paid ${other.kind} key`);
    const price = 10000 - remainingWork(accounted);
    const under = create(price - 1);
    assert.equal(key(other, under).stop === accountFailure(under), true);
  }
  const parameter = identities.encodeDefId({ module: origin.module, segments: [{ name: "run", ordinal: 0 }, { name: "T", ordinal: 0 }] });
  const owner = endpoint.declaration;
  const beforeTag = create(3 + owner.length);
  const tagStop = key({ kind: "definition", definition: owner, bindings: {
    get kind() { return assert.fail("the actual artifact tag must wait for its own paid admission"); },
  } }, beforeTag);
  assert.equal(tagStop.kind === "refused" && tagStop.stop === accountFailure(beforeTag), true);
  assert.equal("value" in tagStop, false);
  const referenceReads = [];
  const tracedReference = { kind: "constant", reference: {
    get context() { referenceReads.push("context"); return "compile-time"; },
    get initializer() { referenceReads.push("initializer"); return { ...instance, bindings: bindingSource }; },
  } };
  for (const [maximum, expected] of [[2, []], [3, ["context"]]]) {
    referenceReads.length = 0;
    const account = create(maximum);
    assert.equal(key(tracedReference, account).stop === accountFailure(account), true);
    assert.deepEqual(referenceReads, expected);
  }
  referenceReads.length = 0;
  assert.deepEqual(key(tracedReference, create(10000), 0, () => assert.fail("a refused binding projection cannot read the output type")),
    { kind: "refused", stop: { kind: "resource-limit", dimension: "created-records", maximum: 0 } });
  assert.deepEqual(referenceReads, ["context", "initializer"]);
  let parameterReads = 0;
  let selfReads = 0;
  let tagReads = 0;
  const decision = { kind: "metadata", definition: owner, bindings: { kind: "instantiated", bindings: {
    ...bindingVector,
    methodBindings: [{ get kind() { tagReads += 1; return "rigid"; },
      get parameter() { if (++parameterReads !== 1) assert.fail("the raw parameter cannot reach the key encoder"); return parameter; } }],
    selfBindings: [{ get kind() { tagReads += 1; return "rigid"; },
      get owner() { if (++selfReads !== 1) assert.fail("the raw self owner cannot reach the key encoder"); return owner; } }],
  } } };
  const expectedDecision = { kind: "metadata", definition: owner, bindings: { kind: "instantiated", bindings: {
    ...bindingVector,
    methodBindings: [{ kind: "rigid", parameter }],
    selfBindings: [{ kind: "rigid", owner }],
  } } };
  same(key(decision, create(10000)), expected(expectedDecision), "qualified identity uses the single admitted rigid row");
  assert.deepEqual([tagReads, parameterReads, selfReads], [2, 1, 1]);
  for (const [maximum, expectedTags, expectedSelf] of [[1, 1, 0], [2, 2, 1]]) {
    tagReads = 0; parameterReads = 0; selfReads = 0;
    const stopped = key(decision, create(10000), maximum);
    assert.deepEqual(stopped, { kind: "refused", stop: { kind: "resource-limit", dimension: "created-records", maximum } });
    assert.deepEqual([tagReads, parameterReads, selfReads], [expectedTags, 0, expectedSelf]);
  }
  for (const [extra, expectedTags, expectedSelf] of [[12, 1, 0], [15, 2, 1]]) {
    tagReads = 0; parameterReads = 0; selfReads = 0;
    const account = create(owner.length + extra);
    assert.equal(key(decision, account).stop === accountFailure(account), true);
    assert.deepEqual([tagReads, parameterReads, selfReads], [expectedTags, 0, expectedSelf]);
  }
  const borrowedAccount = create(6);
  const borrowedMeter = ProgramWork.state(createProgramVerificationWork({ ...limits, maximumCreatedRecords: 1 }, borrowedAccount));
  const borrowedScan = createProjectionInventory(borrowedMeter, { parameterBinding: value => value, selfBinding: value => value },
    path => assert.fail(path), null);
  const rigid = { kind: "rigid", parameter };
  const borrowed = finishProjection(borrowedScan, prepareBindingsProjection(borrowedScan, { ...bindingVector, methodBindings: [rigid] }),
    { type: value => value, signature: value => value });
  assert.equal(borrowed.value.methodBindings[0] === rigid, true);
  assert.equal(remainingWork(borrowedAccount), 0);
  assert.equal(borrowedMeter.created, 1);
});

test("one MIR ordinal image follows all operand roles and restores actual switch order", async () => {
  const { accountFailure, chargeWork, remainingWork } = await import("../../packages/host/dist/dataflow/index.js");
  const { createInstantiationMeter } = await import("../../packages/host/dist/ir-program/work.js");
  const { createProjectionInventory, followingProjection, orderProjection, projectRead, projectRecord, projectRows } =
    await import("../../packages/host/dist/ir-program/program-values.js");
  const copies = value => ({ kind: "copied", value });
  const limits = { maximumWork: 100000, maximumCreatedRecords: 100000, maximumBindingVectorsPerArtifact: 1,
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
  for (const selected of [{ kind: "direct", resolution: callee }, { kind: "body", instance, captures: [] }]) {
    const direct = { ...call, callee: selected, receiver: null, arguments: [] };
    same(values.terminator(() => direct, "call"), copies(direct), selected.kind);
  }
  const common = { ...site, destination: 1, resume: 2, unwind, step: null };
  for (const [source, expected] of [
    [{ ...site, kind: "invoke", operation, operands: [oldFirst, oldSecond], destination: 1, next: 2, unwind, step: null },
      { operands: [finalFirst, finalSecond] }],
    [{ ...common, kind: "await", operand: oldFirst }, { operand: finalFirst }],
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

for (const level of ["function", "verifier"]) for (const name of readdirSync(resolve(repository, `test/host-cases/ir-mir/${level}`)).filter(name => name.endsWith(".case.json")).sort()) {
  test(`MIR independently authored ${level} fixture ${name}`, async () => {
    const descriptor = `test/host-cases/ir-mir/${level}/${name}`;
    const result = await runCase({
      modules: ["ir-mir"],
      evidenceDirectory: resolve(repository, ".temp/host-case-evidence"),
      canonical: path => relative(repository, realpathSync(resolve(repository, path))).split("\\").join("/"),
      readText: path => readFileSync(resolve(repository, path), "utf8"),
      list: path => readdirSync(resolve(repository, path)),
      decode: (text, format) => { assert.equal(format, "json"); return JSON.parse(text); },
      adapters: { function: input => {
        const value = JSON.parse(input.text);
        if (value.operation === "parse") return { kind: "accepted", value: product.parseMir(value.text), diagnostics: [] };
        assert.equal(value.operation, "print", "the authored fixture operation is closed");
        const parsed = product.parseMir(value.text);
        assert.equal(parsed.kind, "parsed", "the owning print fixture starts from genuinely parsed branded IDs");
        return { kind: "accepted", value: product.printMir(parsed.value), diagnostics: [] };
      }, verifier: input => {
        const value = JSON.parse(input.text);
        const declarations = new Map(value.declarations);
        const owners = new Map(value.bodyOwners);
        const context = { selectedNativeFacts: nativeFactsFixture(), limits: value.limits, source: value.source, requiredEntries: value.requiredEntries,
          bodyOf: () => null, types: value.types, declarationOf: definition => {
          assert.equal(declarations.has(definition), true, `fixture declared lookup ${definition}`);
          return declarations.get(definition);
        }, bodyOwner: body => {
          assert.equal(owners.has(body), true, `fixture body-owner lookup ${body}`);
          return owners.get(body);
        } };
        const vectors = value.bodies.map(text => {
          const parsed = product.parseMir(text);
          assert.equal(parsed.kind, "parsed", "verifier fixture is genuinely schema-valid, not a stubbed MIR value");
          return verified(parsed.value, context);
        });
        return { kind: "accepted", value: vectors, diagnostics: [] };
      } },
    }, descriptor);
    assert.equal(result.status, "passed", JSON.stringify(result.status === "failed" ? result : { descriptor }));
  });
}

test("MIR public index has exactly the current wire, verification and projection ports", () => {
  same(Object.keys(product).sort(), ["constantKeyOfMir", "createMirArrayPlanCodec", "hasMirValueReadAt", "isMirCompletionControl", "localOwnershipOfMir", "mirDispatchRoleOf", "mirInvocationFailureOf", "parseMir", "prepareMirExecutionGraph",
    "printMir", "projectMirConstantKey", "projectMirConstantOrdinals", "projectMirValues", "transferMirCompletion", "verifyMir", "visitMirControlEdges",
    "visitMirStorageExposures"],
  "exact public value inventory");
});

test("MIR storage modes preserve their exact scalar transport and one ownership projection", () => {
  const base = parsedBody();
  for (const [mode, ownership] of [["local", "body"], ["by-value", "body"], ["move", "body"], ["captured-value", "body"],
    ["byref-readonly", "external"], ["byref-readwrite", "external"], ["byref-writeonly-must-init", "external"],
    ["borrow-shared", "external"], ["borrow-mut", "external"], ["captured-location", "external"], [null, "undecided"]]) {
    assert.equal(product.localOwnershipOfMir(mode), ownership);
    const local = { id: 0, storage: 0, role: { kind: "user" }, mode, source: null, origin: site.origin };
    const body = { ...base, locals: [local] };
    const text = product.printMir(body);
    same(product.parseMir(text), { kind: "parsed", value: body }, "the exact mode survives the canonical codec");
    assert.equal(product.parseMir(text.replace(/, mode=(?:"[^"]*"|null)/, "")).kind, "invalid-text", "the removed mode-less record is rejected");
  }
  const body = { ...base, locals: [{ id: 0, storage: 0, role: { kind: "user" }, mode: "local", source: null, origin: site.origin }] };
  same(verified({ ...body, locals: [{ ...body.locals[0], mode: "by-value" }] }, sourceContext(base)),
    [expectedViolation("local-storage-exact", { kind: "local", local: 0 })], "a nonsource local cannot invent parameter ownership");
});

test("empty typed tables parse unchanged and print every required field in declaration order", () => {
  const parsed = product.parseMir(emptyText);
  same(parsed, { kind: "parsed", value: emptyValue }, "complete independently authored empty-table value");
  const actualText = product.printMir(parsed.value);
  comparison(actualText, emptyText, Object.is(actualText, emptyText), "complete empty-table text");
  same(product.parseMir(` \r\n\t${emptyText} \n`), parsed, "all insignificant whitespace retains the complete value");
});

test("internal capture lookup spends the same verifier account and stops before another owner query", () => {
  const base = parsedBody(), input = sourceContext(base);
  const instance = { body: base.body, bindings: base.bindings };
  const call = { ...base.blocks[0].terminator, kind: "call", callee: { kind: "body", instance, captures: [] },
    receiver: null, arguments: [], destination: null, next: 1, unwind: { kind: "escape" }, step: null };
  const body = { ...base, blocks: [{ ...base.blocks[0], terminator: call }, { ...base.blocks[0], id: 1 }] };
  const preparation = 12 + 2 + 2;
  for (const [maximumWork, expectedQueries] of [[0, 0], [11 + preparation, 0], [12 + preparation, 1], [13 + preparation, 1]]) {
    let queries = 0;
    const context = { ...input, limits: { maximumWork }, bodyOf: () => { queries += 1; return input.source; } };
    same(product.verifyMir(body, context), { kind: "resource-limit", body: base.body, dimension: "work", maximum: maximumWork },
      "no selection findings are a partial answer when this invocation refuses");
    assert.equal(queries, expectedQueries, "the original account stops before further acquisition");
  }
  let queries = 0;
  const repeated = { ...body, blocks: [body.blocks[0], { ...body.blocks[0], id: 1, terminator: { ...call, next: 2 } },
    { ...base.blocks[0], id: 2 }] };
  verified(repeated, { ...input, bodyOf: () => { queries += 1; return input.source; } });
  assert.equal(queries, 1, "repeated calls reuse the same ready body at the same exact binding");
});

test("root, required fields, typed scalar prefixes and trailing text report the actual first error", () => {
  invalidText("", 0, ["MirBody"], null);
  invalidText("Wrong()", 0, ["MirBody"], "W");
  invalidText("Mir", 3, ["MirBody"], null);
  invalidText('"MirBody"()', 0, ["MirBody"], '"');
  invalidText("MirBody[", 7, ["("], "[");
  invalidText("MirBody()", 8, ["body"], ")");
  invalidText("MirBody(result=t:0)", 8, ["body"], "r");
  invalidText('MirBody("bo"=null)', 11, ["body"], '"');
  invalidText('MirBody("x\\q"=null)', 9, ["body"], "x");
  invalidText('MirBody("b\\q"=null)', 10, ["JSON string escape"], "\\");
  invalidText(`${emptyText}!`, emptyText.length, ["end of text"], "!", 2, 1);
  for (const newline of ["\r", "\n", "\r\n"]) {
    invalidText(`${newline}${emptyText}!`, newline.length + emptyText.length, ["end of text"], "!", 3, 1);
    invalidText(`${newline}MirBody(result=t:0)`, newline.length + 8, ["body"], "r", 2, 9);
  }
});

test("MIR identity, variant, Boolean and bigint failures preserve the first exact typed token", () => {
  const identityPrefix = 'MirBody(body=body:"';
  invalidText(`${identityPrefix}X")`, identityPrefix.length, ["canonical body identity"], "X");
  invalidText(`${identityPrefix}\\u0058")`, identityPrefix.length, ["canonical body identity"], "\\");
  invalidText(`${identityPrefix}")`, identityPrefix.length, ["canonical body identity"], '"');
  const bindingPrefix = `${fieldPrefix}bindings=`;
  invalidText(`${bindingPrefix}wrong()`, bindingPrefix.length, ["parametric", "instantiated"], "w");
  invalidText(`${bindingPrefix}"parametric"`, bindingPrefix.length, ["parametric", "instantiated"], '"');
  const literalPrefix = `${fieldPrefix}bindings=parametric(), entries=[], locals=[], constants=[MirConstant(id=c:0, type=t:0, value=literal(value=`;
  const booleanPrefix = `${literalPrefix}boolean(value=`;
  for (const [token, delta, expected, found] of [
    ["x", 0, "boolean", "x"], ["truX", 3, "true", "X"], ["falsX", 4, "false", "X"], ["truex", 4, "true", "x"],
  ]) invalidText(`${booleanPrefix}${token})`, booleanPrefix.length + delta, [expected], found);
  const bigintPrefix = `${literalPrefix}number(token="0", value=ExactRational(numerator=`;
  const stringPrefix = `${literalPrefix}number(token=`;
  invalidText(`${stringPrefix}false)`, stringPrefix.length, ["string"], "f");
  invalidText(`${stringPrefix}"\\q`, stringPrefix.length + 1, ["JSON string escape"], "\\");
  for (const [token, delta, expected, found] of [
    ["01n", 1, "bigint", "1"], ["1.0n", 1, "n", "."], ["1nx", 2, "bigint", "x"], ["-n", 1, "bigint", "n"],
  ]) invalidText(`${bigintPrefix}${token})`, bigintPrefix.length + delta, [expected], found);
  const passPrefix = `${fieldPrefix}bindings=parametric(), entries=[], locals=[MirLocal(id=l:0, storage=t:0, role=user(), mode="local", source=null, origin=Origin(module=mod:"M[P[p];m]", start=0, length=0, derived=[lowering(pass=`;
  const passes = ["front", "decls", "infer", "elaborate", "validate", "lower-mir", "evaluate", "metadata", "liveness",
    "initialization", "refinements", "origins", "suspension", "errorStorage", "pointerBacking", "summaries", "pipeline"].map(value => JSON.stringify(value));
  invalidText(`${passPrefix}front)`, passPrefix.length, passes, "f");
  invalidText(`${passPrefix}"x\\q`, passPrefix.length + 1, passes, "x");
  invalidText(`${passPrefix}"\\q`, passPrefix.length + 1, ["JSON string escape"], "\\");
  invalidText(`${passPrefix}""`, passPrefix.length + 1, passes, '"');
});

test("C2939 complete duplicate, incomplete name and later lexical failure share the same earlier deviation", () => {
  invalidText(`${fieldPrefix}"body"=null)`, fieldPrefix.length + 2, ["unique record field"], "o");
  invalidText(`${fieldPrefix}"bo`, fieldPrefix.length + 2, ["bindings"], "o");
  invalidText(`${fieldPrefix}"bo\\q`, fieldPrefix.length + 2, ["bindings"], "o");
  invalidText(`${fieldPrefix}body=null)`, fieldPrefix.length + 1, ["unique record field"], "o");
  invalidText(`${fieldPrefix}"\\u0062ody"=null)`, fieldPrefix.length + 7, ["unique record field"], "o");
  invalidText(`${fieldPrefix}"\\q`, fieldPrefix.length + 1, ["JSON string escape"], "\\");
});

test("C2940 no-next-field reports decoded first character, escape start or empty-name closing quote", () => {
  invalidText(`${finalPrefix}"extra`, finalPrefix.length + 1, ["end of record"], "e");
  invalidText(`${finalPrefix}"extra"=0)`, finalPrefix.length + 1, ["end of record"], "e");
  invalidText(`${finalPrefix}"\\u0065xtra"=0)`, finalPrefix.length + 1, ["end of record"], "\\");
  invalidText(`${finalPrefix}"result"=t:0)`, finalPrefix.length + 1, ["unique record field"], "r");
  invalidText(`${finalPrefix}result=t:0)`, finalPrefix.length, ["unique record field"], "r");
  invalidText(`${finalPrefix}""=0)`, finalPrefix.length + 1, ["end of record"], '"');
});

for (const [value, text] of [
  [{ kind: "receiver" }, "receiver()"],
  [{ kind: "parameter", index: 0 }, "parameter(index=0)"],
  [{ kind: "capture", index: -0 }, "capture(index=-0)"],
  [{ kind: "user" }, "user()"], [{ kind: "temporary" }, "temporary()"], [{ kind: "return" }, "return()"],
  [{ kind: "exception" }, "exception()"], [{ kind: "completion" }, "completion()"],
]) {
  test(`MIR local role ${value.kind} retains all required data`, () => {
    const local = { id: 0, storage: 0, role: value, mode: "local", source: null, origin };
    const row = `MirLocal(id=l:0, storage=t:0, role=${text}, mode="local", source=null, origin=${originText})`;
    roundtrip({ ...emptyValue, locals: [local] }, document(row, "", "", ""), `local ${value.kind}`);
  });
}

for (const [value, text] of [
  [{ kind: "number", token: "-0", value: { numerator: 0n, denominator: 1n, negativeZero: true } },
    'number(token="-0", value=ExactRational(numerator=0n, denominator=1n, negativeZero=true))'],
  [{ kind: "number", token: "9007199254740993.25", value: { numerator: 36028797018963973n, denominator: 4n, negativeZero: false } },
    'number(token="9007199254740993.25", value=ExactRational(numerator=36028797018963973n, denominator=4n, negativeZero=false))'],
  [{ kind: "bigint", token: "-900719925474099312345678901234567890n", value: -900719925474099312345678901234567890n },
    'bigint(token="-900719925474099312345678901234567890n", value=-900719925474099312345678901234567890n)'],
  [{ kind: "string", value: "\uD800\n\uDFFF" }, 'string(value="\\ud800\\n\\udfff")'],
  [{ kind: "boolean", value: true }, "boolean(value=true)"],
  [{ kind: "boolean", value: false }, "boolean(value=false)"],
  [{ kind: "absence" }, "absence()"],
  [{ kind: "unique-symbol", declaration: "D[M[P[p];m];run]" }, 'unique-symbol(declaration=def:"D[M[P[p];m];run]")'],
]) {
  test(`MIR exact literal ${text} is never rounded or normalized`, () => {
    const constant = { id: 0, type: 0, value: { kind: "literal", value } };
    const row = `MirConstant(id=c:0, type=t:0, value=literal(value=${text}))`;
    roundtrip({ ...emptyValue, constants: [constant] }, document("", row, "", ""), text);
  });
}

for (const [value, text] of [
  [{ kind: "definition", definition: "D[M[P[p];m];run]", bindings: { kind: "parametric" } },
    'definition(definition=def:"D[M[P[p];m];run]", bindings=parametric())'],
  [{ kind: "metadata", definition: "D[M[P[p];m];run]", bindings: { kind: "instantiated", bindings: bindingVector } },
    `metadata(definition=def:"D[M[P[p];m];run]", bindings=instantiated(bindings=${bindingText}))`],
  [{ kind: "observation", at: nodeRef }, `observation(at=${nodeText})`],
  [{ kind: "constant", reference: { context: "enum-member", member: "D[M[P[p];m];Code/Next]", bindings: { kind: "parametric" } } },
    'constant(reference=EnumConstantReference(member=def:"D[M[P[p];m];Code/Next]", bindings=parametric()))'],
  ...["fixed-array-extent", "compile-time"].map(context => [
    { kind: "constant", reference: { initializer: instance, context } },
    `constant(reference=ConstantReference(initializer=${instanceText}, context="${context}"))`,
  ]),
]) {
  test(`MIR constant arm ${value.kind} retains its actual qualified context ${value.reference?.context ?? ""}`, () => {
    const constant = { id: 0, type: 0, value };
    roundtrip({ ...emptyValue, constants: [constant] }, document("", `MirConstant(id=c:0, type=t:0, value=${text})`, "", ""), value.kind);
  });
}

for (const [value, text] of [[-0, "-0"], [0, "0"], [0.25, "0.25"], [1e21, "1e+21"],
  [NaN, "NaN"], [Infinity, "+Infinity"], [-Infinity, "-Infinity"], [5e-324, "5e-324"]]) {
  test(`all admitted host numeric identity values preserve ${text}`, () => {
    roundtrip({ ...emptyValue, result: value }, document("", "", "", "", "parametric()", `t:${text}`), `exact type identity ${text}`);
  });
}

test("nested constant references reject the removed context-free form and invalid producer contexts", () => {
  const text = document("", `MirConstant(id=c:0, type=t:0, value=constant(reference=ConstantReference(initializer=${instanceText}, context="compile-time")))`, "", "");
  assert.equal(product.parseMir(text.replace(', context="compile-time"', "")).kind, "invalid-text");
  assert.equal(product.parseMir(text.replace('context="compile-time"', 'context="requester"')).kind, "invalid-text");
  assert.equal(product.parseMir(text.replace('context="compile-time"', 'context="enum-member"')).kind, "invalid-text");
  const values = [
    { context: "enum-member", member: "D[M[P[p];m];Code/Next]", bindings: instance.bindings },
    ...["fixed-array-extent", "compile-time"].map(context => ({ initializer: instance, context })),
  ].map(reference => product.constantKeyOfMir(0, { kind: "constant", reference }));
  assert.equal(new Set(values).size, 3, "MIR interning consumes the canonical context-bearing reference identity");
});

for (const [base, text] of [
  [{ kind: "local", local: 0 }, "local(local=l:0)"],
  [{ kind: "static", definition: "D[M[P[p];m];run]" }, 'static(definition=def:"D[M[P[p];m];run]")'],
  [{ kind: "place", place: 0, projection: { kind: "field", member }, tir: nodeRef }, `place(place=p:0, projection=field(member=${memberText}), tir=${nodeText})`],
  [{ kind: "place", place: 0, projection: { kind: "index", operand: constantOperand }, tir: nodeRef }, `place(place=p:0, projection=index(operand=${constantOperandText}), tir=${nodeText})`],
  [{ kind: "place", place: 0, projection: { kind: "element", index: 2 }, tir: nodeRef }, `place(place=p:0, projection=element(index=2), tir=${nodeText})`],
  [{ kind: "place", place: 0, projection: { kind: "deref" }, tir: nodeRef }, `place(place=p:0, projection=deref(), tir=${nodeText})`],
  [{ kind: "place", place: 0, projection: { kind: "capture", index: 1 }, tir: nodeRef }, `place(place=p:0, projection=capture(index=1), tir=${nodeText})`],
  // S2-18: the narrowed view of a place exists only under a checked base (it replaces the `refine` value).
  [{ kind: "checked", place: 0, projection: { kind: "refined" }, tir: nodeRef }, `checked(place=p:0, projection=refined(), tir=${nodeText})`],
  [{ kind: "checked", place: 0, projection: { kind: "index", operand: constantOperand }, tir: nodeRef }, `checked(place=p:0, projection=index(operand=${constantOperandText}), tir=${nodeText})`],
]) {
  test(`MIR place arm ${text} preserves its complete projection`, () => {
    const place = { id: 0, base, storage: 0, origin };
    roundtrip({ ...emptyValue, places: [place] }, document("", "", `MirPlace(id=p:0, base=${text}, storage=t:0, origin=${originText})`, ""), text);
  });
}

for (const [value, text] of [
  [{ kind: "use", operand: placeOperand }, `use(operand=${operandText})`],
  [{ kind: "unary", operation, operand: placeOperand }, `unary(operation=${operationText}, operand=${operandText})`],
  [{ kind: "binary", operation, left: placeOperand, right: constantOperand }, `binary(operation=${operationText}, left=${operandText}, right=${constantOperandText})`],
  [{ kind: "convert", operation, operand: placeOperand, to: 0 }, `convert(operation=${operationText}, operand=${operandText}, to=t:0)`],
  [{ kind: "aggregate", type: 0, aggregate: { kind: "array", elements: [] } }, "aggregate(type=t:0, aggregate=array(elements=[]))"],
  [{ kind: "aggregate", type: 0, aggregate: { kind: "tuple", elements: [placeOperand] } }, `aggregate(type=t:0, aggregate=tuple(elements=[${operandText}]))`],
  [{ kind: "aggregate", type: 0, aggregate: { kind: "fixed-array", elements: [placeOperand, constantOperand] } }, `aggregate(type=t:0, aggregate=fixed-array(elements=[${operandText}, ${constantOperandText}]))`],
  [{ kind: "aggregate", type: 0, aggregate: { kind: "object", fields: [] } }, "aggregate(type=t:0, aggregate=object(fields=[]))"],
  [{ kind: "aggregate", type: 0, aggregate: { kind: "record", fields: [{ member, value: placeOperand }] } },
    `aggregate(type=t:0, aggregate=record(fields=[MirAggregateField(member=${memberText}, value=${operandText})]))`],
  [{ kind: "address-of", place: 0, type: 0 }, "address-of(place=p:0, type=t:0)"],
  [{ kind: "closure", instance, captures: [{ local: { body: bodyIdentity, local: 0 }, place: 0, capture: "captured-value" }] },
    `closure(instance=${instanceText}, captures=[MirClosureCapture(local=LocalRef(body=body:${JSON.stringify(bodyIdentity)}, local=l:0), place=p:0, capture="captured-value")])`],
]) {
  test(`MIR rvalue ${text} is a complete typed round trip`, () => {
    const statement = { ...site, kind: "assign", step: null, place: 0, value };
    const terminator = { ...site, kind: "unreachable" };
    const block = { ...site, id: 0, statements: [statement], terminator };
    const blockText = `MirBlock(${siteText}, id=b:0, statements=[assign(${siteText}, place=p:0, value=${text}, step=null)], terminator=unreachable(${siteText}))`;
    roundtrip({ ...emptyValue, blocks: [block] }, document("", "", "", blockText), text);
  });
}

test("MIR call of an internal body, an omitted argument and two entries are complete typed round trips", () => {
  // S2-18: the callee that is a body instance with its captures; an argument the call omits; a body with an entry
  // for each supplied count.
  const terminator = { ...site, kind: "call", step: null, callee: { kind: "body", instance, captures: [{ local: { body: bodyIdentity, local: 0 }, place: 0, capture: "captured-location" }] },
    receiver: null, arguments: [{ kind: "value", passing: "by-value", operand: constantOperand }, { kind: "omitted" }], destination: null, next: 0, unwind: { kind: "escape" } };
  const text = `call(${siteText}, callee=body(instance=${instanceText}, captures=[MirClosureCapture(local=LocalRef(body=body:${JSON.stringify(bodyIdentity)}, local=l:0), place=p:0, capture="captured-location")]), receiver=null, arguments=[value(passing="by-value", operand=${constantOperandText}), omitted()], destination=null, next=b:0, unwind=escape(), step=null)`;
  roundtrip({ ...emptyValue, entries: [{ provided: 2, block: 0 }, { provided: 1, block: 0 }], blocks: [{ ...site, id: 0, statements: [], terminator }] },
    document("", "", "", `MirBlock(${siteText}, id=b:0, statements=[], terminator=${text})`, undefined, undefined,
      "MirEntry(provided=2, block=b:0), MirEntry(provided=1, block=b:0)"), "body callee, omitted argument, two entries");
});

test("MIR verification refuses a limit that is not a count as its caller's defect", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  for (const maximumWork of [NaN, Infinity, -Infinity, -0, -1, 0.5, -0.5, Number.MAX_SAFE_INTEGER + 1]) assert.throws(() => product.verifyMir(body, { ...context, limits: { maximumWork } }),
    { name: "TypeError", message: "ir-mir: maximumWork must be a safe nonnegative count" });
  const exactWork = 18 + 12;
  for (let maximumWork = 0; maximumWork < exactWork; maximumWork += 1)
    same(product.verifyMir(body, { ...context, limits: { maximumWork } }), { kind: "resource-limit", body: body.body, dimension: "work", maximum: maximumWork },
      "twelve preparation units share the account with the eighteen downstream units");
  same(product.verifyMir(body, { ...context, limits: { maximumWork: exactWork } }), { kind: "complete", violations: [] }, "exact admitted empty-body work");
});

test("MIR preparation admits exact source and body slots before reading them", () => {
  const base = parsedBody();
  const context = sourceContext(base);
  const original = context.source;
  const [statement] = original.root.statements.nodes;
  for (let maximumWork = 0; maximumWork <= 6; maximumWork += 1) {
    const reads = [];
    const selected = { ...statement, get tsonic() { reads.push("statement payload"); return statement.tsonic; } };
    const statements = [selected];
    Object.defineProperty(statements, 0, { get() { reads.push("statement slot"); return selected; } });
    const root = { ...original.root, statements: { ...original.root.statements, nodes: statements } };
    const source = { ...original, get root() { reads.push("root"); return root; } };
    const body = { ...base, get blocks() { assert.fail("candidate rows are not opened during a refused source scan"); } };
    same(product.verifyMir(body, { ...context, source, limits: { maximumWork } }),
      { kind: "resource-limit", body: base.body, dimension: "work", maximum: maximumWork }, `source cap ${maximumWork}`);
    assert.deepEqual(reads, ["root", "statement slot", "statement payload"].slice(0,
      maximumWork < 3 ? 0 : maximumWork < 5 ? 1 : maximumWork < 6 ? 2 : 3));
  }
  for (const maximumWork of [7, 8]) {
    let reads = 0;
    const blocks = [base.blocks[0]];
    Object.defineProperty(blocks, 0, { get() { reads += 1; return base.blocks[0]; } });
    same(product.verifyMir({ ...base, blocks }, { ...context, limits: { maximumWork } }),
      { kind: "resource-limit", body: base.body, dimension: "work", maximum: maximumWork }, `row cap ${maximumWork}`);
    assert.equal(reads, maximumWork - 7);
  }
});

test("MIR preparation refuses before pulling a later place or switch target", async () => {
  const { placeLocations } = await import("../../packages/host/dist/ir-mir/verify-storage.js");
  const { verifyEdges } = await import("../../packages/host/dist/ir-mir/verify-control.js");
  const base = parsedBody();
  const location = { id: 0, storage: 1, base: { kind: "static", definition: sourceContext(base).source.owner },
    origin: base.blocks[0].origin };
  const read = (rows, observed) => {
    const result = [];
    rows.forEach((row, position) => {
      Object.defineProperty(result, position, { get() { observed.push(position); return row; } });
    });
    return result;
  };
  for (let maximum = 0; maximum <= 3; maximum += 1) {
    const observed = [];
    const places = read([location, { ...location, id: 1 }], observed);
    const meter = { spent: 0, maximum, exhausted: false };
    const result = placeLocations({ ...base, places }, meter);
    assert.equal(result === null, maximum < 3);
    assert.deepEqual(observed, [0, 1].slice(0, Math.max(0, maximum - 1)));
    if (result !== null) assert.deepEqual([...result.keys()], [0, 1]);
  }
  for (let maximum = 0; maximum <= 11; maximum += 1) {
    const observed = [];
    const targets = read([{ constant: 0, target: 0 }, { constant: 1, target: 0 }], observed);
    const terminator = { ...base.blocks[0].terminator, kind: "switch", operand: constantOperand, targets, otherwise: 0, step: null };
    const body = { ...base, blocks: [{ ...base.blocks[0], terminator }] };
    const meter = { spent: 0, maximum, exhausted: false };
    const result = verifyEdges(body, meter);
    assert.equal(result === null, maximum < 11, `switch cap ${maximum}`);
    const nextRead = maximum < 3 ? 0 : maximum < 4 ? 1 : maximum < 9 ? 2 : maximum < 10 ? 3 : 4;
    assert.deepEqual(observed, [0, 1, 0, 1].slice(0, nextRead));
    if (result !== null) {
      assert.deepEqual(result.violations, []);
      assert.deepEqual(result.control[0].map(edge => edge.target), [0, 0, 0]);
    }
  }
});

test("MIR decision fields of an operation refuse an unknown value at the value and a missing field at the record's end", () => {
  // The execution of an operation decision (S2-11) travels in this codec inside every invoked or computed operation.
  const invoking = operation => document("", "", "", `MirBlock(${siteText}, id=b:0, statements=[], terminator=invoke(${siteText}, operation=${operation}, operands=[], destination=null, next=b:0, unwind=escape(), step=null))`);
  const unknown = invoking(operationText.replace("execution=pure()", "execution=never()"));
  invalidText(unknown, unknown.indexOf("never()"), ["pure", "array-initialization", "suspension", "invocation"], "n");
  // A failure kind outside its closed list.
  const failing = invoking(operationText.replace("execution=pure()", 'execution=invocation(writesStorage=false, failure="sometimes")'));
  // The fault is at the first character of the value, inside its quotes.
  invalidText(failing, failing.indexOf('"sometimes"') + 1, ['"none"', '"unwind"', '"abort"'], "s");
  // The decision without its execution: the record ends where the field is required.
  const missing = invoking(operationText.replace(", execution=pure()", ""));
  invalidText(missing, missing.indexOf("result=t:0)") + "result=t:0".length, [","], ")");
});

test("MIR storage statements preserve both closed arms and source/origin correlation", () => {
  const statements = [{ ...site, kind: "storage-live", local: 0 }, { ...site, kind: "storage-dead", local: 0 }];
  const terminator = { ...site, kind: "return", value: null };
  const block = { ...site, id: 0, statements, terminator };
  const text = `MirBlock(${siteText}, id=b:0, statements=[storage-live(${siteText}, local=l:0), storage-dead(${siteText}, local=l:0)], terminator=return(${siteText}, value=null))`;
  roundtrip({ ...emptyValue, blocks: [block] }, document("", "", "", text), "both storage statements");
});

for (const [value, text] of [
  [{ kind: "goto", target: 1 }, "goto(target=b:1)"],
  [{ kind: "switch", step: null, operand: placeOperand, targets: [], otherwise: 2 }, `switch(operand=${operandText}, targets=[], otherwise=b:2, step=null)`],
  [{ kind: "switch", step: null, operand: constantOperand, targets: [{ constant: 0, target: 1 }, { constant: 2, target: 3 }], otherwise: 4 },
    `switch(operand=${constantOperandText}, targets=[MirSwitchTarget(constant=c:0, target=b:1), MirSwitchTarget(constant=c:2, target=b:3)], otherwise=b:4, step=null)`],
  [{ kind: "invoke", step: null, operation, operands: [placeOperand, constantOperand], destination: 0, next: 1, unwind: { kind: "escape" } },
    `invoke(operation=${operationText}, operands=[${operandText}, ${constantOperandText}], destination=p:0, next=b:1, unwind=escape(), step=null)`],
  [{ kind: "invoke", step: null, operation, operands: [], destination: null, next: 0, unwind: { kind: "handler", exception: 2, target: 3 } },
    `invoke(operation=${operationText}, operands=[], destination=null, next=b:0, unwind=handler(exception=p:2, target=b:3), step=null)`],
  [{ kind: "await", step: null, operand: placeOperand, destination: 0, resume: 1, unwind: { kind: "handler", exception: 2, target: 3 } },
    `await(operand=${operandText}, destination=p:0, resume=b:1, unwind=handler(exception=p:2, target=b:3), step=null)`],
  [{ kind: "yield", step: null, operand: null, destination: 0, resume: 1, return: { destination: 2, target: 3 }, unwind: { kind: "escape" } },
    "yield(operand=null, destination=p:0, resume=b:1, return=MirSuspensionReturn(destination=p:2, target=b:3), unwind=escape(), step=null)"],
  [{ kind: "yield", step: null, operand: constantOperand, destination: 1, resume: 2, return: { destination: 3, target: 4 }, unwind: { kind: "handler", exception: 5, target: 6 } },
    `yield(operand=${constantOperandText}, destination=p:1, resume=b:2, return=MirSuspensionReturn(destination=p:3, target=b:4), unwind=handler(exception=p:5, target=b:6), step=null)`],
  [{ kind: "delegate", step: null, iterator: placeOperand, destination: 1, resume: 2, return: { destination: 3, target: 4 }, unwind: { kind: "handler", exception: 5, target: 6 } },
    `delegate(iterator=${operandText}, destination=p:1, resume=b:2, return=MirSuspensionReturn(destination=p:3, target=b:4), unwind=handler(exception=p:5, target=b:6), step=null)`],
  // S2-18: the check, the two failure kinds without an edge, and a record that names its step.
  [{ kind: "check", place: 0, next: 1, unwind: { kind: "escape" } }, "check(place=p:0, next=b:1, unwind=escape())"],
  [{ kind: "check", place: 2, next: 1, unwind: { kind: "abort" } }, "check(place=p:2, next=b:1, unwind=abort())"],
  [{ kind: "invoke", step: { protocol: 1, step: 2 }, operation, operands: [], destination: null, next: 0, unwind: { kind: "none" } },
    `invoke(operation=${operationText}, operands=[], destination=null, next=b:0, unwind=none(), step=MirStepRef(protocol=1, step=2))`],
  [{ kind: "throw", operand: constantOperand, unwind: { kind: "escape" } }, `throw(operand=${constantOperandText}, unwind=escape())`],
  [{ kind: "throw", operand: constantOperand, unwind: { kind: "handler", exception: null, target: 1 } },
    `throw(operand=${constantOperandText}, unwind=handler(exception=null, target=b:1))`],
  [{ kind: "return", value: placeOperand }, `return(value=${operandText})`],
  [{ kind: "return", value: null }, "return(value=null)"],
  [{ kind: "unreachable" }, "unreachable()"],
]) {
  test(`MIR terminator ${text} retains all normal, exceptional and suspension exits`, () => {
    const terminator = { ...site, ...value };
    const fullText = text.replace("(", `(${siteText}${text.endsWith("()") ? "" : ", "}`);
    const block = { ...site, id: 0, statements: [], terminator };
    roundtrip({ ...emptyValue, blocks: [block] }, document("", "", "", `MirBlock(${siteText}, id=b:0, statements=[], terminator=${fullText})`), text);
  });
}

test("MIR projects the same ordered suspension successors without reading an unrequested destination", () => {
  const terminator = { ...site, kind: "yield", step: null, operand: null, destination: 0, resume: 1,
    return: { destination: 2, target: 3 }, unwind: { kind: "handler", exception: 4, target: 5 } };
  const encoded = product.printMir({ ...emptyValue, blocks: [{ ...site, id: 0, statements: [], terminator }] });
  const decoded = product.parseMir(encoded);
  assert.equal(decoded.kind, "parsed");
  const selected = decoded.value.blocks[0].terminator;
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
  const passed = callSetup("borrow-shared");
  same(verified(passed.body, passed.context), [], "an admitted call passes its actual storage place");
  const visited = [];
  const visitor = { admit: () => null, address: place => { visited.push(place); return null; },
    capture: () => assert.fail("an ordinary call is not a closure capture") };
  assert.equal(product.visitMirStorageExposures(passed.body, visitor), null);
  assert.deepEqual(visited, [passed.body.blocks[0].terminator.arguments[0].place]);

  const counter = { admitted: 0 };
  const stop = { kind: "resource-limit" };
  const original = passed.body.blocks[0].terminator;
  const guarded = { ...passed.body, blocks: [{ ...passed.body.blocks[0], terminator: { ...original,
    arguments: [{ get kind() { assert.fail("the first refused operand is not read"); } }] } }] };
  assert.equal(product.visitMirStorageExposures(guarded, {
    ...visitor, admit: () => counter.admitted++ === 2 ? stop : null,
  }) === stop, true);
  assert.deepEqual(visited, [0]);
});

test("MIR missing API signatures retain physical receiver and every argument reference", () => {
  for (const passing of ["by-value", "borrow-shared"]) {
    const { body, context } = callSetup(passing);
    same(verified(body, context), [], "the actual source call and API remain valid before the physical mutation");
    for (const signature of [identities.sigId(99), identities.sigId(-1)]) {
      const terminator = body.blocks[0].terminator;
      const resolution = { ...terminator.callee.resolution, decision: { ...terminator.callee.resolution.decision,
        api: { ...terminator.callee.resolution.decision.api, signature },
        completion: { ...terminator.callee.resolution.decision.completion, signature } } };
      const changed = { ...body, blocks: [{ ...body.blocks[0], terminator: { ...terminator,
        callee: { ...terminator.callee, resolution }, receiver: { kind: "constant", constant: identities.constId(99) },
        arguments: passing === "by-value" ? [{ kind: "value", passing, operand: { kind: "constant", constant: identities.constId(99) } }]
          : [{ kind: "place", passing, place: identities.placeId(99) }],
      } }, body.blocks[1]] };
      const at = { kind: "instruction", block: 0, statement: null };
      same(verified(changed, context), [expectedViolation("operand-resolves", at),
        expectedViolation("operand-resolves", at), expectedViolation("call-receiver-exact", at), expectedViolation("operation-selected", at),
        expectedViolation("type-resolves", at, [{ kind: "number", value: signature }])],
      "an unavailable selected API cannot suppress either physical reference finding");
    }
  }
});

test("MIR no-value return is restricted to actual void and absence completion carriers", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  const absence = identities.tyId(context.types.terms.length);
  for (const completion of [identities.tyId(0), absence, identities.tyId(1)]) {
    const input = { ...context, source: { ...context.source, completion }, types: {
      terms: [...context.types.terms, { kind: "intrinsic", intrinsic: "absence" }],
      signatures: [{ ...context.types.signatures[0], result: completion }],
    } };
    same(verified({ ...body, result: completion }, input), completion === 1
      ? [expectedViolation("assignment-type", { kind: "instruction", block: 0, statement: null })] : [],
    "only the real native absence and void carriers admit a physical return without a value");
  }
});

for (const passing of ["by-value", "move", "byref-readonly", "byref-readwrite", "byref-writeonly-must-init", "borrow-shared", "borrow-mut"]) {
  for (const indirect of [false, true]) {
    test(`MIR ${indirect ? "indirect" : "direct"} call preserves exact ${passing} argument, receiver and destination`, () => {
      const argument = passing === "by-value" || passing === "move"
        ? { kind: "value", passing, operand: constantOperand } : { kind: "place", passing, place: 0 };
      const argumentText = argument.kind === "value" ? `value(passing=${JSON.stringify(passing)}, operand=${constantOperandText})`
        : `place(passing=${JSON.stringify(passing)}, place=p:0)`;
      const selected = indirect ? { kind: "indirect", operand: placeOperand, resolution: indirectResolution } : { kind: "direct", resolution: callee };
      const selectedText = indirect ? `indirect(operand=${operandText}, resolution=${indirectResolutionText})` : `direct(resolution=${calleeText})`;
      const terminator = { ...site, kind: "call", step: null, callee: selected, receiver: indirect ? placeOperand : null,
        arguments: [argument], destination: indirect ? 0 : null, next: 1,
        unwind: indirect ? { kind: "handler", exception: 2, target: 3 } : { kind: "escape" } };
      const text = `call(${siteText}, callee=${selectedText}, receiver=${indirect ? operandText : "null"}, arguments=[${argumentText}], destination=${indirect ? "p:0" : "null"}, next=b:1, unwind=${indirect ? "handler(exception=p:2, target=b:3)" : "escape()"}, step=null)`;
      roundtrip({ ...emptyValue, blocks: [{ ...site, id: 0, statements: [], terminator }] },
        document("", "", "", `MirBlock(${siteText}, id=b:0, statements=[], terminator=${text})`), `${passing}/${indirect}`);
    });
  }
}

test("MIR refuses a resolved callee that states its own list of captured locals", () => {
  const terminator = { ...site, kind: "call", step: null, callee: { kind: "direct", resolution: callee }, receiver: null,
    arguments: [], destination: null, next: 1, unwind: { kind: "escape" } };
  const text = document("", "", "", `MirBlock(${siteText}, id=b:0, statements=[], terminator=call(${siteText}, callee=direct(resolution=${calleeText}), ` +
    "receiver=null, arguments=[], destination=null, next=b:1, unwind=escape(), step=null))");
  roundtrip({ ...emptyValue, blocks: [{ ...site, id: 0, statements: [], terminator }] }, text, "resolved callee without a list");
  const at = text.indexOf(calleeText) + calleeText.length - 1;
  const earlier = `${text.slice(0, at)}, captures=[LocalRef(body=body:${JSON.stringify(bodyIdentity)}, local=l:0)]${text.slice(at)}`;
  const field = at + ", ".length;
  const lines = earlier.slice(0, field).split("\n");
  invalidText(earlier, field, ["end of record"], "c", lines.length, lines.at(-1).length + 1);
});

for (const [identity, text] of [
  [{ kind: "native-operator", operator: "/", carrier: "uint128" }, 'native-operator(operator="/", carrier="uint128")'],
  [{ kind: "bigint-operator", operator: "**" }, 'bigint-operator(operator="**")'],
  [{ kind: "string-operator", operator: "+" }, 'string-operator(operator="+")'],
  [{ kind: "boolean-operator", operator: "||" }, 'boolean-operator(operator="||")'],
  [{ kind: "absence-test", negated: false }, "absence-test(negated=false)"],
  [{ kind: "object-construction", parts: [] }, "object-construction(parts=[])"],
  [{ kind: "array-construction", parts: [] }, "array-construction(parts=[])"],
  [{ kind: "exact-array-construction", extent: "int32", holding: "by-reference", extentFailure: "abort", allocationFailure: "unwind",
    parts: [{ kind: "element", source: nodeRef, component: null, embedding: { kind: "identity" } }, { kind: "spread", source: nodeRef }] },
  `exact-array-construction(extent="int32", holding="by-reference", extentFailure="abort", allocationFailure="unwind", parts=[element(source=${nodeText}, component=null, embedding=identity()), spread(source=${nodeText})])`],
  [{ kind: "protocol", protocol: "dispose", asynchronous: true, steps: [], value: 1, completion: 2, yielded: null, sent: 3, thrown: 4 },
    'protocol(protocol="dispose", asynchronous=true, steps=[], value=t:1, completion=t:2, yielded=null, sent=t:3, thrown=t:4)'],
  [{ kind: "conversion", from: 1, to: 2, embedding: { kind: "identity" } }, "conversion(from=t:1, to=t:2, embedding=identity())"],
  [{ kind: "library", declaration: endpoint.declaration, bindings: bindingVector }, `library(declaration=def:"D[M[P[p];m];run]", bindings=${bindingText})`],
  [{ kind: "core", declaration: endpoint.declaration, bindings: bindingVector }, `core(declaration=def:"D[M[P[p];m];run]", bindings=${bindingText})`],
  [{ kind: "pointer-address" }, "pointer-address()"], [{ kind: "pointer-read" }, "pointer-read()"],
  [{ kind: "pointer-write" }, "pointer-write()"], [{ kind: "pointer-offset" }, "pointer-offset()"],
  [{ kind: "type-query" }, "type-query()"], [{ kind: "discard" }, "discard()"],
]) {
  test(`MIR nested selected operation ${identity.kind} is retained without target interpretation`, () => {
    const execution = identity.kind === "exact-array-construction" ? "array-initialization" : "pure";
    const selected = { decision: { kind: "selected", operation: identity, operands: [0, 1], result: 2, execution: { kind: execution } }, permissionScope: 0 };
    const selectedText = `TypedOperation(decision=selected(operation=${text}, operands=[t:0, t:1], result=t:2, execution=${execution}()), permissionScope=n:0)`;
    const terminator = { ...site, kind: "invoke", step: null, operation: selected, operands: [placeOperand, constantOperand], destination: 0, next: 1, unwind: { kind: "escape" } };
    const fullText = `invoke(${siteText}, operation=${selectedText}, operands=[${operandText}, ${constantOperandText}], destination=p:0, next=b:1, unwind=escape(), step=null)`;
    roundtrip({ ...emptyValue, blocks: [{ ...site, id: 0, statements: [], terminator }] },
      document("", "", "", `MirBlock(${siteText}, id=b:0, statements=[], terminator=${fullText})`), identity.kind);
  });
}

test("MIR origins retain every lowering pass, exact expansion string and source LocalRef", () => {
  const passes = ["front", "decls", "infer", "elaborate", "validate", "lower-mir", "evaluate", "metadata", "liveness",
    "initialization", "refinements", "origins", "suspension", "errorStorage", "pointerBacking", "summaries", "pipeline"];
  const derived = [...passes.map(pass => ({ kind: "lowering", pass })), { kind: "expansion", expansion: "\uD800.expansion\n" }];
  const exactOrigin = { ...origin, start: -0, length: 1.25, derived };
  const exactText = `Origin(module=mod:"M[P[p];m]", start=-0, length=1.25, derived=[${passes.map(pass => `lowering(pass=${JSON.stringify(pass)})`).join(", ")}, expansion(expansion=exp:"\\ud800.expansion\\n")])`;
  const local = { id: 0, storage: 0, role: { kind: "user" }, mode: "local", source: { body: bodyIdentity, local: 2 }, origin: exactOrigin };
  roundtrip({ ...emptyValue, locals: [local] }, document(`MirLocal(id=l:0, storage=t:0, role=user(), mode="local", source=LocalRef(body=body:${JSON.stringify(bodyIdentity)}, local=l:2), origin=${exactText})`, "", "", ""), "all origin derivations and unnormalized range");
});

const returnNodeText = `NodeRef(body=body:${JSON.stringify(bodyIdentity)}, node=n:1)`;
const returnSiteText = `origin=${originText}, tir=${returnNodeText}`;
const simpleBlockText = `MirBlock(${siteText}, id=b:0, statements=[], terminator=return(${returnSiteText}, value=null))`;

function parsedBody(text = document("", "", "", simpleBlockText, undefined, undefined, entryText)) {
  const parsed = product.parseMir(text);
  assert.equal(parsed.kind, "parsed", "independently authored verifier input has its real public typed construction");
  return parsed.value;
}

function sourceContext(body = parsedBody()) {
  const decoded = identities.decodeBodyId(body.body);
  assert.equal(decoded.kind, "decoded");
  const owner = decoded.value.owner;
  const header = (id, parent) => ({ id: identities.nodeId(id), origin: body.blocks[0].origin,
    parent: parent === null ? null : identities.nodeId(parent), flags: [], loc: { pos: 0, end: 0 } });
  const root = { ...header(0, null), kind: "Block", statements: { loc: { pos: 0, end: 0 }, nodes: [
    { ...header(1, 0), kind: "ReturnStatement", expression: null, tsonic: null },
  ] }, multiLine: false, tsonic: null };
  const scope = { classParameters: [], methodParameters: [], capturedParameters: [], selfOwners: [] };
  const source = { body: body.body, owner, bindings: { kind: "parametric" }, lexicalBindings: bindingVector,
    dependence: "parametric", signature: identities.sigId(0), completion: identities.tyId(0), yielded: null, sent: null,
    params: [], locals: [], root, nestedBodies: [], captures: [], scopes: [{ node: identities.nodeId(0), parent: null, attributes: [] }],
    evidence: [], reachesEnd: null, asynchronous: false, generator: false };
  const types = { terms: [{ kind: "intrinsic", intrinsic: "void" }, { kind: "primitive", primitive: "bool" },
    { kind: "string" }, { kind: "primitive", primitive: "int32" }, { kind: "intrinsic", intrinsic: "unknown" }],
  signatures: [{ id: identities.sigId(0), declaration: owner, owner: { kind: "body", value: { body: body.body, node: identities.nodeId(0) } },
    composition: null, kind: "call", typeParameters: [], receiver: null, parameters: [], result: identities.tyId(0) }] };
  const declarations = new Map([[owner, { scope, parameterCount: 0, endpoints: [
    { declaration: owner, role: "api-body", signature: identities.sigId(0), body: body.body },
  ] }]]);
  const declarationOf = definition => {
    assert.equal(declarations.has(definition), true, `no undeclared MIR declaration lookup: ${definition}`);
    return declarations.get(definition);
  };
  const bodyOwners = new Map([[body.body, owner]]);
  const bodyOwner = identity => {
    assert.equal(bodyOwners.has(identity), true, `no undeclared MIR body-owner lookup: ${identity}`);
    return bodyOwners.get(identity);
  };
  return { selectedNativeFacts: nativeFactsFixture(), limits: verificationLimits, requiredEntries: [0], source, bodyOf: () => null,
    types, declarationOf, declarations, bodyOwner, bodyOwners };
}

/** The findings of a verification that ran to its end. A refusal for resources is not a list of findings and fails the case. */
function selectedParameter(source, selection) {
  const identity = identities.nodeId(10000);
  return { id: identity, origin: source.root.origin, parent: null, flags: [], loc: source.root.loc,
    kind: "Parameter", modifiers: null, dotDotDotToken: null, questionToken: null, type: null, initializer: { kind: "none" },
    name: { id: identities.nodeId(10001), origin: source.root.origin, parent: identity, flags: [], loc: source.root.loc,
      kind: "Identifier", text: selection.role === "this" ? "this" : "value",
      tsonic: { role: "declaration-name", declaration: { kind: "local", local: selection.local }, storage: selection.storage } },
    tsonic: selection };
}

test("MIR selected header roots retain their occurrence and exclude separately-owned default syntax", async () => {
  const control = await import("../../packages/host/dist/ir-mir/verify-control.js");
  const text = await import("../../packages/host/dist/ir-mir/text.js");
  const decisions = await import("../../packages/host/dist/ir-mir/text-decisions.js");
  const texts = control.createWireTexts(decisions.createDecisionWires(text.createScalarWires()));
  const context = sourceContext();
  const initializer = "B[D[M[P[p];m];default];default-argument;0]";
  const parameter = selectedParameter(context.source, { local: { body: context.source.body, local: identities.localId(0) },
    declaration: context.source.owner, role: "default", passing: "by-value", initializer, storage: identities.tyId(1) });
  parameter.initializer = { kind: "ready-default", root: { id: identities.nodeId(10002), origin: parameter.origin, parent: parameter.id,
    flags: [], loc: parameter.loc, kind: "FalseKeyword", tsonic: { type: identities.tyId(1), convertedType: identities.tyId(1),
      conversion: { kind: "identity" }, narrowing: null, evidenceIndex: null, demand: { kind: "always" }, role: "value" } } };
  const source = { ...context.source, params: [parameter] };
  const { nodes } = control.sourceNodes(source, texts, preparationMeter(), false);
  assert.equal(nodes.get(parameter.id).node, parameter, "the selected original parameter is an eligible MIR occurrence");
  assert.equal(nodes.get(parameter.name.id).node, parameter.name, "the header's eligible child is retained");
  assert.equal(nodes.has(parameter.initializer.root.id), false, "the separate initializer body is not callable execution");
  assert.equal(nodes.get(parameter.id).bodies.has(initializer), true, "the actual placed initializer identity stays on its header");
  assert.equal(control.sourceNodes({ ...source, params: [parameter, parameter] }, texts, preparationMeter(), false).nodes.size, nodes.size,
    "the same canonical object can be reached twice without a second occurrence");
  assert.throws(() => control.sourceNodes({ ...source, params: [parameter, structuredClone(parameter)] }, texts, preparationMeter(), false),
    /conflicting syntax occurrences/);
});

test("MIR execution occurrences exclude actual unopened checked module declarations", async () => {
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const control = await import("../../packages/host/dist/ir-mir/verify-control.js");
  const text = await import("../../packages/host/dist/ir-mir/text.js");
  const decisions = await import("../../packages/host/dist/ir-mir/text-decisions.js");
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", "export function latent<T>(value: T): T { return value; }");
  const outcome = analyzeHostProgram(input);
  assert.equal(outcome.kind, "ok", JSON.stringify(outcome.diagnostics));
  const chapter = outcome.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const body = chapter.bodies.find(row => row.kind === "selected" && row.tir.root.kind === "SourceFile");
  const [declaration] = body.tir.root.statements.nodes;
  assert.equal(declaration.kind, "checked-declaration");
  assert.equal(declaration.node.kind, "FunctionDeclaration");
  const { nodes } = control.sourceNodes(body.tir, control.createWireTexts(decisions.createDecisionWires(text.createScalarWires())), preparationMeter(), false);
  assert.equal(nodes.get(body.tir.root.id)?.node === body.tir.root, true);
  assert.equal(nodes.has(declaration.node.id), false);
  assert.equal(nodes.has(declaration.node.body.id), false);
});

test("MIR verification refuses crossed, unearned and omitted required cleanup transfers", async () => {
  const fixture = await loadFrontFixture();
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { verifyMir } = await import("../../packages/host/dist/ir-mir/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `export function run(flag: boolean): boolean {
    try { flag = !flag; } finally { flag = !flag; }
    try { return flag; } finally { flag = !flag; }
  }`, ["run"]);
  const published = analyzeHostProgram(input);
  assert.equal(published.kind, "ok");
  const body = published.value.modules.flatMap(row => row.bodies)
    .find(row => row.kind === "selected" && row.instance.body.includes(";run];function;0]"));
  assert.ok(body);
  const source = captureSourceBarrier(input);
  assert.equal(source.kind, "ok");
  const typed = typeSourceBarrier(input, source.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok");
  const context = { selectedNativeFacts: input.snapshot.nativeFacts, source: body.tir, types: published.value.index.types,
    limits: input.limits.mirVerification, requiredEntries: body.mir.entries.map(row => row.provided), declarationOf: typed.value.declarationOf,
    bodyOwner: identity => fixture.ids.decodeBodyId(identity).value.owner, bodyOf: () => null };
  assert.deepEqual(verifyMir(body.mir, context), { kind: "complete", violations: [] });
  let refused = 0;
  let admitted = context.limits.maximumWork;
  const at = maximumWork => verifyMir(body.mir, { ...context, limits: { maximumWork } });
  while (admitted - refused > 1) {
    const middle = refused + Math.floor((admitted - refused) / 2);
    if (at(middle).kind === "resource-limit") refused = middle;
    else admitted = middle;
  }
  for (let maximumWork = 0; maximumWork < admitted; maximumWork += 1)
    assert.deepEqual(at(maximumWork), { kind: "resource-limit", body: body.instance.body, dimension: "work", maximum: maximumWork });
  assert.deepEqual(at(admitted), { kind: "complete", violations: [] });
  const [first, second] = body.mir.blocks.filter(row => row.terminator.kind === "cleanup-enter");
  assert.ok(first && second);
  assert.notEqual(first.terminator.entry, second.terminator.entry);
  for (const [terminator, reason] of [
    [{ ...first.terminator, entry: second.terminator.entry }, "cleanup-source-region"],
    [{ ...first.terminator, transfer: "unwind" }, "entry-transfer"],
  ]) {
    const corrupted = { ...body.mir, blocks: body.mir.blocks.map(row => row !== first ? row : { ...row, terminator }) };
    const verification = verifyMir(corrupted, context);
    assert.equal(verification.kind, "complete");
    assert.deepEqual(verification.violations, [{ rule: "cleanup-control-exact",
      site: { kind: "instruction", body: body.instance.body, block: first.id, statement: null },
      detail: [{ kind: "text", value: reason }] }]);
  }
  const [normal, returned] = [first, second].map(block => body.mir.blocks[block.terminator.continuation]);
  assert.equal(returned.terminator.kind, "return");
  const rows = [
    [second.id, body.mir.blocks.map(row => row === second ? { ...row, terminator: returned.terminator } : row)],
    [first.id, body.mir.blocks.map(row => {
      const { terminator } = row;
      if (row === first) return { ...row, terminator: { ...terminator, kind: "goto", target: normal.id } };
      if (row === second) return { ...row, terminator: returned.terminator };
      if (terminator.kind === "cleanup-resume") return { ...row, terminator: { ...terminator, kind: "unreachable" } };
      return row;
    })],
  ];
  for (const [block, blocks] of rows) {
    const verification = verifyMir({ ...body.mir, blocks }, context);
    assert.equal(verification.kind, "complete");
    assert.deepEqual(verification.violations, [{ rule: "cleanup-control-exact",
      site: { kind: "instruction", body: body.instance.body, block, statement: null },
      detail: [{ kind: "text", value: "required-cleanup" }] }]);
  }
});

function verified(body, context) {
  const outcome = product.verifyMir(body, context);
  assert.equal(outcome.kind, "complete", "the body was verified to the end, not refused for resources");
  return outcome.violations;
}
const verificationLimits = { maximumWork: 1000000 };

test("MIR entries use the selected required omission capability without changing the formal kind or supplied count", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  const declaration = identities.decodeBodyId(body.body).value.owner;
  const parameter = { declaration, kind: "required", type: identities.tyId(0), passing: "by-value", initializer: null, acceptsOmission: true };
  context.requiredEntries = [1, 0];
  context.types.signatures[0].parameters = [parameter];
  context.source.params = [selectedParameter(context.source, { local: { body: body.body, local: identities.localId(0) }, declaration,
    role: "required", passing: "by-value", initializer: null, storage: identities.tyId(0) })];
  context.source.locals = [{ id: identities.localId(0), declaration: { kind: "item", value: { owner: declaration, node: identities.nodeId(0) } },
    name: "value", role: "parameter", capturedFrom: null, mutable: false, storage: identities.tyId(0) }];
  context.declarations.get(declaration).parameterCount = 1;
  body.locals = [{ id: identities.localId(0), storage: identities.tyId(0), role: { kind: "parameter", index: 0 }, mode: "by-value",
    source: { body: body.body, local: identities.localId(0) }, origin: body.blocks[0].origin }];
  body.entries = [{ provided: 1, block: identities.blockId(0) }, { provided: 0, block: identities.blockId(0) }];
  same(verified(body, context), [], "the actual required void formal admits both genuine supplied counts");
  parameter.acceptsOmission = false;
  same(verified(body, context), [expectedViolation("entries-exact", { kind: "body" })], "the same type never invents omission capability");
  body.entries.pop();
  context.requiredEntries = [1];
  same(verified(body, context), [], "the nonomissible selected formal admits only the supplied entry");
  parameter.acceptsOmission = undefined;
  same(verified(body, context), [expectedViolation("entries-exact", { kind: "body" })], "missing selected capability is not known nonomissibility");
  context.types.signatures[0].parameters = [undefined];
  same(verified(body, context), [expectedViolation("entries-exact", { kind: "body" })], "a sparse formal is not an omissible entry");
  context.requiredEntries = [0];
  parameter.kind = "rest";
  parameter.acceptsOmission = true;
  context.types.signatures[0].parameters = [parameter];
  body.entries = [{ provided: 0, block: identities.blockId(0) }];
  same(verified(body, context), [], "rest does not contribute a fixed supplied count even when omission is admitted");
  body.entries = [{ provided: 1, block: identities.blockId(0) }];
  context.types.signatures[0].parameters = [];
  same(verified(body, context), [expectedViolation("entries-exact", { kind: "body" })], "a missing selected formal never supplies an entry default");
});

function expectedViolation(rule, site, detail = []) {
  return { rule, site: { body: bodyIdentity, ...site }, detail };
}

test("real source TIR return body verifies straight-line, diamond, loop and unreachable blocks without lowering again", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  same(verified(body, context), [], "complete straight-line violation vector");
  const sharedReturn = context.source.root.statements.nodes[0];
  same(verified(body, { ...context, source: { ...context.source, root: { ...context.source.root,
    statements: { ...context.source.root.statements, nodes: [sharedReturn, sharedReturn] },
  } } }), [], "a shared physical syntax node is inventoried once without duplicating its selected evidence");
  const other = identities.encodeBodyId({ owner: context.source.owner, role: "function", ordinal: 1 });
  same(verified({ ...body, blocks: [{ ...body.blocks[0], terminator: {
    ...body.blocks[0].terminator, tir: { body: other, node: identities.nodeId(1) },
  } }] }, context), [expectedViolation("cross-owner-qualified", { kind: "instruction", block: 0, statement: null })],
    "a physical terminator cannot borrow a same-number source node from another body");
  const block = body.blocks[0];
  const next = id => ({ ...block, id: identities.blockId(id) });
  const diamond = { ...body, blocks: [
    { ...block, terminator: { ...block.terminator, kind: "switch", step: null, operand: { kind: "constant", constant: identities.constId(0) },
      targets: [{ constant: identities.constId(0), target: identities.blockId(1) }], otherwise: identities.blockId(2) } },
    { ...next(1), terminator: { ...block.terminator, kind: "goto", target: identities.blockId(3) } },
    { ...next(2), terminator: { ...block.terminator, kind: "goto", target: identities.blockId(3) } }, next(3),
  ], constants: [{ id: identities.constId(0), type: identities.tyId(1), value: { kind: "literal", value: { kind: "boolean", value: true } } }] };
  same(verified(diamond, context), [], "complete diamond violation vector");
  const loop = { ...body, blocks: [{ ...block, terminator: { ...block.terminator, kind: "goto", target: identities.blockId(0) } }, next(1)] };
  same(verified(loop, context), [], "complete loop and unreachable-block violation vector");
});

for (const [name, change, expected] of [
  ["entry-block-zero", body => ({ ...body, blocks: [] }),
    [expectedViolation("entry-block-zero", { kind: "body" }), expectedViolation("entries-exact", { kind: "body" })]],
  ["local-id-dense", body => ({ ...body, locals: [{ id: identities.localId(1), storage: identities.tyId(0), role: { kind: "temporary" }, mode: "local", source: null, origin: body.blocks[0].origin }] }),
    [expectedViolation("local-id-dense", { kind: "body" }, [{ kind: "number", value: 0 }])]],
  ["constant-id-dense", body => ({ ...body, constants: [{ id: identities.constId(1), type: identities.tyId(1), value: { kind: "literal", value: { kind: "boolean", value: true } } }] }),
    [expectedViolation("constant-id-dense", { kind: "body" }, [{ kind: "number", value: 0 }])]],
  ["place-id-dense", body => ({ ...body, places: [{ id: identities.placeId(1), storage: identities.tyId(0), origin: body.blocks[0].origin,
    base: { kind: "static", definition: identities.decodeBodyId(body.body).value.owner } }] }),
    [expectedViolation("place-id-dense", { kind: "body" }, [{ kind: "number", value: 0 }])]],
  ["block-id-dense", body => ({ ...body, blocks: [{ ...body.blocks[0], id: identities.blockId(1) }] }),
    [expectedViolation("block-id-dense", { kind: "body" }, [{ kind: "number", value: 0 }]), expectedViolation("entry-block-zero", { kind: "body" })]],
  ["place-root-resolves", body => ({ ...body, places: [{ id: identities.placeId(0), storage: identities.tyId(0), origin: body.blocks[0].origin,
    base: { kind: "local", local: identities.localId(9) } }] }), [expectedViolation("place-root-resolves", { kind: "place", place: 0 })]],
  ["place-parent-precedes", body => ({ ...body, places: [{ id: identities.placeId(0), storage: identities.tyId(0), origin: body.blocks[0].origin,
    base: { kind: "place", place: identities.placeId(0), projection: { kind: "deref" }, tir: nodeRef } }] }), [expectedViolation("place-parent-precedes", { kind: "place", place: 0 })]],
  ["origin-valid", body => ({ ...body, locals: [{ id: identities.localId(0), storage: identities.tyId(0), role: { kind: "temporary" }, mode: "local", source: null,
    origin: { ...body.blocks[0].origin, start: -1 } }] }), [expectedViolation("origin-valid", { kind: "local", local: 0 })]],
  ["tir-node-resolves", body => ({ ...body, blocks: [{ ...body.blocks[0], tir: { body: body.body, node: identities.nodeId(99) } }] }),
    [expectedViolation("tir-node-resolves", { kind: "block", block: 0 })]],
  ["operand-resolves", body => ({ ...body, blocks: [{ ...body.blocks[0], terminator: { ...body.blocks[0].terminator,
    value: { kind: "constant", constant: identities.constId(9) } } }] }), [expectedViolation("operand-resolves", { kind: "instruction", block: 0, statement: null })]],
  ["edge-target-resolves", body => ({ ...body, blocks: [{ ...body.blocks[0], terminator: { ...body.blocks[0].terminator,
    kind: "goto", target: identities.blockId(99) } }] }), [expectedViolation("edge-target-resolves", { kind: "instruction", block: 0, statement: null },
    [{ kind: "text", value: "normal" }, { kind: "number", value: 99 }])]],
  ["completion-selector-total", body => ({ ...body, locals: [{ id: identities.localId(0), storage: identities.tyId(1), role: { kind: "completion" }, mode: "local", source: null, origin: body.blocks[0].origin }] }),
    [expectedViolation("completion-selector-total", { kind: "local", local: 0 })]],
]) {
  test(`MIR rule ${name} has an independently authored complete valid/opposite vector`, () => {
    const body = parsedBody();
    const context = sourceContext(body);
    same(verified(body, context), [], `${name}: coherent valid vector`);
    same(verified(change(body), context), expected, `${name}: complete minimal invalid vector`);
  });
}

test("MIR sparse public row inventories retain each original position and complete later reference findings", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  same(verified(body, context), [], "all four complete empty row inventories are valid");
  for (const [field, rule] of [["locals", "local-id-dense"], ["constants", "constant-id-dense"], ["places", "place-id-dense"], ["blocks", "block-id-dense"]]) {
    const expected = [expectedViolation(rule, { kind: "body" }, [{ kind: "number", value: 0 }])];
    if (field === "blocks") expected.push(expectedViolation("entry-block-zero", { kind: "body" }));
    same(verified({ ...body, [field]: new Array(1) }, context), expected, `${field} keeps the actual missing slot`);
  }
  const child = { id: identities.placeId(1), storage: identities.tyId(0), origin: body.blocks[0].origin,
    base: { kind: "place", place: identities.placeId(0), projection: { kind: "deref" }, tir: nodeRef } };
  const places = new Array(2);
  places[1] = child;
  same(verified({ ...body, places }, context), [
    expectedViolation("place-id-dense", { kind: "body" }, [{ kind: "number", value: 0 }]),
    expectedViolation("place-root-resolves", { kind: "place", place: 1 }),
  ], "a later actual projection reports its missing parent without repairing or compacting the row");
});

test("MIR origins validate exact finite spans at every physical site without repairing negative zero or overflow", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  const origin = body.blocks[0].origin;
  const local = { id: identities.localId(0), storage: identities.tyId(0), role: { kind: "temporary" }, mode: "local", source: null, origin };
  for (const field of ["start", "length"]) for (const value of [-0, -1, 0.5, NaN, Infinity, -Infinity]) {
    same(verified({ ...body, locals: [{ ...local, origin: { ...origin, [field]: value } }] }, context),
      [expectedViolation("origin-valid", { kind: "local", local: 0 })], `complete invalid ${field}=${String(value)} local span`);
  }
  const overflow = { ...origin, start: Number.MAX_SAFE_INTEGER, length: 1 };
  same(verified({ ...body, locals: [{ ...local, origin: overflow }] }, context),
    [expectedViolation("origin-valid", { kind: "local", local: 0 })], "individually safe coordinates cannot overflow their complete span");
  const invalid = { ...origin, length: -1 };
  const place = { id: identities.placeId(0), storage: identities.tyId(0), base: { kind: "static", definition: context.source.owner }, origin: invalid };
  same(verified({ ...body, places: [place] }, context), [expectedViolation("origin-valid", { kind: "place", place: 0 })], "complete invalid place-origin vector");
  same(verified({ ...body, blocks: [{ ...body.blocks[0], origin: invalid }] }, context),
    [expectedViolation("origin-valid", { kind: "block", block: 0 })], "complete invalid block-origin vector");
  const statement = { ...site, origin: invalid, kind: "storage-live", local: local.id };
  same(verified({ ...body, locals: [local], blocks: [{ ...body.blocks[0], statements: [statement] }] }, context),
    [expectedViolation("origin-valid", { kind: "instruction", block: 0, statement: 0 })], "complete invalid statement-origin vector");
  same(verified({ ...body, blocks: [{ ...body.blocks[0], terminator: { ...body.blocks[0].terminator, origin: invalid } }] }, context),
    [expectedViolation("origin-valid", { kind: "instruction", block: 0, statement: null })], "complete invalid terminator-origin vector");
  const foreign = identities.encodeModuleId({ package: identities.encodePackageId("p"), path: "foreign" });
  same(verified({ ...body, blocks: [{ ...body.blocks[0], origin: { ...origin, module: foreign } }] }, context),
    [expectedViolation("origin-valid", { kind: "block", block: 0 })], "existing source-node correlation cannot borrow a different module span");
});

test("MIR receiver checks cannot silently accept an unresolved source-frame signature", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  same(verified(body, context), [], "the actual supplied source signature exists");
  same(verified(body, { ...context, types: { ...context.types, signatures: [] } }),
    [expectedViolation("type-resolves", { kind: "body" }, [{ kind: "number", value: 0 }])],
    "missing signature data is an unresolved reference, not a receiver-check waiver");
  for (const value of [-0, -1, 0.5, NaN, Infinity, 99]) same(verified(body, { ...context,
    source: { ...context.source, signature: identities.sigId(value) } }),
  [expectedViolation("type-resolves", { kind: "body" }, [{ kind: "number", value }])],
  "the nominal signature constructor admits numbers; a frame lookup requires the exact canonical arena domain");
  same(verified(body, { ...context, types: { ...context.types, signatures: [{ ...context.types.signatures[0], id: identities.sigId(1) }] } }),
    [expectedViolation("type-resolves", { kind: "body" }, [{ kind: "number", value: 0 }])],
    "a differently identified row cannot impersonate the requested signature");
});

test("MIR type resolution and closure distinguish unknown IDs, open terms and transitive signature references", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  const local = { id: identities.localId(0), storage: identities.tyId(99), role: { kind: "temporary" }, mode: "local", source: null, origin: body.blocks[0].origin };
  same(verified({ ...body, locals: [local] }, context), [expectedViolation("type-resolves", { kind: "local", local: 0 }, [{ kind: "number", value: 99 }])], "missing type complete vector");
  const open = { ...context, types: { ...context.types, terms: [...context.types.terms, { kind: "open", group: identities.encodeGroupId([body.body]), variable: 0 }] } };
  same(verified({ ...body, locals: [{ ...local, storage: identities.tyId(5) }] }, open),
    [expectedViolation("type-closed", { kind: "local", local: 0 }, [{ kind: "number", value: 5 }])], "open type complete vector");
  const signature = { ...context.types.signatures[0], result: identities.tyId(99) };
  const recursive = { ...context, types: { terms: [...context.types.terms, { kind: "callable", calls: [identities.sigId(0)], constructs: [] }], signatures: [signature] } };
  same(verified({ ...body, locals: [{ ...local, storage: identities.tyId(5) }] }, recursive),
    [expectedViolation("type-resolves", { kind: "local", local: 0 }, [{ kind: "number", value: 5 }])], "transitive callable signature failure full vector");
});

test("borrowed signature parameter holes report the complete unresolved reference instead of throwing", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  const owner = context.source.owner;
  const local = { id: identities.localId(0), storage: identities.tyId(5),
    role: { kind: "temporary" }, mode: "local", source: null, origin: body.blocks[0].origin };
  const parameters = [0, 1].map(() => ({ declaration: owner, kind: "required",
    type: identities.tyId(1), passing: "by-value", initializer: null, acceptsOmission: false }));
  const typeParameters = [0, 1].map(index => ({ declaration: typeParameterDeclaration(owner, index),
    constraint: null, default: null }));
  const signature = { ...context.types.signatures[0], id: identities.sigId(1), parameters, typeParameters };
  const verify = selected => verified({ ...body, locals: [local] }, {
    ...context, types: { terms: [...context.types.terms,
      { kind: "callable", calls: [identities.sigId(1)], constructs: [identities.sigId(1)] }],
    signatures: [context.types.signatures[0], selected] },
  });
  same(verify(signature), [], "complete dense opposite");
  for (const reference of [-1, -0, 99]) {
    const input = { ...body, locals: [local] };
    same(verified(input, { ...context, types: { terms: [...context.types.terms,
      { kind: "callable", calls: [identities.sigId(reference)], constructs: [] }], signatures: context.types.signatures } }),
      [expectedViolation("type-resolves", { kind: "local", local: 0 }, [{ kind: "number", value: 5 }])],
      "a callable's actual missing or nonordinal signature cannot disappear from its transitive closure");
  }
  for (const field of ["parameters", "typeParameters"])
    for (const holes of [[0], [1], [0, 1]]) {
      const borrowed = signature[field].slice();
      for (const index of holes) delete borrowed[index];
      same(verify({ ...signature, [field]: borrowed }), [
        expectedViolation("type-resolves", { kind: "local", local: 0 }, [{ kind: "number", value: 5 }]),
      ], field + "/" + holes.join(","));
    }
});

test("MIR type closure walks every declared term relation and all signature child families exactly once", async () => {
  const { verifyTypeReferences } = await import("../../packages/host/dist/ir-mir/verify-types.js");
  const body = parsedBody();
  const context = sourceContext(body);
  const owner = context.source.owner;
  const reference = { kind: "body", value: { body: body.body, node: identities.nodeId(0) } };
  const parameter = typeParameterDeclaration(owner, 0);
  const local = { id: identities.localId(0), storage: identities.tyId(5), role: { kind: "temporary" }, mode: "local", source: null, origin: body.blocks[0].origin };
  const memberRow = { key: { kind: "text", value: "x" }, origins: [], readOrigins: [], writeOrigins: [], kind: "property",
    read: identities.tyId(1), write: identities.tyId(1), optional: false, readonly: false };
  const shapes = [
    { kind: "primitive", primitive: "int32" }, { kind: "string" }, { kind: "intrinsic", intrinsic: "unknown" },
    { kind: "literal", value: { kind: "boolean", value: true }, base: identities.tyId(1) },
    { kind: "union", members: [identities.tyId(1), identities.tyId(2)] },
    { kind: "intersection", members: [identities.tyId(1), identities.tyId(2)] },
    { kind: "optional", value: identities.tyId(1) }, { kind: "array", element: identities.tyId(1), readonly: true },
    { kind: "fixed-array", element: identities.tyId(1), extent: { length: 9007199254740993n, runtimeBase: "bigint" } },
    { kind: "tuple", elements: [{ kind: "required", type: identities.tyId(1), declaration: null }], readonly: false },
    { kind: "shape", members: [memberRow, { ...memberRow, key: { kind: "text", value: "readOnly" }, write: null },
      { ...memberRow, key: { kind: "text", value: "writeOnly" }, read: null }],
      indexes: [{ declaration: owner, key: identities.tyId(2), read: identities.tyId(1), write: identities.tyId(1), readonly: false },
        { declaration: owner, key: identities.tyId(2), read: identities.tyId(1), write: null, readonly: true }], calls: [identities.sigId(1)], constructs: [identities.sigId(2)] },
    { kind: "callable", calls: [identities.sigId(1)], constructs: [identities.sigId(2)] },
    { kind: "declared", definition: owner, arguments: [identities.tyId(1)], facet: "instance", extent: null },
    { kind: "construction-reference", definition: { occurrence: { body: body.body, node: identities.nodeId(0) }, captures: [] }, arguments: [identities.tyId(1)] },
    { kind: "enum", definition: owner }, { kind: "param", parameter }, { kind: "self", owner },
    { kind: "projection", source: identities.tyId(1), projection: { kind: "awaited" } },
    { kind: "projection", source: identities.tyId(1), projection: { kind: "component", component: { root: reference, path: [
      { kind: "sum-arm", family: { origin: "inferred", component: { root: reference, path: [] }, parameters: [],
        roles: [{ authoredIndex: 0, component: reference, member: identities.tyId(1) }] }, index: 0 },
      { kind: "parameter", signature: identities.sigId(1), index: 0 }, { kind: "receiver", signature: identities.sigId(1) },
      { kind: "signature-tail", signature: identities.sigId(1), start: 0, readonly: true }, { kind: "result", signature: identities.sigId(1) },
      { kind: "class-value" },
    ] } } },
  ];
  const signature = { ...context.types.signatures[0], id: identities.sigId(1), receiver: identities.tyId(1),
    parameters: [{ declaration: owner, kind: "required", type: identities.tyId(2), passing: "by-value", initializer: null, acceptsOmission: false }],
    typeParameters: [{ declaration: parameter, constraint: identities.tyId(1), default: identities.tyId(2) }],
    composition: { kind: "union", signatures: [identities.sigId(0)] } };
  const construct = { ...signature, id: identities.sigId(2), kind: "construct", receiver: null,
    typeParameters: [{ ...signature.typeParameters[0], constraint: null, default: null }], composition: null };
  for (const term of shapes) {
    const input = { ...context, types: { terms: [...context.types.terms, term], signatures: [...context.types.signatures, signature, construct] } };
    same(verified({ ...body, locals: [local] }, input), [], `complete type/signature closure for ${term.kind}`);
    const roots = [{ type: local.storage, site: { kind: "local", body: body.body, local: local.id } }];
    const signatures = [{ signature: signature.id, site: { kind: "body", body: body.body } },
      { signature: construct.id, site: { kind: "body", body: body.body } }];
    const complete = { spent: 0, maximum: 100000, exhausted: false };
    same(verifyTypeReferences(input.types, roots, signatures, complete), [], "the actual whole child inventory is closed");
    for (let maximum = 0; maximum <= complete.spent; maximum += 1) {
      const meter = { spent: 0, maximum, exhausted: false };
      const checkReads = target => new Proxy(target, { get(rows, key) {
        assert.equal(meter.exhausted, false, "no row or vector read follows refusal");
        return Reflect.get(rows, key);
      } });
      const table = { terms: checkReads(input.types.terms), signatures: checkReads(input.types.signatures) };
      same(verifyTypeReferences(table, checkReads(roots), checkReads(signatures), meter), [], "no partial graph finding on any under-limit path");
      assert.equal(meter.exhausted, maximum < complete.spent, `every ${term.kind} child/root/vector admission is bounded`);
    }
  }
  const broken = { ...context, types: { ...context.types, terms: [...context.types.terms,
    { kind: "union", members: [identities.tyId(6), identities.tyId(99)] }, { kind: "open", group: identities.encodeGroupId([body.body]), variable: 0 }] } };
  same(verified({ ...body, locals: [local] }, broken), [
    expectedViolation("type-resolves", { kind: "local", local: 0 }, [{ kind: "number", value: 5 }]),
    expectedViolation("type-closed", { kind: "local", local: 0 }, [{ kind: "number", value: 5 }]),
  ], "both independent flags propagate through the same root without suppressing one another");
  const error = { ...context, types: { ...context.types, terms: [...context.types.terms, { kind: "error" }] } };
  same(verified({ ...body, locals: [local] }, error), [expectedViolation("type-closed", { kind: "local", local: 0 }, [{ kind: "number", value: 5 }])], "error term is not a closed executable type");
  for (const table of [broken.types, error.types]) {
    const roots = [{ type: local.storage, site: { kind: "local", body: body.body, local: local.id } }];
    const complete = { spent: 0, maximum: 100000, exhausted: false };
    const expected = verifyTypeReferences(table, roots, [], complete);
    for (let maximum = 0; maximum <= complete.spent; maximum += 1) {
      const meter = { spent: 0, maximum, exhausted: false };
      same(verifyTypeReferences(table, roots, [], meter), maximum < complete.spent ? [] : expected,
        "both propagation flags, queue growth and finding publication stop at every charged boundary");
      assert.equal(meter.exhausted, maximum < complete.spent);
    }
  }
});

test("MIR decision-root collection shares admission across bindings, components and selected nested calls", async () => {
  const { decisionReferences } = await import("../../packages/host/dist/ir-mir/verify.js");
  const base = parsedBody();
  const context = sourceContext(base);
  const ref = { kind: "body", value: { body: base.body, node: 0 } };
  const empty = { root: ref, path: [] };
  const parameter = typeParameterDeclaration(context.source.owner, 0);
  const vector = { classBindings: [{ kind: "bound", parameter, type: 1 }], methodBindings: [{ kind: "bound", parameter, type: 1 }],
    capturedBindings: [{ kind: "bound", parameter, type: 1 }], selfBindings: [{ kind: "bound", owner: parameter.owner, type: 1 }] };
  const scope = { classParameters: [parameter], methodParameters: [parameter], capturedParameters: [parameter], selfOwners: [parameter.owner] };
  const receiving = { ...context, declarationOf: definition => {
    const declared = context.declarationOf(definition);
    return declared === null ? null : { ...declared, scope };
  } };
  const component = { root: ref, path: [{ kind: "parameter", signature: 0, index: 0 },
    { kind: "sum-arm", index: 0, family: { origin: "inferred", component: empty, parameters: [],
      roles: [{ authoredIndex: 0, component: ref, member: 1 }] } }] };
  const proof = { kind: "conversion", proof: { steps: [{ from: component, to: empty }] } };
  const applied = { ...application, bindings: vector, implementationBindings: vector, completion: { ...application.completion, yielded: 1, sent: 1 },
    parameters: [{ kind: "omitted", type: 1 }] };
  const callable = { decision: applied, activation: instance };
  const accessor = { signature: applied.completion.signature, bindings: vector };
  const selectedMember = { decision: { ...member.decision, bindings: vector, getter: endpoint, setter: apiEndpoint }, getter: accessor, setter: accessor };
  const decisions = [
    { kind: "library", declaration: endpoint.declaration, bindings: vector },
    { kind: "conversion", from: 1, to: 1, embedding: proof },
    ...["object-construction", "array-construction"].map(kind => ({ kind, parts: [
      { destination: component, embedding: proof, member: selectedMember.decision },
      { destination: empty, embedding: { kind: "identity" }, member: null }] })),
    { kind: "protocol", value: 1, completion: 1, thrown: 1, yielded: 1, sent: 1, steps: [
      { operands: [1], result: 1, operation: { kind: "call", application: applied } },
      { operands: [1], result: 1, operation: { kind: "core", declaration: endpoint.declaration, bindings: vector } },
      { operands: [], result: 1, operation: { kind: "completion" } }] },
  ];
  const statements = decisions.map(operation => ({ ...site, kind: "assign", place: 0, step: null,
    value: { kind: "unary", operand: constantOperand, operation: { ...operationFor(operation) } } }));
  function operationFor(operation) { return { decision: { kind: "selected", operation, operands: [1], result: 1, execution: { kind: "pure" } }, permissionScope: null }; }
  statements.push({ ...site, kind: "assign", place: 0, step: null, value: { kind: "aggregate", aggregate: {
    kind: "record", fields: [{ member: selectedMember, value: constantOperand }] }, type: 1 } });
  statements.push({ ...site, kind: "assign", place: 0, step: null, value: { kind: "closure", instance, captures: [] } });
  statements.push({ ...site, kind: "assign", place: 0, step: null, value: { kind: "address-of", place: 0, type: 1 } });
  statements.push({ ...site, kind: "assign", place: 0, step: null, value: { kind: "convert", operation: operationFor(decisions[1]), operand: constantOperand, to: 1 } });
  const body = { ...base, bindings: { kind: "instantiated", bindings: vector }, constants: [{ id: 0, type: 1, value: { kind: "constant", reference: { initializer: instance, context: "compile-time" } } },
    { id: 1, type: 1, value: { kind: "definition", definition: endpoint.declaration, bindings: { kind: "instantiated", bindings: vector } } }],
    places: [{ id: 0, storage: 1, base: { kind: "place", place: 0, projection: { kind: "field", member: selectedMember } } }],
    blocks: [{ ...base.blocks[0], statements, terminator: { ...site, kind: "call", callee: { kind: "direct", resolution: callable },
      receiver: null, arguments: [], destination: null, next: 1, unwind: { kind: "escape" }, step: null } },
      { ...base.blocks[0], id: 1, statements: [], terminator: { ...site, kind: "invoke", operation: operationFor(decisions[1]),
        operands: [constantOperand], destination: null, next: 0, unwind: { kind: "escape" }, step: null } }] };
  const complete = { spent: 0, maximum: 100000, exhausted: false };
  const expectedTypes = [], expectedSignatures = [];
  same(decisionReferences(body, receiving, expectedTypes, expectedSignatures, complete), [], "all actual ready binding families agree");
  assert.equal(expectedTypes.length > 0 && expectedSignatures.length > 0, true);
  for (let maximum = 0; maximum <= complete.spent; maximum += 1) {
    const meter = { spent: 0, maximum, exhausted: false };
    const input = { ...receiving, declarationOf: definition => { assert.equal(meter.exhausted, false); return receiving.declarationOf(definition); },
      bodyOwner: body => { assert.equal(meter.exhausted, false); return context.bodyOwner(body); } };
    const types = [], signatures = [];
    same(decisionReferences(body, input, types, signatures, meter), [], "root collection has no findings or later callbacks after its original stop");
    assert.equal(meter.exhausted, maximum < complete.spent);
    if (!meter.exhausted) { same(types, expectedTypes, "all actual root types retained"); same(signatures, expectedSignatures, "all actual signature roots retained"); }
  }
  const { verifyValues } = await import("../../packages/host/dist/ir-mir/verify-storage.js");
  const stopped = { spent: 0, maximum: 0, exhausted: true };
  const unread = new Proxy({}, { get() { assert.fail("stopped root collection must not read any later input"); } });
  same(decisionReferences(unread, unread, [], [], stopped), [], "already-refused decision roots have no later read");
  same(verifyValues(unread, unread, unread, unread, null, null, stopped), { violations: [], types: [], signatures: [], stages: false, projectionReceivers: null },
    "already-refused value roots have no later read and no staged array evidence");
  const valueMeter = { spent: 0, maximum: 100000, exhausted: false };
  const expectedValues = verifyValues(body, context, new Map(), new Map(), null, null, valueMeter);
  for (let maximum = 0; maximum <= valueMeter.spent; maximum += 1) {
    const meter = { spent: 0, maximum, exhausted: false };
    const guarded = values => new Proxy(values, { get(target, key) {
      assert.equal(meter.exhausted, false, "no later root/vector read after the original stop");
      return Reflect.get(target, key);
    } });
    const input = { ...body, constants: guarded(body.constants), places: guarded(body.places), blocks: guarded(body.blocks) };
    const result = verifyValues(input, context, new Map(), new Map(), null, null, meter);
    assert.equal(meter.exhausted, maximum < valueMeter.spent);
    if (!meter.exhausted) same(result, expectedValues, "value/type/signature roots preserve actual order at exact admission");
  }
  const sparse = { ...base, blocks: [undefined, { ...base.blocks[0], statements: [undefined,
    { ...site, kind: "assign", place: 0, step: null, value: { kind: "unary", operand: constantOperand,
      operation: { ...operation, decision: { ...operation.decision, operands: [undefined] } } } }] }] };
  const malformed = verifyValues(sparse, context, new Map(), new Map(), null, null, { spent: 0, maximum: 100000, exhausted: false });
  assert.equal(malformed.violations.some(finding => finding.rule === "operand-resolves"), true, "sparse semantic input never manufactures an operand");
});

test("MIR root collectors pre-admit sparse and huge root vectors before any unpaid getter or record", async () => {
  const { verifyValues } = await import("../../packages/host/dist/ir-mir/verify-storage.js");
  const base = parsedBody(), context = sourceContext(base);
  const local = { id: 0, storage: 1, role: { kind: "temporary" }, mode: "local", source: null, origin: base.blocks[0].origin };
  for (let maximum = 0; maximum <= 5; maximum += 1) {
    const meter = { spent: 0, maximum, exhausted: false };
    let reads = 0;
    const locals = new Proxy([], { get(target, key) {
      assert.equal(meter.exhausted, false);
      if (key === "length") return 10000000;
      if (typeof key === "string" && /^\d+$/.test(key)) { reads += 1; return { ...local, id: Number(key) }; }
      return Reflect.get(target, key);
    } });
    const result = verifyValues({ ...base, locals }, context, new Map(), new Map(), null, null, meter);
    assert.equal(meter.exhausted, true);
    assert.equal(reads, Math.ceil(maximum / 2), "one admitted row read and one admitted root record, no bulk prebuild");
    assert.equal(result.types.length, Math.floor(maximum / 2));
    assert.equal(meter.spent, maximum);
  }
  const meter = { spent: 0, maximum: 1, exhausted: false };
  const locals = [undefined];
  Object.defineProperty(locals, 1, { get() { assert.fail("sparse roots do not authorize an unpaid later getter"); } });
  const result = verifyValues({ ...base, locals }, context, new Map(), new Map(), null, null, meter);
  assert.equal(meter.exhausted, true);
  same(result.types, [], "the admitted sparse slot creates no root");
});

test("MIR verification pays each wrapped static target before attributing its store or invocation", async () => {
  const { verifyValues } = await import("../../packages/host/dist/ir-mir/verify-storage.js");
  const base = parsedBody();
  const context = sourceContext(base);
  const definition = context.source.owner;
  const resolution = { kind: "static", declaration: { owner: definition, node: 2 }, aliases: [] };
  const operand = { kind: "place", place: 1 };
  const type = { type: 3, convertedType: 3, conversion: { kind: "identity" }, narrowing: null, evidenceIndex: null, demand: { kind: "always" } };
  for (const kind of ["BinaryExpression", "PostfixUnaryExpression"]) {
    const invocation = kind === "PostfixUnaryExpression";
    const access = invocation ? { kind: "read-write", storage: 3, read: 3, narrowing: null, evidenceIndex: null } : { kind: "write", storage: 3 };
    const name = { kind: "Identifier", tsonic: { role: "assignment-target", resolution, access } };
    const readSite = { ...site, tir: { ...site.tir, node: 2 } };
    const wrap = expression => ({ kind: "ParenthesizedExpression", expression, tsonic: type });
    const wrapped = wrap(wrap(name));
    const body = { ...base, locals: [
      { id: 0, storage: 3, role: { kind: "temporary" }, mode: "local", source: null, origin: base.blocks[0].origin },
    ], places: [
      { id: 0, storage: 3, base: { kind: "static", definition } },
      { id: 1, storage: 3, base: { kind: "local", local: 0 } },
    ], blocks: [{ ...base.blocks[0], statements: invocation ? [
      { kind: "assign", ...readSite, place: 1, value: { kind: "use", operand: { kind: "place", place: 0 } }, step: null },
    ] : [
      { kind: "assign", ...site, place: 0, value: { kind: "use", operand }, step: null },
    ], terminator: invocation ? { kind: "invoke", ...site, operation: { ...operation,
      decision: { ...operation.decision, operation: { kind: "native-operator", operator: "++", carrier: "int32" },
        execution: { kind: "invocation", failure: "abort", writesStorage: false }, operands: [3], result: 3 } },
      operands: [operand], destination: 1, next: 0, unwind: { kind: "abort" }, step: null }
      : base.blocks[0].terminator }] };
    const verify = (expression, maximum) => {
      const node = invocation ? { kind, operand: expression, tsonic: { ...type, storage: 3 } }
        : { kind, left: expression, tsonic: { ...type, role: "assignment", calculation: null } };
      const nodes = new Map([[site.tir.node, { node }]]);
      if (invocation) nodes.set(readSite.tir.node, { node: name });
      const meter = { spent: 0, maximum, exhausted: false };
      const result = verifyValues(body, context, nodes, new Map(), null, null, meter);
      return { meter, result };
    };
    const direct = verify(name, 1000);
    const exact = direct.meter.spent + 2;
    assert.deepEqual(direct.result.violations, []);
    assert.deepEqual(verify(wrapped, exact).result, direct.result);
    for (let maximum = 0; maximum <= exact; maximum += 1) {
      const state = verify(wrapped, maximum);
      assert.equal(state.meter.spent, maximum);
      assert.equal(state.meter.exhausted, maximum < exact);
      assert.deepEqual(state.result.violations, []);
    }
  }
});

test("MIR literal constant types compare every exact declared value family without authored-token normalization", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  const other = identities.encodeDefId({ module: body.blocks[0].origin.module, segments: [{ name: "symbol", ordinal: 0 }] });
  context.declarations.set(other, { scope: { classParameters: [], methodParameters: [], capturedParameters: [], selfOwners: [] },
    parameterCount: 0, endpoints: [] });
  const rational = { kind: "number", token: "0.5", value: { numerator: 1n, denominator: 2n, negativeZero: false } };
  const negativeZero = { kind: "number", token: "-0", value: { numerator: 0n, denominator: 1n, negativeZero: true } };
  const values = [
    [{ kind: "intrinsic", intrinsic: "unknown" }, rational, [
      { kind: "number", token: "1.5", value: { numerator: 3n, denominator: 2n, negativeZero: false } },
      { kind: "number", token: "0.25", value: { numerator: 1n, denominator: 4n, negativeZero: false } },
    ]],
    [{ kind: "intrinsic", intrinsic: "unknown" }, negativeZero, [
      { kind: "number", token: "0", value: { numerator: 0n, denominator: 1n, negativeZero: false } },
    ]],
    [{ kind: "intrinsic", intrinsic: "bigint" }, { kind: "bigint", token: "9007199254740993n", value: 9007199254740993n },
      [{ kind: "bigint", token: "9007199254740994n", value: 9007199254740994n }]],
    [{ kind: "string" }, { kind: "string", value: "\ud800x" }, [{ kind: "string", value: "\ud800y" }]],
    [{ kind: "primitive", primitive: "bool" }, { kind: "boolean", value: true }, [{ kind: "boolean", value: false }]],
    [{ kind: "intrinsic", intrinsic: "absence" }, { kind: "absence" }, []],
    [{ kind: "intrinsic", intrinsic: "symbol" }, { kind: "unique-symbol", declaration: context.source.owner },
      [{ kind: "unique-symbol", declaration: other }]],
  ];
  for (const [base, value, opposites] of values) {
    const literal = value.kind === "number" ? { kind: "number", value: value.value }
      : value.kind === "bigint" ? { kind: "bigint", value: value.value } : value;
    const input = { ...context, types: { ...context.types, terms: [...context.types.terms, base,
      { kind: "literal", base: identities.tyId(5), value: literal }] } };
    const constant = selected => ({ ...body, constants: [{ id: identities.constId(0), type: identities.tyId(6),
      value: { kind: "literal", value: selected } }] });
    same(verified(constant(value), input), [], `exact ${value.kind} literal type matches its complete value`);
    if (value === rational) same(verified(constant({ ...value, token: "0.50" }), input), [],
      "literal type has no authored token; equal exact rational with distinct spelling still agrees");
    if (value.kind === "bigint") same(verified(constant({ ...value, token: "0x20000000000001n" }), input), [],
      "literal type has no authored bigint token; constant uniqueness still uses the separate full record");
    const differentKind = value.kind === "string" ? { kind: "boolean", value: true } : { kind: "string", value: "wrong" };
    for (const opposite of [differentKind, ...opposites]) same(verified(constant(opposite), input),
      [expectedViolation("constant-type", { kind: "constant", constant: 0 })], `complete ${value.kind} literal mismatch vector`);
  }
});

test("MIR reachable type graphs admit roots, nodes, edges and publication at exact shared costs", async () => {
  const { verifyTypeReferences } = await import("../../packages/host/dist/ir-mir/verify-types.js");
  const site = { kind: "body", body: bodyIdentity };
  const root = { type: identities.tyId(0), site };
  const cases = [
    { terms: [{ kind: "primitive", primitive: "bool" }], roots: [root], required: 11, violations: [] },
    { terms: [{ kind: "primitive", primitive: "bool" }], roots: [root, root], required: 13, violations: [] },
    { terms: [{ kind: "optional", value: identities.tyId(1) }, { kind: "primitive", primitive: "bool" }],
      roots: [root], required: 20, violations: [] },
    { terms: [{ kind: "union", members: [identities.tyId(1), identities.tyId(1)] }, { kind: "primitive", primitive: "bool" }],
      roots: [root], required: 25, violations: [] },
    { terms: [{ kind: "optional", value: identities.tyId(0) }], roots: [root], required: 14, violations: [] },
    { terms: [], roots: [root], required: 14,
      violations: [{ rule: "type-resolves", site, detail: [{ kind: "number", value: 0 }] }] },
    { terms: [{ kind: "error" }], roots: [root], required: 14,
      violations: [{ rule: "type-closed", site, detail: [{ kind: "number", value: 0 }] }] },
  ];
  for (const { terms, roots, required, violations } of cases) {
    for (let maximum = 0; maximum <= required; maximum += 1) {
      const meter = { maximum: maximum + 7, spent: 7, exhausted: false };
      const table = { terms: new Proxy(terms, { get(target, key) {
        assert.equal(meter.exhausted, false, "no type domain access follows the original stop");
        return Reflect.get(target, key);
      } }), signatures: [] };
      const result = verifyTypeReferences(table, roots, [], meter);
      assert.equal(meter.exhausted, maximum < required, `exact graph cost ${required}, allowance ${maximum}`);
      assert.equal(meter.spent <= meter.maximum, true);
      same(result, maximum < required ? [] : violations, "no provisional finding survives graph refusal");
      if (maximum === required) assert.equal(meter.spent, required + 7, "the enclosing account is borrowed, not reset");
      if (meter.exhausted) {
        const unread = new Proxy({}, { get() { assert.fail("an already-stopped graph must not read any input"); } });
        same(verifyTypeReferences(unread, unread, unread, meter), [], "sticky stop has no later graph pass");
      }
    }
  }
});

test("MIR reachable graphs preserve malformed-edge laws, shared cycles and independent propagation", async () => {
  const { verifyTypeReferences } = await import("../../packages/host/dist/ir-mir/verify-types.js");
  const base = parsedBody(), context = sourceContext(base);
  const site = { kind: "body", body: base.body };
  const roots = [{ type: 0, site }];
  const meter = () => ({ spent: 0, maximum: 100000, exhausted: false });
  const missing = [{ rule: "type-resolves", site, detail: [{ kind: "number", value: 0 }] }];
  for (const term of [{ kind: "union", members: [undefined] }, { kind: "declared", arguments: [undefined] },
    { kind: "callable", calls: [undefined], constructs: [] }])
    same(verifyTypeReferences({ terms: [term], signatures: [] }, roots, [], meter()), missing,
      "a sparse actual dependency is unresolved, not silently dropped or accepted");
  const malformedSignature = { ...context.types.signatures[0], composition: { kind: "union", signatures: [undefined] } };
  same(verifyTypeReferences({ terms: context.types.terms, signatures: [malformedSignature] }, [], [{ signature: 0, site }], meter()), missing,
    "a sparse composition retains its original signature-root finding");
  assert.throws(() => verifyTypeReferences(context.types, [undefined], [], meter()), /Sparse MIR type roots/);
  assert.throws(() => verifyTypeReferences(context.types, [], [undefined], meter()), /Sparse MIR signature roots/);
  const component = { root: { kind: "body", value: { body: base.body, node: 0 } }, path: [] };
  const malformed = [
    { kind: "tuple", elements: [undefined] },
    { kind: "shape", members: [undefined], indexes: [], calls: [], constructs: [] },
    { kind: "shape", members: [], indexes: [undefined], calls: [], constructs: [] },
    { kind: "projection", source: 1, projection: { kind: "component", component: { ...component, path: [
      { kind: "sum-arm", index: 0, family: { origin: "inferred", component, parameters: [], roles: [undefined] } }] } } },
  ];
  for (const term of malformed) assert.throws(() => verifyTypeReferences({ terms: [term, context.types.terms[1]], signatures: [] }, roots, [], meter()),
    /Sparse MIR/, "an absent structured incoming row remains a caller defect, not an invented relation");
  const table = { terms: [{ kind: "union", members: [1, 2, 3, 1] },
    { kind: "open", group: identities.encodeGroupId([base.body]), variable: 0 }, { kind: "optional", value: 0 }], signatures: [] };
  const high = meter();
  const expected = [...missing, { rule: "type-closed", site, detail: [{ kind: "number", value: 0 }] }];
  same(verifyTypeReferences(table, roots, [], high), expected, "one shared cycle propagates both flags in the original order");
  for (let maximum = 0; maximum <= high.spent; maximum += 1) {
    const account = { spent: 0, maximum, exhausted: false };
    same(verifyTypeReferences(table, roots, [], account), maximum < high.spent ? [] : expected,
      "no propagation/queue/publication work continues past the first refused admission");
    assert.equal(account.exhausted, maximum < high.spent);
  }
  const unbound = { ...context, types: { ...context.types, terms: [...context.types.terms,
    { kind: "declared", definition: context.source.owner, arguments: [], facet: "instance", extent: null }] } };
  assert.throws(() => product.verifyMir({ ...base, constants: [{ id: 0, type: context.types.terms.length,
    value: { kind: "literal", value: { kind: "boolean", value: true } } }] }, unbound),
    /missing selected literal checked-association evidence.*checked association/, "declared association is a named input frontier, not guessed from type spelling");
  const unresolved = { ...base, result: identities.tyId(99) };
  same(verified(unresolved, { ...context, source: { ...context.source, result: unresolved.result, completion: unresolved.result } }),
    [{ rule: "type-resolves", site, detail: [{ kind: "number", value: 99 }] }], "missing semantic result row retains the actual type-reference law");
  const sparse = [...context.types.terms];
  delete sparse[0];
  same(verified(base, { ...context, types: { ...context.types, terms: sparse } }),
    [{ rule: "type-resolves", site, detail: [{ kind: "number", value: 0 }] }], "an in-domain sparse semantic row is unresolved, not a successful comparison");
});

test("MIR a small body's reachable type graph is bounded independently of body record count", async () => {
  const { verifyTypeReferences } = await import("../../packages/host/dist/ir-mir/verify-types.js");
  const base = parsedBody();
  const context = sourceContext(base);
  for (const depth of [2, 2000]) {
    const terms = [{ kind: "primitive", primitive: "bool" }];
    for (let position = 0; position < depth; position += 1) terms.push({ kind: "optional", value: identities.tyId(position) });
    const type = identities.tyId(depth);
    const required = 11 + 9 * depth;
    for (const maximum of [0, 5, 6, required - 1, required]) {
      const meter = { maximum, spent: 0, exhausted: false };
      let reads = 0;
      const borrowed = new Proxy(terms, { get(target, key) {
        assert.equal(meter.exhausted, false);
        if (typeof key === "string" && /^\d+$/.test(key)) reads += 1;
        return Reflect.get(target, key);
      } });
      same(verifyTypeReferences({ terms: borrowed, signatures: [] }, [{ type, site: { kind: "body", body: base.body } }], [], meter), [],
        "a closed chain has no violations, including no partial result on refusal");
      assert.equal(meter.exhausted, maximum < required);
      if (maximum === required) assert.equal(reads, depth + 1, "each actual reachable row is read once");
      if (maximum <= 6) assert.equal(reads, 0, "root admission precedes even the first row read");
    }
    const table = { ...context.types, terms: [...context.types.terms, ...terms.map(term => term.kind === "optional"
      ? { ...term, value: identities.tyId(term.value + context.types.terms.length) } : term)] };
    const result = identities.tyId(context.types.terms.length + depth);
    const body = { ...base, locals: [{ id: identities.localId(0), storage: result, role: { kind: "temporary" }, mode: "local", source: null,
      origin: base.blocks[0].origin }] };
    const input = { ...context, types: table };
    same(product.verifyMir(body, { ...input, limits: { maximumWork: 10 } }),
      { kind: "resource-limit", body: body.body, dimension: "work", maximum: 10 }, "small MIR cannot hide a large unpaid type graph");
    same(verified(body, input), [], "the same graph is valid with the actual enclosing allowance");
  }
});

test("MIR literal-base chains retain payload identity and actual underlying selected integer bounds", () => {
  const base = parsedBody();
  const context = sourceContext(base);
  const selectedNativeFacts = { ...context.selectedNativeFacts,
    nativeIntegerWidths: [{ carrier: "native-int", bits: 41 }, { carrier: "native-uint", bits: 97 }] };
  for (const [primitive, integer, fits] of [["int8", -128n, true], ["int8", 128n, false],
    ["uint64", 2n ** 64n - 1n, true], ["uint64", 2n ** 64n, false],
    ["native-int", 2n ** 40n - 1n, true], ["native-int", 2n ** 40n, false],
    ["native-uint", 2n ** 97n - 1n, true], ["native-uint", 2n ** 97n, false]]) {
    for (const depth of [1, 2, 17]) {
      const terms = [...context.types.terms, { kind: "primitive", primitive }];
      for (let link = 0; link < depth; link += 1) terms.push({ kind: "literal", base: identities.tyId(terms.length - 1),
        value: { kind: "bigint", value: integer } });
      const type = identities.tyId(terms.length - 1);
      const input = { ...context, selectedNativeFacts, types: { ...context.types, terms } };
      const body = { ...base, constants: [{ id: identities.constId(0), type,
        value: { kind: "literal", value: { kind: "bigint", token: "authored", value: integer } } }] };
      same(verified(body, input), fits ? [] : [expectedViolation("constant-type", { kind: "constant", constant: 0 })],
        `${primitive} literal depth ${depth} retains the actual selected range`);
      terms[terms.length - 1] = { ...terms.at(-1), value: { kind: "bigint", value: integer + 1n } };
      same(verified(body, input), [expectedViolation("constant-type", { kind: "constant", constant: 0 })], "outer exact payload mismatch is still rejected");
      if (depth > 1) {
        terms[terms.length - 1] = { ...terms.at(-1), value: { kind: "bigint", value: integer } };
        terms[terms.length - 2] = { ...terms.at(-2), value: { kind: "bigint", value: integer + 1n } };
        same(verified(body, input), [expectedViolation("constant-type", { kind: "constant", constant: 0 })],
          "an intermediate literal must retain the same actual payload relation");
      }
    }
  }
});

test("MIR literal-base row reads use the same exact account and stop before any unpaid lookup", async () => {
  const { verifyValues } = await import("../../packages/host/dist/ir-mir/verify-storage.js");
  const base = parsedBody();
  const context = sourceContext(base);
  for (const depth of [1, 4, 1024]) {
    const terms = [...context.types.terms];
    let selected = identities.tyId(1);
    for (let link = 0; link < depth; link += 1) {
      terms.push({ kind: "literal", base: selected, value: { kind: "boolean", value: true } });
      selected = identities.tyId(terms.length - 1);
    }
    const body = { ...base, locals: [], places: [], blocks: [], constants: [{ id: identities.constId(0), type: selected,
      value: { kind: "literal", value: { kind: "boolean", value: true } } }] };
    const required = 10 + 4 * depth;
    const caps = depth === 1024 ? [0, 1, required - 1, required] : Array.from({ length: required + 1 }, (_, maximum) => maximum);
    for (const maximum of caps) {
      const meter = { spent: 0, maximum, exhausted: false };
      let reads = 0;
      const borrowed = new Proxy(terms, { get(target, key) {
        if (typeof key === "string" && /^\d+$/.test(key)) {
          assert.equal(meter.exhausted, false, "no type row is read after the account stops");
          reads += 1;
        }
        return Reflect.get(target, key);
      } });
      const result = verifyValues(body, { ...context, types: { ...context.types, terms: borrowed } }, new Map(), new Map(), null, null, meter);
      assert.deepEqual(result.violations, []);
      assert.equal(meter.exhausted, maximum < required);
      assert.equal(meter.spent <= maximum, true);
      assert.equal(reads, maximum < 8 ? 0 : Math.min(depth + 1, 1 + Math.floor((maximum - 8) / 4)),
        "every payload and actual base row follows its original admitted operation");
    }
    const input = { ...context, types: { ...context.types, terms } };
    same(verified({ ...base, constants: body.constants }, input), [], "the complete verifier accepts the same deep actual relation");
  }
});

test("MIR literal native fitting retains malformed-domain and missing-selected-association input frontiers", () => {
  const base = parsedBody();
  const context = sourceContext(base);
  const literal = { kind: "literal", base: identities.tyId(4), value: { kind: "boolean", value: true } };
  const type = identities.tyId(context.types.terms.length);
  const body = { ...base, constants: [{ id: identities.constId(0), type,
    value: { kind: "literal", value: { kind: "boolean", value: true } } }] };
  const terms = [...context.types.terms, literal];
  const input = { ...context, types: { ...context.types, terms } };
  same(verified(body, input), [], "actual unknown remains a legitimate broad literal base");
  terms[4] = { kind: "shape", members: [], indexes: [], calls: [], constructs: [] };
  same(verified(body, input), [expectedViolation("constant-type", { kind: "constant", constant: 0 })], "a scalar cannot inhabit the actual shape base");
  literal.base = type;
  assert.throws(() => product.verifyMir(body, input), /literal-base relation must be acyclic/);
  literal.base = identities.tyId(terms.length + 1);
  same(verified(body, input), [expectedViolation("type-resolves", { kind: "constant", constant: 0 }, [{ kind: "number", value: type }])],
    "malformed literal-base reference is independently rejected by the same reachable graph, never called compatible");
  literal.base = identities.tyId(4);
  delete terms[4];
  same(verified(body, input), [expectedViolation("type-resolves", { kind: "constant", constant: 0 }, [{ kind: "number", value: type }])],
    "a sparse actual base row cannot become a successful verified body");
});

test("MIR duplicate constants and canonical storage projections produce only their complete owned vectors", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  const first = { id: identities.constId(0), type: identities.tyId(1), value: { kind: "literal", value: { kind: "boolean", value: true } } };
  same(verified({ ...body, constants: [first] }, context), [], "one constant valid");
  same(verified({ ...body, constants: [first, { ...first, id: identities.constId(1) }] }, context),
    [expectedViolation("constant-unique", { kind: "constant", constant: 1 })], "duplicate semantic record complete vector");
  const local = { id: identities.localId(0), storage: identities.tyId(0), role: { kind: "temporary" }, mode: "local", source: null, origin: body.blocks[0].origin };
  const place = { id: identities.placeId(0), storage: identities.tyId(1), base: { kind: "local", local: local.id }, origin: local.origin };
  same(verified({ ...body, locals: [local], places: [place] }, context),
    [expectedViolation("projection-type", { kind: "place", place: 0 })], "local place storage mismatch full vector");
  const root = { ...place, storage: identities.tyId(0) };
  const child = { ...root, id: identities.placeId(1), base: { kind: "place", place: root.id, projection: { kind: "element", index: 0 }, tir: nodeRef } };
  same(verified({ ...body, locals: [local], places: [root, child] }, context),
    [expectedViolation("projection-valid", { kind: "place", place: 1 })], "nonaggregate element full vector");
});

test("MIR projection types use only declared local, array and tuple storage without external carrier inference", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  const local = { id: identities.localId(0), storage: identities.tyId(5), role: { kind: "temporary" }, mode: "local", source: null,
    origin: body.blocks[0].origin };
  const root = { id: identities.placeId(0), storage: local.storage, base: { kind: "local", local: local.id }, origin: local.origin };
  const constant = { id: identities.constId(0), type: identities.tyId(3), value: { kind: "literal", value: {
    kind: "number", token: "0", value: { numerator: 0n, denominator: 1n, negativeZero: false } } } };
  const child = projection => ({ id: identities.placeId(1), storage: identities.tyId(1),
    base: { kind: "place", place: root.id, projection, tir: nodeRef }, origin: local.origin });
  for (const term of [
    { kind: "array", element: identities.tyId(1), readonly: false },
    { kind: "fixed-array", element: identities.tyId(1), extent: { length: 2n, runtimeBase: "bigint" } },
    { kind: "tuple", readonly: false, elements: [{ kind: "required", type: identities.tyId(1), declaration: null }] },
  ]) {
    const input = { ...context, types: { ...context.types, terms: [...context.types.terms, term] } };
    const place = child({ kind: "element", index: 0 });
    const value = { ...body, locals: [local], constants: [constant], places: [root, place] };
    same(verified(value, input), [], `actual ${term.kind} element storage matches`);
    same(verified({ ...value, places: [root, { ...place, storage: identities.tyId(3) }] }, input),
      [expectedViolation("projection-type", { kind: "place", place: 1 })], `actual ${term.kind} element storage opposite`);
    for (const index of [-0, -1, 0.5, NaN, Infinity, ...(term.kind === "array" ? [] : [99])]) {
      same(verified({ ...value, places: [root, child({ kind: "element", index })] }, input),
        [expectedViolation("projection-valid", { kind: "place", place: 1 })], `invalid ${term.kind} element position is not an alias`);
    }
    if (term.kind !== "tuple") {
      const indexed = { ...value, places: [root, child({ kind: "index", operand: { kind: "constant", constant: constant.id } })] };
      same(verified(indexed, input), [], `actual ${term.kind} index storage matches`);
      same(verified({ ...indexed, places: [root, { ...indexed.places[1], storage: identities.tyId(3) }] }, input),
        [expectedViolation("projection-type", { kind: "place", place: 1 })], `actual ${term.kind} index storage opposite`);
    }
  }
  const input = { ...context, source: { ...context.source, captures: [{ local: { body: body.body, local: identities.localId(3) }, capture: "captured-location" }] },
    types: { ...context.types, terms: [...context.types.terms, { kind: "array", element: identities.tyId(1), readonly: false }] } };
  const field = { ...member, decision: { ...member.decision, read: identities.tyId(1), write: identities.tyId(2) } };
  for (const projection of [{ kind: "field", member: field }, { kind: "deref" }, { kind: "capture", index: 0 }]) {
    const projected = { ...child(projection), storage: identities.tyId(3) };
    same(verified({ ...body, locals: [local], places: [root, projected] }, input), [],
      `${projection.kind} retains reference validation but does not infer a missing canonical storage view`);
  }
  const invalidCapture = child({ kind: "capture", index: 1 });
  same(verified({ ...body, locals: [local], places: [root, invalidCapture] }, input),
    [expectedViolation("capture-location-exact", { kind: "place", place: 1 })], "capture index remains an actual reference obligation");
  const missingIndex = child({ kind: "index", operand: { kind: "constant", constant: identities.constId(99) } });
  same(verified({ ...body, locals: [local], places: [root, missingIndex] }, input),
    [expectedViolation("operand-resolves", { kind: "place", place: 1 })],
    "an absent actual index operand remains distinct from the valid array storage relation");
  const scalarLocal = { ...local, storage: identities.tyId(3) };
  const scalarRoot = { ...root, storage: identities.tyId(3) };
  const scalarIndex = { ...child({ kind: "index", operand: { kind: "constant", constant: constant.id } }), storage: identities.tyId(3) };
  same(verified({ ...body, locals: [scalarLocal], constants: [constant], places: [scalarRoot, scalarIndex] }, context),
    [expectedViolation("projection-valid", { kind: "place", place: 1 })],
    "an ordinary native integer is not an array or a declared indexable record");
  const staticPlace = { ...root, storage: identities.tyId(3), base: { kind: "static", definition: context.source.owner } };
  same(verified({ ...body, places: [staticPlace] }, input), [], "static definition storage is not guessed from a signature");
});

test("MIR body and qualified source owners are checked without accepting a same-number foreign identity", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  const other = identities.encodeBodyId({ owner: context.source.owner, role: "function", ordinal: 1 });
  same(verified({ ...body, body: other }, context), [{ rule: "body-owner", site: { kind: "body", body: other }, detail: [] }], "complete body owner vector");
  const local = { id: identities.localId(0), storage: identities.tyId(0), role: { kind: "user" }, mode: "local", source: { body: other, local: identities.localId(0) }, origin: body.blocks[0].origin };
  same(verified({ ...body, locals: [local] }, context), [expectedViolation("cross-owner-qualified", { kind: "local", local: 0 })], "complete foreign local vector");
  const block = { ...body.blocks[0], tir: { body: other, node: identities.nodeId(0) } };
  same(verified({ ...body, blocks: [block] }, context), [expectedViolation("cross-owner-qualified", { kind: "block", block: 0 })], "complete foreign node vector");
});

test("MIR body-owner readers distinguish unknown ownership, missing declarations and complete initializer bindings", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  const definition = identities.encodeDefId({ module: body.blocks[0].origin.module, segments: [{ name: "constant", ordinal: 0 }] });
  const initializer = identities.encodeBodyId({ owner: definition, role: "function", ordinal: 0 });
  const constant = { id: identities.constId(0), type: identities.tyId(1), value: { kind: "constant",
    reference: { initializer: { body: initializer, bindings: { kind: "parametric" } }, context: "compile-time" } } };
  const input = { ...body, constants: [constant] };
  context.bodyOwners.set(initializer, null);
  same(verified(input, context), [expectedViolation("definition-resolves", { kind: "constant", constant: 0 })],
    "a genuine branded body can have no canonical owner without fabricating a decoder error");
  context.bodyOwners.set(initializer, definition);
  context.declarations.set(definition, null);
  same(verified(input, context), [expectedViolation("definition-resolves", { kind: "constant", constant: 0 })],
    "a known body owner still needs its actual declaration");
  const parameter = typeParameterDeclaration(definition, 0);
  context.declarations.set(definition, { scope: { classParameters: [parameter], methodParameters: [], capturedParameters: [], selfOwners: [] },
    parameterCount: 1, endpoints: [] });
  same(verified(input, context), [], "parametric initializer remains an actual parameterized body reference");
  const instantiated = bindings => ({ ...constant, value: { kind: "constant", reference: {
    initializer: { body: initializer, bindings: { kind: "instantiated", bindings } }, context: "compile-time" } } });
  same(verified({ ...body, constants: [instantiated(bindingVector)] }, context),
    [expectedViolation("bindings-complete", { kind: "constant", constant: 0 })], "scope is read from the canonical owning declaration");
  const bound = { ...bindingVector, classBindings: [{ kind: "bound", parameter, type: identities.tyId(1) }] };
  same(verified({ ...body, constants: [instantiated(bound)] }, context), [], "complete genuine owner binding passes");
  let ownerReads = 0;
  let declarationReads = 0;
  const counted = { ...context, bodyOwner: selected => { ownerReads += 1; return context.bodyOwner(selected); },
    declarationOf: selected => { declarationReads += 1; return context.declarationOf(selected); } };
  const repeated = { ...body, constants: [constant, { ...constant, id: identities.constId(1), type: identities.tyId(3) }] };
  same(verified(repeated, counted), [], "same owner at distinct constant sites keeps both records");
  assert.equal(ownerReads, 1, "canonical owner read once per actual BodyId per invocation");
  assert.equal(declarationReads, 2, "only source and initializer declarations are read");
  context.bodyOwners.set(initializer, null);
  same(verified(repeated, context), [expectedViolation("definition-resolves", { kind: "constant", constant: 0 }),
    expectedViolation("definition-resolves", { kind: "constant", constant: 1 })], "memoization cannot leak across independent calls or suppress sites");
});

for (const bound of [false, true]) test(`MIR complete ${bound ? "bound" : "rigid"} artifact vectors preserve all parameter families and self ownership`, () => {
  const body = parsedBody();
  const context = sourceContext(body);
  const parameters = [0, 1, 2, 3, 4, 5].map(index => (typeParameterDeclaration(context.source.owner, index)));
  const secondOwner = identities.encodeDefId({ module: body.blocks[0].origin.module, segments: [{ name: "outer", ordinal: 0 }] });
  const binding = (index, type) => bound ? { kind: "bound", parameter: parameters[index], type: identities.tyId(type) }
    : { kind: "rigid", parameter: parameters[index] };
  const vector = { classBindings: [binding(0, 1), binding(1, 2)], methodBindings: [binding(2, 2), binding(3, 3)],
    capturedBindings: [binding(4, 3), binding(5, 1)], selfBindings: bound
      ? [{ kind: "bound", owner: context.source.owner, type: identities.tyId(4) }, { kind: "bound", owner: secondOwner, type: identities.tyId(1) }]
      : [{ kind: "rigid", owner: context.source.owner }, { kind: "rigid", owner: secondOwner }] };
  const bindings = { kind: "instantiated", bindings: vector };
  const scope = { classParameters: [parameters[0], parameters[1]], methodParameters: [parameters[2], parameters[3]],
    capturedParameters: [parameters[4], parameters[5]], selfOwners: [context.source.owner, secondOwner] };
  context.declarations.set(context.source.owner, { ...context.declarations.get(context.source.owner), scope, parameterCount: 6 });
  const input = { ...context, source: { ...context.source, bindings, lexicalBindings: vector, dependence: "binding-dependent" } };
  same(verified({ ...body, bindings }, input), [], "complete original scope and all declared binding families agree");
  for (const family of ["classBindings", "methodBindings", "capturedBindings", "selfBindings"]) {
    const wrong = { ...body, bindings: { kind: "instantiated", bindings: { ...vector, [family]: [] } } };
    same(verified(wrong, input), [expectedViolation("bindings-complete", { kind: "body" }),
      expectedViolation("bindings-complete", { kind: "body" })], "source-instance equality and exact declaration scope remain independent complete obligations");
    const reversed = { ...body, bindings: { kind: "instantiated", bindings: { ...vector, [family]: [...vector[family]].reverse() } } };
    same(verified(reversed, input), [expectedViolation("bindings-complete", { kind: "body" }),
      expectedViolation("bindings-complete", { kind: "body" })], "complete vectors preserve the declared parameter/self order, not just membership");
    const sparse = { ...body, bindings: { kind: "instantiated", bindings: { ...vector, [family]: new Array(vector[family].length) } } };
    same(verified(sparse, input), [expectedViolation("bindings-complete", { kind: "body" }),
      expectedViolation("bindings-complete", { kind: "body" })], "a genuine sparse binding vector has neither an encoded instance nor a complete declaration scope");
  }
  const misplaced = { ...vector, classBindings: [{ ...vector.classBindings[0], parameter: parameters[1] }, vector.classBindings[1]] };
  same(verified({ ...body, bindings: { kind: "instantiated", bindings: misplaced } }, input),
    [expectedViolation("bindings-complete", { kind: "body" }), expectedViolation("bindings-complete", { kind: "body" })],
    "same owner with a different parameter position cannot alias the required slot");
});

test("MIR the supplied source owner and every literal or symbolic constant retain actual declaration absence", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  same(verified(body, context), [], "the actual source owner resolves before any constant is introduced");
  const missingOwner = sourceContext(body);
  missingOwner.declarations.set(missingOwner.source.owner, null);
  same(verified(body, missingOwner), [expectedViolation("definition-resolves", { kind: "body" })],
    "the actual missing source declaration is not reconstructed from the supplied body spelling");
  const missing = identities.encodeDefId({ module: body.blocks[0].origin.module, segments: [{ name: "missing", ordinal: 0 }] });
  context.declarations.set(missing, null);
  for (const kind of ["definition", "metadata", "unique-symbol"]) {
    const value = definition => kind === "unique-symbol" ? { kind: "literal", value: { kind, declaration: definition } }
      : { kind, definition, bindings: { kind: "parametric" } };
    const input = { ...context, types: { ...context.types, terms: [...context.types.terms, { kind: "intrinsic", intrinsic: "symbol" }] } };
    const constant = { id: identities.constId(0), type: identities.tyId(kind === "unique-symbol" ? 5 : 0), value: value(context.source.owner) };
    same(verified({ ...body, constants: [constant] }, input), [], `${kind}: the actual declaration exists`);
    same(verified({ ...body, constants: [{ ...constant, value: value(missing) }] }, input),
      [expectedViolation("definition-resolves", { kind: "constant", constant: 0 })], `${kind}: complete missing declaration outcome`);
  }
});

test("MIR metadata, definition and constant-reference records retain all four actual sparse artifact vectors", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  for (const kind of ["definition", "metadata", "constant"]) for (const family of ["classBindings", "methodBindings", "capturedBindings", "selfBindings"]) {
    const value = bindings => kind === "constant" ? { kind, reference: { initializer: { body: body.body, bindings }, context: "compile-time" } }
      : { kind, definition: context.source.owner, bindings };
    const constant = { id: identities.constId(0), type: identities.tyId(0),
      value: value({ kind: "instantiated", bindings: bindingVector }) };
    same(verified({ ...body, constants: [constant] }, context), [], `${kind}/${family}: complete empty actual declaration scope`);
    const malformed = { ...constant, value: value({ kind: "instantiated", bindings: { ...bindingVector, [family]: new Array(1) } }) };
    same(verified({ ...body, constants: [malformed] }, context), [
      expectedViolation("bindings-complete", { kind: "constant", constant: 0 }),
      expectedViolation("bindings-complete", { kind: "constant", constant: 0 }),
    ], `${kind}/${family}: both artifact identity and complete declaration scope retain the missing position`);
  }
});

test("MIR declaration absence, metadata materialization and instantiated binding scope are explicit independent rules", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  const missing = identities.encodeDefId({ module: body.blocks[0].origin.module, segments: [{ name: "missing", ordinal: 0 }] });
  context.declarations.set(missing, null);
  const place = { id: identities.placeId(0), storage: identities.tyId(0), origin: body.blocks[0].origin, base: { kind: "static", definition: missing } };
  same(verified({ ...body, places: [place] }, context), [expectedViolation("definition-resolves", { kind: "place", place: 0 })], "complete missing declaration vector");
  const constant = { id: identities.constId(0), type: identities.tyId(0), value: { kind: "metadata", definition: context.source.owner, bindings: { kind: "parametric" } } };
  const materialized = { ...body, constants: [constant], blocks: [{ ...body.blocks[0], terminator: { ...body.blocks[0].terminator,
    value: { kind: "constant", constant: constant.id } } }] };
  same(verified({ ...body, constants: [constant] }, context), [], "metadata retained as nonexecutable record");
  same(verified(materialized, context), [], "C2970 direct metadata return is checked against facts only by Program");
  const local = { id: identities.localId(0), storage: identities.tyId(0), role: { kind: "temporary" }, mode: "local", source: null, origin: place.origin };
  const root = { ...place, base: { kind: "local", local: local.id } };
  const direct = { ...body, locals: [local], places: [root], constants: [constant], blocks: [{ ...body.blocks[0], statements: [
    { ...site, kind: "storage-live", local: local.id },
    { ...site, kind: "assign", step: null, place: root.id, value: { kind: "use", operand: { kind: "constant", constant: constant.id } } },
  ] }] };
  same(verified(direct, context), [], "direct metadata assignment retains ordinary physical type checking");
  const indexed = { ...body, constants: [constant], places: [
    { ...root, storage: identities.tyId(5), base: { kind: "static", definition: context.source.owner } },
    { ...root, id: identities.placeId(1), base: { kind: "place", place: root.id,
      projection: { kind: "index", operand: { kind: "constant", constant: constant.id } }, tir: nodeRef } },
  ] };
  const indexContext = { ...context, types: { ...context.types, terms: [...context.types.terms,
    { kind: "array", element: identities.tyId(0), readonly: false }] } };
  same(verified(indexed, indexContext), [expectedViolation("metadata-constant-not-materialised", { kind: "place", place: 1 })],
    "the same metadata constant remains forbidden in an actual runtime index");
  const ordinaryIndex = { ...indexed, constants: [{ ...constant, type: identities.tyId(3), value: { kind: "literal", value: {
    kind: "number", token: "0", value: { numerator: 0n, denominator: 1n, negativeZero: false },
  } } }] };
  same(verified(ordinaryIndex, indexContext), [], "ordinary resolved index is the complete opposite");
  const missingIndex = { ...indexed, places: [indexed.places[0], { ...indexed.places[1], base: { ...indexed.places[1].base,
    projection: { kind: "index", operand: { kind: "constant", constant: identities.constId(99) } },
  } }] };
  same(verified(missingIndex, indexContext), [expectedViolation("operand-resolves", { kind: "place", place: 1 })],
    "an unresolved index is not relabelled as metadata materialization");
  const instantiated = { kind: "instantiated", bindings: bindingVector };
  same(verified({ ...body, bindings: instantiated }, context), [expectedViolation("bindings-complete", { kind: "body" })], "artifact binding kind mismatch complete vector");
  const scope = { classParameters: [typeParameterDeclaration(context.source.owner, 0)], methodParameters: [], capturedParameters: [], selfOwners: [] };
  context.declarations.set(context.source.owner, { scope, parameterCount: 0, endpoints: [] });
  const scoped = { ...context, source: { ...context.source, bindings: instantiated } };
  same(verified({ ...body, bindings: instantiated }, scoped), [expectedViolation("bindings-complete", { kind: "body" })], "missing exact required class binding complete vector");
});

function lifetimeBody(body, statements) {
  const local = { id: identities.localId(0), storage: identities.tyId(1), role: { kind: "temporary" }, mode: "local", source: null, origin: body.blocks[0].origin };
  const place = { id: identities.placeId(0), storage: local.storage, base: { kind: "local", local: local.id }, origin: local.origin };
  return { ...body, locals: [local], places: [place], blocks: [{ ...body.blocks[0], statements: statements(body.blocks[0], local, place) }] };
}

test("MIR observation constants require their actual verified layout query, raw type and complete uniqueness key", async () => {
  const { layoutInput } = await import("./fixtures/front/layout-input.mjs");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { analyzeTypedSource } = await import("../../packages/host/dist/pipeline/analysis-barrier.js");
  const { instanceKey, viewTypes } = await import("../../packages/host/dist/ir-types/index.js");
  const { create } = layoutInput(await loadFrontFixture());
  const input = create("const descriptor = make<boolean>({ datalayout: Abi, bytesize: 8, bytealignment: 8, stride: 8, fields: [] }); export const width = measure(descriptor);");
  const account = createAccount(input.limits.dataflow);
  const captured = captureSourceBarrier(input);
  assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
  const typed = typeSourceBarrier(input, captured.value, account);
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const analyzed = analyzeTypedSource(input, typed.value, account);
  assert.equal(analyzed.kind, "ok", JSON.stringify(analyzed.diagnostics));
  const body = [...analyzed.value.mir.values()].find(row => row.constants.some(constant => constant.value.kind === "observation"));
  assert.equal(body !== undefined, true);
  const source = typed.value.bodies.get(instanceKey({ body: body.body, bindings: body.bindings }));
  const proof = typed.value.verifierOf(source.root.origin.module);
  const context = { source, types: viewTypes(captured.value.types), selectedNativeFacts: input.snapshot.nativeFacts,
    limits: input.limits.mirVerification, requiredEntries: [0], bodyOf: proof.bodyOf, declarationOf: proof.declarationOf,
    bodyOwner: identity => captured.value.checked.bodies.get(identity)?.owner ?? null };
  const [constant] = body.constants;
  assert.equal(body.constants.length, 1);
  assert.equal(constant.value.kind, "observation");
  same(verified(body, context), [], "the original Layout call is a complete verified source");
  same(verified({ ...body, constants: [constant, { ...constant, id: identities.constId(1) }] }, context),
    [{ rule: "constant-unique", site: { kind: "constant", body: body.body, constant: 1 }, detail: [] }],
    "two actual records at the same qualified observation retain their complete duplicate finding");
  const check = row => verified({ ...body, constants: [row] }, context).filter(finding => finding.site.kind === "constant");
  const exact = rule => [{ rule, site: { kind: "constant", body: body.body, constant: constant.id }, detail: [] }];
  const at = constant.value.at;
  same(check({ ...constant, value: { kind: "observation", at: { ...at, node: source.root.expression.id } } }),
    exact("observation-source-exact"), "an eligible callee identifier is not an observation");
  same(check({ ...constant, type: source.root.expression.tsonic.type }), exact("observation-source-exact"),
    "the authentic source under a different actual carrier is not evidence");
  same(check({ ...constant, value: { kind: "observation", at: { ...at, node: identities.nodeId(999) } } }),
    exact("tir-node-resolves"), "a source reference is not resolved merely because its body is correct");
});

test("MIR ordinary constants retain unresolved and sparse supplied type-table references", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  const constant = type => ({ id: identities.constId(0), type,
    value: { kind: "literal", value: { kind: "boolean", value: true } } });
  for (const type of [identities.tyId(99), identities.tyId(5)]) {
    const terms = context.types.terms.slice();
    terms.length = 6;
    same(verified({ ...body, constants: [constant(type)] }, { ...context,
      types: { ...context.types, terms } }),
    [expectedViolation("type-resolves", { kind: "constant", constant: 0 }, [{ kind: "number", value: type }])],
    "a missing constant carrier remains a complete source-owned reference finding");
  }
});

test("MIR index selector keys are real reachable type references, not opaque source labels", async () => {
  const { verifyTypeReferences } = await import("../../packages/host/dist/ir-mir/verify-types.js");
  const body = parsedBody();
  const origin = { kind: "body", value: { body: body.body, node: identities.nodeId(0) } };
  const at = { kind: "body", body: body.body };
  for (const kind of ["index-key", "index-value"]) for (const key of [0, 2, 99]) {
    const projection = { kind: "projection", source: 0,
      projection: { kind: "component", component: { root: origin, path: [{ kind, origin, key }] } } };
    const table = { terms: [{ kind: "string" }, projection,
      { kind: "open", group: identities.encodeGroupId([body.body]), variable: 0 }], signatures: [] };
    const rule = key === 99 ? "type-resolves" : "type-closed";
    const roots = [{ type: identities.tyId(1), site: at }];
    const complete = { spent: 0, maximum: 100000, exhausted: false };
    const expected = key === 0 ? [] : [{ rule, site: at, detail: [{ kind: "number", value: 1 }] }];
    same(verifyTypeReferences(table, roots, [], complete), expected, `actual ${kind} key ${key}`);
    for (let maximum = 0; maximum <= complete.spent; maximum += 1) {
      const meter = { spent: 0, maximum, exhausted: false };
      const terms = new Proxy(table.terms, { get(rows, field) {
        assert.equal(meter.exhausted, false, "no selected key type lookup follows refusal");
        return Reflect.get(rows, field);
      } });
      same(verifyTypeReferences({ ...table, terms }, roots, [], meter), maximum < complete.spent ? [] : expected,
        `actual ${kind} key ${key} refuses before partial graph findings at ${maximum}`);
      assert.equal(meter.exhausted, maximum < complete.spent);
    }
  }
});

test("MIR storage lifetime checks all predecessor paths, dead transitions and repeated exact queries", () => {
  const base = parsedBody();
  const context = sourceContext(base);
  const use = (block, place) => ({ origin: block.origin, tir: block.tir, kind: "assign", step: null, place: place.id, value: { kind: "use", operand: { kind: "place", place: place.id } } });
  const invalid = lifetimeBody(base, (block, _local, place) => [use(block, place)]);
  same(verified(invalid, context), [expectedViolation("storage-live-before-use", { kind: "instruction", block: 0, statement: 0 }, [{ kind: "number", value: 0 }])], "entry storage absent complete vector");
  const live = lifetimeBody(base, (block, local, place) => [{ origin: block.origin, tir: block.tir, kind: "storage-live", local: local.id }, use(block, place)]);
  same(verified(live, context), [], "live then use valid");
  const dead = { ...live, blocks: [{ ...live.blocks[0], statements: [...live.blocks[0].statements,
    { ...live.blocks[0].statements[0], kind: "storage-dead" }, use(live.blocks[0], live.places[0])] }] };
  same(verified(dead, context), [expectedViolation("storage-live-before-use", { kind: "instruction", block: 0, statement: 3 }, [{ kind: "number", value: 0 }])], "dead then use complete vector");
  const diamond = { ...invalid, constants: [{ id: identities.constId(0), type: identities.tyId(1), value: { kind: "literal", value: { kind: "boolean", value: false } } }], blocks: [
    { ...base.blocks[0], terminator: { ...base.blocks[0].terminator, kind: "switch", step: null, operand: { kind: "constant", constant: identities.constId(0) },
      targets: [{ constant: identities.constId(0), target: identities.blockId(1) }], otherwise: identities.blockId(2) } },
    { ...base.blocks[0], id: identities.blockId(1), statements: [live.blocks[0].statements[0]], terminator: { ...base.blocks[0].terminator, kind: "goto", target: identities.blockId(3) } },
    { ...base.blocks[0], id: identities.blockId(2), terminator: { ...base.blocks[0].terminator, kind: "goto", target: identities.blockId(3) } },
    { ...invalid.blocks[0], id: identities.blockId(3), statements: [invalid.blocks[0].statements[0], invalid.blocks[0].statements[0]] },
  ] };
  same(verified(diamond, context), [
    expectedViolation("storage-live-before-use", { kind: "instruction", block: 3, statement: 0 }, [{ kind: "number", value: 0 }]),
    expectedViolation("storage-live-before-use", { kind: "instruction", block: 3, statement: 1 }, [{ kind: "number", value: 0 }]),
  ], "one predecessor lacks live; repeated exact incoming query full vector");
  const both = { ...diamond, blocks: diamond.blocks.map(block => block.id === 2 ? { ...block, statements: [live.blocks[0].statements[0]] } : block) };
  same(verified(both, context), [], "all incoming paths live complete vector");
  const killed = { ...both, blocks: both.blocks.map(block => block.id === 2 ? { ...block, statements: [
    live.blocks[0].statements[0], { ...live.blocks[0].statements[0], kind: "storage-dead" },
  ] } : block) };
  same(verified(killed, context), [
    expectedViolation("storage-live-before-use", { kind: "instruction", block: 3, statement: 0 }, [{ kind: "number", value: 0 }]),
    expectedViolation("storage-live-before-use", { kind: "instruction", block: 3, statement: 1 }, [{ kind: "number", value: 0 }]),
  ], "a predecessor dead transition is not repaired by another live path or a repeated memo lookup");
  const loop = { ...live, blocks: [
    { ...live.blocks[0], statements: [live.blocks[0].statements[0]], terminator: { ...base.blocks[0].terminator, kind: "goto", target: identities.blockId(1) } },
    { ...live.blocks[0], id: identities.blockId(1), statements: [live.blocks[0].statements[1]],
      terminator: { ...base.blocks[0].terminator, kind: "goto", target: identities.blockId(1) } },
  ] };
  same(verified(loop, context), [], "a real live-before-loop path survives an actual predecessor cycle without recursive traversal");
  const unreachable = { ...invalid, blocks: [base.blocks[0], { ...invalid.blocks[0], id: identities.blockId(1) }] };
  same(verified(unreachable, context), [], "a genuinely unreachable block does not invent a reachable storage-lifetime failure");
  const unreachablePredecessor = { ...loop, blocks: [loop.blocks[0],
    { ...loop.blocks[1], terminator: base.blocks[0].terminator },
    { ...base.blocks[0], id: identities.blockId(2), terminator: { ...base.blocks[0].terminator, kind: "goto", target: identities.blockId(1) } },
  ] };
  same(verified(unreachablePredecessor, context), [], "an unreachable predecessor cannot invalidate the actual live incoming path");
});

test("MIR storage markers retain complete missing-local findings for nonordinal and sparse tables", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  const marker = local => ({ kind: "storage-live", local, origin: body.blocks[0].origin, tir: body.blocks[0].tir });
  same(verified({ ...body, blocks: [{ ...body.blocks[0], statements: [marker(identities.localId(-1))] }] }, context),
    [expectedViolation("operand-resolves", { kind: "instruction", block: 0, statement: 0 })],
    "an out-of-domain local is not silently used as storage state");
  same(verified({ ...body, locals: new Array(1),
    blocks: [{ ...body.blocks[0], statements: [marker(identities.localId(0))] }] }, context), [
    expectedViolation("local-id-dense", { kind: "body" }, [{ kind: "number", value: 0 }]),
    expectedViolation("operand-resolves", { kind: "instruction", block: 0, statement: 0 }),
  ], "an actual sparse table retains both its density and its marker-reference findings");
});

test("MIR indexed-place lifetime includes actual index locals and never repairs an unresolved root", () => {
  const base = parsedBody();
  const context = sourceContext(base);
  const input = { ...context, types: { ...context.types, terms: [...context.types.terms,
    { kind: "array", element: identities.tyId(1), readonly: false }] } };
  const locals = [5, 3, 1].map((storage, id) => ({ id: identities.localId(id), storage: identities.tyId(storage),
    role: { kind: "temporary" }, mode: "local", source: null, origin: base.blocks[0].origin }));
  const root = { id: identities.placeId(0), storage: locals[0].storage, base: { kind: "local", local: locals[0].id }, origin: locals[0].origin };
  const index = { id: identities.placeId(1), storage: locals[1].storage, base: { kind: "local", local: locals[1].id }, origin: locals[1].origin };
  const element = { id: identities.placeId(2), storage: locals[2].storage, origin: locals[2].origin,
    base: { kind: "place", place: root.id, projection: { kind: "index", operand: { kind: "place", place: index.id } }, tir: nodeRef } };
  const destination = { id: identities.placeId(3), storage: locals[2].storage, base: { kind: "local", local: locals[2].id }, origin: locals[2].origin };
  const places = [root, index, element, destination];
  const live = local => ({ ...site, kind: "storage-live", local });
  const use = { ...site, kind: "assign", step: null, place: destination.id, value: { kind: "use", operand: { kind: "place", place: element.id } } };
  // Law 4: an index is held in a local written once. The constant is the one value written into the index local.
  const zero = { id: identities.constId(0), type: locals[1].storage, value: { kind: "literal", value: {
    kind: "number", token: "0", value: { numerator: 0n, denominator: 1n, negativeZero: false } } } };
  const written = { ...site, kind: "assign", step: null, place: index.id, value: { kind: "use", operand: { kind: "constant", constant: zero.id } } };
  const body = { ...base, locals, places, constants: [zero], blocks: [{ ...base.blocks[0], statements: [live(locals[0].id), live(locals[2].id), use] }] };
  // The index local is neither begun nor written: the liveness rule and law 4 each report it.
  same(verified(body, input), [expectedViolation("storage-live-before-use", { kind: "instruction", block: 0, statement: 2 },
    [{ kind: "number", value: 1 }]), expectedViolation("index-operand-stable", { kind: "place", place: 2 })],
  "using an indexed element reads its actual index storage as well as its array root");
  const valid = { ...body, blocks: [{ ...body.blocks[0], statements: [live(locals[0].id), live(locals[1].id), live(locals[2].id), written, use, use] }] };
  same(verified(valid, input), [], "all physical dependencies live; repeated place use shares only exact query facts");
  const unresolved = { ...element, base: { ...element.base, projection: { kind: "index", operand: { kind: "place", place: identities.placeId(99) } } } };
  same(verified({ ...valid, places: [root, index, unresolved, destination] }, input),
    [expectedViolation("operand-resolves", { kind: "place", place: 2 })], "unknown index remains a reference violation, not an invented lifetime root");
  const afterChild = { ...element, base: { ...element.base, place: identities.placeId(99) } };
  same(verified({ ...valid, places: [root, index, afterChild, destination] }, input),
    [expectedViolation("place-parent-precedes", { kind: "place", place: 2 })], "unknown parent cannot manufacture a root for a used child");
  const unknownRoot = { ...root, base: { kind: "local", local: identities.localId(99) } };
  same(verified({ ...valid, places: [unknownRoot, index, element, destination] }, input),
    [expectedViolation("place-root-resolves", { kind: "place", place: 0 })], "unknown local storage remains unresolved through the child query");
  const staticRoot = { ...root, base: { kind: "static", definition: context.source.owner } };
  const staticBody = { ...valid, places: [staticRoot, index, element, destination],
    blocks: [{ ...valid.blocks[0], statements: [live(locals[1].id), live(locals[2].id), written, use] }] };
  same(verified(staticBody, input), [], "static storage has no fabricated local lifetime, while its index still does");
  const repeatedIndex = { ...element, base: { ...element.base, projection: { kind: "index", operand: { kind: "place", place: element.id } } } };
  same(verified({ ...valid, places: [root, index, repeatedIndex, destination] }, input),
    [expectedViolation("index-operand-stable", { kind: "place", place: 2 })],
    "a projected place is not an index (law 4); the repeated physical dependency is still visited once without recursive traversal");
  same(verified({ ...valid, places: [{ ...root, base: { kind: "local", local: identities.localId(-1) } }, index, element, destination] }, input),
    [expectedViolation("place-root-resolves", { kind: "place", place: 0 })], "a nonordinal physical root cannot authenticate an array projection");
});

test("MIR assignment and selected-operation correlation are independent of storage liveness", () => {
  const base = parsedBody();
  const context = sourceContext(base);
  const body = lifetimeBody(base, (block, local, place) => [
    { origin: block.origin, tir: block.tir, kind: "storage-live", local: local.id },
    { origin: block.origin, tir: block.tir, kind: "assign", step: null, place: place.id, value: { kind: "use", operand: { kind: "constant", constant: identities.constId(0) } } },
  ]);
  const constants = [{ id: identities.constId(0), type: identities.tyId(2), value: { kind: "literal", value: { kind: "string", value: "not a boolean" } } }];
  same(verified({ ...body, constants }, context), [expectedViolation("assignment-type", { kind: "instruction", block: 0, statement: 1 })], "string into bool complete vector");
  const selected = { decision: { kind: "selected", operation: { kind: "boolean-operator", operator: "!" }, operands: [identities.tyId(1)], result: identities.tyId(1), execution: { kind: "pure" } }, permissionScope: null };
  const mismatched = { ...body, constants: [{ ...constants[0], type: identities.tyId(1), value: { kind: "literal", value: { kind: "boolean", value: true } } }],
    blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], { ...body.blocks[0].statements[1], value: { kind: "unary", operation: selected, operand: { kind: "constant", constant: identities.constId(0) } } }] }] };
  same(verified(mismatched, context), [expectedViolation("operation-selected", { kind: "instruction", block: 0, statement: 1 })], "operation absent at exact source node complete vector");
});

for (const write of [false, true]) test(`MIR refuses a selected ${write ? "setter" : "getter"} masquerading as an ordinary call or physical field`, () => {
  const base = parsedBody();
  const context = sourceContext(base);
  const definition = name => identities.encodeDefId({ module: base.blocks[0].origin.module, segments: [{ name, ordinal: 0 }] });
  const propertyDefinition = definition("property");
  const getterDefinition = definition("getter");
  const setterDefinition = definition("setter");
  const parameterDefinition = definition("receiverParameter");
  const endpointFor = (declaration, signature, role) => ({ declaration, signature: identities.sigId(signature), role, body: null });
  const getterEndpoint = endpointFor(getterDefinition, 1, "api-signature");
  const setterEndpoint = endpointFor(setterDefinition, 2, "api-signature");
  const selectedDefinition = write ? setterDefinition : getterDefinition;
  const selectedSignature = write ? 2 : 1;
  const result = write ? 0 : 1;
  const activation = { decision: { candidate: 0, advertised: endpointFor(selectedDefinition, selectedSignature, "advertised"),
    api: endpointFor(selectedDefinition, selectedSignature, "api-signature"), bindings: bindingVector, implementationBindings: bindingVector,
    parameters: write ? [{ kind: "argument", parameter: 0, argument: 0, component: null, passing: "by-value" }] : [],
    completion: { signature: identities.sigId(selectedSignature), completion: identities.tyId(result), yielded: null, sent: null },
    result: identities.tyId(result) }, activation: null };
  const accessor = { signature: activation.decision.completion.signature, bindings: bindingVector, activation: null };
  const selection = { decision: { key: { kind: "text", value: "value" }, origins: [{ kind: "declared", declaration: propertyDefinition }],
    selectedDeclarations: [propertyDefinition], primary: propertyDefinition, read: identities.tyId(1), write: identities.tyId(1),
    getter: getterEndpoint, setter: setterEndpoint, bindings: bindingVector, location: { kind: "accessor" } }, getter: write ? null : accessor, setter: write ? accessor : null };
  const header = (id, parent) => ({ id: identities.nodeId(id), origin: base.blocks[0].origin,
    parent: parent === null ? null : identities.nodeId(parent), flags: [], loc: { pos: 0, end: 0 } });
  const value = type => ({ type: identities.tyId(type), convertedType: identities.tyId(type), conversion: { kind: "identity" },
    narrowing: null, evidenceIndex: null, demand: { kind: "always" } });
  const memberNode = write ? 3 : 2;
  const access = { ...header(memberNode, write ? 2 : 1), kind: "PropertyAccessExpression", questionDotToken: null,
    expression: { ...header(memberNode + 1, memberNode), kind: "Identifier", text: "receiver", tsonic: { ...value(5), role: "value",
      resolution: { kind: "local", local: { body: base.body, local: identities.localId(0) } } } },
    name: { ...header(memberNode + 2, memberNode), kind: "Identifier", text: "value", tsonic: { role: "property-name", key: { kind: "text", value: "value" } } },
    tsonic: write ? { role: "assignment-target", selection: { kind: "decided", decision: selection }, access: { kind: "write", storage: identities.tyId(1) } }
      : { ...value(1), role: "value", selection: { kind: "decided", decision: selection } } };
  const expression = write ? { ...header(2, 1), kind: "BinaryExpression", modifiers: null, left: access, type: null,
    operatorToken: { ...header(6, 2), kind: "EqualsToken", tsonic: null },
    right: { ...header(7, 2), kind: "TrueKeyword", tsonic: { ...value(1), role: "value" } },
    tsonic: { ...value(1), role: "assignment", storage: identities.tyId(1), calculation: null, selection: null } } : access;
  const returnNode = write ? 8 : 5;
  const source = { ...context.source, params: [selectedParameter(context.source, { local: { body: base.body, local: identities.localId(0) }, declaration: parameterDefinition, role: "required", passing: "by-value", initializer: null, storage: identities.tyId(5) })],
    locals: [{ id: identities.localId(0), declaration: { kind: "item", value: { owner: parameterDefinition, node: identities.nodeId(0) } }, name: "receiver", role: "parameter", capturedFrom: null, mutable: false, storage: identities.tyId(5) }],
    root: { ...context.source.root, statements: { loc: { pos: 0, end: 0 }, nodes: [
      { ...header(1, 0), kind: "ExpressionStatement", expression, tsonic: null },
      { ...header(returnNode, 0), kind: "ReturnStatement", expression: null, tsonic: null },
    ] } } };
  const parameter = declaration => ({ declaration, kind: "required", type: identities.tyId(1), passing: "by-value", initializer: null, acceptsOmission: false });
  const types = { terms: [...context.types.terms, { kind: "shape", members: [{ key: selection.decision.key, origins: selection.decision.origins,
    readOrigins: selection.decision.origins, writeOrigins: selection.decision.origins, kind: "accessor", read: identities.tyId(1), write: identities.tyId(1), optional: false, readonly: false }], indexes: [], calls: [], constructs: [] }],
  signatures: [{ ...context.types.signatures[0], parameters: [{ ...parameter(parameterDefinition), type: identities.tyId(5) }] },
    { ...context.types.signatures[0], id: identities.sigId(1), declaration: getterDefinition, owner: null, receiver: identities.tyId(5), result: identities.tyId(1) },
    { ...context.types.signatures[0], id: identities.sigId(2), declaration: setterDefinition, owner: null, receiver: identities.tyId(5), parameters: [parameter(propertyDefinition)] }] };
  const emptyScope = { classParameters: [], methodParameters: [], capturedParameters: [], selfOwners: [] };
  context.declarations.set(context.source.owner, { scope: emptyScope, parameterCount: 1, endpoints: [] });
  // Each accessor's endpoint family holds the two rows its activation selects.
  for (const [definition, count, signature] of [[getterDefinition, 0, 1], [setterDefinition, 1, 2]]) context.declarations.set(definition, {
    scope: emptyScope, parameterCount: count,
    endpoints: [endpointFor(definition, signature, "advertised"), endpointFor(definition, signature, "api-signature")] });
  const locals = [{ id: identities.localId(0), storage: identities.tyId(5), role: { kind: "parameter", index: 0 }, mode: "by-value", source: { body: base.body, local: identities.localId(0) }, origin: base.blocks[0].origin },
    { id: identities.localId(1), storage: identities.tyId(1), role: { kind: "temporary" }, mode: "local", source: null, origin: base.blocks[0].origin }];
  const places = locals.map((local, position) => ({ id: identities.placeId(position), storage: local.storage, base: { kind: "local", local: local.id }, origin: local.origin }));
  const body = { ...base, entries: [{ provided: 1, block: identities.blockId(0) }], locals, places,
    constants: write ? [{ id: identities.constId(0), type: identities.tyId(1), value: { kind: "literal", value: { kind: "boolean", value: true } } }] : [],
    blocks: [{ ...base.blocks[0], statements: [{ ...site, kind: "storage-live", local: identities.localId(1) }], terminator: { ...site,
      tir: { body: base.body, node: identities.nodeId(memberNode) }, kind: "call", step: null, callee: { kind: "direct", resolution: activation }, receiver: { kind: "place", place: identities.placeId(0) },
      arguments: write ? [{ kind: "value", passing: "by-value", operand: { kind: "constant", constant: identities.constId(0) } }] : [],
      destination: write ? null : identities.placeId(1), next: identities.blockId(1), unwind: { kind: "escape" } } },
    { ...base.blocks[0], id: identities.blockId(1), terminator: { ...base.blocks[0].terminator, tir: { body: base.body, node: identities.nodeId(returnNode) } } }] };
  const witness = { ...context, source, types, requiredEntries: [1] };
  const ordinaryCall = expectedViolation("operation-selected", { kind: "instruction", block: 0, statement: null });
  const missingEffect = expectedViolation("accessor-path-exact", { kind: "instruction", block: 1, statement: null });
  same(verified(body, witness), [ordinaryCall, missingEffect], "the ordinary call cannot discharge the reached selected accessor");
  context.declarations.set(propertyDefinition, { scope: emptyScope, parameterCount: null, endpoints: [] });
  const field = { id: identities.placeId(2), storage: identities.tyId(1), origin: base.blocks[0].origin,
    base: { kind: "place", place: identities.placeId(0), projection: { kind: "field", member: selection }, tir: nodeRef } };
  same(verified({ ...body, places: [...places, field] }, witness), [ordinaryCall, missingEffect,
    expectedViolation("operation-selected", { kind: "place", place: 2 })],
    "the same selected getter or setter also cannot authenticate a physical field place");
  const disguised = { ...field, base: { ...field.base, tir: body.blocks[0].terminator.tir, projection: { kind: "field", member: {
    decision: { ...selection.decision, location: { kind: "data", check: { kind: "none" }, receiver: "in-place" }, getter: null, setter: null },
    getter: null, setter: null,
  } } } };
  same(verified({ ...body, places: [...places, disguised] }, witness), [ordinaryCall, missingEffect,
    expectedViolation("operation-selected", { kind: "place", place: 2 })],
    "physical storage metadata cannot hide the accessor selected at the actual qualified source");
  const wrongLocal = { ...body, locals: [{ ...locals[0], storage: identities.tyId(2) }, locals[1]] };
  same(verified(wrongLocal, witness), [
    expectedViolation("projection-type", { kind: "local", local: 0 }),
    expectedViolation("projection-type", { kind: "place", place: 0 }),
    ordinaryCall,
    missingEffect,
  ], "one changed local storage disagrees with both its real source slot and its unchanged MIR root place");
});

test("MIR selected unary operation matches real TIR data, physical operands and exact permission scope", () => {
  const base = parsedBody();
  const context = sourceContext(base);
  const header = (id, parent) => ({ id: identities.nodeId(id), origin: base.blocks[0].origin,
    parent: parent === null ? null : identities.nodeId(parent), flags: [], loc: { pos: 0, end: 0 } });
  const selected = { decision: { kind: "selected", operation: { kind: "boolean-operator", operator: "!" },
    operands: [identities.tyId(1)], result: identities.tyId(1), execution: { kind: "pure" } }, permissionScope: null };
  const value = { type: identities.tyId(1), convertedType: identities.tyId(1), conversion: { kind: "identity" }, narrowing: null,
    evidenceIndex: null, demand: { kind: "always" } };
  const prefix = { ...header(2, 1), kind: "PrefixUnaryExpression", operator: "ExclamationToken",
    operand: { ...header(3, 2), kind: "TrueKeyword", tsonic: { ...value, role: "value" } },
    tsonic: { ...value, role: "value", operation: { kind: "decided", decision: selected },
      narrowing: { kind: "narrowed", source: identities.tyId(1), result: identities.tyId(1), proof: { kind: "identity" }, failure: "unwind" } } };
  const source = { ...context.source, root: { ...context.source.root, statements: { loc: { pos: 0, end: 0 }, nodes: [
    { ...header(1, 0), kind: "ExpressionStatement", expression: prefix, tsonic: null },
    { ...header(4, 0), kind: "ReturnStatement", expression: null, tsonic: null },
  ] } } };
  const local = { id: identities.localId(0), storage: identities.tyId(1), role: { kind: "temporary" }, mode: "local", source: null, origin: base.blocks[0].origin };
  const place = { id: identities.placeId(0), storage: local.storage, base: { kind: "local", local: local.id }, origin: local.origin };
  const constant = { id: identities.constId(0), type: identities.tyId(1), value: { kind: "literal", value: { kind: "boolean", value: true } } };
  const body = { ...base, locals: [local], places: [place], constants: [constant], blocks: [{ ...base.blocks[0], statements: [
    { ...site, kind: "storage-live", local: local.id },
    { ...site, tir: { body: base.body, node: identities.nodeId(2) }, kind: "assign", step: null, place: place.id,
      value: { kind: "unary", operation: selected, operand: { kind: "constant", constant: constant.id } } },
  ], terminator: { ...base.blocks[0].terminator, tir: { body: base.body, node: identities.nodeId(4) } } }] };
  const input = { ...context, source };
  same(verified(body, input), [], "actual selected unary operation complete vector");
  // S2-18 replaced the `refine` value by the narrowed view of a place, which exists only under a checked base. The
  // three cases of the removed value are kept as cases of the view: its type is the one its node selected.
  const view = (storage, node) => ({ id: identities.placeId(1), storage: identities.tyId(storage), origin: local.origin,
    base: { kind: "checked", place: place.id, projection: { kind: "refined" }, tir: node } });
  const ownNode = { body: base.body, node: identities.nodeId(2) };
  same(verified({ ...body, places: [place, view(1, ownNode)] }, input), [], "a narrowed view agrees with the carrier its node selected");
  same(verified({ ...body, places: [place, view(3, ownNode)] }, input), [expectedViolation("projection-type", { kind: "place", place: 1 })],
    "a known node cannot be viewed at a different carrier");
  const wrongOperand = { ...body, constants: [{ ...constant, type: identities.tyId(2), value: { kind: "literal", value: { kind: "string", value: "true" } } }] };
  same(verified(wrongOperand, input), [expectedViolation("operation-selected", { kind: "instruction", block: 0, statement: 1 })], "wrong physical operand preserves exact source-decision match and emits only the type mismatch");
  for (const identity of [99, -0, NaN, 0.5, -1, Infinity]) {
    const missing = { ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], {
      ...body.blocks[0].statements[1], tir: { body: base.body, node: identities.nodeId(identity) },
    }] }] };
    same(verified(missing, input), [expectedViolation("tir-node-resolves", { kind: "instruction", block: 0, statement: 1 })],
      "unknown or noncanonical source node cannot borrow an unrelated node's decision");
  }
  const foreign = identities.encodeBodyId({ owner: context.source.owner, role: "function", ordinal: 1 });
  same(verified({ ...body, places: [place, view(3, { body: foreign, node: identities.nodeId(2) })] }, input),
    [expectedViolation("cross-owner-qualified", { kind: "place", place: 1 })],
    "the same numeric node in a different body cannot supply the carrier of a narrowed view");
  const withScope = { ...selected, permissionScope: identities.nodeId(0) };
  const scopedSource = { ...source, root: { ...source.root, statements: { ...source.root.statements, nodes: [
    { ...source.root.statements.nodes[0], expression: { ...prefix, tsonic: { ...prefix.tsonic, operation: { kind: "decided", decision: withScope } } } }, source.root.statements.nodes[1],
  ] } } };
  const scopedBody = { ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], {
    ...body.blocks[0].statements[1], value: { ...body.blocks[0].statements[1].value, operation: withScope },
  }] }] };
  same(verified(scopedBody, { ...input, source: scopedSource }), [], "actual declared permission node exists");
  for (const value of [99, -0, NaN, 0.5, -1, Infinity]) {
    const unknownScope = { ...withScope, permissionScope: identities.nodeId(value) };
    const missing = { ...scopedBody, blocks: [{ ...scopedBody.blocks[0], statements: [scopedBody.blocks[0].statements[0], {
      ...scopedBody.blocks[0].statements[1], value: { ...scopedBody.blocks[0].statements[1].value, operation: unknownScope },
    }] }] };
    same(verified(missing, { ...input, source: scopedSource }), [
      expectedViolation("operation-selected", { kind: "instruction", block: 0, statement: 1 }),
      expectedViolation("tir-node-resolves", { kind: "instruction", block: 0, statement: 1 }),
    ], "unknown or noncanonical scope is a complete two-rule vector, never a negative-zero alias to node zero");
  }
});

test("MIR binary verifier uses both actual selected operands and its physical result", () => {
  const base = parsedBody();
  const context = sourceContext(base);
  const header = (id, parent) => ({ id: identities.nodeId(id), origin: base.blocks[0].origin,
    parent: parent === null ? null : identities.nodeId(parent), flags: [], loc: { pos: 0, end: 0 } });
  const selected = { decision: { kind: "selected", operation: { kind: "native-operator", operator: "+", carrier: "int32" },
    operands: [identities.tyId(3), identities.tyId(3)], result: identities.tyId(3), execution: { kind: "pure" } }, permissionScope: null };
  const rational = { numerator: 1n, denominator: 1n, negativeZero: false };
  const typed = { type: identities.tyId(3), convertedType: identities.tyId(3), conversion: { kind: "identity" }, narrowing: null,
    evidenceIndex: null, demand: { kind: "always" } };
  const literal = id => ({ ...header(id, 2), kind: "NumericLiteral", text: "1", tokenFlags: [],
    tsonic: { ...typed, role: "value", value: rational } });
  const expression = { ...header(2, 1), kind: "BinaryExpression", modifiers: null, type: null,
    left: literal(3), operatorToken: { ...header(4, 2), kind: "PlusToken", tsonic: null }, right: literal(5),
    tsonic: { ...typed, role: "arithmetic", operation: { kind: "decided", decision: selected } } };
  const source = { ...context.source, root: { ...context.source.root, statements: { loc: { pos: 0, end: 0 }, nodes: [
    { ...header(1, 0), kind: "ExpressionStatement", expression, tsonic: null },
    { ...header(6, 0), kind: "ReturnStatement", expression: null, tsonic: null },
  ] } } };
  const local = { id: identities.localId(0), storage: identities.tyId(3), role: { kind: "temporary" }, mode: "local", source: null, origin: base.blocks[0].origin };
  const place = { id: identities.placeId(0), storage: local.storage, base: { kind: "local", local: local.id }, origin: local.origin };
  const constant = { id: identities.constId(0), type: identities.tyId(3), value: { kind: "literal", value: { kind: "number", token: "1", value: rational } } };
  const operand = { kind: "constant", constant: constant.id };
  const body = { ...base, locals: [local], places: [place], constants: [constant], blocks: [{ ...base.blocks[0], statements: [
    { ...site, kind: "storage-live", local: local.id },
    { ...site, tir: { body: base.body, node: identities.nodeId(2) }, kind: "assign", step: null, place: place.id,
      value: { kind: "binary", operation: selected, left: operand, right: operand } },
  ], terminator: { ...base.blocks[0].terminator, tir: { body: base.body, node: identities.nodeId(6) } } }] };
  const input = { ...context, source };
  const at = { kind: "instruction", block: 0, statement: 1 };
  same(verified(body, input), [], "complete selected int32 binary body");
  for (const side of ["left", "right"]) {
    const missing = { ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], {
      ...body.blocks[0].statements[1], value: { ...body.blocks[0].statements[1].value, [side]: { kind: "constant", constant: identities.constId(99) } },
    }] }] };
    same(verified(missing, input), [expectedViolation("operand-resolves", at)], `complete missing ${side} binary operand`);
  }
  const wrong = { ...body, constants: [{ ...constant, type: identities.tyId(2), value: { kind: "literal", value: { kind: "string", value: "1" } } }] };
  same(verified(wrong, input), [expectedViolation("operation-selected", at), expectedViolation("operation-selected", at)],
    "both physical binary operand occurrences retain their own type mismatch");
});

for (const kind of ["array", "tuple", "fixed-array"]) {
  test(`MIR ${kind} aggregate uses its actual TIR construction and declared element type`, () => {
    const base = parsedBody();
    const context = sourceContext(base);
    const header = (id, parent) => ({ id: identities.nodeId(id), origin: base.blocks[0].origin,
      parent: parent === null ? null : identities.nodeId(parent), flags: [], loc: { pos: 0, end: 0 } });
    const part = { part: 0, source: { body: base.body, node: identities.nodeId(3) },
      destination: { root: { kind: "body", value: { body: base.body, node: identities.nodeId(2) } },
        path: kind === "tuple" ? [{ kind: "tuple-element", index: 0 }] : [{ kind: "array-element" }] },
      member: null, embedding: { kind: "identity" } };
    const construction = { decision: { kind: "selected", operation: { kind: "array-construction", parts: [part] },
      operands: [identities.tyId(1)], result: identities.tyId(5), execution: { kind: "pure" } }, permissionScope: null };
    const operand = { ...header(3, 2), kind: "TrueKeyword", tsonic: { role: "value", type: identities.tyId(1),
      convertedType: identities.tyId(1), conversion: { kind: "identity" }, narrowing: null, evidenceIndex: null, demand: { kind: "always" } } };
    const expression = { ...header(2, 1), kind: "ArrayLiteralExpression", multiLine: false,
      elements: { loc: { pos: 0, end: 0 }, nodes: [operand] }, tsonic: { role: "value", type: identities.tyId(5),
        convertedType: identities.tyId(5), conversion: { kind: "identity" }, narrowing: null, evidenceIndex: null,
        demand: { kind: "always" }, construction: { kind: "decided", decision: construction } } };
    const source = { ...context.source, root: { ...context.source.root, statements: { loc: { pos: 0, end: 0 }, nodes: [
      { ...header(1, 0), kind: "ExpressionStatement", expression, tsonic: null },
      { ...header(4, 0), kind: "ReturnStatement", expression: null, tsonic: null },
    ] } } };
    const term = kind === "array" ? { kind, element: identities.tyId(1), readonly: false }
      : kind === "fixed-array" ? { kind, element: identities.tyId(1), extent: { length: 1n, runtimeBase: "bigint" } }
      : { kind, elements: [{ kind: "required", type: identities.tyId(1), declaration: null }], readonly: false };
    const holding = context.selectedNativeFacts.carrierHolding;
    const selectedNativeFacts = kind === "tuple" ? { ...context.selectedNativeFacts,
      carrierHolding: [...holding, { carrier: "tuple", holding: "in-place" }] } : context.selectedNativeFacts;
    const input = { ...context, selectedNativeFacts, source, types: { ...context.types, terms: [...context.types.terms, term] } };
    const local = { id: identities.localId(0), storage: identities.tyId(5), role: { kind: "temporary" }, mode: "local", source: null, origin: base.blocks[0].origin };
    const place = { id: identities.placeId(0), storage: local.storage, base: { kind: "local", local: local.id }, origin: local.origin };
    const constant = { id: identities.constId(0), type: identities.tyId(1), value: { kind: "literal", value: { kind: "boolean", value: true } } };
    const aggregate = { kind, elements: [{ kind: "constant", constant: constant.id }] };
    const value = { kind: "aggregate", type: identities.tyId(5), aggregate };
    const body = { ...base, locals: [local], places: [place], constants: [constant], blocks: [{ ...base.blocks[0], statements: [
      { ...site, kind: "storage-live", local: local.id },
      { ...site, tir: { body: base.body, node: identities.nodeId(2) }, kind: "assign", step: null, place: place.id, value },
    ], terminator: { ...base.blocks[0].terminator, tir: { body: base.body, node: identities.nodeId(4) } } }] };
    const at = { kind: "instruction", block: 0, statement: 1 };
    same(verified(body, input), [], `complete ${kind} construction vector`);
    if (kind === "tuple") same(verified(body, { ...input, selectedNativeFacts: context.selectedNativeFacts }),
      [expectedViolation("operation-selected", at)], "tuple construction needs its own selected in-place holding");
    const wrongKind = { ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], {
      ...body.blocks[0].statements[1], value: { ...value, aggregate: { ...aggregate, kind: kind === "array" ? "fixed-array" : "array" } },
    }] }] };
    same(verified(wrongKind, input), [expectedViolation("assignment-type", at)], "a physical aggregate cannot claim a different declared collection family");
    const invoked = { ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0]], terminator: {
      origin: local.origin, tir: { body: base.body, node: identities.nodeId(2) }, kind: "invoke", step: null, operation: construction,
      operands: [{ kind: "constant", constant: constant.id }], destination: place.id, next: identities.blockId(1), unwind: { kind: "escape" },
    } }, { ...body.blocks[0], id: identities.blockId(1), statements: [] }] };
    same(verified(invoked, input), [expectedViolation("statement-pure", { kind: "instruction", block: 0, statement: null })],
      "a construction whose decision is pure is a statement and never a control point (graph law 2)");
    const failing = { ...construction, decision: { ...construction.decision, execution: { kind: "invocation", writesStorage: false, failure: "unwind" } } };
    const failingInput = { ...input, source: { ...source, root: { ...source.root, statements: { ...source.root.statements, nodes: [
      { ...source.root.statements.nodes[0], expression: { ...expression, tsonic: { ...expression.tsonic, construction: { kind: "decided", decision: failing } } } },
      source.root.statements.nodes[1],
    ] } } } };
    const failingInvoke = { ...invoked, blocks: [{ ...invoked.blocks[0], terminator: { ...invoked.blocks[0].terminator, operation: failing } }, invoked.blocks[1]] };
    same(verified(failingInvoke, failingInput), [], "the actual construction that can fail is a selected explicit invoke, with all part/component metadata retained");
    const failingFindings = kind === "tuple" ? [expectedViolation("operation-selected", at), expectedViolation("statement-pure", at)]
      : [expectedViolation("statement-pure", at)];
    same(verified(body, failingInput), failingFindings, "a construction that can fail is not a statement (graph law 2)");
    const wrong = { ...body, constants: [{ ...constant, type: identities.tyId(2), value: { kind: "literal", value: { kind: "string", value: "wrong" } } }] };
    same(verified(wrong, input), [expectedViolation("assignment-type", at)], "physical element type cannot be silently relabelled");
    if (kind === "fixed-array" || kind === "tuple") {
      const empty = { ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], {
        ...body.blocks[0].statements[1], value: { ...value, aggregate: { kind, elements: [] } },
      }] }] };
      const findings = kind === "tuple" ? [expectedViolation("operation-selected", at), expectedViolation("assignment-type", at)]
        : [expectedViolation("assignment-type", at)];
      same(verified(empty, input), findings, "required physical slots cannot disappear");
      const extra = { ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], {
        ...body.blocks[0].statements[1], value: { ...value, aggregate: { kind, elements: [aggregate.elements[0], aggregate.elements[0]] } },
      }] }] };
      same(verified(extra, input), findings, "extra physical slots cannot be silently relabelled");
    }
    if (kind === "tuple") {
      const optionalType = { ...term, elements: [{ kind: "optional", type: identities.tyId(1), declaration: null }] };
      const optionalInput = { ...input, types: { ...input.types, terms: [...context.types.terms, optionalType] } };
      same(verified(body, optionalInput), [], "an admitted optional tuple slot can be physically present");
      const absentConstruction = { ...construction, decision: { ...construction.decision, operands: [],
        operation: { kind: "array-construction", parts: [] } } };
      const absentExpression = { ...expression, elements: { ...expression.elements, nodes: [] }, tsonic: { ...expression.tsonic,
        construction: { kind: "decided", decision: absentConstruction } } };
      const absentInput = { ...optionalInput, source: { ...source, root: { ...source.root, statements: { ...source.root.statements, nodes: [
        { ...source.root.statements.nodes[0], expression: absentExpression }, source.root.statements.nodes[1],
      ] } } } };
      const absentBody = { ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], {
        ...body.blocks[0].statements[1], value: { ...value, aggregate: { kind, elements: [] } },
      }] }] };
      same(verified(absentBody, absentInput), [], "absent optional slot uses the actual empty selected construction");
      const emptyTupleInput = { ...absentInput, types: { ...absentInput.types, terms: [...context.types.terms,
        { ...term, elements: [] }] } };
      same(verified(absentBody, emptyTupleInput), [], "an actual empty tuple has zero required and declared slots");
      const stringOperand = { ...constant, type: identities.tyId(2), value: { kind: "literal", value: { kind: "string", value: "optional" } } };
      const optionalWrong = { ...body, constants: [stringOperand] };
      same(verified(optionalWrong, optionalInput), [], "optional element carrier correspondence is a direct lower-mir law, not guessed here");
      for (const [label, elements, minimum, maximum, prefix] of [
        ["optional", [{ kind: "optional", type: identities.tyId(1), declaration: null }], 0, 1, false],
        ["rest", [{ kind: "rest", type: identities.tyId(6), declaration: null }], 0, null, false],
        ["required-optional", [{ kind: "required", type: identities.tyId(1), declaration: null },
          { kind: "optional", type: identities.tyId(1), declaration: null }], 1, 2, true],
        ["required-rest", [{ kind: "required", type: identities.tyId(1), declaration: null },
          { kind: "rest", type: identities.tyId(6), declaration: null }], 1, null, true],
        ["rest-required", [{ kind: "rest", type: identities.tyId(6), declaration: null },
          { kind: "required", type: identities.tyId(1), declaration: null }], 1, null, false],
      ]) {
        const tupleInput = { ...input, types: { ...input.types, terms: [...context.types.terms,
          { ...term, elements }, { kind: "array", element: identities.tyId(1), readonly: false }] } };
        for (const length of [0, 1, 2, 3]) {
          const operands = Array.from({ length }, (_, index) => index === 0 ? operand : { ...operand, id: identities.nodeId(index + 4) });
          const selected = { ...construction, decision: { ...construction.decision, operands: operands.map(() => constant.type),
            operation: { kind: "array-construction", parts: operands.map((node, index) => ({ ...part, part: index,
              source: { ...part.source, node: node.id }, destination: { ...part.destination, path: [{ kind: "tuple-element", index }] } })) } } };
          const authored = { ...expression, elements: { ...expression.elements, nodes: operands },
            tsonic: { ...expression.tsonic, construction: { kind: "decided", decision: selected } } };
          const authoredInput = { ...tupleInput, source: { ...source,
            root: { ...source.root, statements: { ...source.root.statements, nodes: [
              { ...source.root.statements.nodes[0], expression: authored }, source.root.statements.nodes[1],
            ] } } } };
          const physical = { ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], {
            ...body.blocks[0].statements[1], value: { ...value, aggregate: { kind,
              elements: Array.from({ length }, () => aggregate.elements[0]) } },
          }] }] };
          const expected = length < minimum || maximum !== null && length > maximum ? [expectedViolation("assignment-type", at)] : [];
          same(verified(physical, authoredInput), expected, `C2974 ${label} complete selected arity ${length} independently of the declared minimum and maximum`);
        }
        same(verified(optionalWrong, tupleInput), prefix ? [expectedViolation("assignment-type", at)] : [],
          `C2974 ${label} checks only the unambiguous required prefix and never a rest carrier as an element`);
      }
    }
  });
}

for (const kind of ["object", "record"]) test(`MIR ${kind} aggregate and object-construction invoke retain actual member correspondence`, async () => {
  const base = parsedBody();
  const context = sourceContext(base);
  const header = (id, parent) => ({ id: identities.nodeId(id), origin: base.blocks[0].origin,
    parent: parent === null ? null : identities.nodeId(parent), flags: [], loc: { pos: 0, end: 0 } });
  const key = { kind: "text", value: "x" };
  const origin = { kind: "mapped", owner: { kind: "body", value: { body: base.body, node: identities.nodeId(2) } }, key };
  const decision = { key, origins: [origin], selectedDeclarations: [], primary: null, read: identities.tyId(1), write: identities.tyId(1),
    getter: null, setter: null, bindings: bindingVector, location: { kind: "data", check: { kind: "none" }, receiver: "in-place" } };
  const selected = { decision, getter: null, setter: null };
  const part = { part: 0, source: { body: base.body, node: identities.nodeId(5) },
    destination: { root: { kind: "body", value: { body: base.body, node: identities.nodeId(2) } }, path: [{ kind: "member", origin }] },
    member: decision, embedding: { kind: "identity" } };
  const construction = { decision: { kind: "selected", operation: { kind: "object-construction", parts: [part] },
    operands: [identities.tyId(1)], result: identities.tyId(5), execution: { kind: "pure" } }, permissionScope: null };
  const value = { role: "value", type: identities.tyId(1), convertedType: identities.tyId(1), conversion: { kind: "identity" },
    narrowing: null, evidenceIndex: null, demand: { kind: "always" } };
  const property = { ...header(3, 2), kind: "PropertyAssignment", modifiers: null, postfixToken: null, type: null,
    name: { ...header(4, 3), kind: "Identifier", text: "x", tsonic: { role: "property-name", key } },
    initializer: { ...header(5, 3), kind: "TrueKeyword", tsonic: value }, tsonic: { key, member: { kind: "decided", decision: selected } } };
  const expression = { ...header(2, 1), kind: "ObjectLiteralExpression", multiLine: false,
    properties: { loc: { pos: 0, end: 0 }, nodes: [property] }, tsonic: { ...value, type: identities.tyId(5), convertedType: identities.tyId(5),
      construction: { kind: "decided", decision: construction } } };
  const source = { ...context.source, root: { ...context.source.root, statements: { loc: { pos: 0, end: 0 }, nodes: [
    { ...header(1, 0), kind: "ExpressionStatement", expression, tsonic: null },
    { ...header(6, 0), kind: "ReturnStatement", expression: null, tsonic: null },
  ] } } };
  const term = { kind: "shape", members: [{ key, origins: [origin], readOrigins: [origin], writeOrigins: [origin], kind: "property",
    read: identities.tyId(1), write: identities.tyId(1), optional: false, readonly: false }], indexes: [], calls: [], constructs: [] };
  const input = { ...context, source, types: { ...context.types, terms: [...context.types.terms, term] } };
  const local = { id: identities.localId(0), storage: identities.tyId(5), role: { kind: "temporary" }, mode: "local", source: null, origin: base.blocks[0].origin };
  const place = { id: identities.placeId(0), storage: local.storage, base: { kind: "local", local: local.id }, origin: local.origin };
  const constant = { id: identities.constId(0), type: identities.tyId(1), value: { kind: "literal", value: { kind: "boolean", value: true } } };
  const body = { ...base, locals: [local], places: [place], constants: [constant], blocks: [{ ...base.blocks[0], statements: [
    { ...site, kind: "storage-live", local: local.id },
    { ...site, tir: { body: base.body, node: identities.nodeId(2) }, kind: "assign", step: null, place: place.id,
      value: { kind: "aggregate", type: identities.tyId(5), aggregate: { kind, fields: [{ member: selected, value: { kind: "constant", constant: constant.id } }] } } },
  ], terminator: { ...base.blocks[0].terminator, tir: { body: base.body, node: identities.nodeId(6) } } }] };
  same(verified(body, input), [], "complete object/member physical aggregate vector");
  const setter = identities.encodeDefId({ module: base.blocks[0].origin.module, segments: [{ name: "setter", ordinal: 0 }] });
  const parameter = identities.encodeDefId({ module: base.blocks[0].origin.module,
    segments: [{ name: "setter", ordinal: 0 }, { name: "value", ordinal: 0 }] });
  const endpoint = { declaration: setter, role: "api-signature", signature: identities.sigId(1), body: null };
  context.declarations.set(setter, { scope: { classParameters: [], methodParameters: [], capturedParameters: [], selfOwners: [] },
    parameterCount: 1, endpoints: [endpoint] });
  const accessorInput = { ...input, types: { ...input.types, signatures: [...input.types.signatures,
    { ...input.types.signatures[0], id: endpoint.signature, declaration: setter, parameters: [
      { declaration: parameter, kind: "required", type: identities.tyId(1), passing: "by-value", initializer: null, acceptsOmission: false },
    ] }] } };
  const forged = structuredClone(body);
  forged.blocks[0].statements[1].value.aggregate.fields[0].member = {
    decision: { ...decision, location: { kind: "accessor" }, setter: endpoint },
    getter: null, setter: { signature: endpoint.signature, bindings: bindingVector },
  };
  same(verified(forged, accessorInput), [expectedViolation("operation-selected", { kind: "instruction", block: 0, statement: 1 })],
    "a named accessor with the same written type never authenticates a physical aggregate field");
  const { createWireTexts, sourceNodes, verifySelections } = await import("../../packages/host/dist/ir-mir/verify-control.js");
  const { createDecisionWires } = await import("../../packages/host/dist/ir-mir/text-decisions.js");
  const { createScalarWires } = await import("../../packages/host/dist/ir-mir/text.js");
  const texts = createWireTexts(createDecisionWires(createScalarWires()));
  const sourceIndex = sourceNodes(source, texts, { spent: 0, maximum: 10000, exhausted: false }, false);
  assert.notEqual(sourceIndex, null);
  const fieldFrontier = maximum => {
    const meter = { spent: 0, maximum, exhausted: false };
    const recorded = [];
    const candidate = structuredClone(body);
    const fields = candidate.blocks[0].statements[1].value.aggregate.fields;
    const field = fields[0];
    Object.defineProperty(fields, 0, { get() { recorded.push(meter.spent); return field; } });
    const checked = verifySelections(candidate, input, sourceIndex.nodes, texts, () => undefined, meter);
    assert.deepEqual(checked, []);
    return { recorded, exhausted: meter.exhausted };
  };
  const complete = fieldFrontier(10000);
  assert.equal(complete.exhausted, false);
  assert.equal(complete.recorded.length, 1);
  const [fieldWork] = complete.recorded;
  assert.deepEqual(fieldFrontier(fieldWork - 1), { recorded: [], exhausted: true });
  assert.deepEqual(fieldFrontier(fieldWork).recorded, [fieldWork]);
  const missing = identities.encodeDefId({ module: base.blocks[0].origin.module, segments: [{ name: "missingMember", ordinal: 0 }] });
  const missingPrimary = identities.encodeDefId({ module: base.blocks[0].origin.module, segments: [{ name: "missingPrimary", ordinal: 0 }] });
  context.declarations.set(missing, null);
  context.declarations.set(missingPrimary, null);
  const withMember = (selectedDeclarations, primary = null) => {
    const member = { ...selected, decision: { ...decision, selectedDeclarations, primary } };
    return { ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], {
      ...body.blocks[0].statements[1], value: { ...body.blocks[0].statements[1].value,
        aggregate: { kind, fields: [{ member, value: { kind: "constant", constant: constant.id } }] } },
    }] }] };
  };
  const at = { kind: "instruction", block: 0, statement: 1 };
  for (const [declarations, primary] of [[[], null], [[context.source.owner], null], [[], context.source.owner],
    [[context.source.owner, context.source.owner], context.source.owner]]) {
    same(verified(withMember(declarations, primary), input), [],
      "empty, existing selected-list and independently existing primary member definitions all resolve");
  }
  const counts = new Map();
  const tracked = { ...input, declarationOf: definition => {
    counts.set(definition, (counts.get(definition) ?? 0) + 1);
    return context.declarationOf(definition);
  } };
  for (const [declarations, primary, count] of [
    [[missing], null, 1], [[], missingPrimary, 1], [[missing, missing], null, 2],
    [[missing], missing, 2], [[missing, missing], missing, 3], [[missing], missingPrimary, 2],
  ]) {
    counts.clear();
    same(verified(withMember(declarations, primary), tracked),
      Array.from({ length: count }, () => expectedViolation("definition-resolves", at)),
      "each explicit selected declaration and nonnull primary retains its complete physical occurrence");
    if (declarations.length !== 0) assert.equal(counts.get(missing), 1, "repeated missing selected definitions query the genuine reader once per invocation");
    if (primary !== null) assert.equal(counts.get(primary), 1, "primary resolution uses the same canonical definition cache");
  }
  const unresolved = withMember([missing]);
  const repeated = { ...unresolved, blocks: [{ ...unresolved.blocks[0], statements: [
    ...unresolved.blocks[0].statements, unresolved.blocks[0].statements[1],
  ] }] };
  counts.clear();
  same(verified(repeated, tracked), [expectedViolation("definition-resolves", at),
    expectedViolation("definition-resolves", { kind: "instruction", block: 0, statement: 2 })],
  "repeated aggregate occurrences retain distinct instruction sites in authored order");
  assert.equal(counts.get(missing), 1, "repeated instruction references share lookup but never diagnostic deduplication");
  const physicalMember = unresolved.blocks[0].statements[1].value.aggregate.fields[0].member;
  const mixed = { ...unresolved, places: [...unresolved.places, { id: identities.placeId(1), storage: identities.tyId(1), origin: local.origin,
    base: { kind: "place", place: place.id, projection: { kind: "field", member: physicalMember }, tir: nodeRef } }] };
  counts.clear();
  same(verified(mixed, tracked), [expectedViolation("definition-resolves", { kind: "place", place: 1 }),
    expectedViolation("definition-resolves", at)], "the same member value at place and aggregate holders keeps both actual sites");
  assert.equal(counts.get(missing), 1, "place and aggregate member definitions share one real declaration lookup");
  context.declarations.set(missing, { scope: { classParameters: [], methodParameters: [], capturedParameters: [], selfOwners: [] },
    parameterCount: 0, endpoints: [] });
  counts.clear();
  same(verified(mixed, tracked), [], "a fresh public invocation observes the now-existing declaration rather than a retained null");
  assert.equal(counts.get(missing), 1, "fresh invocation queries the actual updated reader once");
  const invoked = { ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0]], terminator: {
    origin: local.origin, tir: { body: base.body, node: identities.nodeId(2) }, kind: "invoke", step: null, operation: construction,
    operands: [{ kind: "constant", constant: constant.id }], destination: place.id, next: identities.blockId(1), unwind: { kind: "escape" },
  } }, { ...body.blocks[0], id: identities.blockId(1), statements: [] }] };
  same(verified(invoked, input), [expectedViolation("statement-pure", { kind: "instruction", block: 0, statement: null })],
    "a construction whose decision is pure is a statement and never a control point (graph law 2)");
  const failing = { ...construction, decision: { ...construction.decision, execution: { kind: "invocation", writesStorage: false, failure: "unwind" } } };
  const failingInput = { ...input, source: { ...source, root: { ...source.root, statements: { ...source.root.statements, nodes: [
    { ...source.root.statements.nodes[0], expression: { ...expression, tsonic: { ...expression.tsonic, construction: { kind: "decided", decision: failing } } } },
    source.root.statements.nodes[1],
  ] } } } };
  const failingInvoke = { ...invoked, blocks: [{ ...invoked.blocks[0], terminator: { ...invoked.blocks[0].terminator, operation: failing } }, invoked.blocks[1]] };
  same(verified(failingInvoke, failingInput), [], "complete member/part/component direct construction invoke");
  same(verified(body, failingInput), [expectedViolation("statement-pure", { kind: "instruction", block: 0, statement: 1 })],
    "a construction that can fail is not a statement (graph law 2)");
  const wrong = { ...body, constants: [{ ...constant, type: identities.tyId(2), value: { kind: "literal", value: { kind: "string", value: "wrong" } } }] };
  same(verified(wrong, input), [expectedViolation("assignment-type", { kind: "instruction", block: 0, statement: 1 })],
    "the aggregate physical operand must have the actual selected construction operand type");
  const wrongInvoke = { ...failingInvoke, constants: wrong.constants };
  same(verified(wrongInvoke, failingInput), [expectedViolation("operation-selected", { kind: "instruction", block: 0, statement: null })],
    "the explicit invoke checks the same retained operand type under its existing operation rule");
  for (const [read, write] of [[identities.tyId(1), identities.tyId(2)], [null, identities.tyId(1)],
    [identities.tyId(1), null], [null, null]]) {
    const ambiguous = { ...wrong, blocks: [{ ...wrong.blocks[0], statements: [wrong.blocks[0].statements[0], {
      ...wrong.blocks[0].statements[1], value: { ...wrong.blocks[0].statements[1].value, aggregate: { kind, fields: [
        { member: { ...selected, decision: { ...decision, read, write } }, value: { kind: "constant", constant: constant.id } },
      ] } },
    }] }] };
    same(verified(ambiguous, input), [], "C2974 does not infer a storage type from unequal or unavailable member carriers");
  }
});

test("MIR explicit int32-to-int64 conversion keeps original and converted TIR carriers separate", () => {
  const base = parsedBody();
  const context = sourceContext(base);
  const header = (id, parent) => ({ id: identities.nodeId(id), origin: base.blocks[0].origin,
    parent: parent === null ? null : identities.nodeId(parent), flags: [], loc: { pos: 0, end: 0 } });
  const from = { root: { kind: "body", value: { body: base.body, node: identities.nodeId(2) } }, path: [] };
  const to = { root: { kind: "body", value: { body: base.body, node: identities.nodeId(0) } }, path: [{ kind: "result", signature: identities.sigId(0) }] };
  const embedding = { kind: "conversion", conversion: "numeric", proof: { steps: [{ from, to, rule: "numeric", premises: [] }], conclusion: 0 }, check: { kind: "none" } };
  const selected = { decision: { kind: "selected", operation: { kind: "conversion", from: identities.tyId(3), to: identities.tyId(5), embedding },
    operands: [identities.tyId(3)], result: identities.tyId(5), execution: { kind: "pure" } }, permissionScope: null };
  const rational = { numerator: 1n, denominator: 1n, negativeZero: false };
  const numeric = { ...header(2, 1), kind: "NumericLiteral", text: "1", tokenFlags: [], tsonic: { role: "value", value: rational,
    type: identities.tyId(3), convertedType: identities.tyId(5), conversion: { kind: "convert", role: "return", operation: selected },
    narrowing: null, evidenceIndex: null, demand: { kind: "always" } } };
  const source = { ...context.source, completion: identities.tyId(5), root: { ...context.source.root,
    statements: { loc: { pos: 0, end: 0 }, nodes: [{ ...header(1, 0), kind: "ReturnStatement", expression: numeric, tsonic: null }] } } };
  const types = { terms: [...context.types.terms, { kind: "primitive", primitive: "int64" }],
    signatures: [{ ...context.types.signatures[0], result: identities.tyId(5) }] };
  const local = { id: identities.localId(0), storage: identities.tyId(5), role: { kind: "temporary" }, mode: "local", source: null, origin: base.blocks[0].origin };
  const place = { id: identities.placeId(0), storage: local.storage, base: { kind: "local", local: local.id }, origin: local.origin };
  const constant = { id: identities.constId(0), type: identities.tyId(3), value: { kind: "literal", value: { kind: "number", token: "1", value: rational } } };
  const body = { ...base, result: identities.tyId(5), locals: [local], places: [place], constants: [constant], blocks: [{ ...base.blocks[0],
    statements: [{ ...site, kind: "storage-live", local: local.id }, { ...site, tir: { body: base.body, node: identities.nodeId(2) },
      kind: "assign", step: null, place: place.id, value: { kind: "convert", operation: selected, operand: { kind: "constant", constant: constant.id }, to: identities.tyId(5) } }],
    terminator: { ...base.blocks[0].terminator, value: { kind: "place", place: place.id } } }] };
  const input = { ...context, source, types };
  same(verified(body, input), [], "complete selected numeric conversion and native int64 return vector");
  const wrong = { ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], {
    ...body.blocks[0].statements[1], value: { ...body.blocks[0].statements[1].value, to: identities.tyId(3) },
  }] }] };
  same(verified(wrong, input), [expectedViolation("operation-selected", { kind: "instruction", block: 0, statement: 1 })], "conversion result cannot be silently relabelled as its original carrier");
  const checkedEmbedding = { ...embedding, check: { kind: "required", failure: "unwind" } };
  const checking = { decision: { ...selected.decision, operation: { ...selected.decision.operation, embedding: checkedEmbedding } },
    permissionScope: null };
  const backing = { decision: { kind: "selected", operation: { kind: "library", declaration: context.source.owner, bindings: bindingVector },
    operands: [identities.tyId(3)], result: identities.tyId(5), execution: { kind: "invocation", writesStorage: false, failure: "unwind" } }, permissionScope: null };
  const checkedDomains = { ...types, terms: types.terms.map((term, index) => index === 3 ? types.terms[5] : index === 5 ? types.terms[3] : term) };
  const converting = conversion => ({ ...input, types: checkedDomains,
    selectedNativeFacts: { ...context.selectedNativeFacts, conversions: [checkedIntegerLaw("int64", "int32", "unwind")] },
    source: { ...source, root: { ...source.root, statements: { ...source.root.statements, nodes: [
    { ...source.root.statements.nodes[0], expression: { ...numeric, tsonic: { ...numeric.tsonic, conversion } } }] } } } });
  const atControl = { kind: "instruction", block: 0, statement: null };
  for (const [arm, operation, given, other] of [
    ["convert", checking, converting({ kind: "convert", role: "return", operation: checking }), backing],
    ["backed-convert", backing, converting({ kind: "backed-convert", role: "return", embedding: checkedEmbedding, operation: backing }), checking],
  ]) {
    const invoked = (executed, unwind) => ({ ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0]], terminator: {
      ...site, tir: { body: base.body, node: identities.nodeId(2) }, kind: "invoke", step: null, operation: executed,
      operands: [{ kind: "constant", constant: constant.id }], destination: place.id, next: identities.blockId(1), unwind: { kind: unwind } } },
    { ...body.blocks[0], id: identities.blockId(1), statements: [] }] });
    same(verified(invoked(operation, "escape"), given), [], `${arm}: the checked conversion is a control point that unwinds`);
    if (arm === "convert") same(verified(invoked(operation, "escape"), { ...given, types }),
      [expectedViolation("operation-selected", atControl)], "widening does not earn a range failure");
    same(verified(invoked(operation, "none"), given), [expectedViolation("failure-kind-exact", atControl)],
      `${arm}: the control point of a conversion that can fail has its failure arm`);
    same(verified(invoked(other, "escape"), given), [expectedViolation("operation-selected", atControl)],
      `${arm}: the operation of the other arm is not an operation of this node`);
    const asStatement = { ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], {
      ...body.blocks[0].statements[1], value: { ...body.blocks[0].statements[1].value, operation } }] }] };
    same(verified(asStatement, given), [expectedViolation("statement-pure", { kind: "instruction", block: 0, statement: 1 })],
      `${arm}: a conversion that can fail is not a statement`);
  }
  const missingSelection = { ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], {
    ...body.blocks[0].statements[1], value: { ...body.blocks[0].statements[1].value,
      operation: { ...selected, decision: { ...selected.decision, operands: [] } } },
  }] }] };
  same(verified(missingSelection, input), [
    expectedViolation("operation-selected", { kind: "instruction", block: 0, statement: 1 }),
    expectedViolation("operation-selected", { kind: "instruction", block: 0, statement: 1 }),
    expectedViolation("operation-selected", { kind: "instruction", block: 0, statement: 1 }),
  ], "changed source operation, missing physical operand type and missing numeric source domain are independently rejected");
  const foreignStatement = { ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], {
    ...body.blocks[0].statements[1], tir: { ...body.blocks[0].statements[1].tir,
      body: identities.encodeBodyId({ owner: context.source.owner, role: "function", ordinal: 1 }) },
  }] }] };
  same(verified(foreignStatement, input), [expectedViolation("cross-owner-qualified", { kind: "instruction", block: 0, statement: 1 })],
    "a foreign source holder is not silently read as the containing body's typed expression");
  from.path.push({ kind: "sum-arm", family: { origin: "inferred", component: { root: from.root, path: [] },
    parameters: [], roles: [{ authoredIndex: 0, component: from.root, member: identities.tyId(3) }] }, index: 0 });
  same(verified(body, input), [], "an actual sum-family member carrier is retained through the selected correspondence proof");
});

test("MIR compound Boolean assignment retains its actual selected calculation", () => {
  const base = parsedBody();
  const context = sourceContext(base);
  const header = (id, parent) => ({ id: identities.nodeId(id), origin: base.blocks[0].origin,
    parent: parent === null ? null : identities.nodeId(parent), flags: [], loc: { pos: 0, end: 0 } });
  const value = { type: identities.tyId(1), convertedType: identities.tyId(1), conversion: { kind: "identity" },
    narrowing: null, evidenceIndex: null, demand: { kind: "always" } };
  const selected = { decision: { kind: "selected", operation: { kind: "boolean-operator", operator: "&&" },
    operands: [identities.tyId(1), identities.tyId(1)], result: identities.tyId(1), execution: { kind: "pure" } }, permissionScope: null };
  const expression = { ...header(2, 1), kind: "BinaryExpression", modifiers: null, type: null,
    left: { ...header(3, 2), kind: "Identifier", text: "value", tsonic: { role: "assignment-target",
      resolution: { kind: "local", local: { body: base.body, local: identities.localId(0) } },
      access: { kind: "read-write", storage: identities.tyId(1), read: identities.tyId(1), narrowing: null, evidenceIndex: null } } },
    operatorToken: { ...header(4, 2), kind: "AmpersandAmpersandEqualsToken", tsonic: null },
    right: { ...header(5, 2), kind: "FalseKeyword", tsonic: { ...value, role: "value" } },
    tsonic: { ...value, role: "assignment", storage: identities.tyId(1), calculation: { kind: "decided", decision: selected }, selection: null } };
  const parameter = identities.encodeDefId({ module: base.blocks[0].origin.module, segments: [{ name: "value", ordinal: 0 }] });
  const source = { ...context.source, params: [selectedParameter(context.source, { local: { body: base.body, local: identities.localId(0) }, declaration: parameter, role: "required",
    passing: "by-value", initializer: null, storage: identities.tyId(1) })], locals: [{ id: identities.localId(0),
    declaration: { kind: "item", value: { owner: parameter, node: identities.nodeId(0) } }, name: "value", role: "parameter",
    capturedFrom: null, mutable: true, storage: identities.tyId(1) }], root: { ...context.source.root, statements: { loc: { pos: 0, end: 0 }, nodes: [
    { ...header(1, 0), kind: "ExpressionStatement", expression, tsonic: null },
    { ...header(6, 0), kind: "ReturnStatement", expression: null, tsonic: null },
  ] } } };
  const body = lifetimeBody(base, (block, local, place) => [
    { ...site, tir: { body: base.body, node: identities.nodeId(2) }, kind: "assign", step: null, place: place.id,
      value: { kind: "binary", operation: selected, left: { kind: "place", place: place.id }, right: { kind: "constant", constant: identities.constId(0) } } },
  ]);
  body.entries = [{ provided: 1, block: identities.blockId(0) }];
  body.constants = [{ id: identities.constId(0), type: identities.tyId(1), value: { kind: "literal", value: { kind: "boolean", value: false } } }];
  body.locals[0] = { ...body.locals[0], role: { kind: "parameter", index: 0 }, mode: "by-value", source: { body: base.body, local: identities.localId(0) } };
  body.blocks[0].terminator.tir = { body: base.body, node: identities.nodeId(6) };
  const types = { ...context.types, signatures: [{ ...context.types.signatures[0], parameters: [
    { declaration: parameter, kind: "required", type: identities.tyId(1), passing: "by-value", initializer: null, acceptsOmission: false },
  ] }] };
  const input = { ...context, source, types, requiredEntries: [1] };
  same(verified(body, input), [], "the physical Boolean calculation matches its actual compound-assignment selection");
  const evidence = node => ({ type: identities.tyId(1), component: { kind: "body", value: { body: base.body, node: identities.nodeId(node) } },
    category: { kind: "known", category: "boolean" }, numeric: null, sum: null, nominal: null, pointer: null });
  const deferred = { invocation: { rule: "operator", input: {
    context: { occurrence: { body: base.body, node: identities.nodeId(2) }, origin: base.blocks[0].origin, bindings: bindingVector },
    operator: "&&", operands: [evidence(3), evidence(5)], permissionScope: null,
  } }, result: identities.tyId(1) };
  const rejected = { ...source, root: { ...source.root, statements: { ...source.root.statements, nodes: [
    { ...source.root.statements.nodes[0], expression: { ...expression, tsonic: { ...expression.tsonic,
      calculation: { kind: "deferred", deferred } } } }, source.root.statements.nodes[1],
  ] } } };
  same(verified(body, { ...input, source: rejected }), [expectedViolation("operation-selected", { kind: "instruction", block: 0, statement: 0 })],
    "a deferred outcome cannot authenticate an arbitrary physical calculation");
});

test("MIR using protocols retain every actual step operation and optional selected callee", () => {
  const { body, context } = callSetup();
  const selected = body.blocks[0].terminator.callee.resolution;
  const header = (id, parent) => ({ id: identities.nodeId(id), origin: body.blocks[0].origin,
    parent: identities.nodeId(parent), flags: [], loc: { pos: 0, end: 0 } });
  const operation = { decision: { kind: "selected", operation: { kind: "core", declaration: selected.decision.api.declaration,
    bindings: bindingVector }, operands: [identities.tyId(1)], result: identities.tyId(0), execution: { kind: "pure" } }, permissionScope: null };
  const protocol = { kind: "dispose", asynchronous: false, value: identities.tyId(1), completion: identities.tyId(0),
    sent: null, thrown: identities.tyId(4), steps: [
      { role: "acquire", operation, callee: null }, { role: "dispose", operation, callee: selected },
    ] };
  const declaration = { kind: "local", local: { body: body.body, local: identities.localId(0) } };
  const resource = { ...header(8, 7), kind: "VariableDeclaration", name: { ...header(9, 8), kind: "Identifier", text: "resource",
    tsonic: { role: "declaration-name", declaration, storage: identities.tyId(1) } }, type: null,
    initializer: { ...header(10, 8), kind: "TrueKeyword", tsonic: { role: "value", type: identities.tyId(1), convertedType: identities.tyId(1),
      conversion: { kind: "identity" }, narrowing: null, evidenceIndex: null, demand: { kind: "always" } } },
    exclamationToken: null, tsonic: { declaration, storage: identities.tyId(1), initializer: null } };
  const evidence = { type: identities.tyId(1), component: { kind: "body", value: { body: body.body, node: identities.nodeId(8) } },
    category: { kind: "known", category: "boolean" }, numeric: null, sum: null, nominal: null, pointer: null };
  const deferred = { invocation: { rule: "protocol", input: {
    context: { occurrence: { body: body.body, node: identities.nodeId(7) }, origin: body.blocks[0].origin, bindings: bindingVector },
    kind: "dispose", asynchronous: false, subject: evidence, operands: [], completion: null, yielded: null, sent: null,
    thrown: { ...evidence, type: identities.tyId(4), category: { kind: "dynamic" } },
  } }, result: identities.tyId(0) };
  const list = { ...header(7, 6), flags: ["Using"], kind: "VariableDeclarationList", declarations: { loc: { pos: 0, end: 0 }, nodes: [resource] },
    tsonic: { role: "using", asynchronous: false, protocols: [{ kind: "decided", decision: protocol }, { kind: "deferred", deferred }] } };
  const source = { ...context.source, locals: [{ id: identities.localId(0), declaration: evidence.component, name: "resource", role: "binding",
    capturedFrom: null, mutable: false, storage: identities.tyId(1) }], root: { ...context.source.root, statements: { ...context.source.root.statements,
    nodes: [...context.source.root.statements.nodes, { ...header(6, 0), kind: "VariableStatement", modifiers: null, declarationList: list, tsonic: null }],
  } } };
  const physical = { ...body, blocks: [{ ...body.blocks[0], terminator: { ...body.blocks[0].terminator,
    tir: { body: body.body, node: identities.nodeId(7) }, step: { protocol: 0, step: 1 },
  } }, body.blocks[1]] };
  same(verified(physical, { ...context, source }), [], "the same real declared callee is retained by its owning disposal protocol step");
  const withoutSteps = { ...source, root: { ...source.root, statements: { ...source.root.statements,
    nodes: [...context.source.root.statements.nodes, { ...source.root.statements.nodes[2], declarationList: { ...list,
      tsonic: { ...list.tsonic, protocols: [{ kind: "decided", decision: { ...protocol, steps: [] } }] } } }],
  } } };
  same(verified(physical, { ...context, source: withoutSteps }), [expectedViolation("operation-selected", { kind: "instruction", block: 0, statement: null }),
    expectedViolation("protocol-step-exact", { kind: "instruction", block: 0, statement: null })],
  "a protocol with no such step cannot authenticate its physical call, and the step the call names does not exist (law 6)");
});

test("MIR constant-type: a literal is a value its declared native carrier holds exactly as stated (K-3348)", () => {
  const base = parsedBody();
  const context = sourceContext(base);
  // The source context's terms are 0 void, 1 bool, 2 string, 3 int32, 4 unknown; these follow from 5.
  const extra = [["int64", { kind: "primitive", primitive: "int64" }], ["uint8", { kind: "primitive", primitive: "uint8" }],
    ["uint128", { kind: "primitive", primitive: "uint128" }], ["float64", { kind: "primitive", primitive: "float64" }],
    ["float32", { kind: "primitive", primitive: "float32" }], ["float16", { kind: "primitive", primitive: "float16" }],
    ["decimal", { kind: "primitive", primitive: "decimal" }], ["char", { kind: "primitive", primitive: "char" }],
    ["native-int", { kind: "primitive", primitive: "native-int" }], ["native-uint", { kind: "primitive", primitive: "native-uint" }],
    ["absence", { kind: "intrinsic", intrinsic: "absence" }], ["bigint", { kind: "intrinsic", intrinsic: "bigint" }],
    ["optional-int32", { kind: "optional", value: identities.tyId(3) }], ["optional-optional", { kind: "optional", value: identities.tyId(17) }],
    ["array", { kind: "array", element: identities.tyId(3), readonly: false }]];
  const ty = { bool: 1, string: 2, int32: 3, unknown: 4, ...Object.fromEntries(extra.map(([name], position) => [name, 5 + position])) };
  const input = { ...context, types: { ...context.types, terms: [...context.types.terms, ...extra.map(([, term]) => term)] } };
  const number = (numerator, denominator = 1n, negativeZero = false) => ({ kind: "number", token: "n", value: { numerator, denominator, negativeZero } });
  const held = (type, value, selected = input) => {
    const findings = verified({ ...base, constants: [{ id: identities.constId(0), type: identities.tyId(ty[type]), value: { kind: "literal", value } }] }, selected);
    const constantType = findings.filter(violation => violation.rule === "constant-type");
    assert.equal(findings.length, constantType.length, `${type}: no other finding`);
    return constantType.length === 0;
  };
  const cases = [
    // bool: a boolean only (the integrity opposite: the type stays bool, only the value changes).
    ["bool", { kind: "boolean", value: true }, true], ["bool", { kind: "string", value: "not a boolean" }, false], ["bool", number(1n), false],
    ["string", { kind: "string", value: "x" }, true], ["string", { kind: "boolean", value: false }, false],
    // Integer carriers: integral, in range, no negative zero; a number or a bigint.
    ["int32", number(2n ** 31n - 1n), true], ["int32", number(-(2n ** 31n)), true], ["int32", number(2n ** 31n), false],
    ["int32", number(-(2n ** 31n) - 1n), false], ["int32", number(3n, 2n), false], ["int32", number(0n, 1n, true), false],
    ["int32", { kind: "bigint", token: "7n", value: 7n }, true], ["int32", { kind: "string", value: "1" }, false], ["int32", { kind: "absence" }, false],
    ["int64", number(2n ** 63n - 1n), true], ["int64", number(2n ** 63n), false], ["int64", { kind: "bigint", token: "b", value: -(2n ** 63n) }, true],
    ["uint8", number(255n), true], ["uint8", number(256n), false], ["uint8", number(-1n), false],
    ["uint128", { kind: "bigint", token: "b", value: 2n ** 128n - 1n }, true], ["uint128", { kind: "bigint", token: "b", value: 2n ** 128n }, false],
    ["native-int", number(2n ** 63n), true], ["native-int", number(-(2n ** 63n)), true], ["native-int", number(1n, 2n), false],
    ["native-uint", number(2n ** 64n), false], ["native-uint", number(-1n), false], ["native-uint", { kind: "bigint", token: "b", value: 5n }, true],
    // Canonical form, whatever the type: a zero or negative denominator, a common factor, negative zero of a non-zero.
    ["decimal", number(1n, 0n), false], ["int32", number(1n, 0n), false], ["unknown", number(1n, 0n), false], ["float64", number(1n, -2n), false],
    ["int32", number(2n, 2n), false], ["float64", number(2n, 4n), false], ["float64", number(1n, 1n, true), false],
    // Intrinsics and the optional type.
    ["absence", { kind: "absence" }, true], ["absence", number(0n), false], ["bigint", { kind: "bigint", token: "b", value: 1n }, true], ["bigint", number(1n), false],
    ["optional-int32", { kind: "absence" }, true], ["optional-int32", number(5n), true], ["optional-int32", number(1n, 2n), false],
    ["optional-optional", number(5n), true], ["optional-optional", { kind: "string", value: "x" }, false],
    ["unknown", { kind: "string", value: "anything" }, true], ["array", { kind: "string", value: "anything" }, false],
    ["float64", number(0n, 1n, true), true], ["float64", number(2n ** 1024n - 2n ** 971n), true],
  ];
  assert.equal(ty["optional-int32"], 17);
  const unproven = [
    ["char", number(65535n)], ["char", number(65536n)], ["char", number(1n, 2n)], ["char", { kind: "string", value: "a" }],
    ["float64", number(1n, 10n)],
    ["float64", number(2n ** 1024n - 2n ** 970n - 1n)], ["float64", number(2n ** 1024n - 2n ** 970n)], ["float64", number(-(2n ** 1024n))], ["float64", { kind: "bigint", token: "b", value: 1n }],
    ["float32", number(2n ** 128n - 2n ** 104n)], ["float32", number(2n ** 128n - 2n ** 103n - 1n)], ["float32", number(2n ** 128n - 2n ** 103n)],
    ["float16", number(65504n)], ["float16", number(65519n)], ["float16", number(65520n)], ["float16", number(131039n, 2n)],
    ["decimal", number(1n, 10n)], ["decimal", number(1n, 3n)], ["decimal", number(2n ** 96n - 1n)], ["decimal", number(2n ** 96n)],
    ["decimal", number(7n, 10n ** 28n)], ["decimal", number(1n, 10n ** 29n)], ["decimal", number(1n, 2n ** 100n)],
    ["decimal", number(2n ** 68n, 5n ** 28n)], ["decimal", number(2n ** 68n - 2n, 5n ** 28n)],
  ];
  for (const [type, value] of unproven) assert.throws(() => held(type, value),
    new RegExp(`missing selected literal ${type === "char" || type === "decimal" ? "representation" : "literal-conversion"} evidence`),
    "missing actual selected representation is an explicit compiler-input frontier, never a fit certificate or false value");
  assert.throws(() => held("float64", number(0n, 1n, true), { ...input,
    selectedNativeFacts: { ...input.selectedNativeFacts, floatingFormats: [] } }), /missing selected literal literal-conversion evidence/u);
  for (const [type, value] of [["float16", number(131040n, 2n)], ["decimal", number(2n ** 68n - 1n, 5n ** 28n)]])
    assert.equal(held(type, value), false, "an unreduced rational fails integrity before a missing conversion can be consumed");
  // A type the table does not have: its reference is the type rule's finding, and the literal is not compared.
  const unresolved = verified({ ...base, constants: [{ id: identities.constId(0), type: identities.tyId(99), value: { kind: "literal", value: { kind: "absence" } } }] }, input);
  assert.equal(unresolved.some(violation => violation.rule === "constant-type"), false);
  assert.equal(unresolved.length > 0, true);
  for (const [type, value, expected] of cases)
    assert.equal(held(type, value), expected, `${type} ${JSON.stringify(value, (key, item) => typeof item === "bigint" ? String(item) : item)}`);
});

test("MIR work admission preserves exact safe counts and first refusal without post-stop arithmetic", async () => {
  const { chargeWork } = await import("../../packages/host/dist/ir-mir/verify-control.js");
  for (const maximum of [0, 1, 3, Number.MAX_SAFE_INTEGER]) {
    const meter = { spent: 0, maximum, exhausted: false };
    chargeWork(meter, 0);
    assert.deepEqual(meter, { spent: 0, maximum, exhausted: false });
    chargeWork(meter, maximum);
    assert.deepEqual(meter, { spent: maximum, maximum, exhausted: false });
    chargeWork(meter, 1);
    assert.deepEqual(meter, { spent: maximum, maximum, exhausted: true });
    Object.defineProperty(meter, "spent", { get() { throw new Error("post-refusal counter read"); },
      set() { throw new Error("post-refusal counter write"); } });
    Object.defineProperty(meter, "maximum", { get() { throw new Error("post-refusal allowance read"); } });
    for (const units of [0, 1, Number.MAX_SAFE_INTEGER]) assert.doesNotThrow(() => chargeWork(meter, units));
    assert.equal(meter.exhausted, true);
  }
  const near = { spent: Number.MAX_SAFE_INTEGER - 1, maximum: Number.MAX_SAFE_INTEGER, exhausted: false };
  chargeWork(near, 1);
  assert.equal(near.spent, Number.MAX_SAFE_INTEGER);
  assert.equal(near.exhausted, false);
  chargeWork(near, 1);
  assert.deepEqual(near, { spent: Number.MAX_SAFE_INTEGER, maximum: Number.MAX_SAFE_INTEGER, exhausted: true });
  const oversized = { spent: 3, maximum: Number.MAX_SAFE_INTEGER, exhausted: false };
  chargeWork(oversized, Number.MAX_SAFE_INTEGER);
  assert.deepEqual(oversized, { spent: 3, maximum: Number.MAX_SAFE_INTEGER, exhausted: true });
  const units = [2, 0, 3, 1];
  for (let maximum = 0; maximum <= 6; maximum += 1) {
    const meter = { spent: 0, maximum, exhausted: false };
    let admitted = 0;
    let stopped = false;
    for (const count of units) {
      if (!stopped && count <= maximum - admitted) admitted += count;
      else stopped = true;
      chargeWork(meter, count);
      assert.deepEqual(meter, { spent: admitted, maximum, exhausted: stopped }, `maximum ${maximum}, next ${count}`);
      assert.equal(Number.isSafeInteger(meter.spent), true);
    }
    assert.equal(meter.exhausted, maximum < 6);
  }
});

test("MIR literal validation shares one invocation work account with the remaining verifier", () => {
  const base = parsedBody();
  const context = sourceContext(base);
  const broad = identities.tyId(4);
  const input = context;
  const constant = (position, type, numerator, denominator) => ({ id: identities.constId(position), type,
    value: { kind: "literal", value: { kind: "number", token: "n", value: { numerator, denominator, negativeZero: false } } } });
  const boundary = (constants, required, violations = []) => {
    const body = { ...base, constants };
    const total = required + 12 + constants.length;
    for (let maximumWork = 0; maximumWork < total; maximumWork += 1) {
      same(product.verifyMir(body, { ...input, limits: { maximumWork } }),
        { kind: "resource-limit", body: body.body, dimension: "work", maximum: maximumWork },
        `literal validation refuses at ${maximumWork} without publishing partial findings`);
    }
    same(product.verifyMir(body, { ...input, limits: { maximumWork: total } }),
      { kind: "complete", violations }, `literal validation completes at its exact shared cost ${total}`);
  };
  boundary([constant(0, broad, 7n, 1n)], 38);
  boundary([constant(0, broad, 1n, 2n)], 40);
  boundary([constant(0, broad, -1n, 2n)], 40);
  boundary([constant(0, broad, 1n, 2n), constant(1, broad, 1n, 3n)], 56);
  boundary([constant(0, broad, 1n, 10n)], 40);
  boundary([constant(0, broad, 1n, 0n)], 32,
    [expectedViolation("constant-type", { kind: "constant", constant: 0 })]);
  boundary([constant(0, broad, 2n, 4n)], 34,
    [expectedViolation("constant-type", { kind: "constant", constant: 0 })]);
});

test("MIR fixed-width integer constant families retain their exact native bounds", () => {
  const base = parsedBody();
  const context = sourceContext(base);
  const selected = identities.tyId(context.types.terms.length);
  for (const [primitive, width, signed] of [
    ["int8", 8n, true], ["uint8", 8n, false], ["int16", 16n, true], ["uint16", 16n, false],
    ["int32", 32n, true], ["uint32", 32n, false], ["int64", 64n, true], ["uint64", 64n, false],
    ["int128", 128n, true], ["uint128", 128n, false],
  ]) {
    const boundary = 2n ** (signed ? width - 1n : width);
    const minimum = signed ? -boundary : 0n;
    const maximum = boundary - 1n;
    const input = { ...context, types: { ...context.types, terms: [...context.types.terms,
      { kind: "primitive", primitive }] } };
    for (const [value, expected] of [
      [minimum, true], [maximum, true], [minimum - 1n, false], [maximum + 1n, false],
    ]) {
      for (const kind of ["number", "bigint"]) {
        const literal = kind === "number"
          ? { kind, token: "n", value: { numerator: value, denominator: 1n, negativeZero: false } }
          : { kind, token: "b", value };
        const body = { ...base, constants: [{ id: identities.constId(0), type: selected, value: { kind: "literal", value: literal } }] };
        same(verified(body, input), expected ? [] : [expectedViolation("constant-type", { kind: "constant", constant: 0 })],
          `${primitive} ${kind} ${value} retains its exact native range`);
      }
    }
  }
});

test("MIR native integer constant fitting uses actual selected widths and one invocation account", () => {
  const base = parsedBody();
  const context = sourceContext(base);
  const selected = identities.tyId(context.types.terms.length);
  const constant = value => ({ id: identities.constId(0), type: selected,
    value: { kind: "literal", value: { kind: "bigint", token: "n", value } } });
  for (const bits of [1, 9, 41, 97, 137]) for (const primitive of ["native-int", "native-uint"]) {
    const signed = primitive === "native-int";
    const maximum = (1n << BigInt(signed ? bits - 1 : bits)) - 1n;
    const minimum = signed ? -(1n << BigInt(bits - 1)) : 0n;
    const input = { ...context, selectedNativeFacts: { ...context.selectedNativeFacts,
      nativeIntegerWidths: [{ carrier: primitive, bits }] },
      types: { ...context.types, terms: [...context.types.terms, { kind: "primitive", primitive }] } };
    for (const [value, fits] of [[minimum, true], [maximum, true], [minimum - 1n, false], [maximum + 1n, false]]) {
      const body = { ...base, constants: [constant(value)] };
      const violations = fits ? [] : [expectedViolation("constant-type", { kind: "constant", constant: 0 })];
      const required = 6 * bits + 41 + 12 + 1;
      for (let maximumWork = 0; maximumWork < required; maximumWork += 1)
        same(product.verifyMir(body, { ...input, limits: { maximumWork } }),
          { kind: "resource-limit", body: body.body, dimension: "work", maximum: maximumWork },
          `${primitive}/${bits} refuses before any partial integer-fit result at ${maximumWork}`);
      same(product.verifyMir(body, { ...input, limits: { maximumWork: required } }), { kind: "complete", violations },
        `${primitive}/${bits} pays arithmetic and storage for all three geometry operations, literal/decision roots and the whole type graph`);
    }
  }
  const input = { ...context, types: { ...context.types, terms: [...context.types.terms,
    { kind: "primitive", primitive: "native-int" }] } };
  const body = { ...base, constants: [constant(0n)] };
  assert.throws(() => product.verifyMir(body, { ...input,
    selectedNativeFacts: { ...input.selectedNativeFacts, nativeIntegerWidths: [] } }),
    new RegExp(`missing selected literal representation evidence for type ${selected} \\(native-int\\)`));
  let laterReads = 0;
  const widths = [{ carrier: "native-int", bits: Number.MAX_SAFE_INTEGER }];
  Object.defineProperty(widths, 1, { get() { laterReads += 1; throw new Error("read after the actual selected row"); } });
  const huge = { ...input, selectedNativeFacts: { ...input.selectedNativeFacts, nativeIntegerWidths: widths } };
  for (const maximumWork of [0, 1, 2, 20]) same(product.verifyMir(body, { ...huge, limits: { maximumWork } }),
    { kind: "resource-limit", body: body.body, dimension: "work", maximum: maximumWork },
    "actual supplied huge width refuses before any range allocation");
  assert.equal(laterReads, 0, "no later selected-width lookup after refusal");
});

test("MIR body receiver presence and exact storage are decided by its genuine source signature", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  // The typed body of a function with a receiver has the row of role `this`, and the receiver's local names its source local.
  const receiverDefinition = identities.encodeDefId({ module: body.blocks[0].origin.module, segments: [{ name: "this", ordinal: 0 }] });
  const receiverContext = { ...context, types: { ...context.types, signatures: [{ ...context.types.signatures[0], receiver: identities.tyId(1) }] },
    source: { ...context.source,
      params: [selectedParameter(context.source, { local: { body: body.body, local: identities.localId(0) }, declaration: receiverDefinition, role: "this", passing: "by-value", initializer: null, storage: identities.tyId(1) })],
      locals: [{ id: identities.localId(0), declaration: { kind: "item", value: { owner: receiverDefinition, node: identities.nodeId(0) } }, name: "this",
        role: "parameter", capturedFrom: null, mutable: false, storage: identities.tyId(1) }] } };
  same(verified(body, receiverContext), [expectedViolation("body-receiver-exact", { kind: "body" })], "missing receiver complete vector");
  const receiver = { id: identities.localId(0), storage: identities.tyId(1), role: { kind: "receiver" },
    mode: "by-value", source: { body: body.body, local: identities.localId(0) }, origin: body.blocks[0].origin };
  same(verified({ ...body, locals: [receiver] }, receiverContext), [], "one exact receiver valid");
  for (const field of ["local", "passing"]) {
    const parameter = receiverContext.source.params[0];
    same(verified({ ...body, locals: [receiver] }, { ...receiverContext, source: { ...receiverContext.source,
      params: [{ ...parameter, tsonic: { ...parameter.tsonic, [field]: null } }] } }),
    [expectedViolation("parameter-source-exact", { kind: "body" }),
      expectedViolation("parameter-source-exact", { kind: "local", local: 0 })],
    `a genuine bodyless ${field} absence cannot supply an execution header`);
  }
  same(verified({ ...body, locals: [{ ...receiver, source: null }] }, receiverContext),
    [expectedViolation("parameter-source-exact", { kind: "local", local: 0 })], "a receiver that names no source local is not the storage of its row");
  same(verified({ ...body, locals: [receiver] }, { ...receiverContext, source: { ...receiverContext.source, params: [] } }),
    [expectedViolation("parameter-source-exact", { kind: "local", local: 0 })], "a receiver in a typed body with no row of role this");
  // The storage differs from the receiver type of the signature and from the storage of the source local the receiver names.
  same(verified({ ...body, locals: [{ ...receiver, storage: identities.tyId(2) }] }, receiverContext),
    [expectedViolation("body-receiver-exact", { kind: "body" }), expectedViolation("projection-type", { kind: "local", local: 0 })],
    "wrong receiver storage complete vector");
});

function callSetup(passing = "by-value", result = 0) {
  const base = parsedBody();
  const context = sourceContext(base);
  const definition = identities.encodeDefId({ module: base.blocks[0].origin.module, segments: [{ name: "callee", ordinal: 0 }] });
  const advertised = { declaration: definition, role: "advertised", signature: identities.sigId(1), body: null };
  const api = { ...advertised, role: "api-signature" };
  const selected = { decision: { candidate: 0, advertised, api, bindings: bindingVector, implementationBindings: bindingVector,
    parameters: [{ kind: "argument", parameter: 0, argument: 0, component: null, passing }],
    completion: { signature: identities.sigId(1), completion: identities.tyId(result), yielded: null, sent: null }, result: identities.tyId(result), activation: null }, activation: null };
  const header = (id, parent) => ({ id: identities.nodeId(id), origin: base.blocks[0].origin,
    parent: parent === null ? null : identities.nodeId(parent), flags: [], loc: { pos: 0, end: 0 } });
  const value = type => ({ type: identities.tyId(type), convertedType: identities.tyId(type), conversion: { kind: "identity" },
    narrowing: null, evidenceIndex: null, demand: { kind: "always" } });
  const argument = { ...header(4, 2), kind: "TrueKeyword", tsonic: { ...value(1), role: "value" } };
  const call = { ...header(2, 1), kind: "CallExpression", expression: { ...header(3, 2), kind: "Identifier", text: "callee",
    tsonic: { ...value(5), role: "value", resolution: { kind: "definition", definition, aliases: [] } } },
  questionDotToken: null, typeArguments: null, arguments: { loc: { pos: 0, end: 0 }, nodes: [argument] },
  tsonic: { ...value(result), application: { kind: "decided", decision: { callee: selected, receiver: null,
    arguments: [{ kind: "provided", parameter: 0, expression: argument.id }] } }, operation: null } };
  const source = { ...context.source, root: { ...context.source.root, statements: { loc: { pos: 0, end: 0 }, nodes: [
    { ...header(1, 0), kind: "ExpressionStatement", expression: call, tsonic: null },
    { ...header(5, 0), kind: "ReturnStatement", expression: null, tsonic: null },
  ] } } };
  const scope = { classParameters: [], methodParameters: [], capturedParameters: [], selfOwners: [] };
  context.declarations.set(definition, { scope, parameterCount: 1, endpoints: [advertised, api] });
  const types = { terms: [...context.types.terms, { kind: "callable", calls: [identities.sigId(1)], constructs: [] }],
    signatures: [...context.types.signatures, { id: identities.sigId(1), declaration: definition, owner: null, composition: null,
      kind: "call", typeParameters: [], receiver: null,
      parameters: [{ declaration: definition, kind: "required", type: identities.tyId(1), passing, initializer: null, acceptsOmission: false }], result: identities.tyId(result) }] };
  const local = { id: identities.localId(0), storage: identities.tyId(1), role: { kind: "temporary" }, mode: "local", source: null, origin: base.blocks[0].origin };
  const place = { id: identities.placeId(0), storage: local.storage, base: { kind: "local", local: local.id }, origin: local.origin };
  const constant = { id: identities.constId(0), type: identities.tyId(1), value: { kind: "literal", value: { kind: "boolean", value: true } } };
  const mirArgument = passing === "by-value" || passing === "move"
    ? { kind: "value", passing, operand: { kind: "constant", constant: constant.id } } : { kind: "place", passing, place: place.id };
  const body = { ...base, locals: [local], places: [place], constants: [constant], blocks: [
    { ...base.blocks[0], statements: [{ origin: local.origin, tir: base.blocks[0].tir, kind: "storage-live", local: local.id }],
      terminator: { origin: local.origin, tir: { body: base.body, node: identities.nodeId(2) }, kind: "call", step: null, callee: { kind: "direct", resolution: selected },
        receiver: null, arguments: [mirArgument], destination: null,
        next: identities.blockId(1), unwind: { kind: "escape" } } },
    { ...base.blocks[0], id: identities.blockId(1), terminator: { ...base.blocks[0].terminator, tir: { body: base.body, node: identities.nodeId(5) } } },
  ] };
  return { body, context: { ...context, source, types } };
}

for (const passing of ["by-value", "move", "byref-readonly", "byref-readwrite", "byref-writeonly-must-init", "borrow-shared", "borrow-mut"]) {
  test(`MIR actual source call and physical API signature preserve ${passing}`, () => {
    const { body, context } = callSetup(passing);
    same(verified(body, context), [], `complete ${passing} call vector`);
  });
}

const callInstruction = { kind: "instruction", block: 0, statement: null };
function selectBodyImplementation(context, selected, declaration) {
  const body = identities.encodeBodyId({ owner: declaration, role: "function", ordinal: 0 });
  const api = { ...selected.decision.api, declaration, role: "api-body", body };
  context.bodyOwners.set(body, declaration);
  selected.decision.api = api;
  selected.activation = { body, bindings: { kind: "parametric" } };
  return api;
}

test("MIR an overloaded family's API endpoint cannot stand in for its advertised endpoint", () => {
  const { body, context } = callSetup();
  const selected = body.blocks[0].terminator.callee.resolution;
  selected.decision.advertised = selected.decision.api;
  same(verified(body, context), [expectedViolation("operation-selected", callInstruction)], "implementation as advertised");
});
test("MIR a family without an advertised row selects one endpoint as both the advertised and the API endpoint", () => {
  const { body, context } = callSetup();
  const selected = body.blocks[0].terminator.callee.resolution;
  const { advertised, api } = selected.decision;
  const declared = context.declarations.get(api.declaration);
  context.declarations.set(api.declaration, { ...declared, endpoints: [api] });
  selected.decision.advertised = api;
  same(verified(body, context), [], "the one endpoint of an ordinary declaration");
  selected.decision.advertised = advertised;
  same(verified(body, context), [expectedViolation("operation-selected", callInstruction)], "an advertised row the family does not have");
  selected.decision.advertised = { ...api, signature: identities.sigId(0) };
  same(verified(body, context), [expectedViolation("operation-selected", callInstruction)], "the same role and body with another signature");
});
test("MIR an API endpoint declared by another definition is selected only through the selected declaration's family", () => {
  const { body, context } = callSetup();
  const selected = body.blocks[0].terminator.callee.resolution;
  const other = identities.encodeDefId({ module: body.blocks[0].origin.module, segments: [{ name: "native", ordinal: 0 }] });
  const { advertised } = selected.decision;
  const declared = context.declarations.get(advertised.declaration);
  const foreign = selectBodyImplementation(context, selected, other);
  context.declarations.set(other, { ...declared, endpoints: [foreign] });
  same(verified(body, context), [expectedViolation("operation-selected", callInstruction)], "an unrelated declaration's API endpoint");
  context.declarations.set(advertised.declaration, { ...declared, endpoints: [...declared.endpoints, foreign] });
  same(verified(body, context), [expectedViolation("operation-selected", callInstruction)], "a copied endpoint does not supply a family");
  const family = { implementation: other, headers: [advertised.declaration] };
  context.declarations.set(advertised.declaration, { ...declared, endpoints: [advertised],
    family: { kind: "header", ordinal: 0, family } });
  context.declarations.set(other, { ...declared, endpoints: [foreign],
    family: { kind: "implementation", family } });
  same(verified(body, context), [], "the associated API endpoint of another definition");
});
test("MIR an advertised row is a family member by its signature as well as its owner, role and body", () => {
  const { body, context } = callSetup();
  const selected = body.blocks[0].terminator.callee.resolution;
  const declared = context.declarations.get(selected.decision.advertised.declaration);
  const second = { ...selected.decision.advertised, signature: identities.sigId(0) };
  context.declarations.set(selected.decision.advertised.declaration, { ...declared, endpoints: [...declared.endpoints, second] });
  same(verified(body, context), [], "the selected row of a two-signature advertised family");
  context.declarations.set(selected.decision.advertised.declaration, declared);
  selected.decision.advertised = second;
  same(verified(body, context), [expectedViolation("operation-selected", callInstruction)], "an existing signature the family does not have");
});
test("MIR unresolved selected declarations report their actual references and have no family to judge", () => {
  for (const endpoint of ["advertised", "api"]) {
    const { body, context } = callSetup();
    const selected = body.blocks[0].terminator.callee.resolution;
    const missing = identities.encodeDefId({ module: body.blocks[0].origin.module, segments: [{ name: "missing", ordinal: 0 }] });
    context.declarations.set(missing, null);
    if (endpoint === "advertised") selected.decision.advertised = { ...selected.decision.advertised, declaration: missing };
    selectBodyImplementation(context, selected, endpoint === "api" ? missing : selected.decision.api.declaration);
    const unresolved = expectedViolation("definition-resolves", callInstruction);
    same(verified(body, context), endpoint === "advertised" ? [unresolved] : [unresolved, unresolved],
      `only the unresolved ${endpoint} declaration references (including the API activation when present)`);
  }
});

test("MIR a source-owned body activation retains its actual full instance and complete physical call", () => {
  const { body, context } = callSetup();
  const selected = body.blocks[0].terminator.callee.resolution;
  const callee = identities.encodeBodyId({ owner: selected.decision.api.declaration, role: "function", ordinal: 0 });
  selected.decision.api = { ...selected.decision.api, role: "api-body", body: callee };
  selected.activation = { body: callee, bindings: { kind: "parametric" } };
  context.bodyOwners.set(callee, selected.decision.api.declaration);
  const declared = context.declarations.get(selected.decision.api.declaration);
  context.declarations.set(selected.decision.api.declaration, { ...declared,
    endpoints: [selected.decision.advertised, selected.decision.api] });
  same(verified(body, context), [], "activation is the actual API body, not a same-number or advertised inference");
});

test("MIR bodyless generator completion channels retain independent actual type references", () => {
  const { body, context } = callSetup();
  const selected = body.blocks[0].terminator.callee.resolution;
  const result = identities.tyId(6);
  context.types.terms.push({ kind: "shape", members: [], indexes: [], calls: [], constructs: [] });
  context.types.signatures[1].result = result;
  const call = context.source.root.statements.nodes[0].expression;
  call.tsonic.type = result;
  call.tsonic.convertedType = result;
  selected.decision.result = result;
  selected.decision.completion = { ...selected.decision.completion,
    completion: identities.tyId(0), yielded: identities.tyId(1), sent: identities.tyId(1) };
  same(verified(body, context), [], "the produced iterator carrier and its final, yielded and sent channels are separate real fields");
  for (const channel of ["yielded", "sent"]) {
    const malformed = structuredClone(selected);
    malformed.decision.completion[channel] = identities.tyId(99);
    const first = body.blocks[0];
    const changed = { ...body, blocks: [{ ...first, terminator: { ...first.terminator,
      callee: { kind: "direct", resolution: malformed } } }, body.blocks[1]] };
    same(verified(changed, context), [
      expectedViolation("operation-selected", { kind: "instruction", block: 0, statement: null }),
      expectedViolation("type-resolves", { kind: "instruction", block: 0, statement: null }, [{ kind: "number", value: 99 }]),
    ], "a changed physical channel retains both the selected-source mismatch and the missing-carrier finding");
  }
});

test("MIR an omitted optional API formal retains one explicit physical absence argument", () => {
  const { body, context } = callSetup();
  const selected = body.blocks[0].terminator.callee.resolution;
  const call = context.source.root.statements.nodes[0].expression;
  call.arguments.nodes = [];
  call.tsonic.application.decision.arguments = [{ kind: "omitted", parameter: 0, value: { kind: "absence" } }];
  const optionalType = identities.tyId(6);
  context.types.terms.push({ kind: "optional", value: identities.tyId(1) });
  selected.decision.parameters = [{ kind: "omitted", parameter: 0, type: optionalType }];
  context.types.signatures[1].parameters[0].kind = "optional";
  context.types.signatures[1].parameters[0].acceptsOmission = true;
  context.types.signatures[1].parameters[0].type = optionalType;
  body.constants[0] = { id: identities.constId(0), type: optionalType, value: { kind: "literal", value: { kind: "absence" } } };
  context.source.root.statements.nodes[1].id = identities.nodeId(4);
  body.blocks[1].terminator.tir.node = identities.nodeId(4);
  same(verified(body, context), [], "the one actual optional Boolean formal receives the explicit lowered absence value");
  same(verified({ ...body, blocks: [{ ...body.blocks[0],
    terminator: { ...body.blocks[0].terminator, arguments: [] } }, body.blocks[1]] }, context),
    [expectedViolation("call-arguments-total", { kind: "instruction", block: 0, statement: null })],
    "source omission never deletes the actual API's physical parameter slot");
});

test("MIR physical arguments follow the one API formal rather than two advertised overload formals", () => {
  const { body, context } = callSetup();
  const decision = body.blocks[0].terminator.callee.resolution.decision;
  const advertisedId = identities.sigId(context.types.signatures.length);
  const implementation = context.types.signatures[1];
  context.types.signatures.push({ ...implementation, id: advertisedId, parameters: [...implementation.parameters,
    { ...implementation.parameters[0], declaration: identities.encodeDefId({ module: body.blocks[0].origin.module,
      segments: [{ name: "callee", ordinal: 0 }, { name: "optional", ordinal: 0 }] }), kind: "optional", type: identities.tyId(2) }] });
  decision.advertised.signature = advertisedId;
  context.types.terms[5].calls = [advertisedId];
  same(verified(body, context), [], "a supplied Boolean fits the advertised overload and the one actual API formal");
  const missing = { ...body, blocks: [{ ...body.blocks[0], terminator: { ...body.blocks[0].terminator, arguments: [] } }, body.blocks[1]] };
  same(verified(missing, context), [expectedViolation("call-arguments-total", { kind: "instruction", block: 0, statement: null })],
    "the actual physical API slot cannot disappear because the advertised arity differs");
});

test("MIR direct call and selected invoke admit metadata without duplicating Program facts", () => {
  const { body, context } = callSetup();
  const direct = { ...body, constants: [{ ...body.constants[0], value: { kind: "metadata", definition: context.source.owner,
    bindings: { kind: "parametric" } } }] };
  same(verified(direct, context), [], "direct metadata argument has the exact selected API parameter type");
  const selected = { decision: { kind: "selected", operation: { kind: "core", declaration: context.source.owner, bindings: bindingVector },
    operands: [identities.tyId(1)], result: identities.tyId(0), execution: { kind: "invocation", writesStorage: false, failure: "unwind" } }, permissionScope: null };
  const statement = context.source.root.statements.nodes[0];
  const source = { ...context.source, root: { ...context.source.root, statements: { ...context.source.root.statements, nodes: [
    { ...statement, expression: { ...statement.expression, tsonic: { ...statement.expression.tsonic,
      operation: { kind: "decided", decision: selected } } } }, context.source.root.statements.nodes[1],
  ] } } };
  const invoked = { ...direct, blocks: [{ ...direct.blocks[0], terminator: { ...site,
    tir: direct.blocks[0].terminator.tir, kind: "invoke", step: null, operation: selected,
    operands: [{ kind: "constant", constant: direct.constants[0].id }], destination: null,
    next: identities.blockId(1), unwind: { kind: "escape" } } }, direct.blocks[1]] };
  same(verified(invoked, { ...context, source }), [], "direct selected metadata operand remains a Program-only fact check");
});

test("MIR address-of verifier retains the actual selected carrier and real place reference", () => {
  const { body: callBody, context } = callSetup("by-value", 6);
  const pointerDefinition = identities.encodeDefId({ module: callBody.blocks[0].origin.module, segments: [{ name: "Pointer", ordinal: 0 }] });
  context.declarations.set(pointerDefinition, { scope: { classParameters: [], methodParameters: [], capturedParameters: [], selfOwners: [] },
    parameterCount: 0, endpoints: [] });
  const pointer = { kind: "declared", definition: pointerDefinition, arguments: [], facet: "instance", extent: null };
  const types = { ...context.types, terms: [...context.types.terms, pointer] };
  const address = { decision: { kind: "selected", operation: { kind: "pointer-address" },
    operands: [identities.tyId(1)], result: identities.tyId(6), execution: { kind: "pure" } }, permissionScope: null };
  const statement = context.source.root.statements.nodes[0];
  const source = { ...context.source, root: { ...context.source.root, statements: { ...context.source.root.statements, nodes: [
    { ...statement, expression: { ...statement.expression, tsonic: { ...statement.expression.tsonic,
      operation: { kind: "decided", decision: address } } } }, context.source.root.statements.nodes[1],
  ] } } };
  const destination = { id: identities.localId(1), storage: identities.tyId(6), role: { kind: "temporary" }, mode: "local", source: null,
    origin: callBody.locals[0].origin };
  const place = { id: identities.placeId(1), storage: destination.storage, base: { kind: "local", local: destination.id }, origin: destination.origin };
  const body = { ...callBody, locals: [...callBody.locals, destination], places: [...callBody.places, place], blocks: [{ ...callBody.blocks[0], statements: [
    ...callBody.blocks[0].statements, { ...site, kind: "storage-live", local: destination.id },
    { ...site, tir: callBody.blocks[0].terminator.tir, kind: "assign", step: null, place: place.id,
      value: { kind: "address-of", place: identities.placeId(0), type: identities.tyId(6) } },
  ], terminator: callBody.blocks[1].terminator }] };
  const input = { ...context, source, types };
  const at = { kind: "instruction", block: 0, statement: 2 };
  same(verified(body, input), [], "complete address-of with selected declared carrier and live source place");
  const missing = { ...body, blocks: [{ ...body.blocks[0], statements: [...body.blocks[0].statements.slice(0, 2), {
    ...body.blocks[0].statements[2], value: { ...body.blocks[0].statements[2].value, place: identities.placeId(99) },
  }] }] };
  same(verified(missing, input), [expectedViolation("operand-resolves", at)], "address-of actually resolves its source place");
  const wrong = { ...body, locals: [body.locals[0], { ...destination, storage: identities.tyId(2) }],
    places: [body.places[0], { ...place, storage: identities.tyId(2) }], blocks: [{ ...body.blocks[0], statements: [...body.blocks[0].statements.slice(0, 2), {
      ...body.blocks[0].statements[2], value: { ...body.blocks[0].statements[2].value, type: identities.tyId(2) },
    }] }] };
  same(verified(wrong, input), [expectedViolation("operation-selected", at)], "a matching destination cannot conceal the wrong address carrier");
});

test("MIR actual throw escape, handler and unreachable terminators have complete semantic vectors", () => {
  const base = parsedBody();
  const context = sourceContext(base);
  const header = (id, parent) => ({ id: identities.nodeId(id), origin: base.blocks[0].origin,
    parent: parent === null ? null : identities.nodeId(parent), flags: [], loc: { pos: 0, end: 0 } });
  const typed = { role: "value", type: identities.tyId(1), convertedType: identities.tyId(1), conversion: { kind: "identity" },
    narrowing: null, evidenceIndex: null, demand: { kind: "always" } };
  const source = { ...context.source, root: { ...context.source.root, statements: { loc: { pos: 0, end: 0 }, nodes: [
    { ...header(1, 0), kind: "ThrowStatement", expression: { ...header(2, 1), kind: "TrueKeyword", tsonic: typed }, tsonic: null },
  ] } } };
  const constant = { id: identities.constId(0), type: identities.tyId(1), value: { kind: "literal", value: { kind: "boolean", value: true } } };
  const body = { ...base, constants: [constant], blocks: [{ ...base.blocks[0], terminator: { ...base.blocks[0].terminator,
    kind: "throw", operand: { kind: "constant", constant: constant.id }, unwind: { kind: "escape" } } }] };
  const input = { ...context, source };
  const at = { kind: "instruction", block: 0, statement: null };
  same(verified(body, input), [], "actual source throw with resolved escape operand");
  const missing = { ...body, blocks: [{ ...body.blocks[0], terminator: { ...body.blocks[0].terminator,
    operand: { kind: "constant", constant: identities.constId(99) } } }] };
  same(verified(missing, input), [expectedViolation("operand-resolves", at)], "complete missing throw operand vector");
  const exception = { id: identities.localId(0), storage: identities.tyId(4), role: { kind: "exception" }, mode: "local", source: null, origin: base.blocks[0].origin };
  const place = { id: identities.placeId(0), storage: exception.storage, base: { kind: "local", local: exception.id }, origin: exception.origin };
  const handled = { ...body, locals: [exception], places: [place], blocks: [{ ...body.blocks[0], statements: [
    { ...site, kind: "storage-live", local: exception.id },
  ], terminator: { ...body.blocks[0].terminator, unwind: { kind: "handler", exception: place.id, target: identities.blockId(1) } } },
  { ...base.blocks[0], id: identities.blockId(1), terminator: { ...site, kind: "unreachable" } }] };
  same(verified(handled, input), [], "real handler edge and explicit unreachable completion are structurally valid");
  const original = handled.blocks[0].terminator;
  let targetReads = 0;
  const unwind = { ...original.unwind, get target() { targetReads += 1; return original.unwind.target; } };
  const observed = { ...handled, blocks: [{ ...handled.blocks[0], terminator: { ...original, unwind } }, handled.blocks[1]] };
  same(verified(observed, input), [], "storage liveness and checked place analysis use the same verified handler edge");
  assert.equal(targetReads, 1, "later verification passes borrow the actual admitted successor");
  const discarded = { ...body, blocks: [{ ...body.blocks[0], terminator: { ...handled.blocks[0].terminator,
    unwind: { kind: "handler", exception: null, target: identities.blockId(1) } } }, handled.blocks[1]] };
  same(verified(discarded, input), [], "an unbound handler carries the actual edge and creates no destination");
  const wrongException = { ...handled, locals: [{ ...exception, storage: identities.tyId(1) }], places: [{ ...place, storage: identities.tyId(1) }] };
  same(verified(wrongException, input), [expectedViolation("exception-destination-type", at)], "handler carrier is canonical intrinsic unknown");
  const unknownHandler = { ...handled, blocks: [{ ...handled.blocks[0], terminator: { ...handled.blocks[0].terminator,
    unwind: { ...handled.blocks[0].terminator.unwind, exception: identities.placeId(99) } } }, handled.blocks[1]] };
  same(verified(unknownHandler, input), [expectedViolation("operand-resolves", at)], "unknown handler place remains a genuine reference error");
  const unresolvedEdge = { ...handled, blocks: [{ ...handled.blocks[0], terminator: { ...handled.blocks[0].terminator,
    unwind: { ...handled.blocks[0].terminator.unwind, target: identities.blockId(99) } } }, handled.blocks[1]] };
  same(verified(unresolvedEdge, input), [expectedViolation("edge-target-resolves", at,
    [{ kind: "text", value: "unwind" }, { kind: "number", value: 99 }])], "actual throw handler target resolves independently");
  same(verified({ ...base, blocks: [{ ...base.blocks[0], terminator: { ...site, kind: "unreachable" } }] }, context), [],
    "a reachable explicit unreachable terminator has no invented operand or successor");
});

for (const kind of ["library", "core", "protocol"]) test(`MIR selected ${kind} invoke retains exact source decisions, physical operands and definition references`, () => {
  const setup = callSetup("by-value", 1);
  const definition = setup.body.blocks[0].terminator.callee.resolution.decision.api.declaration;
  const application = setup.body.blocks[0].terminator.callee.resolution.decision;
  const identity = kind === "protocol" ? { kind, protocol: "await", asynchronous: true,
    steps: [
      { role: "acquire", operation: { kind: "core", declaration: definition, bindings: bindingVector }, operands: [identities.tyId(1)], result: identities.tyId(1) },
      { role: "await", operation: { kind: "call", application }, operands: [identities.tyId(1)], result: identities.tyId(1) },
      { role: "completion", operation: { kind: "completion" }, operands: [], result: identities.tyId(0) },
    ], value: identities.tyId(1), completion: identities.tyId(0), yielded: identities.tyId(1), sent: identities.tyId(1), thrown: identities.tyId(4) }
    : { kind, declaration: definition, bindings: bindingVector };
  const selected = { decision: { kind: "selected", operation: identity, operands: [identities.tyId(1)], result: identities.tyId(1), execution: { kind: "invocation", writesStorage: false, failure: "unwind" } }, permissionScope: null };
  const expression = setup.context.source.root.statements.nodes[0].expression;
  const source = { ...setup.context.source, root: { ...setup.context.source.root, statements: {
    ...setup.context.source.root.statements, nodes: [{ ...setup.context.source.root.statements.nodes[0], expression: {
      ...expression, tsonic: { ...expression.tsonic, operation: { kind: "decided", decision: selected } },
    } }, setup.context.source.root.statements.nodes[1]],
  } } };
  const terminator = { origin: setup.body.blocks[0].origin, tir: setup.body.blocks[0].terminator.tir,
    kind: "invoke", step: null, operation: selected, operands: [{ kind: "constant", constant: identities.constId(0) }],
    destination: identities.placeId(0), next: identities.blockId(1), unwind: { kind: "escape" } };
  const body = { ...setup.body, blocks: [{ ...setup.body.blocks[0], terminator }, setup.body.blocks[1]] };
  const input = { ...setup.context, source };
  const at = { kind: "instruction", block: 0, statement: null };
  same(verified(body, input), [], "complete genuine selected invoke vector");
  const missing = { ...body, blocks: [{ ...body.blocks[0], terminator: { ...terminator, operands: [] } }, body.blocks[1]] };
  same(verified(missing, input), [expectedViolation("operation-selected", at)], "all selected physical operands are required");
  const wrong = { ...body, locals: [{ ...body.locals[0], storage: identities.tyId(2) }],
    places: [{ ...body.places[0], storage: identities.tyId(2) }] };
  same(verified(wrong, input), [expectedViolation("call-destination-type", at)], "invoke result uses its exact destination carrier");
  const discarded = { ...body, blocks: [{ ...body.blocks[0], terminator: { ...terminator, destination: null } }, body.blocks[1]] };
  same(verified(discarded, input), [], "an explicitly discarded invoke result has no invented destination");
  if (kind === "protocol") {
    const declared = setup.context.declarations.get(definition);
    setup.context.declarations.set(definition, { ...declared, endpoints: [] });
    same(verified(body, input), [expectedViolation("operation-selected", at)],
      "a call step whose endpoints are not in its selected family is one finding for the operation");
    setup.context.declarations.set(definition, declared);
  }
  setup.context.declarations.set(definition, null);
  same(verified(body, input), Array.from({ length: kind === "protocol" ? 3 : 1 }, () => expectedViolation("definition-resolves", at)),
    "each actual core/API/advertised reference retains its complete missing-definition vector");
});

test("a returned callable reaches its actual invocation only on the producer's normal edge", async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const { checkedValueCallOperandOf } = await import("../../packages/host/dist/ir-hir/index.js");
  const { lowerToMir } = await import("../../packages/host/dist/lower-mir/index.js");
  const { lowerMirDeps, mirVerificationContext } = await import("../../packages/host/dist/pipeline/lower-mir-step.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { instanceKey } = await import("../../packages/host/dist/ir-types/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `
    type Callback = (value: boolean) => boolean;
    function factory(callback: Callback): Callback { return callback; }
    export function run(first: Callback, peer: Callback, flag: boolean): boolean {
      return factory(first)(factory(peer)(flag));
    }
  `, ["run"]);
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok", checked.diagnostics[0]?.message);
  const authored = [...checked.value.checked.bodies.values()].find(row => row.owner.endsWith(";run]"));
  const checkedCall = authored.root.statements.nodes[0].expression;
  let read = 0;
  const original = checkedCall.expression;
  const watched = { ...checkedCall, expression: { ...original, get tsonic() { read += 1; return original.tsonic; } } };
  for (let work = 0; work < 4; work += 1) {
    let remaining = work;
    assert.equal(checkedValueCallOperandOf(watched, amount => (remaining -= amount) >= 0), null);
    assert.equal(read, 0);
  }
  assert.equal(checkedValueCallOperandOf(watched, () => true), original.id);
  assert.equal(read, 1);

  const typed = typeSourceBarrier(input, checked.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", typed.diagnostics[0]?.message);
  const body = [...typed.value.bodies.values()].find(row => row.body === authored.body && row.bindings.kind === "instantiated");
  const outer = body.root.statements.nodes[0].expression;
  const inner = outer.arguments.nodes[0];
  assert.deepEqual([outer.tsonic.application.decision.kind, inner.tsonic.application.decision.kind], ["indirect", "indirect"]);
  const interner = checked.value.types;
  const defs = { completionSelector: fixture.types.internType(interner, { kind: "primitive", primitive: "int32" }),
    exceptionStorage: fixture.types.internType(interner, { kind: "intrinsic", intrinsic: "unknown" }) };
  const run = { interner, defs, table: fixture.types.viewTypes(interner), selectedNativeFacts: input.snapshot.nativeFacts,
    lowering: input.limits.lowering, verification: input.limits.mirVerification, declarationOf: typed.value.declarationOf,
    bodyOf: instance => typed.value.bodies.get(instanceKey(instance)) ?? null,
    bodyOwner: identity => checked.value.checked.bodies.get(identity)?.owner ?? null,
    fieldInitializerOf: () => assert.fail("the actual source has no fields") };
  const key = instanceKey(body);
  const provided = typed.value.required.entriesByInstance.get(key).provided;
  const unit = { request: { query: "mirBody", key }, position: { kind: "result" } };
  const lowered = lowerToMir(lowerMirDeps(run, unit), body, [], provided);
  assert.equal(lowered.kind, "ok", lowered.diagnostics[0]?.message);
  const mir = lowered.value;
  const at = node => mir.blocks.find(row => row.terminator.kind === "call" && row.terminator.tir.node === node.id);
  const origin = at(outer.expression);
  const peer = at(inner.expression);
  const use = at(outer);
  assert.equal(mir.places[origin.terminator.destination].storage, mir.places[peer.terminator.destination].storage);
  assert.notEqual(origin.terminator.destination, peer.terminator.destination);
  assert.deepEqual(use.terminator.callee.operand, { kind: "place", place: origin.terminator.destination });
  assert.equal(mir.blocks.some(block => block.statements.some(statement => statement.kind === "assign"
    && statement.tir.node === outer.expression.id)), false);
  const context = mirVerificationContext(run, body, provided);
  same(verified(mir, context), [], "the actual producer result is independently verified");
  const replace = (block, terminator) => ({ ...mir, blocks: mir.blocks.map(row => row === block ? { ...row, terminator } : row) });
  const lacksProof = (candidate, block) => verified(candidate, context).some(row => row.rule === "operation-selected"
    && row.site.kind === "instruction" && row.site.block === block.id && row.site.statement === null);
  const crossed = replace(use, { ...use.terminator,
    callee: { ...use.terminator.callee, operand: { kind: "place", place: peer.terminator.destination } } });
  assert.equal(lacksProof(crossed, use), true);
  const unwound = replace(origin, { ...origin.terminator, unwind: { kind: "handler", exception: null, target: origin.terminator.next } });
  assert.equal(lacksProof(unwound, peer), true);
  const published = analyzeHostProgram(input);
  assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
  assert.equal(published.value.index.dependencyInventory.operations.some(row => row.kind === "declared"), false);
});

for (const argument of ["flag", "(callback = peer, flag)"]) test(`MIR indirect calls retain their actual callable operand without a declared execution demand (${argument})`, async () => {
  const fixture = await loadFrontFixture();
  const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
  const { lowerToMir } = await import("../../packages/host/dist/lower-mir/index.js");
  const { lowerMirDeps, mirVerificationContext } = await import("../../packages/host/dist/pipeline/lower-mir-step.js");
  const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
  const { instanceKey } = await import("../../packages/host/dist/ir-types/index.js");
  const { parseTir, printTir } = await import("../../packages/host/dist/ir-tir/index.js");
  const input = analysisInput(fixture, "sdk-minimal", `type Callback = (value: boolean) => boolean;
    export function run(callback: Callback, peer: Callback, flag: boolean): boolean { peer(flag); return callback(${argument}); }`, ["run"]);
  const checked = captureSourceBarrier(input);
  assert.equal(checked.kind, "ok", JSON.stringify(checked.diagnostics));
  const typed = typeSourceBarrier(input, checked.value, createAccount(input.limits.dataflow));
  assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
  const body = [...typed.value.bodies.values()].find(row => row.owner.endsWith(";run]") && row.bindings.kind === "instantiated");
  assert.ok(body);
  const call = body.root.statements.nodes.at(-1).expression;
  const selected = call.tsonic.application.decision;
  assert.equal(selected.kind, "indirect");
  assert.equal(selected.callee.operand, call.expression.id);
  assert.equal("activation" in selected.callee, false);
  assert.equal(typed.value.required.operations.some(row => row.kind === "declared" &&
    row.execution.request.definition === selected.callee.decision.api.declaration), false);
  const text = printTir(body);
  const decoded = parseTir(text);
  assert.equal(decoded.kind, "parsed");
  assert.equal(printTir(decoded.value) === text, true);

  const interner = checked.value.types;
  const defs = { completionSelector: fixture.types.internType(interner, { kind: "primitive", primitive: "int32" }),
    exceptionStorage: fixture.types.internType(interner, { kind: "intrinsic", intrinsic: "unknown" }) };
  const run = { interner, defs, table: fixture.types.viewTypes(interner), selectedNativeFacts: input.snapshot.nativeFacts,
    lowering: input.limits.lowering, verification: input.limits.mirVerification, declarationOf: typed.value.declarationOf,
    bodyOf: instance => typed.value.bodies.get(instanceKey(instance)) ?? null, bodyOwner: identity => identity === body.body ? body.owner : null,
    fieldInitializerOf: () => assert.fail("there is no field initializer in this program") };
  const identity = instanceKey(body);
  const provided = typed.value.required.entriesByInstance.get(identity).provided;
  assert.deepEqual(provided, [3]);
  const unit = { request: { query: "mirBody", key: identity }, position: { kind: "result" } };
  const lowered = lowerToMir(lowerMirDeps(run, unit), body, [], provided);
  assert.equal(lowered.kind, "ok", JSON.stringify(lowered.diagnostics));
  const context = mirVerificationContext(run, body, provided);
  same(verified(lowered.value, context), [], "the actual physical callable operand verifies");
  roundtrip(lowered.value, product.printMir(lowered.value), "indirect call round trips its own named role");
  const block = lowered.value.blocks.find(row => row.terminator.kind === "call" && row.terminator.tir.node === call.id);
  const actual = block.terminator;
  assert.equal(actual.callee.kind, "indirect");
  assert.equal(actual.callee.resolution === selected.callee, true);
  const peer = lowered.value.locals.find(row => row.role.kind === "parameter" && row.role.index === 1);
  const peerPlace = lowered.value.places.find(row => row.base.kind === "local" && row.base.local === peer.id);
  assert.equal(peerPlace.storage, lowered.value.places[actual.callee.operand.place].storage);
  for (const callee of [{ ...actual.callee, operand: { kind: "place", place: peerPlace.id } },
    { ...actual.callee, resolution: { ...actual.callee.resolution, operand: body.params[1].id } },
    { kind: "direct", resolution: { decision: actual.callee.resolution.decision, activation: null } }]) {
    const crossed = { ...lowered.value, blocks: lowered.value.blocks.map(row => row === block
      ? { ...row, terminator: { ...actual, callee } } : row) };
    assert.equal(verified(crossed, context).some(row => row.rule === "operation-selected" && row.site.block === block.id), true);
  }
  const savedAt = block.statements.findIndex(statement => statement.kind === "assign" && statement.place === actual.callee.operand.place);
  assert.ok(savedAt >= 0);
  const saved = block.statements[savedAt];
  assert.equal(saved.tir.node, call.expression.id);
  const crossed = block.statements.map(statement => statement === saved ? { ...saved,
    value: { kind: "use", operand: { kind: "place", place: peerPlace.id } } } : statement);
  const replace = statements => ({ ...lowered.value, blocks: lowered.value.blocks.map(row => row === block ? { ...row, statements } : row) });
  assert.equal(verified(replace(crossed), context).some(row => row.rule === "operation-selected" && row.site.block === block.id), true);
  if (argument !== "flag") {
    const destination = saved.value.operand.place;
    const affectedAt = block.statements.findIndex(statement => statement.kind === "assign" && statement.place === destination);
    assert.ok(affectedAt > savedAt);
    const delayed = block.statements.slice();
    [delayed[savedAt], delayed[affectedAt]] = [delayed[affectedAt], delayed[savedAt]];
    assert.equal(verified(replace(delayed), context).some(row => row.rule === "operation-selected"
      && row.site.block === block.id && row.site.statement === savedAt), true);
  }
});

for (const kind of ["NewExpression", "TaggedTemplateExpression"]) test(`MIR indirect callee type comes from the supplied ${kind} expression, not another source field`, () => {
  const setup = callSetup();
  const old = setup.context.source.root.statements.nodes[0].expression;
  const resolution = setup.body.blocks[0].terminator.callee.resolution;
  const constructor = kind === "NewExpression";
  const resultType = identities.tyId(constructor ? 6 : 1);
  const parameterType = identities.tyId(constructor ? 1 : 2);
  const selected = { ...resolution, decision: { ...resolution.decision, result: resultType,
    completion: { ...resolution.decision.completion, completion: resultType } } };
  const indirect = { decision: selected.decision, operand: old.expression.id };
  const application = constructor ? { ...old.tsonic.application.decision, callee: selected }
    : { kind: "indirect", callee: indirect, arguments: old.tsonic.application.decision.arguments };
  const payload = { ...old.tsonic, type: resultType, convertedType: resultType,
    application: { kind: "decided", decision: application } };
  const template = { id: identities.nodeId(4), origin: old.origin, parent: old.id, flags: [], loc: { pos: 0, end: 0 },
    kind: "NoSubstitutionTemplateLiteral", text: "x", tokenFlags: [], rawText: "x", templateFlags: [], tsonic: {
      role: "value", value: "x", type: parameterType, convertedType: parameterType, conversion: { kind: "identity" },
      narrowing: null, evidenceIndex: null, demand: { kind: "always" },
    } };
  const common = { id: old.id, origin: old.origin, parent: old.parent, flags: old.flags, loc: old.loc, typeArguments: null, tsonic: payload };
  const expression = constructor ? { ...common, kind, expression: old.expression, arguments: old.arguments }
    : { ...common, kind, tag: old.expression, questionDotToken: null, template };
  const source = { ...setup.context.source, root: { ...setup.context.source.root, statements: {
    ...setup.context.source.root.statements, nodes: [{ ...setup.context.source.root.statements.nodes[0], expression },
      setup.context.source.root.statements.nodes[1]],
  } } };
  const signature = { ...setup.context.types.signatures[1], kind: constructor ? "construct" : "call", result: resultType,
    parameters: [{ ...setup.context.types.signatures[1].parameters[0], type: parameterType }] };
  const callableType = constructor ? { kind: "callable", calls: [], constructs: [identities.sigId(1)] }
    : setup.context.types.terms[5];
  const terms = [...setup.context.types.terms.slice(0, 5), callableType,
    ...(constructor ? [{ kind: "declared", definition: signature.declaration, arguments: [], facet: "instance", extent: null }] : [])];
  const input = { ...setup.context, source, types: { terms, signatures: [setup.context.types.signatures[0], signature] } };
  const argument = constructor ? setup.body.constants[0] : { id: identities.constId(0), type: parameterType,
    value: { kind: "literal", value: { kind: "string", value: "x" } } };
  const callee = { id: identities.constId(1), type: identities.tyId(5), value: { kind: "definition", definition: signature.declaration,
    bindings: { kind: "parametric" } } };
  const body = { ...setup.body, constants: [argument, callee], blocks: [{ ...setup.body.blocks[0], terminator: {
    ...setup.body.blocks[0].terminator, callee: { kind: "indirect", resolution: indirect, operand: { kind: "constant", constant: callee.id } },
  } }, setup.body.blocks[1]] };
  const at = { kind: "instruction", block: 0, statement: null };
  const expected = constructor ? [expectedViolation("operation-selected", at)] : [];
  same(verified(body, input), expected, constructor ? "a new expression cannot issue an ordinary indirect call"
    : "the verifier transports the complete supplied selection; it does not rerun source overload rules");
  const wrong = { ...body, constants: [argument, { ...callee, type: identities.tyId(4) }] };
  same(verified(wrong, input), [expectedViolation("operation-selected", at)], "the actual expression/tag callable type cannot be replaced with unknown");
  if (!constructor) {
    const peer = identities.encodeDefId({ module: old.origin.module, segments: [{ name: "peer", ordinal: 0 }] });
    input.declarations.set(peer, input.declarations.get(signature.declaration));
    const crossed = { ...body, constants: [argument, { ...callee, value: { ...callee.value, definition: peer } }] };
    same(verified(crossed, input), [expectedViolation("operation-selected", at)],
      "a resolvable definition with an equal callable carrier cannot replace the actual tag value");
  }
});

test("MIR call receiver, complete physical arguments, exact passing and destination have separate full opposites", () => {
  const { body, context } = callSetup();
  const replace = delta => ({ ...body, blocks: [{ ...body.blocks[0], terminator: { ...body.blocks[0].terminator, ...delta } }, body.blocks[1]] });
  const at = { kind: "instruction", block: 0, statement: null };
  same(verified(replace({ receiver: { kind: "constant", constant: identities.constId(0) } }), context),
    [expectedViolation("call-receiver-exact", at), expectedViolation("call-receiver-exact", at)], "neither the selected source nor the physical signature admits a receiver");
  same(verified(replace({ arguments: [] }), context), [expectedViolation("call-arguments-total", at)], "missing physical argument complete vector");
  same(verified(replace({ arguments: [{ ...body.blocks[0].terminator.arguments[0], passing: "move" }] }), context),
    [expectedViolation("argument-passing-exact", at, [{ kind: "number", value: 0 }])], "wrong passing complete vector");
  const valued = callSetup("by-value", 1);
  const validDestination = { ...valued.body, blocks: [{ ...valued.body.blocks[0], terminator: { ...valued.body.blocks[0].terminator, destination: identities.placeId(0) } }, valued.body.blocks[1]] };
  same(verified(validDestination, valued.context), [], "explicit exact call destination valid");
  const wrongDestination = { ...validDestination, locals: [{ ...validDestination.locals[0], storage: identities.tyId(2) }],
    places: [{ ...validDestination.places[0], storage: identities.tyId(2) }] };
  same(verified(wrongDestination, valued.context), [expectedViolation("call-destination-type", at)], "wrong destination type full vector");
});

test("a bound receiver call uses its native applied formal for the physical argument", async () => {
  const fixture = await loadFrontFixture();
  const { checkedMir } = await import("./fixtures/verified-source-mir.mjs");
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
    if (conversion !== null) continue;
    const { decoded, verify } = checkedMir(input, "run", 2);
    const block = decoded.value.blocks.find(block => block.terminator.kind === "call");
    const absent = structuredClone(decoded.value);
    absent.blocks[block.id].terminator.receiver = null;
    const expected = { rule: "call-receiver-exact", site: { kind: "instruction", body: absent.body, block: block.id, statement: null }, detail: [] };
    assert.deepEqual(verify(absent).violations, [expected, expected]);
  }
});

test("MIR exception storage uses canonical intrinsic unknown, not a target error type", () => {
  const { body, context } = callSetup();
  const handler = { ...body, locals: [{ ...body.locals[0], storage: identities.tyId(4) }], places: [{ ...body.places[0], storage: identities.tyId(4) }],
    blocks: [{ ...body.blocks[0], terminator: { ...body.blocks[0].terminator, unwind: { kind: "handler", exception: identities.placeId(0), target: identities.blockId(1) } } }, body.blocks[1]] };
  same(verified(handler, context), [], "canonical unknown exception destination valid");
  const wrong = { ...handler, locals: [{ ...handler.locals[0], storage: identities.tyId(2) }], places: [{ ...handler.places[0], storage: identities.tyId(2) }] };
  same(verified(wrong, context), [expectedViolation("exception-destination-type", { kind: "instruction", block: 0, statement: null })], "target-independent wrong exception storage full vector");
});

for (const kind of ["await", "yield", "delegate"]) for (const handler of [false, true]) {
  test(`MIR ${kind} checks its actual TIR result, recorded completion, ${handler ? "handler" : "escape"} and resume edge`, () => {
    const base = parsedBody();
    const context = sourceContext(base);
    const header = (id, parent) => ({ id: identities.nodeId(id), origin: base.blocks[0].origin,
      parent: parent === null ? null : identities.nodeId(parent), flags: [], loc: { pos: 0, end: 0 } });
    const operand = { ...header(3, 2), kind: "TrueKeyword", tsonic: { role: "value", type: identities.tyId(1),
      convertedType: identities.tyId(1), conversion: { kind: "identity" }, narrowing: null, evidenceIndex: null, demand: { kind: "always" } } };
    const value = operand.tsonic.type;
    const intrinsic = { kind: "selected", operands: [value], result: value, execution: { kind: "suspension" },
      operation: { kind: "protocol", protocol: "await", asynchronous: true, value, completion: value,
        yielded: null, sent: null, thrown: identities.tyId(4),
        steps: [{ role: "await", operation: { kind: "await", route: "immediate" }, operands: [value], result: value }] } };
    const payload = { type: identities.tyId(1), convertedType: identities.tyId(1), conversion: { kind: "identity" },
      narrowing: null, evidenceIndex: null, demand: { kind: "always" }, protocol: { kind: "decided", decision: {
        kind, asynchronous: kind === "await", steps: kind === "await" ? [{ role: "await", callee: null,
          operation: { decision: intrinsic, permissionScope: null } }] : [], value, completion: kind === "await" ? value : identities.tyId(0),
        sent: null, thrown: identities.tyId(4) } } };
    const expression = kind === "await" ? { ...header(2, 1), kind: "AwaitExpression", expression: operand, tsonic: payload }
      : { ...header(2, 1), kind: "YieldExpression", expression: operand, tsonic: payload,
        asteriskToken: kind === "delegate" ? { ...header(4, 2), kind: "AsteriskToken", tsonic: null } : null };
    const source = { ...context.source, asynchronous: kind === "await", generator: kind !== "await",
      yielded: kind === "await" ? null : identities.tyId(1), root: { ...context.source.root,
        statements: { loc: { pos: 0, end: 0 }, nodes: [
          { ...header(1, 0), kind: "ExpressionStatement", expression, tsonic: null },
          { ...header(5, 0), kind: "ReturnStatement", expression: null, tsonic: null },
        ] } } };
    const locals = [1, 0, 4].map((storage, id) => ({ id: identities.localId(id), storage: identities.tyId(storage),
      role: { kind: "temporary" }, mode: "local", source: null, origin: base.blocks[0].origin }));
    const places = locals.map(local => ({ id: identities.placeId(local.id), storage: local.storage,
      base: { kind: "local", local: local.id }, origin: local.origin }));
    const constant = { id: identities.constId(0), type: identities.tyId(1), value: { kind: "literal", value: { kind: "boolean", value: true } } };
    const unwind = handler ? { kind: "handler", exception: places[2].id, target: identities.blockId(3) } : { kind: "escape" };
    const common = { origin: locals[0].origin, tir: { body: base.body, node: identities.nodeId(2) }, step: { protocol: 0, step: 0 },
      destination: places[0].id, resume: identities.blockId(1), unwind };
    const completion = { destination: places[1].id, target: identities.blockId(2) };
    const terminator = kind === "delegate" ? { ...common, kind, iterator: { kind: "constant", constant: constant.id }, return: completion }
      : kind === "yield" ? { ...common, kind, operand: { kind: "constant", constant: constant.id }, return: completion }
      : { ...common, kind, operand: { kind: "constant", constant: constant.id } };
    const tail = id => ({ ...base.blocks[0], id: identities.blockId(id),
      terminator: { ...base.blocks[0].terminator, tir: { body: base.body, node: identities.nodeId(5) } } });
    const body = { ...base, locals, places, constants: [constant], blocks: [{ ...base.blocks[0], terminator,
      statements: locals.map(local => ({ ...site, kind: "storage-live", local: local.id })) }, tail(1), tail(2), tail(3)] };
    const input = { ...context, source };
    const at = { kind: "instruction", block: 0, statement: null };
    same(verified(body, input), [], "complete suspension with explicit existing continuations");
    if (kind === "await") {
      const protocol = payload.protocol.decision;
      const steps = protocol.steps;
      protocol.steps = [];
      same(verified(body, input), [expectedViolation("protocol-step-exact", at)], "no intrinsic await without a selected step");
      protocol.steps = steps;
      intrinsic.execution = { kind: "pure" };
      same(verified(body, input), [expectedViolation("protocol-step-exact", at)], "an ordinary pure action is not an intrinsic suspension");
      intrinsic.execution = { kind: "suspension" };
    }
    const wrongStorage = index => ({ ...body,
      locals: locals.map((local, position) => position === index ? { ...local, storage: identities.tyId(2) } : local),
      places: places.map((place, position) => position === index ? { ...place, storage: identities.tyId(2) } : place) });
    same(verified(wrongStorage(0), input), [expectedViolation("call-destination-type", at)], "exact raw TIR suspension result is required");
    if (kind !== "await") same(verified(wrongStorage(1), input),
      [expectedViolation("call-destination-type", at)], "recorded suspension return stores the actual body completion");
    if (handler) same(verified(wrongStorage(2), input),
      [expectedViolation("exception-destination-type", at)], "handler storage is canonical unknown, not a target error");
    const missing = { ...body, blocks: [{ ...body.blocks[0], terminator: { ...terminator, resume: identities.blockId(99) } }, ...body.blocks.slice(1)] };
    same(verified(missing, input), [expectedViolation("edge-target-resolves", at,
      [{ kind: "text", value: "resume" }, { kind: "number", value: 99 }])], "a suspension cannot resume to a foreign block");
    if (kind === "yield") {
      const bare = { ...body, blocks: [{ ...body.blocks[0], terminator: { ...terminator, operand: null } }, ...body.blocks.slice(1)] };
      const bareSource = { ...source, root: { ...source.root, statements: { ...source.root.statements, nodes: [
        { ...source.root.statements.nodes[0], expression: { ...expression, expression: null } }, source.root.statements.nodes[1],
      ] } } };
      same(verified(bare, { ...input, source: bareSource }), [], "bare yield has no fabricated value operand");
    }
  });
}

for (const closureKind of ["ArrowFunction", "FunctionExpression"]) test(`MIR ${closureKind} capture location uses exact qualified identity and excludes nested executable nodes`, () => {
  const base = parsedBody();
  const context = sourceContext(base);
  const definition = identities.encodeDefId({ module: base.blocks[0].origin.module, segments: [{ name: "arrow", ordinal: 0 }] });
  const nested = identities.encodeBodyId({ owner: definition, role: "function", ordinal: 0 });
  const outer = identities.encodeBodyId({ owner: context.source.owner, role: "function", ordinal: 1 });
  const captured = { body: outer, local: identities.localId(3) };
  const header = (id, parent) => ({ id: identities.nodeId(id), origin: base.blocks[0].origin,
    parent: parent === null ? null : identities.nodeId(parent), flags: [], loc: { pos: 0, end: 0 } });
  const nestedRoot = { ...header(3, 2), kind: "Block", multiLine: false, tsonic: null, statements: { loc: { pos: 0, end: 0 }, nodes: [
    { ...header(4, 3), kind: "ReturnStatement", expression: null, tsonic: null },
  ] } };
  const callable = { ...header(2, 1), modifiers: null, typeParameters: null,
    parameters: { loc: { pos: 0, end: 0 }, nodes: [] }, type: null, fullSignature: null, asteriskToken: null,
    body: nestedRoot,
    tsonic: { type: identities.tyId(5), convertedType: identities.tyId(5), conversion: { kind: "identity" }, narrowing: null,
      evidenceIndex: null, demand: { kind: "always" }, callable: { definition, parameters: [], signatures: [],
        template: { body: nested, lexicalBindings: bindingVector, dependence: "parametric" }, attributes: [] },
      closure: { kind: "decided", decision: { carrier: identities.tyId(5), captures: [{ local: captured, capture: "captured-location" }], execution: { kind: "pure" } } } } };
  const arrow = closureKind === "ArrowFunction"
    ? { ...callable, kind: closureKind, equalsGreaterThanToken: { ...header(7, 2), kind: "EqualsGreaterThanToken", tsonic: null } }
    : { ...callable, kind: closureKind, name: null };
  const source = { ...context.source, captures: [{ local: captured, capture: "captured-location" }], nestedBodies: [nested], locals: [{ id: identities.localId(0),
    declaration: { kind: "body", value: { body: base.body, node: identities.nodeId(2) } }, name: "captured", role: "capture",
    capturedFrom: captured, mutable: true, storage: identities.tyId(1) }], root: { ...context.source.root,
    statements: { loc: { pos: 0, end: 0 }, nodes: [{ ...header(1, 0), kind: "ExpressionStatement", expression: arrow, tsonic: null },
      { ...header(6, 0), kind: "ReturnStatement", expression: null, tsonic: null }] } } };
  const types = { terms: [...context.types.terms, { kind: "callable", calls: [identities.sigId(1)], constructs: [] }], signatures: [context.types.signatures[0],
    { ...context.types.signatures[0], id: identities.sigId(1), declaration: definition, owner: null }] };
  const local = { id: identities.localId(0), storage: identities.tyId(5), role: { kind: "temporary" }, mode: "local", source: null, origin: base.blocks[0].origin };
  const capture = { id: identities.localId(1), storage: identities.tyId(1), role: { kind: "capture", index: 0 }, mode: "captured-location", source: captured, origin: local.origin };
  const places = [{ id: identities.placeId(0), storage: local.storage, base: { kind: "local", local: local.id }, origin: local.origin },
    { id: identities.placeId(1), storage: capture.storage, base: { kind: "local", local: capture.id }, origin: local.origin }];
  const value = { kind: "closure", instance: { body: nested, bindings: { kind: "parametric" } }, captures: [{ local: captured, place: places[1].id, capture: "captured-location" }] };
  const body = { ...base, locals: [local, capture], places, blocks: [{ ...base.blocks[0], statements: [
    { ...site, kind: "storage-live", local: local.id },
    { ...site, tir: { body: base.body, node: identities.nodeId(2) }, kind: "assign", step: null, place: places[0].id, value },
  ], terminator: { ...base.blocks[0].terminator, tir: { body: base.body, node: identities.nodeId(6) } } }] };
  const input = { ...context, source, types };
  context.declarations.set(definition, { scope: { classParameters: [], methodParameters: [], capturedParameters: [], selfOwners: [] },
    parameterCount: 0, endpoints: [{ declaration: definition, role: "api-body", signature: identities.sigId(1), body: nested }] });
  context.bodyOwners.set(nested, definition);
  same(verified(body, input), [], "complete exact qualified closure capture vector");
  const captureMode = mode => ({ ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], {
    ...body.blocks[0].statements[1], value: { ...value, captures: [{ ...value.captures[0], capture: mode }] },
  }] }] });
  const valueContext = { ...input, source: { ...source, root: { ...source.root, statements: { ...source.root.statements, nodes: [
    { ...source.root.statements.nodes[0], expression: { ...arrow, tsonic: { ...arrow.tsonic,
      closure: { ...arrow.tsonic.closure, decision: { ...arrow.tsonic.closure.decision,
        captures: [{ local: captured, capture: "captured-value" }] } } } } }, source.root.statements.nodes[1],
  ] } } } };
  same(verified(captureMode("captured-value"), valueContext), [], "outgoing by-value capture does not inherit incoming captured-location ownership");
  same(verified(captureMode("captured-value"), input), [expectedViolation("local-storage-exact", { kind: "instruction", block: 0, statement: 1 })],
    "a copied value cannot substitute for the actual creating-side selected location");
  same(verified(body, valueContext), [expectedViolation("local-storage-exact", { kind: "instruction", block: 0, statement: 1 })],
    "an outgoing location cannot substitute for the creating-side selected value");
  same(verified({ ...body, locals: [local, { ...capture, mode: "captured-value" }] }, input),
    [expectedViolation("local-storage-exact", { kind: "local", local: 1 })], "the child's incoming mode is checked independently");
  const captureText = product.printMir(body);
  assert.equal(product.parseMir(captureText.replace(', capture="captured-location")', ")")).kind, "invalid-text",
    "the old mode-less outgoing capture record is rejected");
  // The captured locals are the ones the typed closure's outcome names: the saved evidence of a deferred closure rule
  // names them as the decision's rows do; a closure that saved another rule names none.
  const withClosure = closure => ({ ...input, source: { ...source, root: { ...source.root, statements: { ...source.root.statements,
    nodes: [{ ...source.root.statements.nodes[0], expression: { ...arrow, tsonic: { ...arrow.tsonic, closure } } }, source.root.statements.nodes[1]] } } } });
  const savedContext = { occurrence: { body: base.body, node: identities.nodeId(2) }, origin: base.blocks[0].origin, bindings: bindingVector };
  const savedEvidence = { type: identities.tyId(5), component: { kind: "body", value: savedContext.occurrence }, category: { kind: "known", category: "callable" },
    numeric: null, sum: null, nominal: null, pointer: null };
  const deferredBody = { ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], {
    ...body.blocks[0].statements[1], value: { ...value, captures: [{ ...value.captures[0], capture: null }] },
  }] }] };
  const readyBindings = { kind: "instantiated", bindings: bindingVector };
  const undecidedReady = { ...deferredBody, bindings: readyBindings };
  assert.equal(verified(undecidedReady, { ...withClosure({ kind: "deferred", deferred: { result: identities.tyId(5),
    invocation: { rule: "closure", input: { context: savedContext, callable: savedEvidence,
      captures: [{ local: captured, value: savedEvidence, reassignable: true, incoming: { kind: "binding" } }] } } } }),
    source: { ...withClosure({ kind: "deferred", deferred: { result: identities.tyId(5), invocation: { rule: "closure", input: {
      context: savedContext, callable: savedEvidence, captures: [{ local: captured, value: savedEvidence,
        reassignable: true, incoming: { kind: "binding" } }] } } } }).source, bindings: readyBindings } })
    .some(finding => finding.rule === "local-storage-exact"), true, "ready closure creation cannot carry an undecided mode");
  same(verified(deferredBody, withClosure({ kind: "deferred", deferred: { result: identities.tyId(5), invocation: { rule: "closure", input: {
    context: savedContext, callable: savedEvidence, captures: [{ local: captured, value: savedEvidence, reassignable: true, incoming: { kind: "binding" } }] } } } })),
  [], "a deferred closure rule names the captured locals by its saved evidence");
  same(verified(deferredBody, withClosure({ kind: "deferred", deferred: { result: identities.tyId(5), invocation: { rule: "refinement", input: {
    context: savedContext, source: savedEvidence, checked: savedEvidence } } } })),
  [expectedViolation("capture-location-exact", { kind: "instruction", block: 0, statement: 1 }),
    expectedViolation("capture-location-exact", { kind: "instruction", block: 0, statement: 1 })],
  "a closure that saved another rule names no captured local");
  const noCaptures = { ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], {
    ...body.blocks[0].statements[1], value: { ...value, captures: [] },
  }] }] };
  same(verified(noCaptures, input), [expectedViolation("capture-location-exact", { kind: "instruction", block: 0, statement: 1 })],
    "a physical closure cannot omit its actual selected capture slot");
  const differentCaptured = { ...captured, local: identities.localId(4) };
  const wrongSelectedSlot = { ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], {
    ...body.blocks[0].statements[1], value: { ...value, captures: [{ local: differentCaptured, place: places[1].id, capture: "captured-location" }] },
  }] }] };
  same(verified(wrongSelectedSlot, input), [
    expectedViolation("capture-location-exact", { kind: "instruction", block: 0, statement: 1 }),
    expectedViolation("capture-location-exact", { kind: "instruction", block: 0, statement: 1 }),
  ], "selected capture identity and physical root identity are independently exact");
  const nonordinalCapture = { ...body, locals: [local, { ...capture, role: { kind: "capture", index: -1 } }] };
  same(verified(nonordinalCapture, input), [expectedViolation("capture-location-exact", { kind: "local", local: 1 })],
    "a nonordinal capture index is not a valid borrowed source slot");
  const wrongPlace = { ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], {
    ...body.blocks[0].statements[1], value: { ...value, captures: [{ local: captured, place: places[0].id, capture: "captured-location" }] },
  }] }] };
  same(verified(wrongPlace, input), [expectedViolation("capture-location-exact", { kind: "instruction", block: 0, statement: 1 })],
    "the correct capture label cannot authenticate an unrelated live temporary place");
  const projected = { ...body, locals: [local, { ...capture, storage: identities.tyId(6) }], places: [places[0],
    { ...places[1], storage: identities.tyId(6) }, { ...places[1], id: identities.placeId(2),
      base: { kind: "place", place: places[1].id, projection: { kind: "element", index: 0 }, tir: nodeRef } }],
    blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], { ...body.blocks[0].statements[1],
      value: { ...value, captures: [{ local: captured, place: identities.placeId(2), capture: "captured-location" }] },
    }] }] };
  const projectedInput = { ...input, source: { ...source, locals: [{ ...source.locals[0], storage: identities.tyId(6) }] },
    types: { ...types, terms: [...types.terms, { kind: "tuple", readonly: false,
      elements: [{ kind: "required", type: identities.tyId(1), declaration: null }] }] } };
  same(verified(projected, projectedInput), [], "a real tuple projection preserves its actual paired capture root identity");
  const staticCapture = { ...body, places: [...places, { ...places[1], id: identities.placeId(2),
    base: { kind: "static", definition: context.source.owner } }], blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], {
      ...body.blocks[0].statements[1], value: { ...value, captures: [{ local: captured, place: identities.placeId(2), capture: "captured-location" }] },
    }] }] };
  same(verified(staticCapture, input), [expectedViolation("capture-location-exact", { kind: "instruction", block: 0, statement: 1 })],
    "static storage cannot impersonate the declared captured local");
  const missingCapture = { ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], {
    ...body.blocks[0].statements[1], value: { ...value, captures: [{ local: captured, place: identities.placeId(99), capture: "captured-location" }] },
  }] }] };
  same(verified(missingCapture, input), [expectedViolation("operand-resolves", { kind: "instruction", block: 0, statement: 1 })],
    "a missing capture place remains an unresolved reference rather than an invented paired location");
  const invalidRoot = { ...body, places: [...places, { ...places[1], id: identities.placeId(2),
    base: { kind: "place", place: identities.placeId(2), projection: { kind: "deref" }, tir: nodeRef } }], blocks: [{ ...body.blocks[0], statements: [
    body.blocks[0].statements[0], { ...body.blocks[0].statements[1], value: { ...value, captures: [{ local: captured, place: identities.placeId(2), capture: "captured-location" }] } },
  ] }] };
  same(verified(invalidRoot, input), [expectedViolation("place-parent-precedes", { kind: "place", place: 2 })],
    "an invalid parent chain retains its exact reference violation without fabricating a root identity");
  const wrongPosition = { ...body, locals: [local, { ...capture, source: { ...captured, local: identities.localId(4) } }] };
  same(verified(wrongPosition, input), [expectedViolation("capture-location-exact", { kind: "local", local: 1 }),
    expectedViolation("capture-location-exact", { kind: "instruction", block: 0, statement: 1 })],
  "qualified capture slots also compare their actual local number, not just the outer body");
  context.bodyOwners.set(nested, null);
  same(verified(body, input), [expectedViolation("definition-resolves", { kind: "instruction", block: 0, statement: 1 })],
    "a selected closure with unknown canonical owner remains an unresolved definition");
  context.bodyOwners.set(nested, definition);
  const wrongCapture = { ...body, locals: [local, { ...capture, source: { body: base.body, local: identities.localId(3) } }] };
  same(verified(wrongCapture, input), [expectedViolation("capture-location-exact", { kind: "local", local: 1 }),
    expectedViolation("capture-location-exact", { kind: "instruction", block: 0, statement: 1 })],
  "same numeric local in a foreign body invalidates both its declared capture and the paired use");
  const nestedReference = { ...body, blocks: [{ ...body.blocks[0], tir: { body: base.body, node: identities.nodeId(3) } }] };
  same(verified(nestedReference, input), [expectedViolation("tir-node-resolves", { kind: "block", block: 0 })], "nested body root excluded from containing source inventory");
  const wrongSource = { ...body, blocks: [{ ...body.blocks[0], statements: [body.blocks[0].statements[0], {
    ...body.blocks[0].statements[1], tir: { body: base.body, node: identities.nodeId(0) },
  }] }] };
  same(verified(wrongSource, input), [expectedViolation("operation-selected", { kind: "instruction", block: 0, statement: 1 })],
    "an existing unrelated source node cannot stand in for the actual closure selection");
});

for (const kind of ["FunctionDeclaration", "Constructor", "MethodDeclaration", "GetAccessor", "SetAccessor",
  "PropertyDeclaration", "PropertySignature", "EnumMember", "ClassStaticBlockDeclaration", "ModuleDeclaration"]) {
  for (const present of kind === "ClassStaticBlockDeclaration" ? [true] : [false, true]) test(`MIR source inventory preserves outer ${kind} metadata and excludes ${present ? "present" : "absent"} executable children`, () => {
    const base = parsedBody();
    const context = sourceContext(base);
    const containerDefinition = identities.encodeDefId({ module: base.blocks[0].origin.module, segments: [{ name: "Container", ordinal: 0 }] });
    const segments = kind === "FunctionDeclaration" || kind === "ModuleDeclaration" ? [{ name: "nested", ordinal: 0 }]
      : [{ name: "Container", ordinal: 0 }, { name: "nested", ordinal: 0 }];
    const definition = identities.encodeDefId({ module: base.blocks[0].origin.module, segments });
    const role = kind === "ModuleDeclaration" ? "module" : kind === "ClassStaticBlockDeclaration" ? "class-static-initializer"
      : kind === "EnumMember" ? "enum-member-initializer" : kind === "PropertyDeclaration" || kind === "PropertySignature" ? "field-initializer" : "function";
    const nested = identities.encodeBodyId({ owner: definition, role, ordinal: 0 });
    let next = 1;
    const header = parent => ({ id: identities.nodeId(next++), origin: base.blocks[0].origin,
      parent: identities.nodeId(parent), flags: [], loc: { pos: 0, end: 0 } });
    const list = nodes => ({ loc: { pos: 0, end: 0 }, nodes });
    const excluded = [];
    const template = { body: nested, lexicalBindings: bindingVector, dependence: "parametric" };
    const typedValue = { type: identities.tyId(1), convertedType: identities.tyId(1), conversion: { kind: "identity" },
      narrowing: null, evidenceIndex: null, demand: { kind: "always" }, role: "value" };
    const callable = () => ({ definition, parameters: [], signatures: [], template: present ? template : null, attributes: [] });
    const block = parent => {
      const own = header(parent);
      const returned = { ...header(own.id), kind: "ReturnStatement", expression: null, tsonic: null };
      excluded.push(own.id, returned.id);
      return { ...own, kind: "Block", statements: list([returned]), multiLine: false, tsonic: null };
    };
    const propertyName = parent => ({ ...header(parent), kind: "Identifier", text: "x",
      tsonic: { role: "property-name", key: { kind: "text", value: "x" } } });
    let statement;
    let boundary;
    if (kind === "FunctionDeclaration" || kind === "Constructor" || kind === "MethodDeclaration" || kind === "GetAccessor" || kind === "SetAccessor") {
      const classHeader = kind === "FunctionDeclaration" ? null : header(0);
      const own = header(classHeader === null ? 0 : classHeader.id);
      const name = kind === "FunctionDeclaration" || kind === "Constructor" ? null : propertyName(own.id);
      const parameter = header(own.id);
      const reference = { body: nested, local: identities.localId(0) };
      const parameterDefinition = identities.encodeDefId({ module: base.blocks[0].origin.module,
        segments: [...segments, { name: "value", ordinal: 0 }] });
      const parameterName = { ...header(parameter.id), kind: "Identifier", text: "value",
        tsonic: { role: "declaration-name", declaration: { kind: "local", local: reference }, storage: identities.tyId(1) } };
      excluded.push(parameter.id, parameterName.id);
      const parameters = list([{ ...parameter, kind: "Parameter", modifiers: null, dotDotDotToken: null,
        name: parameterName, questionToken: null, type: null, initializer: null,
        tsonic: { declaration: parameterDefinition, local: reference, storage: identities.tyId(1), passing: "by-value", initializer: null } }]);
      const fields = { ...own, kind, modifiers: null, typeParameters: null, parameters, type: null, fullSignature: null,
        asteriskToken: null, body: present ? block(own.id) : null, tsonic: callable() };
      boundary = kind === "Constructor" ? fields : kind === "FunctionDeclaration" ? { ...fields, name: null }
        : { ...fields, name, postfixToken: null };
      statement = classHeader === null ? boundary : { ...classHeader, kind: "ClassDeclaration", modifiers: null, name: null,
        typeParameters: null, heritageClauses: null, members: list([boundary]), tsonic: { definition: containerDefinition, parameters: [],
          type: identities.tyId(5), heritage: [], members: [definition], attributes: [] } };
    } else if (kind === "ModuleDeclaration") {
      const own = header(0);
      const name = { ...header(own.id), kind: "Identifier", text: "Nested", tsonic: { role: "declaration-name",
        declaration: { kind: "definition", definition }, storage: null } };
      const body = present ? { ...header(own.id), kind: "ModuleBlock", statements: list([]), tsonic: null } : null;
      if (body !== null) excluded.push(body.id);
      boundary = { ...own, kind, modifiers: null, asteriskToken: null, body, keyword: "NamespaceKeyword", name,
        tsonic: { definition, type: identities.tyId(5), template: present ? template : null } };
      statement = boundary;
    } else {
      const owner = header(0);
      const ownerName = { ...header(owner.id), kind: "Identifier", text: "Container", tsonic: { role: "declaration-name",
        declaration: { kind: "definition", definition: containerDefinition }, storage: null } };
      const own = header(owner.id);
      if (kind === "ClassStaticBlockDeclaration") {
        const body = block(own.id);
        boundary = { ...own, kind, modifiers: null, body, tsonic: { template } };
      } else {
        const name = propertyName(own.id);
        const initializer = present ? { ...header(own.id), kind: "TrueKeyword", tsonic: typedValue } : null;
        if (initializer !== null) excluded.push(initializer.id);
        const fields = { ...own, kind, modifiers: null, name, postfixToken: null, initializer,
          tsonic: { definition, storage: identities.tyId(1), initializer: present ? nested : null, attributes: [] } };
        boundary = kind === "EnumMember" ? fields : { ...fields, type: null };
      }
      statement = kind === "EnumMember" ? { ...owner, kind: "EnumDeclaration", modifiers: null, name: ownerName,
        members: list([boundary]), tsonic: { definition: containerDefinition, type: identities.tyId(5), members: [definition] } }
        : kind === "PropertySignature" ? { ...owner, kind: "InterfaceDeclaration", modifiers: null, name: ownerName,
          typeParameters: null, heritageClauses: null, members: list([boundary]),
          tsonic: { definition: containerDefinition, parameters: [], type: identities.tyId(5), members: [definition] } }
        : { ...owner, kind: "ClassDeclaration", modifiers: null, name: ownerName, typeParameters: null, heritageClauses: null,
          members: list([boundary]), tsonic: { definition: containerDefinition, parameters: [], type: identities.tyId(5), heritage: [], members: [definition], attributes: [] } };
    }
    const returned = { ...header(0), kind: "ReturnStatement", expression: null, tsonic: null };
    const source = { ...context.source, root: { ...context.source.root, statements: list([statement, returned]) },
      nestedBodies: present ? [nested] : [] };
    const body = { ...base, blocks: [{ ...base.blocks[0], tir: { body: base.body, node: boundary.id },
      terminator: { ...base.blocks[0].terminator, tir: { body: base.body, node: returned.id } } }] };
    const containerType = kind === "EnumMember" ? { kind: "enum", definition: containerDefinition }
      : kind === "ModuleDeclaration" ? { kind: "shape", members: [], indexes: [], calls: [], constructs: [] }
      : { kind: "declared", definition: containerDefinition, arguments: [], facet: "instance", extent: null };
    const input = { ...context, source, types: { ...context.types, terms: [...context.types.terms, containerType] } };
    same(verified(body, input), [], "outer declaration remains a genuine node of this body");
    for (const node of excluded) same(verified({ ...body, blocks: [{ ...body.blocks[0], tir: { body: base.body, node } }] }, input),
      [expectedViolation("tir-node-resolves", { kind: "block", block: 0 })], "nested executable/parameter node cannot be borrowed by the containing body");
  });
}

test("MIR constant uniqueness and UTF-16 order use the complete declared record including authored tokens", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  const rational = { numerator: 0n, denominator: 1n, negativeZero: false };
  const first = { id: identities.constId(0), type: identities.tyId(3), value: { kind: "literal", value: { kind: "number", token: "0", value: rational } } };
  const second = { id: identities.constId(1), type: identities.tyId(3), value: { kind: "literal", value: { kind: "number", token: "0.0", value: rational } } };
  same(verified({ ...body, constants: [first, second] }, context), [], "different tokens are different full-record keys, even for the same rational");
  const reversed = [{ ...second, id: identities.constId(0) }, { ...first, id: identities.constId(1) }];
  same(verified({ ...body, constants: reversed }, context), [expectedViolation("constants-order", { kind: "constant", constant: 1 })], "full literal token participates in the complete minimal order vector");
  const duplicated = [first, { ...first, id: identities.constId(1) }];
  same(verified({ ...body, constants: duplicated }, context), [expectedViolation("constant-unique", { kind: "constant", constant: 1 })], "identical full-record key duplicates");
});

test("MIR switch keys are unique and increasing while all target and constant identities retain their own domains", () => {
  const body = parsedBody();
  const context = sourceContext(body);
  const constants = [
    { id: identities.constId(0), type: identities.tyId(1), value: { kind: "literal", value: { kind: "boolean", value: false } } },
    { id: identities.constId(1), type: identities.tyId(1), value: { kind: "literal", value: { kind: "boolean", value: true } } },
  ];
  const selector = { ...body, constants, blocks: [{ ...body.blocks[0], terminator: { ...body.blocks[0].terminator, kind: "switch", step: null,
    operand: { kind: "constant", constant: identities.constId(0) }, targets: [{ constant: identities.constId(0), target: identities.blockId(0) },
      { constant: identities.constId(1), target: identities.blockId(0) }], otherwise: identities.blockId(0) } }] };
  same(verified(selector, context), [], "complete increasing switch vector");
  const at = { kind: "instruction", block: 0, statement: null };
  const reversed = { ...selector, blocks: [{ ...selector.blocks[0], terminator: { ...selector.blocks[0].terminator,
    targets: [...selector.blocks[0].terminator.targets].reverse() } }] };
  same(verified(reversed, context), [expectedViolation("switch-targets-order", at, [{ kind: "number", value: 1 }, { kind: "number", value: 0 }])], "complete reversed target order vector");
  const duplicate = { ...selector, blocks: [{ ...selector.blocks[0], terminator: { ...selector.blocks[0].terminator,
    targets: [selector.blocks[0].terminator.targets[0], selector.blocks[0].terminator.targets[0]] } }] };
  same(verified(duplicate, context), [expectedViolation("switch-target-unique", at, [{ kind: "number", value: 0 }]),
    expectedViolation("switch-targets-order", at, [{ kind: "number", value: 0 }, { kind: "number", value: 0 }])], "duplicate target owns the complete two-rule vector");
});

function operationRoundtrip(identity, identityText, label) {
  const selected = { decision: { kind: "selected", operation: identity, operands: [0], result: 0, execution: { kind: "pure" } }, permissionScope: null };
  const selectedText = `TypedOperation(decision=selected(operation=${identityText}, operands=[t:0], result=t:0, execution=pure()), permissionScope=null)`;
  const statement = { ...site, kind: "assign", step: null, place: 0, value: { kind: "unary", operation: selected, operand: placeOperand } };
  const terminator = { ...site, kind: "unreachable" };
  roundtrip({ ...emptyValue, blocks: [{ ...site, id: 0, statements: [statement], terminator }] },
    document("", "", "", `MirBlock(${siteText}, id=b:0, statements=[assign(${siteText}, place=p:0, value=unary(operation=${selectedText}, operand=${operandText}), step=null)], terminator=unreachable(${siteText}))`), label);
}

const sourceReference = { kind: "body", value: nodeRef };
const sourceReferenceText = `body(value=${nodeText})`;
const itemReference = { kind: "item", value: { owner: endpoint.declaration, node: 2 } };
const itemReferenceText = 'item(value=ItemNodeRef(owner=def:"D[M[P[p];m];run]", node=n:2))';
const emptyComponent = { root: sourceReference, path: [] };
const emptyComponentText = `TypeComponent(root=${sourceReferenceText}, path=[])`;
const selectorVectors = [
  [{ kind: "class-value" }, "class-value()"],
  [{ kind: "construction-argument", definition: { occurrence: nodeRef, captures: [{ body: bodyIdentity, local: 0 }] }, index: 1 },
    `construction-argument(definition=ConstructionDefinition(occurrence=${nodeText}, captures=[LocalRef(body=body:${JSON.stringify(bodyIdentity)}, local=l:0)]), index=1)`],
  [{ kind: "optional-value" }, "optional-value()"], [{ kind: "array-element" }, "array-element()"],
  [{ kind: "tuple-element", index: 1 }, "tuple-element(index=1)"],
  [{ kind: "union-member", index: 2 }, "union-member(index=2)"],
  [{ kind: "argument-place", index: 3 }, "argument-place(index=3)"],
  [{ kind: "parameter-place", index: 4 }, "parameter-place(index=4)"],
  [{ kind: "intersection-member", index: 5 }, "intersection-member(index=5)"],
  [{ kind: "intersection-result" }, "intersection-result()"],
  [{ kind: "argument-tail", start: 1 }, "argument-tail(start=1)"],
  [{ kind: "parameter-tail", start: 2 }, "parameter-tail(start=2)"],
  [{ kind: "member", origin: { kind: "declared", declaration: endpoint.declaration } }, 'member(origin=declared(declaration=def:"D[M[P[p];m];run]"))'],
  [{ kind: "index-key", origin: { kind: "item", value: { owner: endpoint.declaration, node: 0 } }, key: 0 }, 'index-key(origin=item(value=ItemNodeRef(owner=def:"D[M[P[p];m];run]", node=n:0)), key=t:0)'],
  [{ kind: "index-value", origin: { kind: "item", value: { owner: endpoint.declaration, node: 0 } }, key: 0 }, 'index-value(origin=item(value=ItemNodeRef(owner=def:"D[M[P[p];m];run]", node=n:0)), key=t:0)'],
  [{ kind: "projection-source" }, "projection-source()"],
  [{ kind: "parameter", signature: 1, index: 2 }, "parameter(signature=sig:1, index=2)"],
  [{ kind: "receiver", signature: 3 }, "receiver(signature=sig:3)"],
  [{ kind: "signature-tail", signature: 4, start: 5, readonly: false }, "signature-tail(signature=sig:4, start=5, readonly=false)"],
  [{ kind: "tuple-slice", start: 1, endCount: 2, readonly: true }, "tuple-slice(start=1, endCount=2, readonly=true)"],
  [{ kind: "result", signature: 6 }, "result(signature=sig:6)"],
  [{ kind: "type-argument", declaration: endpoint.declaration, index: 7 }, 'type-argument(declaration=def:"D[M[P[p];m];run]", index=7)'],
  [{ kind: "sum-arm", family: { origin: "authored", component: emptyComponent, parameters: [typeParameterDeclaration(endpoint.declaration, 0)],
    roles: [{ authoredIndex: 0, component: itemReference, member: 8 }] }, index: 0 },
    `sum-arm(family=SumFamily(origin="authored", component=${emptyComponentText}, parameters=[def:"${typeParameterDeclaration(endpoint.declaration, 0)}"], roles=[SumArmRole(authoredIndex=0, component=${itemReferenceText}, member=t:8)]), index=0)`],
  [{ kind: "awaited" }, "awaited()"],
];

for (const [selector, selectorText] of selectorVectors) {
  test(`MIR nested type component ${selector.kind} retains all constructor fields`, () => {
    const destination = { root: sourceReference, path: [selector] };
    const destinationText = `TypeComponent(root=${sourceReferenceText}, path=[${selectorText}])`;
    const part = { part: 0, source: nodeRef, destination, member: null, embedding: { kind: "identity" } };
    operationRoundtrip({ kind: "object-construction", parts: [part] },
      `object-construction(parts=[ConstructionPartDecision(part=0, source=${nodeText}, destination=${destinationText}, member=null, embedding=identity())])`, selector.kind);
    if (selector.kind === "sum-arm") {
      const inferred = { ...selector, family: { ...selector.family, origin: "inferred" } };
      const selected = { ...part, destination: { ...destination, path: [inferred] } };
      const inferredText = destinationText.replace('origin="authored"', 'origin="inferred"');
      operationRoundtrip({ kind: "object-construction", parts: [selected] },
        `object-construction(parts=[ConstructionPartDecision(part=0, source=${nodeText}, destination=${inferredText}, member=null, embedding=identity())])`, "inferred sum family");
    }
  });
}

for (const conversion of ["numeric", "literal-fit", "absence", "union-injection", "shape", "callable", "readonly"]) {
  test(`MIR embedding ${conversion} retains exact proof graph, source refs and premise order`, () => {
    const target = { root: itemReference, path: [] };
    const targetText = `TypeComponent(root=${itemReferenceText}, path=[])`;
    const steps = [{ from: emptyComponent, to: target, rule: "identity", premises: [] },
      { from: target, to: emptyComponent, rule: conversion, premises: [0] }];
    const embedding = { kind: "conversion", conversion, proof: { steps, conclusion: 1 }, check: { kind: "none" } };
    const embeddingText = `conversion(conversion=${JSON.stringify(conversion)}, proof=EmbeddingProof(steps=[CorrespondenceStep(from=${emptyComponentText}, to=${targetText}, rule="identity", premises=[]), CorrespondenceStep(from=${targetText}, to=${emptyComponentText}, rule=${JSON.stringify(conversion)}, premises=[0])], conclusion=1), check=none())`;
    operationRoundtrip({ kind: "conversion", from: 0, to: 1, embedding }, `conversion(from=t:0, to=t:1, embedding=${embeddingText})`, conversion);
  });
}

for (const reason of ["incompatible-domain", "lossy-numeric", "missing-correspondence", "passing-mode", "rigid-parameter"]) {
  test(`MIR embedding refusal ${reason} is actual typed data, never an exception or silent replacement`, () => {
    operationRoundtrip({ kind: "conversion", from: 0, to: 1, embedding: { kind: "refused", reason } },
      `conversion(from=t:0, to=t:1, embedding=refused(reason=${JSON.stringify(reason)}))`, reason);
  });
}

test("MIR binding families retain complete bound/rigid parameter identities and both self-binding arms", () => {
  const parameter = typeParameterDeclaration(endpoint.declaration, 0);
  const parameterText = `def:"${parameter}"`;
  const bindings = { classBindings: [{ kind: "bound", parameter, type: 1 }], methodBindings: [{ kind: "rigid", parameter }],
    capturedBindings: [{ kind: "bound", parameter: typeParameterDeclaration(endpoint.declaration, 1), type: 2 }],
    selfBindings: [{ kind: "bound", owner: endpoint.declaration, type: 3 }, { kind: "rigid", owner: endpoint.declaration }] };
  const text = `BindingVector(classBindings=[bound(parameter=${parameterText}, type=t:1)], methodBindings=[rigid(parameter=${parameterText})], capturedBindings=[bound(parameter=def:"${typeParameterDeclaration(endpoint.declaration, 1)}", type=t:2)], selfBindings=[bound(owner=def:"D[M[P[p];m];run]", type=t:3), rigid(owner=def:"D[M[P[p];m];run]")])`;
  roundtrip({ ...emptyValue, bindings: { kind: "instantiated", bindings } }, document("", "", "", "", `instantiated(bindings=${text})`), "complete binding families");
});

test("MIR protocol steps retain every role and all call/core/completion alternatives", () => {
  const roles = ["acquire", "next", "done", "value", "finish", "fail", "await", "dispose", "completion"];
  const kinds = ["iterate", "await", "yield", "delegate", "dispose", "spread", "argument-passing", "pointer"];
  const operations = [{ kind: "call", application }, { kind: "core", declaration: endpoint.declaration, bindings: bindingVector }, { kind: "completion" }];
  const texts = [`call(application=${applicationText})`, `core(declaration=def:"D[M[P[p];m];run]", bindings=${bindingText})`, "completion()"];
  for (const protocol of kinds) {
    const steps = roles.map((role, position) => ({ role, operation: operations[position % 3], operands: [0, 1], result: 2 }));
    const stepsText = roles.map((role, position) => `ProtocolStepDecision(role=${JSON.stringify(role)}, operation=${texts[position % 3]}, operands=[t:0, t:1], result=t:2)`).join(", ");
    const selected = { kind: "protocol", protocol, asynchronous: false, steps, value: 0, completion: 1, yielded: 2, sent: null, thrown: 3 };
    operationRoundtrip(selected, `protocol(protocol=${JSON.stringify(protocol)}, asynchronous=false, steps=[${stepsText}], value=t:0, completion=t:1, yielded=t:2, sent=null, thrown=t:3)`, protocol);
  }
});

for (const carrier of ["bool", "char", "int8", "uint8", "int16", "uint16", "int32", "uint32", "int64", "uint64", "int128", "uint128", "native-int", "native-uint", "float16", "float32", "float64", "decimal"]) {
  test(`MIR native carrier ${carrier} remains exact owner data`, () => operationRoundtrip(
    { kind: "native-operator", operator: "+", carrier }, `native-operator(operator="+", carrier=${JSON.stringify(carrier)})`, carrier));
}

for (const operator of ["+", "-", "!", "~", "typeof", "void", "delete", "*", "/", "%", "**", "&", "|", "^", "<<", ">>", ">>>", "<", "<=", ">", ">=", "==", "!=", "===", "!==", "in", "instanceof"]) {
  test(`MIR unary/binary operator spelling ${operator} is not interpreted by the text codec`, () => operationRoundtrip(
    { kind: "native-operator", operator, carrier: "int32" }, `native-operator(operator=${JSON.stringify(operator)}, carrier="int32")`, operator));
  test(`MIR bigint operator spelling ${operator} is retained without an implicit native carrier`, () => operationRoundtrip(
    { kind: "bigint-operator", operator }, `bigint-operator(operator=${JSON.stringify(operator)})`, `bigint ${operator}`));
}

for (const operator of ["+", "==", "!=", "===", "!==", "<", "<=", ">", ">="]) test(`MIR string operation ${operator} retains its closed operator`, () => operationRoundtrip(
  { kind: "string-operator", operator }, `string-operator(operator=${JSON.stringify(operator)})`, `string ${operator}`));

for (const operator of ["!", "&&", "||", "==", "!=", "===", "!=="]) test(`MIR Boolean operation ${operator} retains its closed operator`, () => operationRoundtrip(
  { kind: "boolean-operator", operator }, `boolean-operator(operator=${JSON.stringify(operator)})`, `Boolean ${operator}`));

test("MIR negated absence test retains its explicit Boolean without interpreting source null versus undefined", () => operationRoundtrip(
  { kind: "absence-test", negated: true }, "absence-test(negated=true)", "negated absence"));

test("MIR member keys, origins and accessor endpoints retain exact nested selections", () => {
  const keys = [
    [{ kind: "text", value: "x" }, 'text(value="x")'],
    [{ kind: "number", value: { numerator: -1n, denominator: 2n, negativeZero: false } }, 'number(value=ExactRational(numerator=-1n, denominator=2n, negativeZero=false))'],
    [{ kind: "symbol", declaration: endpoint.declaration }, 'symbol(declaration=def:"D[M[P[p];m];run]")'],
  ];
  for (const [key, keyText] of keys) {
    const origins = [{ kind: "declared", declaration: endpoint.declaration }, { kind: "class-prototype", owner: endpoint.declaration },
      { kind: "mapped", owner: itemReference, key }, { kind: "mapped", owner: sourceReference, key },
      { kind: "intrinsic", symbol: "global-this" }, { kind: "intrinsic", symbol: "undefined" }, { kind: "source-member", occurrence: nodeRef }];
    const originsText = `declared(declaration=def:"D[M[P[p];m];run]"), class-prototype(owner=def:"D[M[P[p];m];run]"), mapped(owner=${itemReferenceText}, key=${keyText}), mapped(owner=${sourceReferenceText}, key=${keyText}), intrinsic(symbol="global-this"), intrinsic(symbol="undefined"), source-member(occurrence=${nodeText})`;
    const getter = { ...endpoint, role: "api-body", body: null };
    const getterText = 'HirCallableEndpoint(declaration=def:"D[M[P[p];m];run]", role="api-body", signature=sig:0, body=null)';
    const decision = { key, origins, selectedDeclarations: [endpoint.declaration], primary: endpoint.declaration,
      read: null, write: 1, getter, setter: getter, bindings: bindingVector, location: { kind: "accessor" } };
    const decisionText = `MemberDecision(key=${keyText}, origins=[${originsText}], selectedDeclarations=[def:"D[M[P[p];m];run]"], primary=def:"D[M[P[p];m];run]", read=null, write=t:1, getter=${getterText}, setter=${getterText}, bindings=${bindingText}, location=accessor())`;
    const accessor = { signature: application.completion.signature, bindings: bindingVector };
    const accessorText = `TirAccessorApplication(signature=sig:0, bindings=${bindingText})`;
    const selected = { decision, getter: accessor, setter: accessor };
    const selectedText = `MemberSelection(decision=${decisionText}, getter=${accessorText}, setter=${accessorText})`;
    const place = { id: 0, storage: 1, base: { kind: "place", place: 1, projection: { kind: "field", member: selected }, tir: nodeRef }, origin };
    roundtrip({ ...emptyValue, places: [place] }, document("", "", `MirPlace(id=p:0, base=place(place=p:1, projection=field(member=${selectedText}), tir=${nodeText}), storage=t:1, origin=${originText})`, ""), `complete ${key.kind} member metadata`);
    const part = { part: 0, source: nodeRef, destination: emptyComponent, member: decision, embedding: { kind: "identity" } };
    operationRoundtrip({ kind: "array-construction", parts: [part] }, `array-construction(parts=[ConstructionPartDecision(part=0, source=${nodeText}, destination=${emptyComponentText}, member=${decisionText}, embedding=identity())])`, `selected ${key.kind} construction member`);
  }
});

test("MIR application parameter mappings preserve expanded, default, omitted and rest data without normalization", () => {
  const parameters = [
    { kind: "argument", parameter: 0, argument: 1, component: null, passing: "by-value" },
    { kind: "argument", parameter: 1, argument: 0, component: 2, passing: "borrow-mut" },
    { kind: "default", parameter: 2, initializer: bodyIdentity },
    { kind: "omitted", parameter: 3, type: 4 },
    { kind: "rest", parameter: 4, arguments: [], passing: "move" },
    { kind: "rest", parameter: 5, arguments: [1, 0], passing: "byref-readonly" },
  ];
  const text = `argument(parameter=0, argument=1, component=null, passing="by-value"), argument(parameter=1, argument=0, component=2, passing="borrow-mut"), default(parameter=2, initializer=body:${JSON.stringify(bodyIdentity)}), omitted(parameter=3, type=t:4), rest(parameter=4, arguments=[], passing="move"), rest(parameter=5, arguments=[1, 0], passing="byref-readonly")`;
  const decision = { ...application, parameters, completion: { signature: 0, completion: 1, yielded: 2, sent: 3 } };
  const decisionText = `ApplicationDecision(candidate=0, advertised=${endpointText}, api=${apiText}, bindings=${bindingText}, implementationBindings=${bindingText}, parameters=[${text}], completion=CompletionEndpoint(signature=sig:0, completion=t:1, yielded=t:2, sent=t:3), result=t:0, activation=null)`;
  const selected = { decision, activation: null };
  const selectedText = `ResolvedCallee(decision=${decisionText}, activation=null)`;
  const terminator = { ...site, kind: "call", step: null, callee: { kind: "direct", resolution: selected }, receiver: null,
    arguments: [], destination: null, next: 0, unwind: { kind: "escape" } };
  roundtrip({ ...emptyValue, blocks: [{ ...site, id: 0, statements: [], terminator }] }, document("", "", "",
    `MirBlock(${siteText}, id=b:0, statements=[], terminator=call(${siteText}, callee=direct(resolution=${selectedText}), receiver=null, arguments=[], destination=null, next=b:0, unwind=escape(), step=null))`), "all physical mapping alternatives");
});

test("MIR decision check, location, execution and activation fields retain every value", () => {
  const checks = [[{ kind: "none" }, "none()"], [{ kind: "required", failure: "unwind" }, 'required(failure="unwind")'],
    [{ kind: "required", failure: "abort" }, 'required(failure="abort")']];
  const step = { from: emptyComponent, to: emptyComponent, rule: "numeric", premises: [] };
  const stepText = `CorrespondenceStep(from=${emptyComponentText}, to=${emptyComponentText}, rule="numeric", premises=[])`;
  for (const [check, checkText] of checks) {
    operationRoundtrip({ kind: "conversion", from: 0, to: 1, embedding: { kind: "conversion", conversion: "numeric", proof: { steps: [step], conclusion: 0 }, check } },
      `conversion(from=t:0, to=t:1, embedding=conversion(conversion="numeric", proof=EmbeddingProof(steps=[${stepText}], conclusion=0), check=${checkText}))`,
      `conversion check ${checkText}`);
    for (const receiver of ["in-place", "by-reference"]) {
      const decision = { key: { kind: "text", value: "x" }, origins: [], selectedDeclarations: [], primary: null, read: 1, write: 1,
        getter: null, setter: null, bindings: bindingVector, location: { kind: "data", check, receiver } };
      const decisionText = `MemberDecision(key=text(value="x"), origins=[], selectedDeclarations=[], primary=null, read=t:1, write=t:1, getter=null, setter=null, bindings=${bindingText}, location=data(check=${checkText}, receiver="${receiver}"))`;
      const part = { part: 0, source: nodeRef, destination: emptyComponent, member: decision, embedding: { kind: "identity" } };
      operationRoundtrip({ kind: "array-construction", parts: [part] },
        `array-construction(parts=[ConstructionPartDecision(part=0, source=${nodeText}, destination=${emptyComponentText}, member=${decisionText}, embedding=identity())])`,
        `data location ${checkText} ${receiver}`);
    }
  }
  const terminator = { ...site, kind: "unreachable" };
  for (const writesStorage of [false, true]) for (const failure of ["none", "unwind", "abort"]) {
    const selected = { decision: { kind: "selected", operation: { kind: "discard" }, operands: [0], result: 0,
      execution: { kind: "invocation", writesStorage, failure } }, permissionScope: null };
    const selectedText = `TypedOperation(decision=selected(operation=discard(), operands=[t:0], result=t:0, execution=invocation(writesStorage=${writesStorage}, failure="${failure}")), permissionScope=null)`;
    const statement = { ...site, kind: "assign", step: null, place: 0, value: { kind: "unary", operation: selected, operand: placeOperand } };
    roundtrip({ ...emptyValue, blocks: [{ ...site, id: 0, statements: [statement], terminator }] },
      document("", "", "", `MirBlock(${siteText}, id=b:0, statements=[assign(${siteText}, place=p:0, value=unary(operation=${selectedText}, operand=${operandText}), step=null)], terminator=unreachable(${siteText}))`),
      `invocation execution ${writesStorage} ${failure}`);
  }
  for (const activation of ["at-creation", "when-first-driven"]) {
    const selected = { decision: { ...application, activation }, activation: null };
    const selectedText = `ResolvedCallee(decision=${applicationText.replace("result=t:0, activation=null", `result=t:0, activation="${activation}"`)}, activation=null)`;
    const call = { ...site, kind: "call", step: null, callee: { kind: "direct", resolution: selected }, receiver: null,
      arguments: [], destination: null, next: 0, unwind: { kind: "escape" } };
    roundtrip({ ...emptyValue, blocks: [{ ...site, id: 0, statements: [], terminator: call }] }, document("", "", "",
      `MirBlock(${siteText}, id=b:0, statements=[], terminator=call(${siteText}, callee=direct(resolution=${selectedText}), receiver=null, arguments=[], destination=null, next=b:0, unwind=escape(), step=null))`),
      `handle activation ${activation}`);
  }
});

test("MIR 100000-place parent chain prints, parses, type-checks and reaches its real terminal operand without recursion", () => {
  const base = parsedBody();
  const context = sourceContext(base);
  const count = 100000;
  const local = { id: identities.localId(0), storage: identities.tyId(5), role: { kind: "temporary" }, mode: "local", source: null, origin: base.blocks[0].origin };
  const places = [{ id: identities.placeId(0), storage: identities.tyId(5), base: { kind: "local", local: local.id }, origin: local.origin }];
  const texts = [`MirPlace(id=p:0, base=local(local=l:0), storage=t:5, origin=${originText})`];
  for (let position = 1; position <= count; position += 1) {
    places.push({ id: identities.placeId(position), storage: identities.tyId(5), origin: local.origin,
      base: { kind: "place", place: identities.placeId(position - 1), projection: { kind: "element", index: 0 }, tir: nodeRef } });
    texts.push(`MirPlace(id=p:${position}, base=place(place=p:${position - 1}, projection=element(index=0), tir=${nodeText}), storage=t:5, origin=${originText})`);
  }
  const statements = [{ ...site, kind: "storage-live", local: local.id }, { ...site, kind: "assign", step: null, place: places[0].id,
    value: { kind: "use", operand: { kind: "place", place: identities.placeId(count) } } }];
  const body = { ...base, locals: [local], places, blocks: [{ ...base.blocks[0], statements }] };
  const text = document(`MirLocal(id=l:0, storage=t:5, role=temporary(), mode="local", source=null, origin=${originText})`, "", texts.join(", "),
    `MirBlock(${siteText}, id=b:0, statements=[storage-live(${siteText}, local=l:0), assign(${siteText}, place=p:0, value=use(operand=place(place=p:100000)), step=null)], terminator=return(${returnSiteText}, value=null))`, undefined, undefined, entryText);
  roundtrip(body, text, "complete 100000-level arena-reference chain");
  const preparation = 12 + 3 * body.locals.length + 2 * places.length;
  const recursiveType = { ...context, limits: { maximumWork: context.limits.maximumWork + preparation },
    types: { ...context.types, terms: [...context.types.terms, { kind: "array", element: identities.tyId(5), readonly: false }] } };
  same(verified(body, recursiveType), [], "complete deep verified vector including actual live tail operand");
});

test("MIR genuine sparse caller values and declared inline component cycles fail with their exact paths", () => {
  const base = parsedBody();
  const sparse = { ...base, locals: new Array(1) };
  assert.throws(() => product.printMir(sparse), { name: "TypeError", message: "Sparse MIR value at $.locals[0]" });
  assert.throws(() => product.printMir({ ...base, locals: [null] }),
    { name: "TypeError", message: "Sparse MIR value at $.locals[0]" });
  const component = { root: { kind: "body", value: { body: base.body, node: identities.nodeId(0) } }, path: [] };
  component.path.push({ kind: "sum-arm", family: { origin: "authored", component, parameters: [], roles: [] }, index: 0 });
  const conversion = { decision: { kind: "selected", operation: { kind: "conversion", from: identities.tyId(0), to: identities.tyId(0),
    embedding: { kind: "conversion", conversion: "literal-fit", proof: { steps: [{ from: component, to: component, rule: "literal-fit", premises: [] }], conclusion: 0 }, check: { kind: "none" } } },
  operands: [identities.tyId(0)], result: identities.tyId(0), execution: { kind: "pure" } }, permissionScope: null };
  const cyclic = { ...base, blocks: [{ ...base.blocks[0], statements: [{ ...site, kind: "assign", step: null, place: identities.placeId(0),
    value: { kind: "convert", operation: conversion, operand: { kind: "constant", constant: identities.constId(0) }, to: identities.tyId(0) } }] }] };
  assert.throws(() => product.printMir(cyclic), { name: "TypeError",
    message: "Cyclic MIR value at $.blocks[0].statements[0].value.operation.decision.operation.embedding.proof.steps[0].from.path[0].family.component" });
  assert.throws(() => verified(cyclic, sourceContext(base)), { name: "TypeError",
    message: "Cyclic MIR value at $.blocks[0].statements[0].value.operation.decision.operation.embedding.proof.steps[0].from.path[0].family.component" });
  component.path.length = 0;
  component.path.length = 1;
  assert.throws(() => product.printMir(cyclic), { name: "TypeError",
    message: "Sparse MIR value at $.blocks[0].statements[0].value.operation.decision.operation.embedding.proof.steps[0].from.path[0]" });
  assert.throws(() => verified(cyclic, sourceContext(base)), { name: "TypeError",
    message: "Sparse MIR value at $.blocks[0].statements[0].value.operation.decision.operation.embedding.proof.steps[0].from.path[0]" });
  const actualText = product.printMir(base);
  const expectedText = document("", "", "", simpleBlockText, undefined, undefined, entryText);
  comparison(actualText, expectedText, actualText === expectedText, "caller defects leave no hidden printer state");
  same(verified(base, sourceContext(base)), [], "caller defects leave no hidden verification state");
});

test("MIR missing total terminator remains a parser shape case, never a fabricated typed verifier input", () => {
  const text = document("", "", "", `MirBlock(${siteText}, id=b:0, statements=[])`);
  const at = text.indexOf("statements=[]") + "statements=[]".length;
  invalidText(text, at, [","], ")");
});

for (const [token, relativeOffset, expected, found] of [
  ["-", 1, ["number"], ")"], ["01", 1, ["number"], "1"], ["1.", 2, ["fraction digit"], ")"],
  ["1e", 2, ["exponent digit"], ")"], ["1E+", 3, ["exponent digit"], ")"], ["1e-", 3, ["exponent digit"], ")"],
  ["1x", 1, ["number"], "x"], ["Nan", 2, ["NaN"], "n"], ["+Inf", 4, ["+Infinity"], ")"],
  ["-Infinityx", 9, ["-Infinity"], "x"], ['"1"', 0, ["number"], '"'], ['"\\q"', 0, ["number"], '"'],
  ["true", 0, ["number"], "t"], ["false", 0, ["number"], "f"],
]) {
  test(`MIR numeric token ${token} reports its complete first lexical or type error`, () => {
    const prefix = emptyText.slice(0, emptyText.lastIndexOf("t:0") + 2);
    invalidText(`${prefix}${token})\n`, prefix.length + relativeOffset, expected, found);
  });
}

test("MIR JSON strings preserve every escape and reject complete lexical/type failures", () => {
  const value = { kind: "string", value: '"\\/\b\f\n\r\t\u0000\uD800' };
  const literal = 'string(value="\\\"\\\\\\/\\b\\f\\n\\r\\t\\u0000\\uD800")';
  const text = document("", `MirConstant(id=c:0, type=t:0, value=literal(value=${literal}))`, "", "");
  const parsed = product.parseMir(text);
  same(parsed, { kind: "parsed", value: { ...emptyValue, constants: [{ id: 0, type: 0, value: { kind: "literal", value } }] } }, "complete escaped string value");
  const prefix = 'MirBody(body=body:"';
  invalidText(`${prefix}\\u12x4")`, prefix.length, ["four hexadecimal escape digits"], "\\");
  invalidText(`${prefix}\n")`, prefix.length, ["escaped string character"], "\n");
  invalidText(`${prefix}unterminated`, prefix.length + "unterminated".length, ['"'], null);
  invalidText("MirBody(body=body:true)", "MirBody(body=body:".length, ["string"], "t");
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

test("MIR actual fresh public declarations accept wire, verification and control ports and reject the removed forms", () => {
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
import { encodePackageId, encodeModuleId, encodeDefId, encodeBodyId, nodeId, blockId, tyId, sigId } from "./ids/index.js";
import type { MirBody, MirVerificationContext, PrintMir, ParseMir, VerifyMir } from "./ir-mir/contract.js";
import type { TirBody } from "./ir-tir/contract.js";
import type { TypeTable } from "./ir-types/contract.js";
const module = encodeModuleId({ package: encodePackageId("p"), path: "m" });
const definition = encodeDefId({ module, segments: [{ name: "run", ordinal: 0 }] });
const identity = encodeBodyId({ owner: definition, role: "function", ordinal: 0 });
const origin = { module, start: 0, length: 0, derived: [] };
const root = { id: nodeId(0), origin, parent: null, flags: [], loc: { pos: 0, end: 0 } };
const bindings = { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] };
const source: TirBody = { body: identity, owner: definition, bindings: { kind: "parametric" }, lexicalBindings: bindings,
  dependence: "parametric", signature: sigId(0), completion: tyId(0), yielded: null, sent: null, params: [], locals: [],
  root: { ...root, kind: "Block", multiLine: false, tsonic: null, statements: { loc: root.loc, nodes: [
    { ...root, id: nodeId(1), parent: nodeId(0), kind: "ReturnStatement", expression: null, tsonic: null }] } },
  nestedBodies: [], captures: [], scopes: [{ node: nodeId(0), parent: null, attributes: [] }], evidence: [], reachesEnd: null, asynchronous: false, generator: false };
const types: TypeTable = { terms: [{ kind: "intrinsic", intrinsic: "void" }], signatures: [{ id: sigId(0), declaration: definition,
  owner: null, composition: null, kind: "call", typeParameters: [], receiver: null, parameters: [], result: tyId(0) }] };
export const body: MirBody = { body: identity, bindings: { kind: "parametric" }, entries: [{ provided: 0, block: blockId(0) }],
  locals: [], constants: [], places: [], result: tyId(0),
  blocks: [{ origin, tir: { body: identity, node: nodeId(0) }, id: blockId(0), statements: [],
    terminator: { origin, tir: { body: identity, node: nodeId(1) }, kind: "return", value: null } }] };
declare const selectedNativeFacts: MirVerificationContext["selectedNativeFacts"];
export const context: MirVerificationContext = { selectedNativeFacts, limits: { maximumWork: 0 }, requiredEntries: [0], source, bodyOf: () => null, types, bodyOwner: selected => selected === identity ? definition : null,
  declarationOf: selected => selected === definition ? {
  scope: { classParameters: [], methodParameters: [], capturedParameters: [], selfOwners: [] }, parameterCount: 0, endpoints: [], family: null } : null };
const visit: import("./ir-mir/contract.js").VisitMirControlEdges = Mir.visitMirControlEdges;
const ports: readonly [PrintMir, ParseMir, VerifyMir] = [Mir.printMir, Mir.parseMir, Mir.verifyMir];
void visit(body.blocks[0]!.terminator, { kind: "targets", admit: () => null, visit: target => { void target; return null; } });
void ports; void Mir.parseMir(Mir.printMir(body)); void Mir.verifyMir(body, context);
`);
  const expected = [];
  const files = [positive];
  const oldCall = 'verifyMir(body, context.source, () => context.types.terms[0], () => context.types.signatures[0]);';
  const legacy = resolve(stage, "removed-call.mts");
  writeFileSync(legacy, `import { verifyMir } from "./ir-mir/index.js";\nimport { body, context } from "./positive.mjs";\n${oldCall}\n`);
  files.push(legacy);
  expected.push({ file: "removed-call.mts", line: 3, column: oldCall.indexOf("() =>") + 1, code: 2554 });
  const dropped = "dropped-edge-stop.mts";
  writeFileSync(resolve(stage, dropped), `import type { MirControlProjection } from "./ir-mir/contract.js";\nconst wrong: Extract<MirControlProjection<{ readonly kind: "stopped" }>, { kind: "edges" }>["visit"] = () => {};\nvoid wrong;\n`);
  files.push(resolve(stage, dropped));
  expected.push({ file: dropped, line: 2, column: 7, code: 2322 });
  for (const rule of ["block-terminator-total", "unwind-cleanup-complete", "suspension-return-cleanup", "effect-path-exact", "rvalue-effect-free"]) {
    const file = `removed-${rule}.mts`;
    writeFileSync(resolve(stage, file), `import type { MirRule } from "./ir-mir/contract.js";\nconst wrong: MirRule = ${JSON.stringify(rule)};\nvoid wrong;\n`);
    files.push(resolve(stage, file));
    expected.push({ file, line: 2, column: 7, code: 2322 });
  }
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
