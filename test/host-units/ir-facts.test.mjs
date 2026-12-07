import { analyzeProjectedCellInput, projectedCellInput, verificationAccount, completeVerification, conditionRefusal, verificationStops } from "./fixtures/facts-verification.mjs";
import { nativeFactsFixture } from "./fixtures/native-facts.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { Session } from "node:inspector";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { inspect, isDeepStrictEqual } from "node:util";
import { deserialize, serialize } from "node:v8";
import test from "node:test";
import { checkCoverage } from "../architecture/host/coverage.mjs";
import { hostCatalogue } from "../architecture/host/catalogue.mjs";
import { parseSources } from "../architecture/host/import-graph.mjs";
import { compileIsolated, isolationDeps } from "../architecture/host/isolation.mjs";
import { runCase } from "../host-cases/case.mjs";
import { signatureRequestKey } from "../../packages/host/dist/ir-types/index.js";
import { checkCapturedFieldRefinement, checkCopiedFieldSampleTiming, checkDisjunctiveFieldProofs, checkFieldStoreAcrossCall,
  checkNativeCountedLoopProofs, checkNativeFieldRefinement, checkOrderedRefinementProofs, checkParenthesizedCountedProofs,
  checkRefinementClaimRoles, checkSavedExtentReceivers, checkSavedLocalRefinementGuard } from "./fixtures/native-refinement-proofs.mjs";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const sourceNames = ["index", "print", "parse", "summary-key", "escape-key", "summary-equals", "conditions", "apply-summary", "apply-values", "apply-initialization", "verify-observations", "verify-facts", "verify-suspension", "verify-relations", "verify-cells", "verify-summary", "verify-metadata", "verify-dependencies", "execution-entry", "binding-inputs", "mir-point", "verification", "verify-bindings", "verify-body-nodes", "verify-field-input", "verify-initialization", "verify-liveness", "verify-position", "bounds-rechecks", "counted-guard", "counted-loops", "field-refinements"];
const sourceFiles = ["contract", "conditions-data", "initialization-data", "cells-data", "relations-data", "arena-data", "summary-data", "application-data", "dependency-data", ...sourceNames].map(name => `packages/host/src/ir-facts/${name}.ts`);
const hash = text => createHash("sha256").update(text).digest("hex");
const sourceHashes = sourceFiles.map(path => [path, hash(readFileSync(resolve(repository, path)))]);
const equal = (actual, expected, label, evidence) => {
  const matches = isDeepStrictEqual(actual, expected);
  let message = label;
  if (!matches) {
    const root = resolve(repository, ".analysis/ir-facts-comparisons", String(process.pid));
    mkdirSync(root, { recursive: true });
    const directory = mkdtempSync(resolve(root, `${hash(label)}-`));
    for (const [name, value] of [["actual", actual], ["expected", expected], ...(evidence === undefined ? [] : [["context", evidence]])]) {
      writeFileSync(resolve(directory, `${name}.bin`), serialize(value));
      writeFileSync(resolve(directory, `${name}.txt`), inspect(value, { depth: null, maxArrayLength: Infinity, maxStringLength: Infinity, compact: false }));
    }
    message = `${label}; complete actual: ${resolve(directory, "actual.bin")}; complete expected: ${resolve(directory, "expected.bin")}; readable values: ${directory}${evidence === undefined ? "" : "; full context: context.bin and context.txt"}`;
  }
  assert.equal(matches, true, message);
};
const clone = value => structuredClone(value);
const emptyBindings = () => ({ classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] });
const parametric = () => ({ kind: "parametric" });
const emptyScope = () => ({ classParameters: [], methodParameters: [], capturedParameters: [], selfOwners: [] });
const detail = value => [{ kind: "text", value }];
const violation = (rule, site, value) => ({ rule, site, detail: detail(value) });
const finiteLimits = () => ({ maximumProjectionDepth: 1000000,
  maximumOriginAlternatives: 1000000, maximumConditionAlternatives: 1000000, maximumRelationalRecordsPerBody: 1000000, maximumRelationalReferencesPerBody: 1000000 });

test("ir-facts: all current actual emitted ports, full closed logic and fresh declarations", async suite => {
  assert.equal(typeof process.env.TSONIC_TEST_ADMISSION, "string", "the complete unit is admitted in its bounded aggregate group");
  const inspector = new Session();
  inspector.connect();
  const post = (method, parameters = {}) => new Promise((done, reject) => inspector.post(method, parameters,
    (error, result) => error === null ? done(result) : reject(error)));
  await post("Debugger.enable"); await post("Profiler.enable");
  await post("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
  suite.after(async () => { await post("Profiler.stopPreciseCoverage"); inspector.disconnect(); });
  const product = await import("../../packages/host/dist/ir-facts/index.js");

  await suite.test("whole fresh strict declaration isolation and genuine readonly consumers", verifyFreshDeclarations);
  await suite.test("counted-loop facts bind the actual placed initializer, counter and checked array receiver", checkNativeCountedLoopProofs);
  await suite.test("counted-loop facts use the actual saved array, not the source slot or a previous iteration", checkSavedExtentReceivers);
  await suite.test("a selected field proof survives a read-only call and records the actual interfering write call", checkNativeFieldRefinement);
  await suite.test("a placed captured field write preserves only the independently guarded cell", checkCapturedFieldRefinement);
  await suite.test("an actual sibling guard cannot prove presence of the saved nullable local", checkSavedLocalRefinementGuard);
  await suite.test("copied receivers distinguish older field samples from later field invalidations", checkCopiedFieldSampleTiming);
  await suite.test("an ordered field store uses its saved receiver across the actual call effect", checkFieldStoreAcrossCall);
  await suite.test("an actual constructor receiver-field transfer separates the normal and unwind exits", async () => {
    const { checkReceiverFieldExits } = await import("./projected-cell-exits.cases.mjs");
    await checkReceiverFieldExits();
  });
  await suite.test("an actual parameter-property store reads only its independently retained formal", async () => {
    const { checkPlacedFormalRead } = await import("./projected-cell-exits.cases.mjs");
    await checkPlacedFormalRead();
  });
  await suite.test("a returned construction transfers only its own actual receiver contents", async () => {
    const { checkReturnedConstructionField } = await import("./projected-cell-exits.cases.mjs");
    await checkReturnedConstructionField();
  });
  await suite.test("projected exits authenticate the actual result, placed/direct calls and both paid verification frontiers", async () => {
    const { loadFrontFixture } = await import("./fixtures/front/checked-module.mjs");
    const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
    const { accountFailure, createAccount } = await import("../../packages/host/dist/dataflow/index.js");
    const { InvocationAccount } = await import("../../packages/host/dist/dataflow/account.js");
    const { plainCallSummary, summaryKey } = await import("../../packages/host/dist/ir-facts/summary-key.js");
    const { verifyCells, verifyProjectedCellContents } = await import("../../packages/host/dist/ir-facts/verify-cells.js");
    const fixture = await loadFrontFixture();
    const input = await projectedCellInput(fixture, "if (choice) throw choice; item.flag = choice;",
      "let item:Box; item = make(choice); const placed = make();",
      { formal: "choice:boolean = false", result: "item.flag !== placed.flag" });
    const { actual } = await analyzeProjectedCellInput(input);
    const context = actual.verification;
    const summaryRows = [];
    for (const answer of actual.summaries.values()) {
      const selected = answer.value;
      if (selected.kind === "error" || selected.key.kind !== "body" || selected.completionCells.length === 0) continue;
      const { key, arena, completionCells } = selected;
      const owner = { kind: "summary", key };
      const proof = context.projectedExitOf(owner);
      assert.equal(proof?.length > 0, true);
      const parsed = product.parseSummary(product.printSummary(selected));
      assert.equal(parsed.kind, "parsed");
      const candidate = parsed.value;
      const verify = (value, independent = context) => completeVerification(product.verifySummary(value, independent,
        { account: verificationAccount(), conditionRefusal }));
      assert.deepEqual(verify(candidate), []);
      const outer = (value, account) => {
        let opened = null;
        let rowsRead = 0;
        const rows = value.contentsOnReturn.slice();
        for (let index = 0; index < rows.length; index += 1) {
          const row = rows[index];
          Object.defineProperty(rows, index, { get() { rowsRead += 1; return row; } });
        }
        const candidate = { ...value, get contentsOnReturn() {
          const { work, entries } = InvocationAccount.stateOf(account);
          opened ??= { work, entries };
          return rows;
        } };
        const result = product.verifySummary(candidate, context, { account, conditionRefusal });
        return { result, opened, rowsRead };
      };
      const complete = outer(candidate, verificationAccount());
      assert.deepEqual(completeVerification(complete.result), []);
      assert.equal(complete.rowsRead > 0, true);
      const missing = { ...candidate, contentsOnReturn: [] };
      const refused = outer(missing, verificationAccount());
      assert.equal(completeVerification(refused.result).some(row => row.rule === "summary-finite"), true);
      for (const [value, opened, limits, dimension] of [
        [candidate, complete.opened, { ...input.limits.dataflow, maximumWork: complete.opened.work }, "work"],
        [missing, refused.opened, { ...input.limits.dataflow, maximumResultEntries: refused.opened.entries }, "result-entries"],
      ]) {
        const account = createAccount(limits);
        const stopped = outer(value, account);
        assert.deepEqual(stopped.opened, opened);
        assert.equal(stopped.rowsRead, 0);
        assert.equal(stopped.result === accountFailure(account), true);
        assert.equal(stopped.result.dimension, dimension);
        assert.equal("violations" in stopped.result, false);
        const sticky = outer(value, account);
        assert.equal(sticky.result === stopped.result, true);
        assert.equal(sticky.opened, null);
      }
      const whole = account => verifyCells(candidate.arena, owner, context, account);
      assert.deepEqual(completeVerification(whole(verificationAccount())), []);
      verificationStops(whole);
      const cell = completionCells[0].cell;
      const expected = proof.find(row => row.row.id === cell);
      assert.equal(expected?.row.role.anchor.kind, "completion");
      assert.equal(expected.row.role.anchor.exit, "return");
      const absentResult = { ...candidate, arena: { ...candidate.arena, origins: candidate.arena.origins.map(row =>
        row.id === candidate.result ? { ...row, includesAbsence: true } : row) } };
      assert.equal(verify(absentResult).some(row =>
        row.rule === "summary-finite" && row.site.kind === "cell" && row.site.cell === cell), true);
      const contents = (value, account) => {
        const violations = [];
        const stop = verifyProjectedCellContents(value.arena, owner, proof, value.contentsOnReturn, value.contentsOnUnwind,
          value, violations, context, account);
        return stop ?? { kind: "complete", violations };
      };
      assert.deepEqual(completeVerification(contents(candidate, verificationAccount())), []);
      verificationStops(account => contents(candidate, account));
      for (const changed of [
        { ...candidate, returns: false },
        { ...candidate, contentsOnReturn: [] },
        { ...candidate, contentsOnUnwind: candidate.contentsOnReturn },
        { ...candidate, completionCells: [...candidate.completionCells, candidate.completionCells[0]] },
      ]) {
        const findings = verify(changed);
        assert.equal(findings.some(row => row.rule === "summary-finite" && row.site.kind === "cell" && row.site.cell === cell), true);
        verificationStops(account => contents(changed, account));
      }
      assert.equal(verify(candidate, { ...context, projectedExitOf: () => null }).some(row =>
        row.rule === "summary-finite" && row.site.kind === "cell" && row.site.cell === cell), true);
      if (arena.cells[cell].occurrence.source.kind === "write") summaryRows.push(selected);
    }
    assert.deepEqual(summaryRows.map(row => row.key.execution.provided).sort(), [0, 1]);
    const found = new Set();
    let paidBodyExit = false;
    for (const selected of actual.facts.values()) {
      const owner = { kind: "body", execution: selected.execution };
      const proof = context.projectedExitOf(owner);
      if (proof === null || !proof.some(entry => entry.row.role.anchor.kind === "held")) continue;
      const graph = context.mirBody(selected.execution.instance);
      assert.equal(graph === null, false);
      const parsed = product.parseFacts(product.printFacts(selected));
      assert.equal(parsed.kind, "parsed");
      assert.deepEqual(completeVerification(product.verifyFacts(parsed.value, graph, context, verificationAccount())), []);
      if (!paidBodyExit && proof.some(row => row.onReturn !== null) && parsed.value.origins.exitContents.onReturn.length !== 0) {
        const outer = (missing, account) => {
          const value = parsed.value;
          const exits = value.origins.exitContents;
          const rows = missing ? [] : exits.onReturn.slice();
          let opened = null;
          let rowsRead = 0;
          for (let index = 0; index < rows.length; index += 1) {
            const row = rows[index];
            Object.defineProperty(rows, index, { get() { rowsRead += 1; return row; } });
          }
          const origins = { ...value.origins, get exitContents() {
            const { work, entries } = InvocationAccount.stateOf(account);
            opened ??= { work, entries };
            return { onReturn: rows, onUnwind: exits.onUnwind };
          } };
          return { result: product.verifyFacts({ ...value, origins }, graph, context, account), opened, rowsRead };
        };
        const complete = outer(false, verificationAccount());
        assert.deepEqual(completeVerification(complete.result), []);
        assert.equal(complete.rowsRead > 0, true);
        const omitted = outer(true, verificationAccount());
        assert.equal(completeVerification(omitted.result).some(row => row.rule === "cell-role-resolves"
          && row.site.kind === "cell"), true);
        for (const [missing, opened, limits, dimension] of [
          [false, complete.opened, { ...input.limits.dataflow, maximumWork: complete.opened.work + 1 }, "work"],
          [true, omitted.opened, { ...input.limits.dataflow, maximumResultEntries: omitted.opened.entries }, "result-entries"],
        ]) {
          const account = createAccount(limits);
          const cut = outer(missing, account);
          assert.deepEqual(cut.opened, opened);
          assert.equal(cut.rowsRead, 0);
          assert.equal(cut.result === accountFailure(account), true);
          assert.equal(cut.result.dimension, dimension);
          assert.equal("violations" in cut.result, false);
          const sticky = outer(missing, account);
          assert.equal(sticky.result === cut.result, true);
          assert.equal(sticky.opened, null);
        }
        paidBodyExit = true;
      }
      const whole = account => verifyCells(parsed.value.arena, owner, context, account);
      assert.deepEqual(completeVerification(whole(verificationAccount())), []);
      verificationStops(whole);
      for (const { row } of proof) {
        if (row.role.anchor.kind !== "held") continue;
        assert.equal(row.occurrence.source.kind, "application");
        const call = graph.blocks[row.occurrence.point.block].terminator;
        assert.equal(call.kind, "call");
        found.add(call.callee.kind);
        const key = row.occurrence.source.summary;
        const independent = context.summaryOf(key);
        const peer = summaryRows.find(value => summaryKey(value.key) !== summaryKey(key));
        assert.equal(independent === null || peer === undefined, false);
        for (const [selectedSummary, expected] of [[independent, independent], [peer, null], [null, null]]) {
          const verifier = { ...context, summaryOf: offered => {
            assert.equal(summaryKey(offered), summaryKey(key));
            return selectedSummary;
          } };
          const run = account => plainCallSummary(call, verifier, account);
          const result = run(verificationAccount());
          assert.equal(result.kind, "complete");
          assert.equal(result.value === expected, true);
          verificationStops(run);
        }
      }
    }
    assert.equal(paidBodyExit, true);
    assert.equal(found.has("direct") && found.has("body"), true);
    const constructedInput = analysisInput(fixture, "sdk-minimal", `
      class Base { constructor(value:boolean = true) {} }
      export function omitted():Base { return new Base(); }
    `, ["omitted"]);
    const { actual: constructed } = await analyzeProjectedCellInput(constructedInput);
    const notApplications = new Set();
    for (const graph of constructed.mir.values()) for (const { terminator: call } of graph.blocks) {
      if (call.kind !== "call" || call.receiver === null || (call.callee.kind !== "body" && call.callee.kind !== "construction")) continue;
      notApplications.add(call.callee.kind);
      if (call.callee.kind === "body") {
        const target = constructed.verification.summaryOf({ kind: "body", execution: { instance: call.callee.instance, provided: 0 } });
        assert.notEqual(target, null);
        assert.equal(plainCallSummary(call, constructed.verification, verificationAccount()).value === target, true);
      }
      const independent = { ...constructed.verification, tirBody: () => null,
        summaryOf: () => assert.fail("A construction or missing placed owner must not look up a body summary.") };
      const run = account => plainCallSummary(call, independent, account);
      assert.deepEqual(run(verificationAccount()), { kind: "complete", value: null });
      verificationStops(run);
    }
    assert.equal(notApplications.has("construction") && notApplications.has("body"), true);
  });
  await suite.test("Facts and Summary transport the actual captured value of a placed string field default", async () => {
    const { loadFrontFixture } = await import("./fixtures/front/checked-module.mjs");
    const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
    const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
    const { executionKey } = await import("../../packages/host/dist/ir-types/index.js");
    const fixture = await loadFrontFixture();
    for (const optional of [true, false]) {
      const input = analysisInput(fixture, "sdk-minimal", `
        export function read(input: { seed: string; value${optional ? "?" : ""}: string }): string {
          const { seed, value = seed } = input;
          return value;
        }
      `, ["read"]);
      const result = analyzeHostProgram(input);
      assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
      const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
      const body = chapter.bodies.find(row => row.kind === "selected" && row.instance.body.includes(";read];function;0]"));
      const [facts] = body.facts;
      const summary = result.value.index.summaries.find(row => row.key.kind === "body"
        && executionKey(row.key.execution) === executionKey(facts.execution));
      const [activation] = facts.origins.activations;
      const calls = body.mir.blocks.map(row => row.terminator).filter(row => row.kind === "call");
      assert.equal(calls.length, optional ? 1 : 0);
      assert.equal(facts.origins.activations.length, optional ? 1 : 0);
      const transports = [
        [facts, product.printFacts, product.parseFacts, optional ? "parameter" : null],
        [summary, product.printSummary, product.parseSummary, null],
      ];
      if (optional) {
        const [call] = calls;
        assert.equal(call.callee.kind, "body");
        assert.equal(call.callee.captures[0].capture, "captured-value");
        assert.equal(body.mir.blocks[activation.point.block].terminator === call, true);
        const child = result.value.index.summaries.find(row => row.key.kind === "body"
          && executionKey(row.key.execution) === executionKey({ instance: call.callee.instance, provided: 0 }));
        assert.ok(child);
        transports.push([child, product.printSummary, product.parseSummary, "capture"]);
      }
      for (const [value, print, parse, role] of transports) {
        const contexts = value.arena.contexts.filter(row => row.captures.length !== 0);
        assert.equal(contexts.length, role === null ? 0 : 1);
        const printed = print(value);
        if (role !== null) {
          const [context] = contexts;
          if (value === facts) assert.equal(context.id, activation.context);
          assert.equal(context.captures.length, 1);
          const [capture] = context.captures;
          assert.deepEqual(Object.keys(capture).sort(), ["index", "origins"]);
          assert.equal(capture.index, 0);
          const origins = value.arena.origins[capture.origins];
          assert.deepEqual([origins.kind, origins.includesAbsence, origins.producers.length], ["complete", false, 1]);
          const producer = value.arena.producers[value.arena.boundProducers[origins.producers[0]].producer];
          assert.deepEqual([producer.kind, producer.index], [role, 0]);
          if (role === "parameter") {
            const path = value.arena.projections[producer.path];
            assert.deepEqual([path.parent, path.projection.kind, path.projection.member.decision.key],
              [null, "field", { kind: "text", value: "seed" }]);
          } else assert.equal(producer.path, null);
          assert.equal(printed.includes(`CapturedValue(index=0, origins=origins:${capture.origins})`), true);
        } else assert.equal(printed.includes("CapturedValue("), false);
        const parsed = parse(printed);
        assert.equal(parsed.kind, "parsed");
        equal(parsed.value, value, "produced capture context roundtrips in its own exact arena");
      }
    }
  });
  await suite.test("logical cells reject copied captures and absent declared capture slots", async () => {
    const { loadFrontFixture } = await import("./fixtures/front/checked-module.mjs");
    const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
    const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
    const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
    const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
    const { analyzeTypedSource } = await import("../../packages/host/dist/pipeline/analysis-barrier.js");
    const input = analysisInput(await loadFrontFixture(), "es5", `
      export function run(left: boolean): boolean {
        let current: boolean = left;
        const saved = left;
        const output = saved === current;
        return output && isNaN(0);
      }
    `, ["run"]);
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
    const account = createAccount(input.limits.dataflow);
    const typed = typeSourceBarrier(input, captured.value, account);
    assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
    const analyzed = analyzeTypedSource(input, typed.value, account);
    assert.equal(analyzed.kind, "ok", JSON.stringify(analyzed.diagnostics));
    const { facts, verification } = analyzed.value;
    const nested = [...facts.values()].find(row => verification.tirBody(row.execution.instance).root.kind === "BinaryExpression");
    assert.ok(nested);
    const { execution } = nested;
    const tir = verification.tirBody(execution.instance);
    const mir = verification.mirBody(execution.instance);
    assert.deepEqual(tir.captures.map(row => row.capture), ["captured-value", "captured-location"]);
    assert.equal(nested.arena.cells.length, 1);
    const [cell] = nested.arena.cells;
    assert.deepEqual(cell.role, { kind: "capture", index: 1 });
    assert.equal(cell.occurrence.kind, "entry");
    assert.equal(mir.locals[cell.occurrence.local].mode, "captured-location");
    const verifyFacts = value => completeVerification(product.verifyFacts(value, mir, verification, verificationAccount()));
    assert.deepEqual(verifyFacts(nested), []);
    const copied = { ...nested, arena: { ...nested.arena, cells: [{ ...cell, role: { kind: "capture", index: 0 } }] } };
    assert.deepEqual(verifyFacts(copied), [violation("cell-role-resolves",
      { kind: "cell", owner: { kind: "body", execution }, cell: cell.id }, "A copied capture has no incoming caller cell.")]);

    assert.equal(typed.value.required.declared.size, 1);
    const [ready] = typed.value.required.declared.values();
    const summary = verification.summaryOf({ kind: "declared", execution: ready.execution });
    assert.ok(summary);
    assert.equal(summary.key.kind === "declared" && summary.key.execution === ready.execution, true);
    const source = verification.declarationSourceOf(ready.execution.request.definition);
    assert.equal(source?.kind, "item");
    assert.equal(captured.value.checked.nodeOf(source)?.name.text, "isNaN");
    assert.deepEqual(verification.declaredInputsOf(summary.key), { implicitReceiver: false, captures: 0 });
    assert.equal(verification.declaredInputsOf({ kind: "declared", execution: { ...ready.execution, provided: 0 } }), null);
    assert.deepEqual(summary.arena.cells, []);
    const verifySummary = value => completeVerification(product.verifySummary(value, verification,
      { account: verificationAccount(), conditionRefusal }));
    assert.deepEqual(verifySummary(summary), []);
    const absent = { ...summary, arena: { ...summary.arena, cells: [
      { id: 0, role: { kind: "capture", index: 0 }, occurrence: { kind: "declared", at: { kind: "node", node: source } }, lifetimes: [] },
    ] } };
    assert.deepEqual(verifySummary(absent), [violation("summary-finite",
      { kind: "cell", owner: { kind: "summary", key: summary.key }, cell: 0 },
      "A formal cell retains the actual receiver, parameter or capture inventory.")]);
  });
  await suite.test("multiple native refinement proofs keep each loop, reaching guard and invalidation in canonical order", checkOrderedRefinementProofs);
  await suite.test("disjunctive native field proof retains each actual guard and the reached invalidation", checkDisjunctiveFieldProofs);
  await suite.test("parenthesized counted operands preserve the actual range and require the same array extent", checkParenthesizedCountedProofs);
  await suite.test("a refinement claim needs an actual selected narrowing or index proof role", checkRefinementClaimRoles);

  await suite.test("a reached nested field effect uses only the exact selected caller correspondence", async () => {
    const { accountFailure, chargeWork, createAccount, remainingWork } = await import("../../packages/host/dist/dataflow/index.js");
    const { loadFrontFixture } = await import("./fixtures/front/checked-module.mjs");
    const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
    const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
    const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
    const input = analysisInput(await loadFrontFixture(), "sdk-minimal", `
      function write(formal: { other: boolean; child: { flag: boolean } | null }): void {
        if (formal.child !== null) formal.child.flag = false;
      }
      export function read(caller: { child: null | { flag: boolean }; other: boolean }): boolean {
        if (caller.child !== null) { write(caller); return caller.child.flag; }
        return false;
      }
    `, ["read"]);
    const result = analyzeHostProgram(input);
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const published = chapter.bodies.find(row => row.kind === "selected" && row.instance.body.includes(";read];function;0]"));
    const call = published.mir.blocks.find(row => row.terminator.kind === "call").terminator;
    const [mapping] = call.callee.resolution.decision.parameters;
    assert.equal(mapping.kind, "reference-argument");
    const summary = result.value.index.summaries.find(row => row.key.kind === "body"
      && row.key.execution.instance.body === call.callee.resolution.activation.body);
    const [leaf] = summary.parameters[0].writes.paths;
    const paths = summary.arena.projections;
    const ancestor = paths[leaf].parent;
    const [callerParent, callerLeaf] = mapping.view.fields;
    const captured = captureSourceBarrier(input);
    assert.equal(captured.kind, "ok");
    const bindings = { lexical: published.tir.lexicalBindings,
      scopeOf: definition => captured.value.descriptions.get(definition)?.generics ?? null };
    const shape = selection => [selection.decision.primary, selection.decision.read, selection.decision.write];
    const limits = { maximumWork: 1000, maximumResultEntries: 1000 };
    const account = createAccount(limits);
    const seen = [];
    assert.deepEqual(product.projectCallFields(account, paths, leaf, mapping.view, bindings, row => { seen.push(shape(row)); return null; }),
      { kind: "complete", value: true });
    assert.deepEqual(seen, [[callerParent.caller, callerParent.callerType, null], [callerLeaf.caller, null, callerLeaf.callerType]]);
    const used = limits.maximumWork - remainingWork(account);
    for (const dimension of ["maximumWork", "maximumResultEntries"]) {
      let completed = false;
      for (let cap = 0; cap <= used; cap += 1) {
        const guarded = createAccount({ ...limits, [dimension]: cap });
        const read = [];
        const checkedPaths = [...paths];
        for (const key of [leaf, ancestor]) Object.defineProperty(checkedPaths, key, {
          get() { assert.equal(accountFailure(guarded), null); read.push(key); return paths[key]; },
        });
        const emitted = [];
        const next = product.projectCallFields(guarded, checkedPaths, leaf, mapping.view, bindings, row => {
          assert.equal(accountFailure(guarded), null);
          emitted.push(shape(row));
          return null;
        });
        assert.deepEqual(read, [leaf, ancestor].slice(0, read.length));
        assert.deepEqual(emitted, seen.slice(0, emitted.length));
        if (next.kind === "complete") {
          assert.deepEqual(next, { kind: "complete", value: true });
          assert.deepEqual(emitted, seen);
          completed = true;
          break;
        }
        assert.equal(next, accountFailure(guarded));
      }
      assert.equal(completed, true, dimension);
    }
    const crossed = { ...mapping.view, fields: mapping.view.fields.map((row, position) => position === 1 ? { ...row, parent: null } : row) };
    assert.deepEqual(product.projectCallFields(createAccount(limits), paths, leaf, crossed, bindings, () => null),
      { kind: "complete", value: false });
    const missingScope = { ...bindings, scopeOf: definition => {
      assert.equal(definition, callerParent.caller);
      return null;
    } };
    assert.deepEqual(product.projectCallFields(createAccount(limits), paths, leaf, mapping.view, missingScope,
      () => assert.fail("A caller field without its scope must not be offered.")), { kind: "complete", value: false });
    const scopeAccount = createAccount(limits);
    const scopeCut = { ...bindings, scopeOf: definition => {
      assert.equal(definition, callerParent.caller);
      assert.notEqual(chargeWork(scopeAccount, limits.maximumWork), null);
      return bindings.scopeOf(definition);
    } };
    assert.equal(product.projectCallFields(scopeAccount, paths, leaf, mapping.view, scopeCut,
      () => assert.fail("A stopped scope read must not offer a field.")), accountFailure(scopeAccount));
    const stopped = createAccount(limits);
    const returned = product.projectCallFields(stopped, paths, leaf, mapping.view, bindings, () => chargeWork(stopped, limits.maximumWork));
    assert.equal(returned, accountFailure(stopped));
    const text = product.printFacts(published.facts[0]);
    const decoded = product.parseFacts(text);
    assert.equal(decoded.kind, "parsed");
    assert.equal(product.printFacts(decoded.value), text);
  });

  await suite.test("paid formal transport preserves the original first stop before its actual result key", async () => {
    const { argumentTransportKey } = product;
    const { accountFailure, createAccount, refuseAccount, remainingWork } = await import("../../packages/host/dist/dataflow/index.js");
    const { publicationFixture } = await import("./fixtures/program-publication.mjs");
    const { instance, definition } = publicationFixture();
    const owner = { kind: "body", execution: { instance, provided: 0 } };
    const actual = { kind: "omitted", parameter: definition, parameterIndex: 0, formal: { owner, producer: 0 } };
    const limits = { maximumWork: 10000, maximumResultEntries: 10000 };
    const full = createAccount(limits);
    const eligible = argumentTransportKey(actual, full);
    assert.equal(eligible.kind, "complete");
    assert.notEqual(eligible.value, "");
    assert.deepEqual(argumentTransportKey(null, createAccount({ maximumWork: 0, maximumResultEntries: 0 })), { kind: "complete", value: "" });
    const needed = limits.maximumWork - remainingWork(full);
    const exact = createAccount({ ...limits, maximumWork: needed });
    assert.deepEqual(argumentTransportKey(actual, exact), eligible);
    for (let maximum = 0; maximum < needed; maximum += 1) {
      const account = createAccount({ ...limits, maximumWork: maximum });
      const stopped = argumentTransportKey({ ...actual, get parameter() { assert.fail("A refused formal never reaches the encoder"); } }, account);
      assert.equal(stopped, accountFailure(account));
    }
    const refused = createAccount(limits);
    const original = refuseAccount(refused, conditionRefusal);
    assert.equal(argumentTransportKey(actual, refused), original);
    assert.equal(argumentTransportKey(null, refused), original);
  });
  await suite.test("binding identity admits the actual indexed row and does not open later families on refusal", async () => {
    const { accountFailure, createAccount, refuseAccount, remainingWork } = await import("../../packages/host/dist/dataflow/index.js");
    const { definition } = (await import("./fixtures/program-publication.mjs")).publicationFixture();
    const binding = { kind: "rigid", parameter: definition };
    const needed = 2 + definition.length;
    const limits = { maximumWork: needed, maximumResultEntries: 6 };
    function traced() {
      const reads = [];
      const rows = [];
      Object.defineProperty(rows, 0, { get() { reads.push("class row"); return binding; } });
      const vector = {
        get classBindings() { reads.push("class"); return rows; },
        get methodBindings() { reads.push("method"); return []; },
        get capturedBindings() { reads.push("captured"); return []; },
        get selfBindings() { reads.push("self"); return []; },
      };
      return { reads, vector };
    }
    for (const field of ["maximumWork", "maximumResultEntries"]) {
      for (let maximum = 0; maximum < limits[field]; maximum += 1) {
        const account = createAccount({ ...limits, [field]: maximum });
        const { reads, vector } = traced();
        const stop = product.admitBindingIdentity(vector, account);
        assert.equal(stop, accountFailure(account));
        assert.notEqual(stop, null);
        const expected = field === "maximumWork" ? maximum === 0 ? [] : maximum === 1 ? ["class"] : ["class", "class row"]
          : maximum < 5 ? [] : ["class", "class row"];
        assert.deepEqual(reads, expected);
        assert.equal(product.admitBindingIdentity(vector, account), stop);
        assert.deepEqual(reads, expected);
      }
    }
    const exact = createAccount(limits);
    const successful = traced();
    assert.equal(product.admitBindingIdentity(successful.vector, exact), null);
    assert.equal(remainingWork(exact), 0);
    assert.deepEqual(successful.reads, ["class", "class row", "method", "captured", "self"]);
    const refused = createAccount(limits);
    const original = refuseAccount(refused, conditionRefusal);
    const untouched = traced();
    assert.equal(product.admitBindingIdentity(untouched.vector, refused), original);
    assert.deepEqual(untouched.reads, []);
  });
  const { summaryPositionCases } = await import("./fixtures/facts-summary-position.mjs");
  await summaryPositionCases(suite);
  const { escapeKeyCases } = await import("./fixtures/facts-escape-key.mjs");
  await escapeKeyCases(suite);
  const { activationPointCases } = await import("./fixtures/facts-activation-point.mjs");
  await activationPointCases(suite);
  const { bodyDomainCases } = await import("./fixtures/facts-body-domain.mjs");
  await bodyDomainCases(suite);
  const { sourceScopeCases } = await import("./fixtures/facts-source-scopes.mjs");
  await sourceScopeCases(suite);
  const { localProducerCases } = await import("./fixtures/facts-local-producers.mjs");
  await localProducerCases(suite);
  const { originsUniqueCases } = await import("./fixtures/facts-origins-unique.mjs");
  await originsUniqueCases(suite);
  const { conditionCases } = await import("./fixtures/facts-conditions.mjs");
  await conditionCases(suite);
  const { dependencyInventoryCases } = await import("./fixtures/facts-dependencies.mjs");
  await dependencyInventoryCases(suite);
  const { applyValueCases } = await import("./fixtures/facts-apply-values.mjs");
  await applyValueCases(suite);
  const { applyInitializationCases } = await import("./fixtures/facts-apply-initialization.mjs");
  await applyInitializationCases(suite);
  const { applySummaryCases } = await import("./fixtures/facts-apply-summary.mjs");
  await applySummaryCases(suite);
  const { cellCases } = await import("./fixtures/facts-cells.mjs");
  await cellCases(suite);
  const { bindingTargetKey, relationalOwnerKey } = await import("./fixtures/verification-keys.mjs");
  const ids = await import("../../packages/host/dist/ids/index.js");
  const { observationCases } = await import("./fixtures/facts-observations.mjs");
  await observationCases(suite);
  const packageId = ids.encodePackageId("facts");
  const moduleId = ids.encodeModuleId({ package: packageId, path: "main.ts" });
  const definition = name => ids.encodeDefId({ module: moduleId, segments: [{ name, ordinal: 0 }] });
  const definitions = Object.fromEntries(["f", "callee", "parameter", "capture", "abi32", "abi64", "layout", "field", "other", "missing"].map(name => [name, definition(name)]));
  const body = ids.encodeBodyId({ owner: definitions.f, role: "function", ordinal: 0 });
  const otherBody = ids.encodeBodyId({ owner: definitions.other, role: "function", ordinal: 0 });
  const instance = () => ({ body, bindings: parametric() });
  const execution = () => ({ instance: instance(), provided: 0 });
  const owner = () => ({ kind: "body", execution: execution() });
  const ownerKey = value => ids.encodeKey(relationalOwnerKey(value));
  const targetKey = value => ids.encodeKey(bindingTargetKey(value));
  const callbackKey = (value, parameter) => ids.encodeKey([product.summaryKey(value), parameter]);
  const summaryOwner = key => ({ kind: "summary", key });
  const nodeSite = node => ({ kind: "node", at: { kind: "body", value: { body, node } } });
  const bodySite = () => ({ kind: "execution", execution: execution() });
  const sourceOrigin = (start = 0) => ({ module: moduleId, start, length: 1, derived: [] });
  const header = (id, parent = 0) => ({ id, origin: sourceOrigin(id), parent: id === 0 ? null : parent,
    flags: [], loc: { pos: id, end: id + 1 } });
  const nodeRef = node => ({ body, node });
  const cell = id => ({ id, role: { kind: "detached" },
    occurrence: { kind: "declared", at: { kind: "node", node: { kind: "body", value: nodeRef(1) } } }, lifetimes: [] });
  const itemRef = owner => ({ kind: "item", value: { owner, node: 0 } });
  const signature = (id = 0, parameters = [], receiver = null, declaration = definitions.f) => ({ id, declaration, owner: null,
    composition: null, kind: "call", typeParameters: [], receiver, parameters, result: 1 });
  const arena = () => ({ cells: [], projections: [{ id: 0, parent: null, projection: { kind: "deref" } },
    { id: 1, parent: 0, projection: { kind: "element" } }],
    producers: [{ id: 0, path: null, kind: "allocation", at: { kind: "node", node: { kind: "body", value: nodeRef(1) } } }],
    contexts: [{ id: 0, receiver: null, arguments: [], captures: [] }],
    boundProducers: [{ id: 0, producer: 0, bindings: emptyBindings(), context: 0 }],
    origins: [{ id: 0, producers: [], includesAbsence: false, kind: "complete" },
      { id: 1, producers: [0], includesAbsence: false, kind: "complete" }],
    boundaries: [{ id: 0, kind: "external-input", at: { kind: "node", node: { kind: "body", value: nodeRef(1) } }, subject: 0, owner: null,
      bindings: emptyBindings(), context: 0, detail: "unknown" }] });
  const bodyFacts = () => ({ execution: execution(), arena: arena(),
    liveness: { stores: [], locals: [], bindings: [], captures: [] }, initialization: { reads: [] },
    refinements: { refinements: [], integers: [], countedLoops: [] },
    origins: { points: [], reads: [], subjects: [], writes: [], escapes: [], invocations: [], callbacks: [], activations: [], frontiers: [], constructions: [], instanceRegions: [],
      exitContents: { onReturn: [], onUnwind: [] } },
    suspension: { suspensions: [] }, errorStorage: { errors: [] }, pointerBacking: { pointers: [] },
    rawLocations: [], fieldBindings: [], recordBindings: [], memoryBindings: [], selectedMemoryDeclarations: [], closedArrays: [] });
  const emptyFacts = () => ({ ...bodyFacts(), arena: { cells: [], projections: [], producers: [], contexts: [], boundProducers: [], origins: [], boundaries: [] } });
  const tir = () => ({ body, owner: definitions.f, bindings: parametric(), lexicalBindings: emptyBindings(), dependence: "parametric", signature: 0,
    completion: 1, yielded: null, sent: null, params: [], locals: [],
    root: { ...header(0), kind: "Block", statements: { loc: { pos: 0, end: 32 }, nodes: Array.from({ length: 31 }, (_, index) =>
      ({ ...header(index + 1), kind: "EmptyStatement", tsonic: null })) }, tsonic: null },
    nestedBodies: [], captures: [], scopes: [], evidence: [], reachesEnd: null, asynchronous: false, generator: false });
  const parameterSyntax = (selected, local, formal) => {
    const id = 32 + local * 2;
    const reference = { body: selected.body, local };
    return { ...header(id), kind: "Parameter", modifiers: null, dotDotDotToken: null, questionToken: null,
      type: null, initializer: { kind: "none" }, name: { ...header(id + 1, id), kind: "Identifier", text: `parameter${local}`,
        tsonic: { role: "declaration-name", declaration: { kind: "local", local: reference }, storage: formal.type } },
      tsonic: { declaration: formal.declaration, local: reference, storage: formal.type, passing: formal.passing,
        initializer: formal.initializer, role: formal.kind } };
  };
  const mir = () => ({ body, bindings: parametric(), entries: [{ provided: 0, block: 0 }],
    locals: [{ id: 0, storage: 0, role: { kind: "user" }, mode: "local", source: { body, local: 0 }, origin: sourceOrigin() }], constants: [],
    places: [{ id: 0, base: { kind: "local", local: 0 }, storage: 0, origin: sourceOrigin() }],
    blocks: [{ id: 0, origin: sourceOrigin(), tir: nodeRef(0), statements: [],
      terminator: { kind: "return", value: null, origin: sourceOrigin(), tir: nodeRef(0) } }], result: 1 });
  const summaryKey = () => ({ kind: "body", execution: execution() });
  const calleeSummaryKey = () => ({ kind: "declared", execution: { request: { definition: definitions.callee, endpoint: "api-signature", ordinal: 0, bindings: parametric() }, provided: 2 } });
  const summary = () => ({ key: summaryKey(), signature: 0, arena: arena(),
    parameters: [], captures: [], result: 1, thrown: 0, writes: [], retention: [], callbacks: [], suspends: false, bindingDependent: false, concurrentWrites: [], contentsOnReturn: [], contentsOnUnwind: [], returns: true, unwinds: false,
    initialization: { cells: [], events: [], conditions: [{ alternatives: [] }, { alternatives: [[]] }], points: [{ kind: "return" }], rows: [{ point: 0, cell: null, condition: 0 }] }, completionCells: [], backing: [] });
  const abi = (width = 64) => ({ key: { definition: definitions[`abi${width}`], bindings: parametric() }, kind: "data-layout",
    occurrence: itemRef(definitions[`abi${width}`]), fingerprint: `abi-${width}`, byteOrder: "little", addressWidth: width });
  const metadata = () => ({ key: { definition: definitions.layout, bindings: parametric() }, kind: "memory-layout", root: 0,
    layouts: [{ id: 0, occurrence: itemRef(definitions.layout), source: 0, dataLayout: definitions.abi64,
      byteSize: 8n, byteAlignment: 8n, stride: 8n, kind: "value", fields: [] }], fields: [] });
  const graph = () => ({ operations: [summaryKey()], dependencies: [], components: [{ kind: "body", members: [0], rows: [], dependencies: [] }] });
  const libraryIdentity = { module: { providerId: "fixture", providerVersion: "1", packageName: null, moduleSpecifier: "facts", providerModuleId: "main" },
    exportId: "allocation", memberId: null, signatureId: null };
  const supplyScopes = (supplied, target, scopes) => supplied.scopeInventories.set(targetKey(target), clone(scopes));
  const setup = (canonical = bodyFacts(), factScopes = []) => {
    const original = clone(canonical);
    const originalSummary = summary();
    const originalMetadata = metadata();
    const originalTir = tir();
    const bodyRows = new Map([[body, originalTir]]);
    const bodyOwners = new Map([[body, definitions.f], [otherBody, definitions.other]]);
    const callbackSignatures = new Map();
    const signatureRequests = new Map();
    const scopeRows = { body: factScopes, summary: [], metadata: [] };
    const scopeInventories = new Map([
      [targetKey({ kind: "body", execution: canonical.execution }), clone(scopeRows.body)],
      [targetKey({ kind: "summary", summary: originalSummary.key }), clone(scopeRows.summary)],
      ...["layout", "abi32", "abi64"].map(name => [targetKey({ kind: "metadata", metadata: { definition: definitions[name], bindings: parametric() } }), []]),
    ]);
    const originalMir = mir();
    const tables = { terms: [{ kind: "primitive", primitive: "int64" }, { kind: "intrinsic", intrinsic: "void" },
      { kind: "fixed-array", element: 0, extent: { length: 9007199254740993n, runtimeBase: "bigint" } }], signatures: [signature()] };
    const metadataRows = new Map([[definitions.layout, originalMetadata], [definitions.abi32, abi(32)], [definitions.abi64, abi(64)], [definitions.missing, null]]);
    const canonicalArenas = new Map([[ownerKey({ kind: "body", execution: canonical.execution }), original.arena], [ownerKey(summaryOwner(originalSummary.key)), originalSummary.arena]]);
    const context = {
      limits: finiteLimits(), types: tables, diagnostics: [],
      declarationSourceOf: selected => itemRef(selected),
      signatureIdOf: request => signatureRequests.get(signatureRequestKey(request)) ?? null,
      tirBody: selected => { const record = bodyRows.get(selected.body); assert.equal(record !== undefined, true, "named actual TIR lookup"); return record; },
      mirBody: selected => selected.body === body ? originalMir : null,
      dispatchAt: () => ({ kind: "complete", value: null }), dispatchCoverage: null,
      entryPlacementAt: () => ({ kind: "complete", value: null }), entryPlacementCoverage: null,
      bodyOwner: selected => { assert.equal(bodyOwners.has(selected), true, "named actual body owner inventory"); return bodyOwners.get(selected); },
      definitionExists: selected => { assert.equal(Object.values(definitions).includes(selected), true, "named definition inventory"); return selected !== definitions.missing; },
      libraryExportExists: selected => { equal(selected, libraryIdentity, "named actual library export"); return true; },
      declaredSiteCount: selected => { equal(selected, libraryIdentity, "named declared-site inventory"); return 1; },
      nodeExists: selected => selected.kind === "body" ? (assert.equal([body, otherBody].includes(selected.value.body), true, "qualified node owner"),
        Number.isSafeInteger(selected.value.node) && selected.value.node >= 0 && selected.value.node <= 31)
        : (assert.equal(Object.values(definitions).includes(selected.value.owner), true, "qualified item owner"), selected.value.node === 0),
      localExists: selected => [body, otherBody].includes(selected.body) && selected.local === 0,
      bindingScopeOf: selected => { assert.equal(Object.values(definitions).includes(selected), true, "named binding inventory"); return selected === definitions.missing ? null : emptyScope(); },
      sourceBindingScopesOf: selected => scopeInventories.get(targetKey(selected)) ?? null,
      nominalOf: selected => { assert.equal(Object.values(definitions).includes(selected), true, "named nominal declaration inventory");
        return [definitions.layout, definitions.field].includes(selected) ? { kind: "declared", facets: ["instance", "value"] } : null; },
      bindingDependentOf: selected => { assert.equal(Object.values(definitions).includes(selected), true, "actual named dependence inventory"); return selected === definitions.missing ? null : false; },
      declaredInputsOf: () => null,
      captureCount: selected => { assert.equal(selected.kind === "body" && selected.execution.instance.body === body, true, "actual independent capture inventory"); return 0; },
      callbackSignaturesOf: (selected, index) => { const key = callbackKey(selected, index);
        assert.equal(callbackSignatures.has(key), true, "named actual callback signature inventory"); return callbackSignatures.get(key); },
      summaryOf: selected => product.summaryKey(selected) === product.summaryKey(originalSummary.key) ? originalSummary : null,
      executionValuesOf: () => null, suspensionEvidenceOf: () => null,
      arenaOf: selected => {
        assert.equal(selected.kind === "body" ? bodyOwners.has(selected.execution.instance.body)
          : selected.key.kind === "body" ? bodyOwners.has(selected.key.execution.instance.body)
          : Object.values(definitions).includes(selected.key.execution.request.definition), true, "named qualified arena inventory");
        return canonicalArenas.get(ownerKey(selected)) ?? null; },
      metadataOf: selected => { assert.equal(metadataRows.has(selected.definition), true, "named actual metadata inventory");
        const record = metadataRows.get(selected.definition);
        return record !== null && isDeepStrictEqual(record.key.bindings, selected.bindings) ? record : null; },
    };
    return { canonical: original, summary: originalSummary, metadata: originalMetadata, mir: originalMir, tir: originalTir,
      types: tables, context, metadataRows, canonicalArenas, bodyRows, bodyOwners, callbackSignatures, signatureRequests, scopeRows, scopeInventories };
  };

  const arrayText = records => records.length === 0 ? "[]" : `[\n  ${records.join(",\n  ")}\n]`;
  const bindingsText = "BindingVector(classBindings=[], methodBindings=[], capturedBindings=[], selfBindings=[])";
  const executionText = `Execution(instance=BodyInstance(body=body:"${body}", bindings=parametric()), provided=0)`;
  const bodySummaryText = `body(execution=${executionText})`;
  const calleeSummaryText = `declared(execution=DeclaredExecution(request=SignatureRequest(definition=def:"${definitions.callee}", endpoint="api-signature", ordinal=0, bindings=instantiated(bindings=${bindingsText})), provided=2))`;
  const instanceText = `BodyInstance(body=body:"${body}", bindings=parametric())`;
  const nodeText = id => `NodeRef(body=body:"${body}", node=n:${id})`;
  const keyText = name => `MetadataKey(definition=def:"${definitions[name]}", bindings=parametric())`;
  const emptyFactsText = `BodyFacts(execution=Execution(instance=${instanceText}, provided=0), arena=RelationalArena(cells=[], projections=[], producers=[], contexts=[], boundProducers=[], origins=[], boundaries=[]), liveness=LivenessFacts(stores=[], locals=[], bindings=[], captures=[]), initialization=InitializationFacts(reads=[]), refinements=RefinementFacts(refinements=[], integers=[], countedLoops=[]), origins=OriginFacts(points=[], reads=[], subjects=[], writes=[], escapes=[], invocations=[], callbacks=[], activations=[], frontiers=[], constructions=[], instanceRegions=[], exitContents=ExitContents(onReturn=[], onUnwind=[])), suspension=SuspensionFacts(suspensions=[]), errorStorage=ErrorStorageFacts(errors=[]), pointerBacking=PointerBackingFacts(pointers=[]), rawLocations=[], fieldBindings=[], recordBindings=[], memoryBindings=[], selectedMemoryDeclarations=[], closedArrays=[])\n`;
  const emptySummary = () => ({ ...summary(), arena: { cells: [], projections: [], producers: [], contexts: [], boundProducers: [],
    origins: [{ id: 0, producers: [], includesAbsence: false, kind: "complete" }], boundaries: [] }, result: 0 });
  const emptySummaryText = `Summary(key=body(execution=${executionText}), signature=sig:0, arena=RelationalArena(cells=[], projections=[], producers=[], contexts=[], boundProducers=[], origins=${arrayText(["complete(id=origins:0, producers=[], includesAbsence=false)"])}, boundaries=[]), parameters=[], captures=[], result=origins:0, thrown=origins:0, writes=[], retention=[], callbacks=[], suspends=false, bindingDependent=false, concurrentWrites=[], contentsOnReturn=[], contentsOnUnwind=[], returns=true, unwinds=false, initialization=InitializationTable(cells=[], events=[], conditions=[\n  Condition(alternatives=[]),\n  Condition(alternatives=[\n  []\n])\n], points=[\n  return()\n], rows=[\n  InitializationRow(point=0, cell=null, condition=0)\n]), completionCells=[], backing=[])\n`;
  const abiText = width => `data-layout(key=${keyText(`abi${width}`)}, occurrence=item(value=ItemNodeRef(owner=def:"${definitions[`abi${width}`]}", node=n:0)), fingerprint="abi-${width}", byteOrder="little", addressWidth=${width})\n`;
  const graphText = `DependencyInventory(operations=${arrayText([bodySummaryText])}, dependencies=[], components=${arrayText([`body(members=${arrayText(["0"])}, rows=[], dependencies=[])`])})\n`;
  const textCase = (name, value, expected, print, parse) => suite.test(name, () => {
    equal(print(value), expected, `${name}: complete independently authored text`);
    equal(parse(expected), { kind: "parsed", value }, `${name}: complete decoded record`);
    equal(parse(print(value)), { kind: "parsed", value }, `${name}: lossless whole-value composition`);
  });
  await textCase("body facts required empty records and qualified identity", emptyFacts(), emptyFactsText, product.printFacts, product.parseFacts);
  await textCase("summary known empty effects", emptySummary(), emptySummaryText, product.printSummary, product.parseSummary);
  for (const width of [32, 64]) await textCase(`authored ${width}-bit ABI`, abi(width), abiText(width), product.printMetadata, product.parseMetadata);
  {
    const input = abi(); input.byteOrder = "big";
    await textCase("authored big-endian ABI", input, abiText(64).replace('byteOrder="little"', 'byteOrder="big"'), product.printMetadata, product.parseMetadata);
    await suite.test("big-endian ABI verifies against its actual selected descriptor", () => {
      const supplied = setup(); supplied.metadataRows.set(definitions.abi64, clone(input));
      equal(completeVerification(product.verifyMetadata(input, supplied.context, verificationAccount())), [], "complete selected big-endian descriptor vector");
    });
    const bodyOccurrence = abi(); bodyOccurrence.occurrence = { kind: "body", value: nodeRef(1) };
    await textCase("ABI retains a typed body-owned occurrence", bodyOccurrence,
      abiText(64).replace(`item(value=ItemNodeRef(owner=def:"${definitions.abi64}", node=n:0))`, `body(value=${nodeText(1)})`), product.printMetadata, product.parseMetadata);
  }
  await textCase("one real call component", graph(), graphText, product.printDependencyInventory, product.parseDependencyInventory);
  await suite.test("every exported value is an exact current own-contract port", () => {
    assert.deepEqual(Object.keys(product).sort(), ["admitArtifactIdentity", "admitBindingIdentity", "admitSelectionIdentity", "admitStorageIdentity", "admitSummaryIdentity", "applySummary", "argumentTransportKey", "bindInitialization", "boundsRechecksOf", "compareBoundActivations", "compareConstructionAlternatives", "conditionAnd", "conditionEquals", "conditionOr", "conditionSubstitute", "countedLoopsOf", "dependencyReasonData", "escapeTargetKey", "fieldProjectionIdentityData", "fieldRefinementsOf", "parseDependencyInventory", "parseFacts", "parseMetadata", "parseObservations", "parseSummary", "printDependencyInventory", "printFacts", "printMetadata", "printObservations", "printSummary", "projectCallFields", "staticDeclarationKey", "staticInitializationCellOf", "staticInitializationOf", "summaryEquals", "summaryKey", "summaryPositionKey", "verifyDependencyInventory", "verifyFacts", "verifyLiveness", "verifyMetadata", "verifyObservations", "verifySummary"]);
  });
  await suite.test("required verifier accounts retain exact measured path budgets and the original first stop", async () => {
    const flow = await import("../../packages/host/dist/dataflow/index.js");
    const supplied = setup();
    const operations = [
      [bodyFacts(), (value, account) => product.verifyFacts(value, supplied.mir, supplied.context, account)],
      [summary(), (value, account) => product.verifySummary(value, supplied.context, { account, conditionRefusal })],
      [metadata(), (value, account) => product.verifyMetadata(value, supplied.context, account)],
      [graph(), (value, account) => product.verifyDependencyInventory(value, supplied.context, account)],
      [bodyFacts().liveness, (value, account) => product.verifyLiveness(value, instance(), supplied.mir, supplied.context, account)],
    ];
    const work = [];
    for (const [value, verify] of operations) {
      const reference = flow.createAccount({ maximumWork: 1000000, maximumResultEntries: 1000000 });
      assert.equal(verify(value, reference).kind, "complete");
      const needed = 1000000 - flow.remainingWork(reference);
      work.push(needed);
      for (const maximum of [0, needed - 1, needed]) {
        const account = flow.createAccount({ maximumWork: maximum, maximumResultEntries: 1000000 });
        const result = verify(value, account);
        if (maximum === needed) assert.equal(result.kind, "complete");
        else {
          assert.deepEqual(result, { kind: "resource-limit", dimension: "work", maximum });
          assert.equal(result, flow.accountFailure(account));
          assert.equal(verify(null, account), result, "a stopped invocation cannot inspect a later malformed input");
        }
      }
      const original = flow.createAccount({ maximumWork: 1000000, maximumResultEntries: 1000000 });
      flow.refuseAccount(original, conditionRefusal);
      assert.equal(verify(null, original), conditionRefusal);
    }
    const account = flow.createAccount({ maximumWork: work[0] + work[2] - 1, maximumResultEntries: 1000000 });
    assert.equal(operations[0][1](operations[0][0], account).kind, "complete");
    const stop = operations[2][1](operations[2][0], account);
    assert.equal(stop.kind, "resource-limit");
    assert.equal(operations[1][1](null, account), stop, "another verifier shares the same first stop instead of another allowance");
  });
  await suite.test("Summary condition bounds return the original enclosing refusal before later conditions or summaries", async () => {
    const flow = await import("../../packages/host/dist/dataflow/index.js");
    const supplied = setup();
    supplied.context.limits.maximumConditionAlternatives = 0;
    const account = flow.createAccount({ maximumWork: 1000000, maximumResultEntries: 1000000 });
    const result = product.verifySummary(summary(), supplied.context, { account, conditionRefusal });
    assert.equal(result, conditionRefusal);
    assert.equal(flow.accountFailure(account), conditionRefusal);
    assert.equal(product.verifySummary(null, null, { account, conditionRefusal: { kind: "refused", diagnostics: [] } }), conditionRefusal);
  });
  await suite.test("all four genuinely supplied valid domains return the complete empty violation vector", () => {
    const inputs = setup();
    equal(completeVerification(product.verifyFacts(inputs.canonical, inputs.mir, inputs.context, verificationAccount())), [], "complete valid facts");
    equal(completeVerification(product.verifySummary(inputs.summary, inputs.context, { account: verificationAccount(), conditionRefusal })), [], "complete valid summary");
    equal(completeVerification(product.verifyMetadata(inputs.metadata, inputs.context, verificationAccount())), [], "complete valid authored metadata");
    equal(completeVerification(product.verifyMetadata(abi(32), inputs.context, verificationAccount())), [], "complete second ABI");
    equal(completeVerification(product.verifyDependencyInventory(graph(), inputs.context, verificationAccount())), [], "complete valid graph");
  });
  await suite.test("roots without anonymous binding occurrences do not require a source-scope inventory", () => {
    const facts = emptyFacts(); const supplied = setup(facts, []); const retained = emptySummary();
    supplied.canonicalArenas.set(ownerKey(summaryOwner(retained.key)), clone(retained.arena));
    supplyScopes(supplied, { kind: "summary", summary: retained.key }, []);
    equal(completeVerification(product.verifyFacts(facts, supplied.mir, supplied.context, verificationAccount())), [], "complete no-vector body");
    equal(completeVerification(product.verifySummary(retained, supplied.context, { account: verificationAccount(), conditionRefusal })), [], "complete no-vector summary");
    equal(completeVerification(product.verifyMetadata(abi(64), supplied.context, verificationAccount())), [], "complete no-vector metadata");
    for (const target of [{ kind: "body", execution: facts.execution }, { kind: "summary", summary: retained.key }, { kind: "metadata", metadata: abi(64).key }]) {
      supplyScopes(supplied, target, null);
    }
    supplied.context.sourceBindingScopesOf = () => { assert.fail("An inapplicable source-scope relation is not read."); };
    equal(completeVerification(product.verifyFacts(facts, supplied.mir, supplied.context, verificationAccount())), [], "no anonymous body binding occurrence");
    equal(completeVerification(product.verifySummary(retained, supplied.context, { account: verificationAccount(), conditionRefusal })), [], "no anonymous summary binding occurrence");
    equal(completeVerification(product.verifyMetadata(abi(64), supplied.context, verificationAccount())), [], "no anonymous metadata binding occurrence");
  });
  const malformed = (parse, text, offset, expected, found, label, line = 1, column = offset + 1) => {
    equal(parse(text), { kind: "invalid-text", offset, line, column, expected, found }, label);
  };
  await suite.test("lexical failures preserve full exact UTF-16 error records", () => {
    const parse = product.parseDependencyInventory;
    malformed(parse, "", 0, ["DependencyInventory"], null, "empty document expects its actual root");
    malformed(parse, "@", 0, ["DependencyInventory"], "@", "unknown punctuation in the root position");
    malformed(parse, "DependencyInventory(", 20, ["operations"], null, "unfinished record expects its actual first field");
    malformed(parse, "DependencyInventory(operations=[]", 33, ["dependencies"], null, "unfinished fields expect the actual next field");
    const stringPrefix = abiText(64).slice(0, abiText(64).indexOf('"abi-64"'));
    for (const [text, offset, expected, found, label] of [
      ['"\n"', 1, ["escaped string character"], "\n", "unescaped newline"],
      ['"\\q"', 2, ["JSON string escape"], "q", "unknown escape"],
      ['"\\u12x4"', 3, ["four hexadecimal digits"], "1", "malformed code unit"],
      ['"unterminated', 13, ['"'], null, "unterminated string"],
      ['"\\', 2, ["JSON string escape"], null, "unfinished escape"],
    ]) malformed(product.parseMetadata, stringPrefix + text, stringPrefix.length + offset, expected, found, label);
    const numberPrefix = emptyFactsText.slice(0, emptyFactsText.indexOf("stores=[]")) +
      "stores=[StoreLiveness(node=n:1, point=MirPoint(block=b:0, statement=";
    for (const text of ["-", "01", "1.", "1e", "1e999"]) malformed(product.parseFacts, numberPrefix + text,
      numberPrefix.length, ["finite decimal number"], text.charAt(0), `bad decimal ${text}`);
    const bigintPrefix = emptyFactsText.slice(0, emptyFactsText.indexOf("integers=[]")) + "integers=[IntegerFact(node=n:1, range=IntegerRange(minimum=";
    malformed(product.parseFacts, bigintPrefix + "01n", bigintPrefix.length, ["decimal bigint"], "0", "noncanonical bigint");
    malformed(parse, "DependencyInventory(operations=[];)", 33, [",", ")"], ";", "the actual field separator is expected here");
    malformed(parse, "DependencyInventory(operations=[],)", 34, ["field name"], ")", "trailing field separator");
  });
  await suite.test("unknown records, exact field inventories and order are typed parser failures", () => {
    malformed(product.parseDependencyInventory, "Unknown()", 0, ["DependencyInventory"], "Unknown", "unknown root");
    malformed(product.parseDependencyInventory, "DependencyInventory()", 20, ["operations"], ")", "missing first field");
    malformed(product.parseDependencyInventory, "DependencyInventory(dependencies=[])", 20, ["operations"], "dependencies", "wrong field order");
    const text = "DependencyInventory(operations=[], dependencies=[], components=[], extra=0)";
    malformed(product.parseDependencyInventory, text, text.indexOf("extra"), ["end of record"], "extra", "extra field");
    const value = "DependencyInventory(operations=0, dependencies=[], components=[])";
    malformed(product.parseDependencyInventory, value, value.indexOf("0"), ["array"], "0", "wrong array kind");
    const wrongIdentity = "DependencyInventory(operations=[n:0], dependencies=[], components=[])";
    malformed(product.parseDependencyInventory, wrongIdentity, wrongIdentity.indexOf("n:0"), ["body", "declared"], "n", "wrong operation kind");
    const wrongDurable = 'DependencyInventory(operations=[body(execution=Execution(instance=BodyInstance(body=body:"not-a-body", bindings=parametric()), provided=0))], dependencies=[], components=[])';
    malformed(product.parseDependencyInventory, wrongDurable, wrongDurable.indexOf('body:"'), ["canonical BodyId"], "body", "malformed durable identity");
  });
  await suite.test("non-kind discriminants cannot hide the first misordered field", () => {
    const invalidation = `invalidated(cause="suspension", at=${nodeText(2)}, owner=origins:0)`;
    const row = `ErrorStorageFact(node=n:1, origins=origins:0, writes=[], retention=[], invalidations=${arrayText([invalidation])})`;
    const text = emptyFactsText.replace("ErrorStorageFacts(errors=[])", `ErrorStorageFacts(errors=${arrayText([row])})`);
    const offset = text.indexOf('cause="suspension"'); const before = text.slice(0, offset).split("\n");
    malformed(product.parseFacts, text, offset, ["at"], "cause", "first invalidation field", before.length, before.at(-1).length + 1);
  });
  await suite.test("quoted fields and every admitted JSON escape retain complete values", () => {
    equal(product.parseDependencyInventory('DependencyInventory("operations"=[], "dependencies"=[], "components"=[])'), { kind: "parsed", value: { operations: [], dependencies: [], components: [] } }, "complete quoted field names");
    const input = abi(); input.fingerprint = "/";
    equal(product.parseMetadata(abiText(64).replace('"abi-64"', '"\\/"')), { kind: "parsed", value: input }, "complete JSON escaped slash");
  });
  for (const [name, text, offset, expected, found] of [
    ["an incomplete identity", "def:", 0, ["DependencyInventory"], "def"],
    ["a Boolean identity payload", "def:true", 0, ["DependencyInventory"], "def"],
    ["a numeric record field name", "DependencyInventory(0=[])", 20, ["field name"], "0"],
    ["a missing array separator after an already wrong root", "[0 1]", 0, ["DependencyInventory"], "["],
    ["a misplaced closing array", "]", 0, ["DependencyInventory"], "]"],
    ["a root array", "[]", 0, ["DependencyInventory"], "["],
    ["a root Boolean", "false", 0, ["DependencyInventory"], "false"],
    ["a root absence", "null", 0, ["DependencyInventory"], "null"],
    ["a special-number prefix followed by a name", "NaNx", 0, ["DependencyInventory"], "NaNx"],
    ["a positive infinity prefix followed by a name", "+Infinityx", 0, ["DependencyInventory"], "+"],
    ["a negative infinity prefix followed by a name", "-Infinityx", 0, ["DependencyInventory"], "-"],
    ["an unfinished escaped string after an already wrong root", '"\\', 0, ["DependencyInventory"], '"'],
  ]) await suite.test(`typed grammar rejects ${name}`, () => malformed(product.parseDependencyInventory, text, offset, expected, found, name));
  for (const [name, text, expected] of [
    ["an unknown metadata record", "Unknown()", ["data-layout", "memory-layout", "memory-field"]],
    ["a scalar in the metadata record position", "0", ["data-layout", "memory-layout", "memory-field"]],
  ]) await suite.test(`typed metadata rejects ${name}`, () => malformed(product.parseMetadata, text, 0, expected,
    name === "an unknown metadata record" ? "Unknown" : "0", name));
  const firstPositionPorts = [
    ["facts", product.parseFacts, "BodyFacts", "execution", ["BodyFacts"], ["Execution", "ContextualExecution"],
      `BodyFacts(execution=${executionText}`, "arena", ["RelationalArena"], "BodyFacts(execution=Execution(instance=BodyInstance(body=body:"],
    ["summary", product.parseSummary, "Summary", "key", ["Summary"], ["body", "declared"],
      `Summary(key=${bodySummaryText}`, "signature", ["sig:number"], "Summary(key=body(execution=Execution(instance=BodyInstance(body=body:"],
    ["metadata", product.parseMetadata, "data-layout", "key", ["data-layout", "memory-layout", "memory-field"], ["MetadataKey"],
      `data-layout(key=${keyText("abi64")}`, "occurrence", ["body", "item"], "data-layout(key=MetadataKey(definition=def:"],
    ["call graph", product.parseDependencyInventory, "DependencyInventory", "operations", ["DependencyInventory"], ["array"],
      "DependencyInventory(operations=[]", "dependencies", ["array"], "DependencyInventory(operations=[body(execution=Execution(instance=BodyInstance(body=body:"],
  ];
  for (const [name, parse, root, firstField, rootExpected, valueExpected, validHead, nextField, nextExpected, stringPrefix] of firstPositionPorts) {
    const fieldOffset = root.length + 1;
    const valueOffset = fieldOffset + firstField.length + 1;
    const pairs = [
      ["root precedes later lexical error", "Wrong(@)", 0, rootExpected, "Wrong"],
      ["root precedes later frame error", "Wrong(", 0, rootExpected, "Wrong"],
      ["field precedes later lexical error", `${root}(wrong=@)`, fieldOffset, [firstField], "wrong"],
      ["field precedes later frame error", `${root}(wrong=0`, fieldOffset, [firstField], "wrong"],
      ["value precedes later lexical error", `${root}(${firstField}=0, later=@)`, valueOffset, valueExpected, "0"],
      ["value precedes later frame error", `${root}(${firstField}=0`, valueOffset, valueExpected, "0"],
      ["wrong value kind precedes an error inside its quoted token", `${root}(${firstField}="\\q", later=@)`, valueOffset, valueExpected, '"'],
      ["equals frame precedes later lexical error", `${root}(${firstField} broken @)`, valueOffset, ["="], "broken"],
      ["separator frame precedes later field error", `${validHead} broken wrong=0)`, validHead.length + 1, [",", ")"], "broken"],
      ["root opening frame precedes later lexical error", `${root} broken @`, root.length + 1, ["("], "broken"],
      ["lexical error precedes later field error", `${stringPrefix}"\\q", wrong=0)`, stringPrefix.length + 2, ["JSON string escape"], "q"],
      ["lexical error precedes later frame error", `${stringPrefix}"\\q" broken @`, stringPrefix.length + 2, ["JSON string escape"], "q"],
      ["identity payload kind precedes later lexical error", `${stringPrefix}0,@)`, stringPrefix.length, ["string"], "0"],
      ["quoted field lexical error precedes later value error", `${root}("\\q"=@)`, fieldOffset + 2, ["JSON string escape"], "q"],
      ["already wrong quoted field precedes its later escape error", `${root}("wrong\\q"=@)`, fieldOffset + 1, [firstField], '"'],
      ["later field precedes its later lexical value", `${validHead}, wrong=@)`, validHead.length + 2, [nextField], "wrong"],
      ["later value precedes its later lexical sibling", `${validHead}, ${nextField}=0, later=@)`, validHead.length + nextField.length + 3, nextExpected, "0"],
    ];
    for (const [pair, text, offset, expected, found] of pairs) await suite.test(`${name}: first actual position ${pair}`, () => {
      malformed(parse, text, offset, expected, found, `${name}: complete independent ${pair} vector`);
    });
  }
  for (const [name, parse, , firstField, , , validHead, nextField] of firstPositionPorts) {
    const prefix = validHead + ", ";
    const priorPrefix = firstField.slice(0, 2); const requiredPrefix = nextField.slice(0, -1);
    const matchingPrefix = nextField.slice(0, 2);
    const priorEscape = "\\u" + firstField.charCodeAt(0).toString(16).padStart(4, "0");
    const requiredEscape = "\\u" + nextField.charCodeAt(0).toString(16).padStart(4, "0");
    const escapedPrior = `"${priorEscape}${firstField.slice(1)}"`;
    const escapedPrefix = `"${requiredEscape}${requiredPrefix.slice(1)}"`;
    const escapedMatching = `"${requiredEscape}${matchingPrefix.slice(1)}`;
    const lateEscape = `"${requiredPrefix}\\u0058"`;
    const wrongFirst = `"\\u0058${nextField.slice(1)}"`;
  const cases = [
      ["non-name lexical input", "@", 0, ["field name"], "@"],
      ["complete unquoted prior name", firstField + "=@", 0, ["unique record field"], firstField],
      ["complete quoted prior name", `"${firstField}"=@`, 1, ["unique record field"], `"${firstField}"`],
      ["complete escaped prior name", escapedPrior + "=@", 1, ["unique record field"], escapedPrior],
      ["unfinished prior-name prefix", `"${priorPrefix}`, 1, [nextField], '"'],
      ["malformed prior-name prefix", `"${priorPrefix}\\q`, 1, [nextField], '"'],
      ["unfinished escaped prior-name prefix", `"${priorEscape}${priorPrefix.slice(1)}`, 1, [nextField], '"'],
      ["malformed escaped prior-name prefix", `"${priorEscape}${priorPrefix.slice(1)}\\q`, 1, [nextField], '"'],
      ["unquoted prior-name prefix", priorPrefix + "=@", 0, [nextField], priorPrefix],
      ["complete prior spelling with malformed suffix", `"${firstField}\\q`, 1, [nextField], '"'],
      ["late unquoted deviation", requiredPrefix + "X=@", requiredPrefix.length, [nextField], requiredPrefix + "X"],
      ["late quoted deviation", `"${requiredPrefix}X"=@`, requiredPrefix.length + 1, [nextField], `"${requiredPrefix}X"`],
      ["late escaped deviation", lateEscape + "=@", requiredPrefix.length + 1, [nextField], lateEscape],
      ["unquoted proper prefix", requiredPrefix + "=@", requiredPrefix.length, [nextField], requiredPrefix],
      ["quoted proper prefix", `"${requiredPrefix}"=@`, requiredPrefix.length + 1, [nextField], `"${requiredPrefix}"`],
      ["escaped proper prefix", escapedPrefix + "=@", escapedPrefix.length - 1, [nextField], escapedPrefix],
      ["unfinished matching prefix", `"${matchingPrefix}`, matchingPrefix.length + 1, ['"'], null],
      ["lexical failure after matching prefix", `"${matchingPrefix}\\q`, matchingPrefix.length + 2, ["JSON string escape"], "q"],
      ["lexical failure after escaped matching prefix", escapedMatching + "\\q", escapedMatching.length + 1, ["JSON string escape"], "q"],
      ["lexical failure before a decoded character", '"\\q', 2, ["JSON string escape"], "q"],
      ["empty decoded name", '""=@', 1, [nextField], '""'],
      ["name longer than the next field", nextField + "X=@", nextField.length, [nextField], nextField + "X"],
      ["escaped first deviation", wrongFirst + "=@", 1, [nextField], wrongFirst],
    ];
    for (const [label, suffix, relative, expected, found] of cases) await suite.test(`${name}: decoded next-field ${label}`, () => {
      malformed(parse, prefix + suffix, prefix.length + relative, expected, found, `${name}: complete decoded next-field ${label}`);
    });
  }
  const projectionRow = "ProjectionPath(id=path:0, parent=null, projection=deref())";
  const layoutRow = `value(id=layout:0, occurrence=item(value=ItemNodeRef(owner=def:"${definitions.layout}", node=n:0)), source=t:0, dataLayout=def:"${definitions.abi64}", byteSize=8n, byteAlignment=8n, stride=8n, fields=[])`;
  const firstPositionArrays = [
    ["facts", product.parseFacts, `BodyFacts(execution=${executionText}, arena=RelationalArena(cells=[], projections=[`, projectionRow, ["ProjectionPath"]],
    ["summary", product.parseSummary, `Summary(key=${bodySummaryText}, signature=sig:0, arena=RelationalArena(cells=[], projections=[`, projectionRow, ["ProjectionPath"]],
    ["metadata", product.parseMetadata, `memory-layout(key=${keyText("layout")}, root=layout:0, layouts=[`, layoutRow, ["value", "array"]],
    ["required inventory", product.parseDependencyInventory, "DependencyInventory(operations=[", bodySummaryText, ["body", "declared"]],
  ];
  for (const [name, parse, prefix, validFirst, itemExpected] of firstPositionArrays) {
    const pairs = [
      ["first array value precedes later lexical error", `${prefix}0,@]`, prefix.length, itemExpected, "0"],
      ["first array value precedes later frame error", `${prefix}0`, prefix.length, itemExpected, "0"],
      ["array separator precedes later lexical error", `${prefix}${validFirst} broken @]`, prefix.length + validFirst.length + 1, [",", "]"], "broken"],
      ["later array value precedes later lexical error", `${prefix}${validFirst}, 0,@]`, prefix.length + validFirst.length + 2, itemExpected, "0"],
    ];
    for (const [pair, text, offset, expected, found] of pairs) await suite.test(`${name}: first actual position ${pair}`, () => {
      malformed(parse, text, offset, expected, found, `${name}: complete independent ${pair} vector`);
    });
  }
  for (const [name, parse, text, marker, expected] of [
    ["facts", product.parseFacts, emptyFactsText.replace("pointers=[]", 'pointers=[PointerBackingFact(node=n:0, returned=false, origins=origins:0, producers=[PointerBackingProducer(producer=bound:0, operation=PointerBackingOperation(family="wrong\\q", operation="reinterpret", at=0))])]'),
      '"wrong', ['"typed-location"', '"raw-memory"']],
    ["summary", product.parseSummary, emptySummaryText.replace("callbacks=[]", `callbacks=[unknown(subject=BoundProducerRef(owner=summary(key=${bodySummaryText}), producer=bound:0), boundary=OpenBoundaryRef(owner=summary(key=${bodySummaryText}), boundary=boundary:0), signatures=[sig:1], constraint=SummaryCallback(parameterIndex=0, timing="wrong\\q", rejection=null, inputs=[]), invocationOnly=false)]`),
      '"wrong', ['"synchronous"', '"deferred"']],
    ["metadata", product.parseMetadata, abiText(64).replace('byteOrder="little"', 'byteOrder="wrong\\q"'),
      '"wrong', ['"little"', '"big"']],
  ]) await suite.test(`${name}: already wrong closed string literal precedes its later escape error`, () => {
    const offset = text.indexOf(marker); const before = text.slice(0, offset).split("\n");
    malformed(parse, text, offset, expected, '"', `${name}: complete literal-first vector`, before.length, before.at(-1).length + 1);
  });
  for (const [name, parse, text, value] of [
    ["facts", product.parseFacts, emptyFactsText, emptyFacts()],
    ["summary", product.parseSummary, emptySummaryText, emptySummary()],
    ["metadata", product.parseMetadata, abiText(64), abi(64)],
    ["call graph", product.parseDependencyInventory, graphText, graph()],
  ]) await suite.test(`${name}: surplus quoted field precedes its later escape and value errors`, () => {
    equal(parse(text), { kind: "parsed", value }, `${name}: complete authored valid root`);
    const closing = text.lastIndexOf(")"); const offset = closing + 3;
    const invalid = text.slice(0, closing) + ', "wrong\\q"=@' + text.slice(closing);
    const before = invalid.slice(0, offset).split("\n");
    malformed(parse, invalid, offset, ["end of record"], '"', `${name}: complete surplus-field-first vector`, before.length, before.at(-1).length + 1);
  });
  for (const [name, parse, text, value, firstField, nextField] of [
    ["facts", product.parseFacts, emptyFactsText, emptyFacts(), "execution", "arena"],
    ["summary", product.parseSummary, emptySummaryText, emptySummary(), "key", "signature"],
    ["metadata", product.parseMetadata, abiText(64), abi(64), "key", "occurrence"],
    ["call graph", product.parseDependencyInventory, graphText, graph(), "operations", "dependencies"],
  ]) {
    const escape = "\\u" + firstField.charCodeAt(0).toString(16).padStart(4, "0");
    const quoted = `"${firstField}"`; const escaped = `"${escape}${firstField.slice(1)}"`;
    await suite.test(`${name}: complete quoted and escaped field values retain their declared root`, () => {
      equal(parse(text.replace(firstField + "=", quoted + "=")), { kind: "parsed", value }, `${name}: entire quoted root`);
      equal(parse(text.replace(firstField + "=", escaped + "=")), { kind: "parsed", value }, `${name}: entire escaped root`);
      equal(parse(text.replace(nextField + "=", `"${nextField}"=`)), { kind: "parsed", value }, `${name}: entire quoted next-field root`);
      const escapedNext = `"\\u${nextField.charCodeAt(0).toString(16).padStart(4, "0")}${nextField.slice(1)}"`;
      equal(parse(text.replace(nextField + "=", escapedNext + "=")), { kind: "parsed", value }, `${name}: entire escaped next-field root`);
    });
    const prefix = text.slice(0, text.lastIndexOf(")")) + ", ";
    const cases = [
      ["unquoted extra name", "extra=@", 0, ["end of record"], "extra"],
      ["quoted extra name", '"extra"=@', 1, ["end of record"], '"extra"'],
      ["unfinished extra name", '"extra', 1, ["end of record"], '"'],
      ["malformed extra name", '"extra\\q', 1, ["end of record"], '"'],
      ["escaped extra name", '"\\u0065xtra"=@', 1, ["end of record"], '"\\u0065xtra"'],
      ["unfinished escaped extra name", '"\\u0065xtra', 1, ["end of record"], '"'],
      ["malformed escaped extra name", '"\\u0065xtra\\q', 1, ["end of record"], '"'],
      ["empty complete name", '""=@', 1, ["end of record"], '""'],
      ["unquoted prior name", firstField + "=@", 0, ["unique record field"], firstField],
      ["quoted prior name", quoted + "=@", 1, ["unique record field"], quoted],
      ["escaped prior name", escaped + "=@", 1, ["unique record field"], escaped],
      ["unfinished prior name", `"${firstField}`, 1, ["end of record"], '"'],
      ["malformed prior name", `"${firstField}\\q`, 1, ["end of record"], '"'],
      ["lexical failure before any name character", '"\\q', 2, ["JSON string escape"], "q"],
      ["unfinished empty name", '"', 1, ['"'], null],
    ];
    for (const [label, suffix, relative, expected, found] of cases) await suite.test(`${name}: decoded no-next-field ${label}`, () => {
      const invalid = prefix + suffix; const offset = prefix.length + relative; const before = invalid.slice(0, offset).split("\n");
      malformed(parse, invalid, offset, expected, found, `${name}: complete decoded no-next-field ${label}`,
        before.length, before.at(-1).length + 1);
    });
  }
  const nestedFieldPrefix = `BodyFacts(execution=Execution(instance=BodyInstance(body=body:"${body}", `;
  for (const [label, suffix, relative, expected, found] of [
    ["unquoted shared-prefix duplicate", "body=@", 1, ["unique record field"], "body"],
    ["quoted shared-prefix duplicate", '"body"=@', 2, ["unique record field"], '"body"'],
    ["escaped differing character", '"b\\u006fdy"=@', 2, ["unique record field"], '"b\\u006fdy"'],
    ["malformed shared-prefix duplicate", '"bo\\q', 2, ["bindings"], '"'],
    ["unterminated shared-prefix duplicate", '"bo', 2, ["bindings"], '"'],
  ]) await suite.test(`nested record: decoded ${label}`, () => {
    malformed(product.parseFacts, nestedFieldPrefix + suffix, nestedFieldPrefix.length + relative, expected, found, `complete nested ${label}`);
  });
  const emptyRecordPrefix = `Summary(key=declared(execution=DeclaredExecution(request=SignatureRequest(definition=def:"${definitions.f}", endpoint="api-signature", ordinal=0, bindings=parametric(`;
  for (const [label, suffix, relative, found] of [
    ["unquoted extra name", "extra=@", 0, "extra"],
    ["extra name", '"extra', 1, '"'],
    ["escaped extra name", '"\\u0065xtra"=@', 1, '"\\u0065xtra"'],
    ["empty name", '""=@', 1, '""'],
    ["extra name following a separator", ', "extra', 3, '"'],
  ]) await suite.test(`zero-field record: decoded ${label}`, () => {
    malformed(product.parseSummary, emptyRecordPrefix + suffix, emptyRecordPrefix.length + relative, ["end of record"], found,
      `complete zero-field ${label}`);
  });
  for (const prior of ["dependencies", "components"]) for (const spelling of [prior, `"${prior}"`, `"\\u00${prior.charCodeAt(0).toString(16)}${prior.slice(1)}"`]) {
    await suite.test(`later prior field ${spelling} remains a duplicate after the last field`, () => {
      const prefix = graphText.slice(0, graphText.lastIndexOf(")")) + ", "; const relative = spelling.startsWith('"') ? 1 : 0;
      const invalid = prefix + spelling + "=@"; const offset = prefix.length + relative; const before = invalid.slice(0, offset).split("\n");
      malformed(product.parseDependencyInventory, invalid, offset, ["unique record field"], spelling,
        `complete later-prior-field ${spelling}`, before.length, before.at(-1).length + 1);
    });
  }
  for (const [name, row, marker, expected, found] of [
    ["unknown projection", "ProjectionPath(id=path:0, parent=null, projection=Unknown())", "Unknown", ["field", "method-value", "element", "index", "deref"], "Unknown"],
    ["wrong projection field kind", "ProjectionPath(id=path:0, parent=null, projection=0)", "projection=0", ["field", "method-value", "element", "index", "deref"], "0"],
    ["invalid first boundary", "open(id=origins:0, producers=[], includesAbsence=false, boundaries=[q:0])", "q:0", ["boundary:number"], "q"],
    ["invalid later boundary", "open(id=origins:0, producers=[], includesAbsence=false, boundaries=[boundary:0, q:0])", "q:0", ["boundary:number"], "q"],
    ["invalid first refinement invalidation", "unproven(node=n:1, guards=[], reason=invalidated(sites=[Unknown()]))", "Unknown", ["write", "call"], "Unknown"],
    ["invalid later refinement invalidation", `unproven(node=n:1, guards=[], reason=invalidated(sites=[write(at=${nodeText(1)}), Unknown()]))`, "Unknown", ["write", "call"], "Unknown"],
  ]) await suite.test(`typed nested grammar rejects ${name}`, () => {
    const field = name.includes("projection") ? "projections" : name.includes("boundary") ? "origins" : "refinements";
    const text = emptyFactsText.replace(`${field}=[]`, `${field}=${arrayText([row])}`);
    const offset = text.indexOf(marker) + (marker === "projection=0" ? "projection=".length : 0);
    const before = text.slice(0, offset).split("\n");
    malformed(product.parseFacts, text, offset, expected, found, name, before.length, before.at(-1).length + 1);
  });
  await suite.test("raw Unicode line separators retain exact later-field UTF-16 locations", () => {
    const text = abiText(64).replace('"abi-64"', '"first\u2028second\u2029third"').replace("addressWidth=64", "addressWidth=0");
    const offset = text.indexOf("addressWidth=0") + "addressWidth=".length;
    const before = text.slice(0, offset).split(/[\u2028\u2029]/u);
    malformed(product.parseMetadata, text, offset, ["32", "64"], "0", "Unicode line separator field", before.length, before.at(-1).length + 1);
  });
  for (const [text, missing] of [["DependencyInventory(operations=[])", "dependencies"], ["DependencyInventory(operations=[], dependencies=[])", "components"]]) {
    await suite.test(`the actual record cursor rejects missing ${missing} without a fabricated undefined decoder input`, () => {
      const offset = text.lastIndexOf(")"); malformed(product.parseDependencyInventory, text, offset, [missing], ")", `missing ${missing}`);
    });
  }
  await suite.test("an earlier typed field error cannot be hidden by a later field-name error", () => {
    const text = "BodyFacts(execution=0, wrong=[])";
    malformed(product.parseFacts, text, text.indexOf("0"), ["Execution", "ContextualExecution"], "0", "first typed field");
  });
  await suite.test("an earlier invalidation occurrence error cannot be hidden by surplus fields", () => {
    const row = "ErrorStorageFact(node=n:1, origins=origins:0, writes=[], retention=[], invalidations=[invalidated(at=0, owner=origins:0, cause=\"suspension\", extra=0)])";
    const text = emptyFactsText.replace("ErrorStorageFacts(errors=[])", `ErrorStorageFacts(errors=${arrayText([row])})`);
    const offset = text.indexOf("at=0") + "at=".length; const before = text.slice(0, offset).split("\n");
    malformed(product.parseFacts, text, offset, ["NodeRef"], "0", "first invalidation occurrence", before.length, before.at(-1).length + 1);
  });
  await suite.test("pointer-family operation order is checked before its later occurrence", () => {
    const row = 'PointerBackingFact(node=n:1, returned=false, origins=origins:0, producers=[PointerBackingProducer(producer=bound:0, operation=PointerBackingOperation(family="raw-memory", operation="allocate", at=0))])';
    const text = emptyFactsText.replace("pointers=[]", `pointers=${arrayText([row])}`);
    const offset = text.indexOf('"allocate"'); const before = text.slice(0, offset).split("\n");
    malformed(product.parseFacts, text, offset, ['"reinterpret"'], '"allocate"', "first raw-memory operation", before.length, before.at(-1).length + 1);
  });
  await suite.test("scalar domains and grammar delimiters retain the complete independent rejection", () => {
    const statement = "StoreLiveness(node=n:1, point=MirPoint(block=b:0, statement=\"zero\"), edge=null, observed=false)";
    const integer = "IntegerFact(node=n:1, range=IntegerRange(minimum=0, maximum=1n), nonnegative=false)";
    const badObserved = "StoreLiveness(node=n:1, point=MirPoint(block=b:0, statement=null), edge=null, observed=0)";
    const vectors = [
      [product.parseMetadata, abiText(64).replace('fingerprint="abi-64"', "fingerprint=0"), "fingerprint=0", "fingerprint=", ["string"], "0"],
      [product.parseFacts, emptyFactsText.replace("stores=[]", `stores=${arrayText([statement])}`), 'statement="zero"', "statement=", ["number"], '"zero"'],
      [product.parseFacts, emptyFactsText.replace("integers=[]", `integers=${arrayText([integer])}`), "minimum=0", "minimum=", ["bigint"], "0"],
      [product.parseFacts, emptyFactsText.replace("stores=[]", `stores=${arrayText([badObserved])}`), "observed=0", "observed=", ["boolean"], "0"],
      [product.parseMetadata, abiText(64).replace("addressWidth=64", "addressWidth=0"), "addressWidth=0", "addressWidth=", ["32", "64"], "0"],
      [product.parseFacts, emptyFactsText.replace(`body:"${body}"`, 'body:"not-a-body"'), 'body:"not-a-body"', "", ["canonical BodyId"], "body"],
      [product.parseDependencyInventory, 'DependencyInventory(operations=[], dependencies=[], components=[declared(operation="bad")])',
        '"bad"', "", ["number"], '"bad"'],
      [product.parseDependencyInventory, "DependencyInventory(operations[])", "[]", "", ["="], "["],
      [product.parseDependencyInventory, "DependencyInventory(operations=[] dependencies=[], components=[])", "dependencies", "", [",", ")"], "dependencies"],
      [product.parseDependencyInventory, "DependencyInventory(operations=[], dependencies=[], components=[]) 0", ") 0", ") ", ["end of document"], "0"],
      [product.parseDependencyInventory, `DependencyInventory(operations=[${bodySummaryText},], dependencies=[], components=[])`, ",]", ",", ["body", "declared"], "]"],
    ];
    for (const [parse, text, marker, prefix, expected, found] of vectors) {
      const offset = text.indexOf(marker) + prefix.length;
      const before = text.slice(0, offset).split("\n");
      malformed(parse, text, offset, expected, found, `complete scalar or grammar failure ${marker}`, before.length, before.at(-1).length + 1);
    }
  });
  await suite.test("shared inline records are values, not an additional reference arena", () => {
    const point = { block: 0, statement: null };
    const input = emptyFacts(); input.liveness.stores = [{ node: 1, point, edge: null, observed: false }, { node: 2, point, edge: null, observed: true }];
    const expected = emptyFactsText.replace("stores=[]", `stores=${arrayText([
      "StoreLiveness(node=n:1, point=MirPoint(block=b:0, statement=null), edge=null, observed=false)",
      "StoreLiveness(node=n:2, point=MirPoint(block=b:0, statement=null), edge=null, observed=true)",
    ])}`);
    equal(product.printFacts(input), expected, "complete shared-inline by-value spelling");
    equal(product.parseFacts(expected), { kind: "parsed", value: input }, "complete equal inline values after parsing");
    const supplied = setup(input, []);
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [], "shared inline point is not an inline cycle");
  });
  for (const [name, value, spelling] of [["negative zero", -0, "-0"], ["not a number", NaN, "NaN"], ["positive infinity", Infinity, "+Infinity"], ["negative infinity", -Infinity, "-Infinity"], ["fractional", 0.5, "0.5"], ["exponent", 1e30, "1e+30"]]) {
    const input = emptyFacts(); input.liveness.stores = [{ node: 1, point: { block: 0, statement: value }, edge: null, observed: false }];
    const expected = emptyFactsText.replace("stores=[]", `stores=${arrayText([`StoreLiveness(node=n:1, point=MirPoint(block=b:0, statement=${spelling}), edge=null, observed=false)`])}`);
    await textCase(`total plain number ${name}`, input, expected, product.printFacts, product.parseFacts);
  }
  for (const edge of [null, "continue", "resume", "return", "unwind"]) {
    const input = emptyFacts();
    input.liveness.stores = [{ node: 1, point: { block: 0, statement: null }, edge, observed: true }];
    const expected = emptyFactsText.replace("stores=[]", `stores=${arrayText([
      `StoreLiveness(node=n:1, point=MirPoint(block=b:0, statement=null), edge=${JSON.stringify(edge)}, observed=true)`,
    ])}`);
    await textCase(`store edge ${edge} exact transport`, input, expected, product.printFacts, product.parseFacts);
  }
  await suite.test("store edge is required and rejects removed block and successor spellings", () => {
    const old = "StoreLiveness(node=n:1, point=MirPoint(block=b:0, statement=null), observed=false)";
    const missing = emptyFactsText.replace("stores=[]", `stores=${arrayText([old])}`);
    const offset = missing.indexOf("observed=false"); const before = missing.slice(0, offset).split("\n");
    malformed(product.parseFacts, missing, offset, ["edge"], "observed", "omitted edge is not an implicit null", before.length, before.at(-1).length + 1);
    for (const [spelling, found] of [["b:0", "b"], ["0", "0"], ['"next"', '"next"'], ['"normal"', '"normal"'], ['"handler"', '"handler"']]) {
      const row = old.replace("observed=false", `edge=${spelling}, observed=false`);
      const text = emptyFactsText.replace("stores=[]", `stores=${arrayText([row])}`);
      const position = text.indexOf(`edge=${spelling}`) + "edge=".length; const lines = text.slice(0, position).split("\n");
      malformed(product.parseFacts, text, position, ['"continue"', '"resume"', '"return"', '"unwind"'], found,
        `removed edge spelling ${spelling}`, lines.length, lines.at(-1).length + 1);
    }
  });

  for (const [name, value, spelling] of [["negative zero", -0, "-0"], ["NaN", NaN, "NaN"], ["positive infinity", Infinity, "+Infinity"],
    ["negative infinity", -Infinity, "-Infinity"], ["negative", -1, "-1"], ["fractional", 0.5, "0.5"]]) {
    const input = emptyFacts(); input.initialization.reads = [{ node: value, place: 0, assigned: false }];
    const expected = emptyFactsText.replace("reads=[]", `reads=${arrayText([`InitializationFact(node=n:${spelling}, place=p:0, assigned=false)`])}`);
    await textCase(`total numeric identity ${name}`, input, expected, product.printFacts, product.parseFacts);
  }
  for (const [value, escaped] of [["", '""'], ['"\\/\b\f\n\r\t\u0000\u001f', '"\\\"\\\\/\\b\\f\\n\\r\\t\\u0000\\u001f"'],
    ["\ud800", '"\\ud800"'], ["\udfff", '"\\udfff"'], ["\ud83d\ude80", '"🚀"']]) {
    const input = abi(); input.fingerprint = value;
    await textCase(`UTF-16 fingerprint ${escaped}`, input, abiText(64).replace('"abi-64"', escaped), product.printMetadata, product.parseMetadata);
  }
  await suite.test("every nonempty tuple position rejects its own empty array before verification", () => {
    const origins = "open(id=origins:0, producers=[], includesAbsence=false, boundaries=[])";
    const factsText = emptyFactsText.replace("origins=[], boundaries=[]", `origins=${arrayText([origins])}, boundaries=[]`);
    const originsOffset = factsText.indexOf("boundaries=[]") + "boundaries=".length;
    malformed(product.parseFacts, factsText, originsOffset, ["nonempty array"], "[", "facts origins boundary tuple", 2, origins.length);
    const summaryText = emptySummaryText.replace("complete(id=origins:0, producers=[], includesAbsence=false)", origins);
    const summaryOffset = summaryText.indexOf("boundaries=[]") + "boundaries=".length;
    malformed(product.parseSummary, summaryText, summaryOffset, ["nonempty array"], "[", "summary origins boundary tuple", 2, origins.length);
    const reason = "unproven(node=n:1, guards=[], reason=invalidated(sites=[]))";
    const refinementText = emptyFactsText.replace("refinements=[]", `refinements=${arrayText([reason])}`);
    const reasonOffset = refinementText.indexOf("sites=[]") + "sites=".length;
    malformed(product.parseFacts, refinementText, reasonOffset, ["nonempty array"], "[", "refinement invalidation tuple", 2, reason.indexOf("[]", reason.indexOf("sites=")) + 3);
    for (const field of ["parameters", "captures"]) for (const role of ["reads", "writes"]) {
      const paths = "open(paths=[], boundaries=[])";
      const row = field === "parameters"
        ? `ParameterEffect(slot=parameter(index=0), reads=${role === "reads" ? paths : "complete(paths=[])"}, writes=${role === "writes" ? paths : "complete(paths=[])"})`
        : `CaptureEffect(index=0, reads=${role === "reads" ? paths : "complete(paths=[])"}, writes=${role === "writes" ? paths : "complete(paths=[])"})`;
      const text = emptySummaryText.replace(`${field}=[]`, `${field}=${arrayText([row])}`);
      const offset = text.indexOf("boundaries=[]", text.indexOf(`${field}=[`)) + "boundaries=".length;
      const before = text.slice(0, offset).split("\n");
      malformed(product.parseSummary, text, offset, ["nonempty array"], "[", `${field}.${role} tuple`, before.length, before.at(-1).length + 1);
    }
  });

  const arenaTextCase = async (name, field, rows, authored) => {
    const input = emptyFacts(); input.arena[field] = rows;
    await textCase(name, input, emptyFactsText.replace(`${field}=[]`, `${field}=${arrayText(authored)}`), product.printFacts, product.parseFacts);
    const retained = emptySummary(); retained.arena[field] = rows;
    const needle = field === "origins" ? `origins=${arrayText(["complete(id=origins:0, producers=[], includesAbsence=false)"])}` : `${field}=[]`;
    await textCase(`${name}: summary`, retained, emptySummaryText.replace(needle, `${field}=${arrayText(authored)}`), product.printSummary, product.parseSummary);
  };
  const libraryText = 'LibraryExportIdentity(module=LibraryModuleIdentity(providerId="fixture", providerVersion="1", packageName=null, moduleSpecifier="facts", providerModuleId="main"), exportId="allocation", memberId=null, signatureId=null)';
  const producerTexts = [
    [{ kind: "allocation", at: { kind: "node", node: { kind: "body", value: nodeRef(1) } } }, `allocation(id=producer:0, path=null, at=node(node=body(value=${nodeText(1)})))`],
    [{ kind: "allocation", at: { kind: "declared", identity: libraryIdentity, site: 0 } }, `allocation(id=producer:0, path=null, at=declared(identity=${libraryText}, site=0))`],
    [{ kind: "parameter", index: 0 }, "parameter(id=producer:0, path=null, index=0)"],
    [{ kind: "capture", index: 0 }, "capture(id=producer:0, path=null, index=0)"],
    [{ kind: "receiver" }, "receiver(id=producer:0, path=null)"],
    [{ kind: "shared", definition: definitions.f, path: 0 }, `shared(id=producer:0, path=path:0, definition=def:"${definitions.f}")`],
    [{ kind: "immutable-operation-result", at: nodeRef(1), block: 0 }, `immutable-operation-result(id=producer:0, path=null, at=${nodeText(1)}, block=b:0)`],
    ...["awaited", "sent", "return", "thrown"].map(channel => [{ kind: "suspension-input", at: nodeRef(1), block: 0, channel }, `suspension-input(id=producer:0, path=null, at=${nodeText(1)}, block=b:0, channel="${channel}")`]),
    [{ kind: "created-call-result", exit: "return", at: nodeRef(1), callee: { kind: "direct", definition: definitions.callee } }, `created-call-result(id=producer:0, path=null, at=${nodeText(1)}, exit="return", callee=direct(definition=def:"${definitions.callee}"))`],
    [{ kind: "open-call-result", exit: "return", at: nodeRef(1), callee: { kind: "indirect" } }, `open-call-result(id=producer:0, path=null, at=${nodeText(1)}, exit="return", callee=indirect())`],
  ];
  for (const [row, expected] of producerTexts) await arenaTextCase(`producer transport ${expected}`, "producers", [{ id: 0, path: null, ...row }], [expected]);
  const fullIdentity = { ...libraryIdentity, module: { ...libraryIdentity.module, packageName: "@fixture/facts" }, memberId: "field", signatureId: "call" };
  await arenaTextCase("declared site retains every provider package member and signature identity", "producers", [{ id: 0, path: null, kind: "allocation", at: { kind: "declared", identity: fullIdentity, site: 1 } }],
    [`allocation(id=producer:0, path=null, at=declared(identity=${libraryText.replace("packageName=null", 'packageName="@fixture/facts"').replace("memberId=null", 'memberId="field"').replace("signatureId=null", 'signatureId="call"')}, site=1))`]);
  for (const [projection, expected] of [[{ kind: "element" }, "element()"], [{ kind: "deref" }, "deref()"], [{ kind: "index", constant: 9007199254740993n }, "index(constant=9007199254740993n)"]]) {
    await arenaTextCase(`projection transport ${projection.kind}`, "projections", [{ id: 0, parent: null, projection }], [`ProjectionPath(id=path:0, parent=null, projection=${expected})`]);
  }
  await arenaTextCase("full correlated value-context transport", "contexts", [{ id: 0, receiver: 1, arguments: [{ kind: "provided", origins: 1 }, { kind: "provided", origins: 0 }], captures: [{ index: 0, location: 1, cell: 0 }] }],
    [`ValueContext(id=context:0, receiver=origins:1, arguments=${arrayText(["provided(origins=origins:1)", "provided(origins=origins:0)"])}, captures=${arrayText(["CaptureLocation(index=0, location=bound:1, cell=cell:0)"])})`]);
  await suite.test("omitted and provided origins have distinct closed wire arms", () => {
    const input = emptyFacts();
    input.arena.contexts = [{ id: 0, receiver: null, arguments: [{ kind: "omitted" }, { kind: "provided", origins: 0 }], captures: [] }];
    input.arena.origins = [{ id: 0, kind: "complete", producers: [], includesAbsence: true }];
    const printed = product.printFacts(input);
    assert.equal(printed.includes("omitted()"), true);
    assert.equal(printed.includes("provided(origins=origins:0)"), true);
    equal(product.parseFacts(printed), { kind: "parsed", value: input }, "provided absence is not omission");
    assert.equal(product.parseFacts(printed.replace("omitted()", "omitted(origins=origins:0)")).kind, "invalid-text");
    assert.equal(product.parseFacts(printed.replace("provided(origins=origins:0)", "origins:0")).kind, "invalid-text");
  });
  for (const kind of ["complete", "open"]) {
    const row = { kind, id: 0, producers: [0, 1], includesAbsence: true };
    if (kind === "open") row.boundaries = [1, 0];
    await arenaTextCase(`origin transport ${kind}`, "origins", [row], [`${kind}(id=origins:0, producers=${arrayText(["bound:0", "bound:1"])}, includesAbsence=true${kind === "open" ? `, boundaries=${arrayText(["boundary:1", "boundary:0"])}` : ""})`]);
  }
  for (const kind of ["external-input", "external-write", "opaque-write", "opaque-result", "unclassified-exposure", "opaque-invocation", "unresolved-transport"]) {
    const row = { id: 0, kind, at: { kind: "node", node: { kind: "body", value: nodeRef(1) } }, subject: 0, owner: 1, bindings: emptyBindings(), context: 0, detail: "unknown" };
    await arenaTextCase(`open boundary transport ${kind}`, "boundaries", [row], [`${kind}(id=boundary:0, at=node(node=body(value=${nodeText(1)})), subject=producer:0, owner=producer:1, bindings=${bindingsText}, context=context:0, detail="unknown")`]);
    row.owner = null;
    await arenaTextCase(`open boundary without invented owner ${kind}`, "boundaries", [row], [`${kind}(id=boundary:0, at=node(node=body(value=${nodeText(1)})), subject=producer:0, owner=null, bindings=${bindingsText}, context=context:0, detail="unknown")`]);
  }
  const fullBindings = {
    classBindings: [{ kind: "bound", parameter: parameterDef(definitions.f, 0), type: 0 }, { kind: "rigid", parameter: parameterDef(definitions.f, 1) }],
    methodBindings: [{ kind: "bound", parameter: parameterDef(definitions.callee, 0), type: 1 }],
    capturedBindings: [{ kind: "rigid", parameter: parameterDef(definitions.other, 0) }],
    selfBindings: [{ kind: "bound", owner: definitions.f, type: 0 }, { kind: "rigid", owner: definitions.other }],
  };
  const fullBindingsText = `BindingVector(classBindings=${arrayText([
    `bound(parameter=def:"${parameterDef(definitions.f, 0)}", type=t:0)`, `rigid(parameter=def:"${parameterDef(definitions.f, 1)}")`,
  ])}, methodBindings=${arrayText([`bound(parameter=def:"${parameterDef(definitions.callee, 0)}", type=t:1)`])}, capturedBindings=${arrayText([
    `rigid(parameter=def:"${parameterDef(definitions.other, 0)}")`,
  ])}, selfBindings=${arrayText([`bound(owner=def:"${definitions.f}", type=t:0)`, `rigid(owner=def:"${definitions.other}")`])})`;
  await arenaTextCase("all four complete binding-vector families retain correlation", "boundProducers", [{ id: 0, producer: 1, bindings: fullBindings, context: 0 }],
    [`BoundProducer(id=bound:0, producer=producer:1, bindings=${fullBindingsText}, context=context:0)`]);
  {
    const input = emptyFacts(); input.execution.instance.bindings = { kind: "instantiated", bindings: fullBindings };
    await textCase("complete instantiated body identity transport", input,
      emptyFactsText.replace("bindings=parametric()", `bindings=instantiated(bindings=${fullBindingsText})`), product.printFacts, product.parseFacts);
  }
  {
    const input = emptySummary(); input.key.execution.instance.bindings = { kind: "instantiated", bindings: fullBindings };
    await textCase("complete instantiated summary identity transport", input,
      emptySummaryText.replace("bindings=parametric()", `bindings=instantiated(bindings=${fullBindingsText})`), product.printSummary, product.parseSummary);
  }
  {
    const input = abi(); input.key.bindings = { kind: "instantiated", bindings: fullBindings };
    await textCase("complete instantiated metadata identity transport", input,
      abiText(64).replace("bindings=parametric()", `bindings=instantiated(bindings=${fullBindingsText})`), product.printMetadata, product.parseMetadata);
  }
  const retainedInventory = graph();
  retainedInventory.operations[0].execution.instance.bindings = { kind: "instantiated", bindings: fullBindings };
  await textCase("complete instantiated required-operation identity transport", retainedInventory,
    graphText.replace("bindings=parametric()", `bindings=instantiated(bindings=${fullBindingsText})`),
    product.printDependencyInventory, product.parseDependencyInventory);

  const prepareInvocationKeys = (input, supplied) => {
    for (const invocation of input.origins.invocations) for (const alternative of invocation.alternatives) {
      const before = summaryOwner(clone(alternative.summary));
      const arena = supplied.canonicalArenas.get(ownerKey(before));
      const provided = alternative.resolution.decision.parameters.filter(parameter => parameter.kind === "argument").length;
      if (alternative.resolution.activation !== null) {
        alternative.summary = { kind: "body", execution: { instance: clone(alternative.resolution.activation), provided } };
      } else {
        assert.equal(alternative.summary.kind, "declared", "a bodyless fixture supplies its actual complete declaration request");
        alternative.summary.execution.request.bindings = { kind: "instantiated", bindings: clone(alternative.resolution.decision.implementationBindings) };
        alternative.summary.execution.provided = provided;
        const completion = alternative.resolution.decision.completion.signature;
        if (supplied.types.signatures[completion]?.id === completion) supplied.signatureRequests.set(signatureRequestKey(alternative.summary.execution.request), completion);
      }
      const after = summaryOwner(alternative.summary);
      if (arena !== undefined) supplied.canonicalArenas.set(ownerKey(after), arena);
      for (const argument of alternative.arguments) if (isDeepStrictEqual(argument.formal.owner, before)) argument.formal.owner = clone(after);
    }
  };
  const factOpposite = async (name, prepare, amend, expected) => suite.test(name, () => {
    const input = bodyFacts();
    const supplied = setup(input);
    prepare(input, supplied);
    prepareInvocationKeys(input, supplied);
    supplied.canonicalArenas.set(ownerKey({ kind: "body", execution: input.execution }), clone(input.arena));
    supplyScopes(supplied, { kind: "body", execution: input.execution }, supplied.scopeRows.body);
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [], `${name}: independently valid complete fixture`);
    verificationStops(account => product.verifyFacts(input, supplied.mir, supplied.context, account));
    const invalid = clone(input);
    amend(invalid, supplied);
    verificationStops(account => product.verifyFacts(invalid, supplied.mir, supplied.context, account));
    equal(completeVerification(product.verifyFacts(invalid, supplied.mir, supplied.context, verificationAccount())), expected, `${name}: complete minimal violation vector`);
  });
  const unchanged = () => {};
  const orderMessage = "Fact rows retain distinct canonical endpoint order.";
  const arenaSite = (kind, key, id) => ({ kind, owner: owner(), [key]: id });
  await factOpposite("Facts propagate their actual logical-cell carrier violation unchanged",
    input => { input.arena.cells = [cell(0)]; },
    input => { input.arena.cells[0].id = 9; },
    [violation("cell-id-dense", { kind: "cell", owner: owner(), cell: 0 },
      "Logical cell IDs equal their dense positions in this exact arena.")]);
  await suite.test("relational index paths admit the actual signed integer key before the next path", async () => {
    const { verifyRelationalArena } = await import("../../packages/host/dist/ir-facts/verify-relations.js");
    const { admitOwnerIdentity } = await import("../../packages/host/dist/ir-facts/verification.js");
    const { accountFailure, createAccount, remainingWork } = await import("../../packages/host/dist/dataflow/index.js");
    const input = bodyFacts();
    const ordinal = input.arena.projections.length;
    const reads = [];
    for (const value of [128n, -128n]) input.arena.projections.push({ id: input.arena.projections.length, parent: null,
      projection: { kind: "index", get constant() { reads.push(value); return value; } } });
    const supplied = setup(input);
    const identity = owner();
    const limits = { maximumWork: 10000, maximumResultEntries: 10000 };
    const ownership = createAccount(limits);
    assert.equal(admitOwnerIdentity(identity, ownership), null);
    const prefix = 1 + limits.maximumWork - remainingWork(ownership) + ordinal + 1;
    const firstKey = 1 + 8 + 16 + 16 + 8;
    for (let maximumWork = prefix - 1; maximumWork <= prefix + firstKey; maximumWork += 1) {
      reads.length = 0;
      const account = createAccount({ ...limits, maximumWork });
      const stopped = verifyRelationalArena(input.arena, identity, supplied.context, account);
      assert.equal(stopped, accountFailure(account));
      assert.deepEqual(reads, maximumWork <= prefix ? [] : [128n]);
    }
    reads.length = 0;
    assert.deepEqual(completeVerification(verifyRelationalArena(input.arena, identity, supplied.context, createAccount(limits))), []);
    assert.deepEqual(reads, [128n, -128n]);
    const sparse = { ...input.arena, projections: input.arena.projections.slice() };
    delete sparse.projections[ordinal];
    assert.deepEqual(completeVerification(verifyRelationalArena(sparse, identity, supplied.context, createAccount(limits))),
      [violation("projection-id-dense", arenaSite("projection", "projection", ordinal), "Projection IDs must equal their dense arena positions.")]);
  });
  await suite.test("relational arenas pay for each qualified producer, context and binding before opening it", async group => {
    const { loadFrontFixture } = await import("./fixtures/front/checked-module.mjs");
    const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
    const { nativeInt32Input } = await import("./fixtures/native-int32-input.mjs");
    const { captureSourceBarrier } = await import("../../packages/host/dist/pipeline/source-barrier.js");
    const { typeSourceBarrier } = await import("../../packages/host/dist/pipeline/typed-barrier.js");
    const { analyzeTypedSource } = await import("../../packages/host/dist/pipeline/analysis-barrier.js");
    const { accountFailure, createAccount } = await import("../../packages/host/dist/dataflow/index.js");
    const { InvocationAccount } = await import("../../packages/host/dist/dataflow/account.js");
    const { admitBindingIdentity, admitOwnerIdentity } = await import("../../packages/host/dist/ir-facts/verification.js");
    const { verifyRelationalArena } = await import("../../packages/host/dist/ir-facts/verify-relations.js");
    const fixture = await loadFrontFixture();
    const analyze = input => {
      const captured = captureSourceBarrier(input);
      assert.equal(captured.kind, "ok", JSON.stringify(captured.diagnostics));
      const account = createAccount(input.limits.dataflow);
      const typed = typeSourceBarrier(input, captured.value, account);
      assert.equal(typed.kind, "ok", JSON.stringify(typed.diagnostics));
      const analyzed = analyzeTypedSource(input, typed.value, account);
      assert.equal(analyzed.kind, "ok", JSON.stringify(analyzed.diagnostics));
      return analyzed.value;
    };
    const qualified = facts => ({ kind: "body", execution: facts.execution });
    const prefix = owner => {
      const account = verificationAccount();
      assert.equal(admitOwnerIdentity(owner, account), null);
      const { work, entries } = InvocationAccount.stateOf(account);
      return [1 + work, 6 + entries];
    };
    const verify = (facts, context) =>
      completeVerification(product.verifyFacts(facts, context.mirBody(facts.execution.instance), context, verificationAccount()));
    const readSlot = (rows, position, read) => Object.defineProperty(rows.slice(), position, { get: () => {
      read();
      return rows[position];
    } });
    const verifyFrontiers = (invoke, expected) => {
      const observed = account => {
        const reads = new Map();
        const result = invoke(account, name => {
          const { work, entries } = InvocationAccount.stateOf(account);
          if (!reads.has(name)) reads.set(name, [work, entries]);
        });
        return { result, reads };
      };
      const full = verificationAccount();
      const completed = observed(full);
      assert.deepEqual(completeVerification(completed.result), []);
      assert.deepEqual([...completed.reads], expected, "each actual input is first read at its funded position");
      const final = InvocationAccount.stateOf(full);
      for (const [label, [work, entries]] of expected) {
        for (const [dimension, maximumWork, maximumResultEntries] of [
          ["work", work - 1, final.entries], ["result-entries", final.work, entries - 1],
        ]) {
          const account = createAccount({ maximumWork, maximumResultEntries });
          const stopped = observed(account);
          assert.equal(stopped.result, accountFailure(account), label);
          assert.equal(stopped.result.kind, "resource-limit", label);
          assert.equal(stopped.result.dimension, dimension, label);
          assert.equal("violations" in stopped.result, false, label);
          assert.deepEqual([...stopped.reads.keys()], expected.filter(([, [needWork, needEntries]]) =>
            needWork <= maximumWork && needEntries <= maximumResultEntries).map(([name]) => name), `${label}: funded prefix`);
          assert.equal(invoke(account, () => assert.fail("A sticky stop must not open any relational input.")), stopped.result);
        }
      }
      return [final.work, final.entries];
    };

    const { facts, verification } = analyze(analysisInput(fixture, "sdk-minimal", `
      function choose<T>(input: string): string { return input; }
      export function first(input: string): string { return choose<boolean>(input); }
      export function second(input: string): string { return choose<string>(input); }
      export function capture(left: boolean): boolean {
        let current: boolean = left;
        const saved = left;
        const output = saved === current;
        return output;
      }
    `, ["first", "second", "capture"]));
    await group.test("same body and row ordinals cannot borrow another selected binding", () => {
      const variants = [...facts.values()].filter(row => row.arena.boundProducers.some(bound => bound.bindings.methodBindings.length === 1));
      assert.equal(variants.length, 2);
      const [bodyFacts, other] = variants;
      const owner = qualified(bodyFacts);
      const { arena } = bodyFacts;
      const [expectedContext] = arena.contexts;
      const [bound] = arena.boundProducers;
      const [otherBound] = other.arena.boundProducers;
      const [empty, populated] = arena.origins;
      assert.equal(bodyFacts.execution.instance.body, other.execution.instance.body);
      assert.equal(bodyFacts.execution.provided, other.execution.provided);
      assert.deepEqual([bound.id, bound.context, bound.producer], [otherBound.id, otherBound.context, otherBound.producer]);
      assert.notEqual(bound.bindings.methodBindings[0].type, otherBound.bindings.methodBindings[0].type);
      assert.equal(verification.arenaOf(owner) === arena, true);
      assert.equal(verification.arenaOf(qualified(other)) === other.arena, true);
      assert.deepEqual(verify(bodyFacts, verification), []);
      assert.deepEqual(verify(other, verification), []);
      const crossed = { ...arena, boundProducers: [{ ...bound, bindings: otherBound.bindings }] };
      assert.deepEqual(completeVerification(verifyRelationalArena(crossed, owner, verification, verificationAccount())),
        [violation("origin-alternatives-correlated", { kind: "bound-producer", owner, producer: bound.id },
          "Producer, complete type bindings and value context remain one canonical correlated alternative.")]);

      const [work, entries] = prefix(owner);
      const bindingAccount = verificationAccount();
      assert.equal(admitBindingIdentity(bound.bindings, bindingAccount), null);
      const bindingPrice = InvocationAccount.stateOf(bindingAccount);
      assert.equal(empty.producers.length, 0);
      assert.deepEqual(populated.producers, [bound.id]);
      assert.equal(arena.boundaries.length, 0);
      const emptyOriginsWork = work + 7 + 2 * bindingPrice.work;
      const emptyOriginsEntries = entries + 5 + 2 * bindingPrice.entries;
      const completePrice = verifyFrontiers((account, read) => {
        let vectorReads = 0;
        let bindingReads = 0;
        const alternatives = readSlot(populated.producers, 0, () => read("origin alternative"));
        const populatedOrigins = { ...populated, get producers() {
          read("origin vector");
          assert.equal(++vectorReads, 1, "checks and payload encoding share the admitted vector");
          return alternatives;
        } };
        const boundProducer = { ...bound, get bindings() {
          read("binding vector");
          assert.equal(++bindingReads, 1, "admission and key encoding share the same complete binding");
          return bound.bindings;
        } };
        return verifyRelationalArena({
          ...arena,
          producers: readSlot(arena.producers, 0, () => read("producer")),
          contexts: readSlot([{ ...expectedContext,
            arguments: readSlot(expectedContext.arguments, 0, () => read("argument")),
          }], 0, () => read("context")),
          boundProducers: readSlot([boundProducer], 0, () => read("bound")),
          origins: readSlot([empty, populatedOrigins], 0, () => read("origins")),
        }, owner, { ...verification, arenaOf: selected => {
          assert.equal(selected === owner, true);
          read("ready owner");
          return verification.arenaOf(selected);
        } }, account);
      }, [
        ["producer", [work + 1, entries + 1]], ["ready owner", [work + 2, entries + 1]],
        ["context", [work + 3, entries + 2]], ["argument", [work + 4, entries + 3]], ["bound", [work + 6, entries + 4]],
        ["binding vector", [work + 6, entries + 4]],
        ["origins", [emptyOriginsWork, emptyOriginsEntries]],
        ["origin vector", [emptyOriginsWork + 4, emptyOriginsEntries + 1]],
        ["origin alternative", [emptyOriginsWork + 5, emptyOriginsEntries + 2]],
      ]);
      assert.deepEqual(completePrice, [emptyOriginsWork + 10, emptyOriginsEntries + 2]);
    });
    await group.test("actual value and location captures retain independent ordinal order", () => {
      const selected = [...facts.values()].find(row => verification.tirBody(row.execution.instance).root.kind === "BinaryExpression");
      assert.ok(selected);
      const owner = qualified(selected);
      const { arena } = selected;
      const [context] = arena.contexts;
      const [copied, location] = context.captures;
      assert.deepEqual(context.captures.map(row => [row.index, "origins" in row]), [[0, true], [1, false]]);
      assert.deepEqual(verify(selected, verification), []);
      const [work, entries] = prefix(owner);
      const invokePaid = (account, read) => {
        const captures = readSlot(context.captures, 0, () => read("value capture"));
        Object.defineProperty(captures, 1, { get: () => { read("location capture"); return location; } });
        return verifyRelationalArena({ ...arena, contexts: [{ ...context, captures }] }, owner, verification, account);
      };
      verifyFrontiers(invokePaid, [
        ["value capture", [work + 5, entries + 4]], ["location capture", [work + 6, entries + 5]],
      ]);
      const reversed = { ...arena, contexts: [{ ...context, captures: [location, copied] }] };
      const site = { kind: "context", owner, context: context.id };
      const invoke = account => verifyRelationalArena(reversed, owner, verification, account);
      assert.deepEqual(completeVerification(invoke(verificationAccount())), [
        violation("capture-locations-exact", site, "Captures retain distinct ordered indices, bound value subjects and their actual separately supplied logical cells."),
        violation("capture-locations-exact", site, "A capture vector retains actual storage locations rather than creation-time values."),
      ]);
      verificationStops(invoke);
    });
    await group.test("an admitted allocation reads one actual site and rejects a foreign qualified site", async () => {
      const source = name => `export function ${name}(values: Native[], value: Native): Native {
        try { return [...values, value].length; } catch (error) { throw error; }
      }`;
      const input = await nativeInt32Input(fixture, source("firstArray") + source("secondArray"), true, ["firstArray", "secondArray"]);
      const native = input.snapshot.nativeFacts;
      const nativeFacts = { ...native, arrayConstruction: { kind: "exact-length", extentFailure: "abort", rangeCopy: "contiguous" },
        arrayExtents: native.arrayExtents.map(row => row.carrier === "array" ? { ...row, result: "int32" } : row) };
      const analysis = analyze({ ...input, snapshot: { ...input.snapshot, nativeFacts } });
      const variants = [...analysis.facts.values()].filter(row => row.arena.producers.some(producer => producer.kind === "allocation"));
      assert.equal(variants.length, 2);
      const [selected, foreign] = variants;
      const owner = qualified(selected);
      const { arena } = selected;
      const allocation = arena.producers.find(row => row.kind === "allocation");
      const foreignAllocation = foreign.arena.producers.find(row => row.kind === "allocation");
      assert.equal(allocation.at.node.value.body, selected.execution.instance.body);
      assert.equal(foreignAllocation.at.node.value.body, foreign.execution.instance.body);
      assert.notEqual(foreignAllocation.at.node.value.body, allocation.at.node.value.body);
      assert.equal(analysis.verification.nodeExists(foreignAllocation.at.node), true);
      const start = analysis.verification.mirBody(selected.execution.instance).blocks.find(row => row.terminator.kind === "array-start");
      assert.ok(start);
      assert.deepEqual(start.terminator.tir, allocation.at.node.value);
      assert.deepEqual(verify(selected, analysis.verification), []);
      assert.deepEqual(verify(foreign, analysis.verification), []);
      const replace = row => ({ ...arena, producers: arena.producers.map(producer => producer.id === allocation.id ? row : producer) });
      assert.deepEqual(verify({ ...selected, arena: replace({ ...allocation, at: foreignAllocation.at }) }, analysis.verification),
        [violation("cross-owner-qualified", { kind: "node", at: foreignAllocation.at.node },
          "A relational occurrence must belong to the same actual body or summary owner.")]);
      const [work, entries] = prefix(owner);
      verifyFrontiers((account, read) => {
        let reads = 0; let nodeReads = 0;
        const retained = { ...allocation.at, get node() {
          read("qualified node");
          assert.equal(++nodeReads, 1, "the qualified node is retained before checking or encoding");
          return allocation.at.node;
        } };
        return verifyRelationalArena(replace({ ...allocation, get at() {
          read("site");
          assert.equal(++reads, 1, "verification and canonical key share the admitted source occurrence");
          return retained;
        } }), owner, analysis.verification, account);
      }, [
        ["site", [work + allocation.id + 2, entries + allocation.id + 1]],
        ["qualified node", [work + allocation.id + 2, entries + allocation.id + 1]],
      ]);
    });
  });
  const basicCases = [
    ["body-instance-exact", (value, supplied) => { supplied.mir.bindings = { kind: "instantiated", bindings: emptyBindings() }; }, bodySite(),
      "Facts, TIR and MIR retain one exact body and complete binding environment."],
    ["cross-owner-qualified", value => { value.arena.producers[0].at.node.value.body = otherBody; }, { kind: "node", at: { kind: "body", value: { body: otherBody, node: 1 } } },
      "A relational occurrence must belong to the same actual body or summary owner."],
    ["relational-site-resolves", value => { value.arena.producers[0].at.node.value.node = 99; }, nodeSite(99),
      "A relational site must retain an existing qualified source occurrence."],
    ["producer-id-dense", value => { value.arena.producers[0].id = 9; }, arenaSite("producer", "producer", 9), "Producer IDs must equal their dense arena positions."],
    ["context-id-dense", value => { value.arena.contexts[0].id = 9; }, arenaSite("context", "context", 9), "Value-context IDs must equal their dense arena positions."],
    ["bound-producer-id-dense", value => { value.arena.boundProducers[0].id = 9; }, arenaSite("bound-producer", "producer", 9), "Bound-producer IDs must equal their dense arena positions."],
    ["origins-id-dense", value => { value.arena.origins[1].id = 9; }, arenaSite("origins", "origins", 9), "Origins IDs must equal their dense arena positions."],
    ["boundary-id-dense", value => { value.arena.boundaries[0].id = 9; }, arenaSite("boundary", "boundary", 9), "Boundary IDs must equal their dense arena positions."],
    ["projection-id-dense", value => { value.arena.projections[0].id = 9; }, arenaSite("projection", "projection", 9), "Projection IDs must equal their dense arena positions."],
    ["projection-parent-precedes", value => { value.arena.projections[1].parent = 1; }, arenaSite("projection", "projection", 1), "A projection parent must reference an earlier row of the same arena."],
    ["projection-unique", value => { value.arena.projections[1] = { id: 1, parent: null, projection: { kind: "deref" } }; }, arenaSite("projection", "projection", 1), "A parent and selected projection must identify exactly one arena row."],
    ["producer-unique", value => { value.arena.producers.push({ ...clone(value.arena.producers[0]), id: 1 }); }, arenaSite("producer", "producer", 1), "A producer identity and projection must identify exactly one arena row."],
    ["producer-resolves", value => { value.arena.producers[0].path = 99; }, arenaSite("producer", "producer", 0), "A producer projection must resolve in its own relational arena."],
    ["context-resolves", value => { value.arena.boundaries[0].context = 99; }, arenaSite("boundary", "boundary", 0), "A boundary retains its actual value context in the same arena."],
    ["bound-producer-resolves", value => { value.arena.origins[1].producers = [99]; }, arenaSite("origins", "origins", 1), "An origin alternative must reference an actual bound producer in its own arena."],
    ["origin-alternatives-order", value => { value.arena.origins[1].producers = [0, 0]; }, arenaSite("origins", "origins", 1), "Origin alternatives must be distinct and ordered by canonical bound-producer identity."],
    ["origin-alternatives-correlated", value => { value.arena.contexts.push({ id: 1, receiver: null, arguments: [], captures: [] }); value.arena.boundProducers[0].context = 1; }, arenaSite("bound-producer", "producer", 0),
      "Producer, complete type bindings and value context remain one canonical correlated alternative."],
    ["capture-locations-exact", value => { value.arena.cells = [cell(0)]; value.arena.contexts[0].captures = [{ index: 0, location: 0, cell: 0 }]; }, arenaSite("context", "context", 0),
      "A capture vector retains actual storage locations rather than creation-time values."],
    ["context-arguments-total", value => { value.arena.contexts[0].arguments = [{ kind: "provided", origins: 0 }]; }, arenaSite("context", "context", 0),
      "A value context retains every actual parameter and the actual receiver slot."],
    ["node-resolves", value => { value.initialization.reads = [{ node: 99, place: 0, assigned: true }]; }, nodeSite(99), "Every fact retains an actual source occurrence in its declared body domain."],
    ["place-resolves", value => { value.initialization.reads = [{ node: 1, place: 99, assigned: true }]; }, nodeSite(1), "A place reference resolves in this exact MIR body."],
    ["mir-point-resolves", value => { value.liveness.stores = [{ node: 1, point: { block: 99, statement: null }, edge: null, observed: false }]; }, nodeSite(1), "A MIR point names an actual block and statement, or that block's terminator."],
    ["point-refs-resolve", value => { value.origins.points = [{ point: { block: 99, statement: null }, place: 0, origins: 0 }]; }, bodySite(), "A MIR point names an actual block and statement, or that block's terminator."],
    ["origins-resolves", value => { value.origins.reads = [{ node: 1, place: 0, origins: 99 }]; }, nodeSite(1), "Origins resolve in this exact relational arena."],
    ["boundary-resolves", value => { value.origins.writes = [{ point: { block: 0, statement: null }, node: 1, operation: "mutation", destination: "binding", targets: [], owner: null, values: [], boundaries: [99] }]; }, nodeSite(1), "A boundary resolves in this exact arena."],
    ["live-segments-bounds", value => { value.liveness.locals = [{ local: 0, segments: [{ block: 0, first: 1, last: 0 }] }]; }, { kind: "local", local: { body, local: 0 } },
      "A live interval contains ordered actual statement or terminator positions in its own block."],
  ];
  for (const [rule, amend, site, message] of basicCases) {
    const before = rule === "origin-alternatives-correlated" ? [violation("context-resolves", arenaSite("context", "context", 1),
      "A value context retains its actual canonical owner and local identity.")] : [];
    const after = rule === "producer-id-dense" ? [
      violation("producer-resolves", arenaSite("bound-producer", "producer", 0), "A bound alternative must reference an actual producer in its own arena."),
      violation("producer-resolves", arenaSite("boundary", "boundary", 0), "A boundary retains its actual subject and optional mutation-owner producer."),
    ] : rule === "context-id-dense" ? [
      violation("context-resolves", arenaSite("context", "context", 9), "A value context retains its actual canonical owner and local identity."),
      violation("context-resolves", arenaSite("bound-producer", "producer", 0), "A bound alternative must retain its actual value context in the same arena."),
      violation("context-resolves", arenaSite("boundary", "boundary", 0), "A boundary retains its actual value context in the same arena."),
    ] : rule === "bound-producer-id-dense" ? [
      violation("origin-alternatives-correlated", arenaSite("bound-producer", "producer", 9), "Producer, complete type bindings and value context remain one canonical correlated alternative."),
      violation("bound-producer-resolves", arenaSite("origins", "origins", 1), "An origin alternative must reference an actual bound producer in its own arena."),
    ] : rule === "projection-id-dense" ? [violation("projection-parent-precedes", arenaSite("projection", "projection", 1),
      "A projection parent must reference an earlier row of the same arena.")] : [];
    await factOpposite(rule, unchanged, amend, [...before, violation(rule, site, message), ...after]);
  }
  for (const [field, rule, message] of [["producer", "producer-resolves", "A bound alternative must reference an actual producer in its own arena."],
    ["context", "context-resolves", "A bound alternative must retain its actual value context in the same arena."]]) {
    await factOpposite(`a bound alternative retains its actual ${field} reference`, unchanged,
      input => { input.arena.boundProducers[0][field] = 99; }, [
        violation(rule, arenaSite("bound-producer", "producer", 0), message),
        violation("origin-alternatives-correlated", arenaSite("bound-producer", "producer", 0), "Producer, complete type bindings and value context remain one canonical correlated alternative."),
        ...(field === "producer" ? [violation("bindings-complete", arenaSite("bound-producer", "producer", 0),
          "Every definition-null binding-vector occurrence retains its actual source scope in declared field order.")] : []),
      ]);
  }
  await factOpposite("a value context retains its actual receiver origin", unchanged,
    input => { input.arena.contexts[0].receiver = 99; }, [
      violation("origins-resolves", arenaSite("context", "context", 0), "A receiver origin must resolve in its own relational arena."),
      violation("context-arguments-total", arenaSite("context", "context", 0), "A value context retains every actual parameter and the actual receiver slot."),
    ]);
  await factOpposite("a value context retains its actual parameter origins", unchanged,
    input => { input.arena.contexts[0].arguments = [{ kind: "provided", origins: 99 }]; }, [
      violation("origins-resolves", arenaSite("context", "context", 0), "Every parameter-ordered argument must reference origins in its own arena."),
      violation("context-arguments-total", arenaSite("context", "context", 0), "A value context retains every actual parameter and the actual receiver slot."),
    ]);
  for (const invalid of [0, { kind: "omitted", origins: 0 }]) await factOpposite("a value context rejects an old or mixed slot arm", unchanged,
    input => { input.arena.contexts[0].arguments = [invalid]; }, [
      violation("context-arguments-total", arenaSite("context", "context", 0), "A parameter slot is either explicitly omitted or provided with actual origins."),
      violation("context-arguments-total", arenaSite("context", "context", 0), "A value context retains every actual parameter and the actual receiver slot."),
    ]);
  for (const field of ["subject", "owner"]) await factOpposite(`a boundary retains its actual ${field} producer`, unchanged,
    input => { input.arena.boundaries[0][field] = 99; },
    [violation("producer-resolves", arenaSite("boundary", "boundary", 0), "A boundary retains its actual subject and optional mutation-owner producer.")]);
  await factOpposite("an open origin retains its actual nonempty boundary reference", input => {
    input.arena.origins[1] = { ...input.arena.origins[1], kind: "open", boundaries: [0] };
  }, input => { input.arena.origins[1].boundaries = [99]; },
  [violation("boundary-resolves", arenaSite("origins", "origins", 1), "Every open-origin boundary must resolve in its own arena.")]);
  for (const field of ["mir", "tir"]) await factOpposite(`body-instance-exact ${field} identity`, unchanged,
    (input, supplied) => { supplied[field].body = otherBody; }, [violation("body-instance-exact", bodySite(), "Facts, TIR and MIR retain one exact body and complete binding environment.")]);
  await factOpposite("actual checked body declaration must exist", unchanged, (input, supplied) => { supplied.context.definitionExists = selected => selected !== definitions.f; },
    [violation("cross-owner-qualified", bodySite(), "The actual checked body retains an existing declaration owner.")]);
  await factOpposite("unknown actual relational owner is not an empty arena", unchanged, (input, supplied) => { supplied.context.arenaOf = () => null; },
    [violation("cross-owner-qualified", bodySite(), "The actual relational owner must resolve to its canonical arena.")]);
  for (const [field, rule, kind, key] of [["projections", "projection-id-dense", "projection", "projection"], ["producers", "producer-id-dense", "producer", "producer"],
    ["contexts", "context-id-dense", "context", "context"], ["boundProducers", "bound-producer-id-dense", "bound-producer", "producer"],
    ["origins", "origins-id-dense", "origins", "origins"], ["boundaries", "boundary-id-dense", "boundary", "boundary"]]) {
    const message = basicCases.find(entry => entry[0] === rule)[3];
    const following = field === "projections" ? [violation("projection-parent-precedes", arenaSite("projection", "projection", 1),
      "A projection parent must reference an earlier row of the same arena.")] : field === "producers" ? [
      violation("producer-resolves", arenaSite("bound-producer", "producer", 0), "A bound alternative must reference an actual producer in its own arena."),
      violation("producer-resolves", arenaSite("boundary", "boundary", 0), "A boundary retains its actual subject and optional mutation-owner producer."),
    ] : field === "contexts" ? [
      violation("context-resolves", arenaSite("context", "context", -0), "A value context retains its actual canonical owner and local identity."),
      violation("context-resolves", arenaSite("bound-producer", "producer", 0), "A bound alternative must retain its actual value context in the same arena."),
      violation("context-resolves", arenaSite("boundary", "boundary", 0), "A boundary retains its actual value context in the same arena."),
    ] : field === "boundProducers" ? [
      violation("origin-alternatives-correlated", arenaSite("bound-producer", "producer", -0), "Producer, complete type bindings and value context remain one canonical correlated alternative."),
      violation("bound-producer-resolves", arenaSite("origins", "origins", 1), "An origin alternative must reference an actual bound producer in its own arena."),
    ] : [];
    await factOpposite(`${rule} negative zero is not dense positive zero`, unchanged, input => { input.arena[field][0].id = -0; },
      [violation(rule, arenaSite(kind, key, -0), message), ...following]);
  }
  const declaredAllocation = (value, supplied) => {
    value.arena.producers[0].at = { kind: "declared", identity: clone(libraryIdentity), site: 0 };
    supplied.scopeRows.body = [emptyScope()];
    supplied.scopeRows.summary = [emptyScope()];
  };
  await factOpposite("declared-site-ordinal", declaredAllocation,
    value => { value.arena.producers[0].at.site = 1; }, [violation("declared-site-ordinal", { kind: "declared-site", owner: owner(), identity: libraryIdentity, site: 1 },
      "A logical site ordinal must name an actual declared allocation site of that export.")]);
  await factOpposite("declared count absent is not known zero", declaredAllocation,
    (value, supplied) => { supplied.context.declaredSiteCount = () => null; }, [violation("declared-site-ordinal", { kind: "declared-site", owner: owner(), identity: libraryIdentity, site: 0 },
      "A logical site ordinal must name an actual declared allocation site of that export.")]);
  await factOpposite("declared existence remains distinct from ordinal range", declaredAllocation,
    (value, supplied) => { supplied.context.libraryExportExists = () => false; }, [violation("relational-site-resolves", { kind: "declared-site", owner: owner(), identity: libraryIdentity, site: 0 },
      "A declared relational site must name an existing library export.")]);
  const put = (input, path, value) => { let parent = input; for (const part of path.slice(0, -1)) parent = parent[part]; parent[path.at(-1)] = value; };
  const initializationPlaces = (input, supplied) => {
    supplied.mir.locals.push({ id: 1, storage: 0, role: { kind: "temporary" }, mode: "local", source: null, origin: sourceOrigin(1) });
    supplied.mir.places.push({ id: 1, base: { kind: "local", local: 1 }, storage: 0, origin: sourceOrigin(1) });
    input.initialization.reads = [{ node: 1, place: 0, assigned: true }, { node: 1, place: 1, assigned: false },
      { node: 2, place: 0, assigned: true }];
    equal(product.parseFacts(product.printFacts(input)), { kind: "parsed", value: input }, "each initialization node/place and assigned value survives transport");
  };
  await factOpposite("initialization same-node place order", initializationPlaces, input => {
    const [first, second, third] = input.initialization.reads;
    input.initialization.reads = [second, first, third];
  }, [violation("initialization-order", nodeSite(1), orderMessage)]);
  await factOpposite("initialization duplicate node-place", initializationPlaces, input => {
    const [first, second, third] = input.initialization.reads;
    input.initialization.reads = [first, { ...first, assigned: false }, second, third];
  }, [violation("initialization-order", nodeSite(1), orderMessage)]);
  const simpleOrders = [
    ["stores-order", ["liveness", "stores"], node => ({ node, point: { block: 0, statement: null }, edge: null, observed: true })],
    ["initialization-order", ["initialization", "reads"], node => ({ node, place: 0, assigned: true })],
    ["reads-order", ["origins", "reads"], node => ({ node, place: 0, origins: 0 })],
    ["subjects-order", ["origins", "subjects"], node => ({ node, role: "value", path: null, origins: 0 })],
    ["writes-order", ["origins", "writes"], node => ({ node, point: { block: 0, statement: null }, operation: "initialization", destination: "binding", targets: [], owner: null, values: [], boundaries: [] })],
    ["escapes-order", ["origins", "escapes"], node => ({ node, point: { block: 0, statement: null }, producer: 0, target: { kind: "return" } })],
    ["callbacks-order", ["origins", "callbacks"], node => ({ node, argument: { kind: "provided", authoredIndex: 0, parameter: definitions.parameter, parameterIndex: 0,
      repeated: false, passing: "by-value", actual: 0, formal: { owner: summaryOwner(calleeSummaryKey()), producer: 0 }, projection: null }, timing: "synchronous", rejection: null, inputs: [] })],
    ["activations-order", ["origins", "activations"], node => ({ node, point: { block: 0, statement: null }, activation: instance(), context: 0, caller: null, entry: { kind: "provided", authoredIndex: 0, parameter: definitions.parameter, parameterIndex: 0,
      repeated: false, passing: "by-value", actual: 0, formal: { owner: summaryOwner(calleeSummaryKey()), producer: 0 }, projection: null } })],
    ["frontiers-order", ["origins", "frontiers"], node => ({ node, kind: "origin", subject: 0, context: 0 })],
    ["constructions-order", ["origins", "constructions"], node => ({ node, root: nodeRef(node), allocation: nodeRef(node), implementation: null, body: null, regions: [] })],
    ["errors-order", ["errorStorage", "errors"], node => ({ node, origins: 1, writes: [], retention: [], invalidations: [] })],
    ["pointers-order", ["pointerBacking", "pointers"], node => ({ node, returned: false, origins: 1, producers: [] })],
    ["raw-locations-order", ["rawLocations"], node => ({ node, operation: "to-raw", pointee: 0, layout: { metadata: { definition: definitions.layout, bindings: parametric() }, layout: 0 }, context: 0, bindings: emptyBindings() })],
    ["record-bindings-order", ["recordBindings"], node => ({ node, result: 0, layoutExpression: nodeRef(node), layout: { metadata: { definition: definitions.layout, bindings: parametric() }, layout: 0 }, context: 0, bindings: emptyBindings(), fields: [] })],
    ["memory-bindings-order", ["memoryBindings"], node => ({ node, kind: "bound", record: 3 })],
    ["closed-arrays-order", ["closedArrays"], node => ({ node, kind: "unproven", reason: { kind: "not-local-element-access", at: nodeRef(node) } })],
  ];
  for (const [rule, path, row] of simpleOrders) await factOpposite(rule, (input, supplied) => {
    put(input, path, [row(1), row(2)]);
    if (["raw-locations-order", "record-bindings-order"].includes(rule)) supplied.scopeRows.body.push(emptyScope(), emptyScope());
    if (rule === "callbacks-order" || rule === "activations-order") supplied.canonicalArenas.set(ownerKey(summaryOwner(calleeSummaryKey())), { ...arena(), producers: [{ id: 0, path: null, kind: "parameter", index: 0 }] });
    if (rule === "memory-bindings-order") input.recordBindings = [{ node: 3, result: 0, layoutExpression: nodeRef(3),
      layout: { metadata: { definition: definitions.layout, bindings: parametric() }, layout: 0 }, context: 0, bindings: emptyBindings(), fields: [] }];
    if (rule === "memory-bindings-order") supplied.scopeRows.body.push(emptyScope());
  }, input => { put(input, path, [row(2), row(1)]); }, [violation(rule, nodeSite(1), orderMessage)]);

  const localSite = local => ({ kind: "local", local: { body, local } });
  const withMirEndpoints = supplied => {
    supplied.mir.locals.push({ id: 1, storage: 0, role: { kind: "temporary" }, mode: "local", source: null, origin: sourceOrigin(2) });
    supplied.mir.places.push({ id: 1, base: { kind: "local", local: 1 }, storage: 0, origin: sourceOrigin(2) });
    supplied.mir.blocks[0].statements = [{ kind: "storage-live", local: 0, origin: sourceOrigin(1), tir: nodeRef(1) },
      { kind: "storage-dead", local: 0, origin: sourceOrigin(2), tir: nodeRef(2) }];
    supplied.mir.blocks.push({ id: 1, origin: sourceOrigin(3), tir: nodeRef(3), statements: [],
      terminator: { kind: "return", value: null, origin: sourceOrigin(3), tir: nodeRef(3) } });
  };
  const nodeMessage = "Every fact retains an actual source occurrence in its declared body domain.";
  const pointMessage = "A MIR point names an actual block and statement, or that block's terminator.";
  const placeMessage = "A place reference resolves in this exact MIR body.";
  const segmentMessage = "A live interval contains ordered actual statement or terminator positions in its own block.";
  const storeEdgeMessage = "A store edge names a role of the terminator at its point: continue, resume, return or a handler unwind.";
  await suite.test("a staged array records the actual observed handler store on its unwind edge", async () => {
    const { loadFrontFixture } = await import("./fixtures/front/checked-module.mjs");
    const { nativeInt32Input } = await import("./fixtures/native-int32-input.mjs");
    const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
    const input = await nativeInt32Input(await loadFrontFixture(), `
      export function read(values: Native[], value: Native): Native {
        try { return [...values, value].length; }
        catch (error) { throw error; }
      }
    `, true, ["read"]);
    const original = input.snapshot.nativeFacts;
    const nativeFacts = { ...original, arrayConstruction: { kind: "exact-length", extentFailure: "abort", rangeCopy: "contiguous" },
      arrayExtents: original.arrayExtents.map(row => row.carrier === "array" ? { ...row, result: "int32" } : row) };
    const result = analyzeHostProgram({ ...input, snapshot: { ...input.snapshot, nativeFacts } });
    assert.equal(result.kind, "ok", JSON.stringify(result.diagnostics));
    const chapter = result.value.modules.find(row => row.module === input.snapshot.entryPoint);
    const selected = chapter.bodies.find(row => row.kind === "selected" && row.mir.blocks.some(block => block.terminator.kind === "array-start"));
    assert.ok(selected);
    const start = selected.mir.blocks.find(block => block.terminator.kind === "array-start");
    const { terminator } = start;
    const [attempt] = selected.tir.root.statements.nodes;
    assert.equal(attempt.kind, "TryStatement");
    const array = attempt.tryBlock.statements.nodes[0].expression.expression;
    assert.equal(array.kind, "ArrayLiteralExpression");
    assert.deepEqual(terminator.tir, { body: selected.instance.body, node: array.id });
    assert.equal(terminator.extentFailure.kind, "abort");
    assert.equal(terminator.allocationFailure.kind, "handler");
    const { exception, target } = terminator.allocationFailure;
    assert.notEqual(exception, null);
    assert.notEqual(target, terminator.next);
    assert.ok(selected.mir.blocks[target]);
    const caught = selected.mir.places[exception];
    assert.equal(caught.base.kind, "local");
    const local = selected.mir.locals[caught.base.local];
    const declaration = attempt.catchClause.variableDeclaration.tsonic.declaration;
    assert.equal(declaration.kind, "local");
    assert.equal(local.role.kind, "exception");
    assert.deepEqual(local.source, declaration.local);

    assert.equal(selected.facts.length, 1);
    const [facts] = selected.facts;
    const point = { block: start.id, statement: null };
    const stores = facts.liveness.stores.filter(row => row.point.block === start.id && row.point.statement === null);
    assert.deepEqual(stores, [{ node: array.id, point, edge: "unwind", observed: true }]);
    const [store] = stores;
    const context = {
      tirBody: instance => {
        assert.equal(instance === facts.execution.instance, true);
        return selected.tir;
      },
      nodeExists: source => source.kind === "body" && source.value.body === selected.tir.body && source.value.node === array.id,
    };
    const verifies = edge => completeVerification(product.verifyLiveness({ stores: [{ ...store, edge }], locals: [], bindings: [], captures: [] },
      facts.execution.instance, selected.mir, context, verificationAccount()));
    assert.deepEqual(verifies("unwind"), []);
    assert.deepEqual(verifies("resume"), [violation("mir-point-resolves", { kind: "node", at: { kind: "body", value: terminator.tir } }, storeEdgeMessage)]);
  });
  const reachedEmptySuspension = (kind, input, supplied) => {
    supplied.tir.asynchronous = kind === "await"; supplied.tir.generator = kind !== "await";
    const witness = [{ block: 0, node: 1, values: [], drives: [] }];
    supplied.context.suspensionEvidenceOf = execution => isDeepStrictEqual(execution, input.execution) ? { execution: input.execution, events: witness, handles: [] } : null;
    input.suspension.suspensions = [{ block: 0, node: 1, kind, values: [],
      continuations: kind === "await" ? ["resume", "unwind"] : ["resume", "return", "unwind"] }];
  };
  const edgeOperand = { kind: "copy", place: 0 };
  const edgeEndpoint = role => ({ declaration: definitions.f, role, signature: 0, body: null });
  const edgeResolution = { decision: { candidate: 0, advertised: edgeEndpoint("advertised"), api: edgeEndpoint("api-signature"),
    bindings: emptyBindings(), implementationBindings: emptyBindings(), parameters: [],
    completion: { signature: 0, completion: 1, yielded: null, sent: null }, result: 1, activation: null }, activation: null };
  const edgeOperation = { permissionScope: null, decision: { kind: "selected", operation: { kind: "library", declaration: definitions.callee, bindings: emptyBindings() },
    operands: [0, 0], result: 0, execution: { kind: "invocation", writesStorage: false, failure: "unwind" } } };
  const edgeTerminators = [
    [{ kind: "goto", target: 1 }, []],
    [{ kind: "switch", operand: edgeOperand, targets: [], otherwise: 1 }, []],
    [{ kind: "return", value: null }, []],
    [{ kind: "unreachable" }, []],
    [{ kind: "check", place: 0, next: 1, unwind: { kind: "abort" } }, ["continue"]],
  ];
  for (const unwind of [{ kind: "escape" }, { kind: "handler", exception: 0, target: 1 }]) {
    const unwinding = unwind.kind === "handler" ? ["unwind"] : [];
    edgeTerminators.push(
      [{ kind: "check", place: 0, next: 1, unwind }, ["continue", ...unwinding]],
      [{ kind: "call", callee: { kind: "direct", resolution: edgeResolution }, receiver: null, arguments: [], destination: null, next: 1, unwind }, ["continue", ...unwinding]],
      [{ kind: "invoke", operation: edgeOperation, operands: [edgeOperand, edgeOperand], destination: 0, next: 1, unwind }, ["continue", ...unwinding]],
      [{ kind: "await", operand: edgeOperand, destination: 0, resume: 1, unwind }, ["resume", ...unwinding]],
      [{ kind: "yield", operand: edgeOperand, destination: 0, resume: 1, return: { destination: 0, target: 1 }, unwind }, ["resume", "return", ...unwinding]],
      [{ kind: "delegate", iterator: edgeOperand, destination: 0, resume: 1, return: { destination: 0, target: 1 }, unwind }, ["resume", "return", ...unwinding]],
      [{ kind: "throw", operand: edgeOperand, unwind }, unwinding],
    );
  }
  for (const [terminator, roles] of edgeTerminators) {
    const label = `${terminator.kind}/${terminator.unwind?.kind ?? "no-unwind"}`;
    await suite.test(`store edge roles resolve only actual ${label} successor roles`, () => {
      const input = bodyFacts(); const supplied = setup(input); withMirEndpoints(supplied);
      supplied.mir.blocks[0].terminator = { origin: sourceOrigin(1), tir: nodeRef(1), ...terminator };
      if (["await", "yield", "delegate"].includes(terminator.kind)) reachedEmptySuspension(terminator.kind, input, supplied);
      for (const edge of [null, "continue", "resume", "return", "unwind"]) {
        input.liveness.stores = [{ node: 1, point: { block: 0, statement: null }, edge, observed: true }];
        const expected = edge === null || roles.includes(edge) ? [] : [violation("mir-point-resolves", nodeSite(1), storeEdgeMessage)];
        equal(completeVerification(product.verifyLiveness(input.liveness, input.execution.instance, supplied.mir, supplied.context, verificationAccount())), expected, `${label}: actual terminator edge ${edge}`);
        equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), expected, `${label}: whole facts use the same edge law ${edge}`);
        input.liveness.stores[0].point.statement = 0;
        equal(completeVerification(product.verifyLiveness(input.liveness, input.execution.instance, supplied.mir, supplied.context, verificationAccount())), edge === null ? [] :
          [violation("mir-point-resolves", nodeSite(1), storeEdgeMessage)], `${label}: a statement only admits null edge`);
      }
    });
    if (roles.length > 0) await suite.test(`store edge order precedes source occurrence for ${label}`, () => {
      const input = bodyFacts(); const supplied = setup(input); withMirEndpoints(supplied);
      supplied.mir.blocks[0].terminator = { origin: sourceOrigin(1), tir: nodeRef(1), ...terminator };
      input.liveness.stores = [null, ...roles].map((edge, index) => ({ node: roles.length + 1 - index,
        point: { block: 0, statement: null }, edge, observed: false }));
      equal(completeVerification(product.verifyLiveness(input.liveness, input.execution.instance, supplied.mir, supplied.context, verificationAccount())), [], "edge role precedes descending occurrence identity");
      const ordered = clone(input.liveness.stores);
      for (let index = 1; index < ordered.length; index += 1) {
        input.liveness.stores = clone(ordered);
        [input.liveness.stores[index - 1], input.liveness.stores[index]] = [input.liveness.stores[index], input.liveness.stores[index - 1]];
        equal(completeVerification(product.verifyLiveness(input.liveness, input.execution.instance, supplied.mir, supplied.context, verificationAccount())),
          [violation("stores-order", nodeSite(ordered[index - 1].node), orderMessage)], "one reversed adjacent edge yields one complete ordering violation");
      }
      input.liveness.stores = [clone(ordered[1]), { ...ordered[1], observed: true }];
      equal(completeVerification(product.verifyLiveness(input.liveness, input.execution.instance, supplied.mir, supplied.context, verificationAccount())),
        [violation("stores-order", nodeSite(ordered[1].node), orderMessage)], "observed does not distinguish duplicate point, edge and occurrence");
      input.liveness.stores = [{ ...ordered[1], node: 1 }, { ...ordered[1], node: 2 }];
      equal(completeVerification(product.verifyLiveness(input.liveness, input.execution.instance, supplied.mir, supplied.context, verificationAccount())), [], "same edge retains ascending source occurrence");
    });
  }
  const numericReceivers = [
    ["store node", "stores-order", ["liveness", "stores"], value => ({ node: value, point: { block: 0, statement: null }, edge: null, observed: false }), value => nodeSite(value),
      [violation("node-resolves", nodeSite(NaN), nodeMessage)], 1],
    ["store block", "stores-order", ["liveness", "stores"], value => ({ node: 1, point: { block: value, statement: null }, edge: null, observed: false }), () => nodeSite(1),
      [violation("mir-point-resolves", nodeSite(1), pointMessage)], 0],
    ["store statement", "stores-order", ["liveness", "stores"], value => ({ node: 1, point: { block: 0, statement: value }, edge: null, observed: false }), () => nodeSite(1),
      [violation("mir-point-resolves", nodeSite(1), pointMessage)], 0],
    ["live local", "locals-order", ["liveness", "locals"], value => ({ local: value, segments: [] }), value => localSite(value),
      [violation("cross-owner-qualified", localSite(NaN), "A live local belongs to this actual MIR local table.")], 0],
    ["storage local", "locals-order", ["liveness", "bindings"], value => ({ local: value, addressTaken: true, captured: false }), value => localSite(value),
      [violation("cross-owner-qualified", localSite(NaN), "A binding-storage row belongs to a source binding of this actual MIR local table.")], 0],
    ["captured local", "captures-order", ["liveness", "captures"], value => ({ local: { body: otherBody, local: value }, reads: false, writes: false }), value => ({ kind: "local", local: { body: otherBody, local: value } }),
      [violation("capture-locations-exact", { kind: "local", local: { body: otherBody, local: NaN } }, "A capture retains its actual qualified outer local.")], 0],
    ...["block", "first", "last"].map(field => [
      `live segment ${field}`, "live-segments-order", null, value => ({ block: 0, first: 0, last: field === "first" ? 1 : 0, [field]: value }), () => localSite(0),
      [violation("live-segments-bounds", localSite(0), segmentMessage)], 0,
    ]),
    ["initialization node", "initialization-order", ["initialization", "reads"], value => ({ node: value, place: 0, assigned: false }), value => nodeSite(value),
      [violation("node-resolves", nodeSite(NaN), nodeMessage)], 1],
    ["point block", "points-order", ["origins", "points"], value => ({ point: { block: value, statement: null }, place: 0, origins: 0 }), bodySite,
      [violation("point-refs-resolve", bodySite(), pointMessage)], 0],
    ["point statement", "points-order", ["origins", "points"], value => ({ point: { block: 0, statement: value }, place: 0, origins: 0 }), bodySite,
      [violation("point-refs-resolve", bodySite(), pointMessage)], 0],
    ["point place", "points-order", ["origins", "points"], value => ({ point: { block: 0, statement: null }, place: value, origins: 0 }), bodySite,
      [violation("place-resolves", bodySite(), placeMessage)], 0],
    ["read node", "reads-order", ["origins", "reads"], value => ({ node: value, place: 0, origins: 0 }), value => nodeSite(value),
      [violation("node-resolves", nodeSite(NaN), nodeMessage)], 1],
    ["read place", "reads-order", ["origins", "reads"], value => ({ node: 1, place: value, origins: 0 }), () => nodeSite(1),
      [violation("place-resolves", nodeSite(1), placeMessage)], 0],
    ["subject node", "subjects-order", ["origins", "subjects"], value => ({ node: value, role: "value", path: null, origins: 0 }), value => nodeSite(value),
      [violation("node-resolves", nodeSite(NaN), nodeMessage)], 1],
    ["subject path", "subjects-order", ["origins", "subjects"], value => ({ node: 1, role: "value", path: value, origins: 0 }), () => nodeSite(1),
      [violation("producer-resolves", nodeSite(1), "A projected fact retains its actual projection-path identity.")], 0],
    ["escape node", "escapes-order", ["origins", "escapes"], value => ({ node: value, point: { block: 0, statement: null }, producer: 0, target: { kind: "return" } }), value => nodeSite(value),
      [violation("node-resolves", nodeSite(NaN), nodeMessage)], 1],
    ["escape producer", "escapes-order", ["origins", "escapes"], value => ({ node: 1, point: { block: 0, statement: null }, producer: value, target: { kind: "return" } }), () => nodeSite(1),
      [violation("producer-resolves", nodeSite(1), "A producer reference resolves in its exact declared arena.")], 0],
    ...["node", "subject", "context"].map(field => [
      `frontier ${field}`, "frontiers-order", ["origins", "frontiers"], value => ({ node: 1, kind: "origin", subject: 0, context: 0, [field]: value }), value => nodeSite(field === "node" ? value : 1),
      [violation(field === "node" ? "node-resolves" : field === "subject" ? "producer-resolves" : "context-resolves", nodeSite(field === "node" ? NaN : 1),
        field === "node" ? nodeMessage : field === "subject" ? "A producer reference resolves in its exact declared arena." : "A value context resolves in this exact arena.")], field === "node" ? 1 : 0,
    ]),
    ...["node", "root", "allocation"].map(field => [
      `construction ${field}`, "constructions-order", ["origins", "constructions"], value => ({ node: field === "node" ? value : 1,
        root: nodeRef(field === "root" ? value : 1), allocation: nodeRef(field === "allocation" ? value : 2), implementation: null, body: null, regions: [] }), value => nodeSite(field === "node" ? value : 1),
      [violation("node-resolves", nodeSite(field === "node" ? NaN : 1), nodeMessage)], field === "allocation" ? 2 : 1,
    ]),
    ["region node", "regions-order", ["origins", "instanceRegions"], value => ({ owner: definitions.f, node: nodeRef(value), context: 0 }), value => nodeSite(value),
      [violation("node-resolves", nodeSite(NaN), nodeMessage)], 1],
    ["region context", "regions-order", ["origins", "instanceRegions"], value => ({ owner: definitions.f, node: nodeRef(1), context: value }), () => nodeSite(1),
      [violation("context-resolves", bodySite(), "A value context resolves in this exact arena.")], 0],
    ["error invalidation node", "error-invalidations-order", "invalidations", value => ({ at: nodeRef(value), owner: 1, kind: "preserved" }), () => nodeSite(1),
      [violation("node-resolves", nodeSite(1), nodeMessage)], 2],
  ];
  for (const [name, rule, path, row, site, missing, valid] of numericReceivers) {
    for (const [order, values, later, absentCount] of [
      ["ascending", [valid, NaN], null, 1], ["descending", [NaN, valid], valid, 1], ["duplicate NaN", [NaN, NaN], NaN, 2],
    ]) await suite.test(`total numeric ${name} ${order}`, () => {
      const input = bodyFacts(); const supplied = setup(input); withMirEndpoints(supplied);
      const install = rows => {
        if (path === null) input.liveness.locals = [{ local: 0, segments: rows }];
        else if (path === "invalidations") input.errorStorage.errors = [{ node: 1, origins: 1, writes: [], retention: [], invalidations: rows }];
        else put(input, path, rows);
      };
      install([row(valid)]);
      equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [], "whole valid numeric receiver control");
      install(values.map(row));
      equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [
        ...(later === null ? [] : [violation(rule, site(later), orderMessage)]),
        ...Array.from({ length: absentCount }, () => clone(missing)).flat(),
      ], "whole transported numeric order and unchanged reference refusal vector");
    });
  }
  for (const path of [["liveness", "stores"], ["origins", "points"]]) {
    for (const value of [-Infinity, -1, -0, 0.5, Number.MAX_SAFE_INTEGER, Infinity, NaN]) {
      for (const reverse of [false, true]) await suite.test(`total nullable endpoint ${path.join("/")}/${Object.is(value, -0) ? "-0" : value}/${reverse}`, () => {
        const input = bodyFacts(); const supplied = setup(input); withMirEndpoints(supplied);
        const rows = [value, null].map(statement => path[0] === "liveness"
          ? { node: 1, point: { block: 0, statement }, edge: null, observed: false }
          : { point: { block: 0, statement }, place: 0, origins: 0 });
        const site = path[0] === "liveness" ? nodeSite(1) : bodySite();
        const rule = path[0] === "liveness" ? "stores-order" : "points-order";
        put(input, path, [clone(rows[1])]);
        equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [], "whole actual terminator control");
        put(input, path, reverse ? rows.reverse() : rows);
        equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [
          ...(reverse ? [violation(rule, site, orderMessage)] : []),
          violation(path[0] === "liveness" ? "mir-point-resolves" : "point-refs-resolve", site, pointMessage),
        ], "whole null-last identity and invalid endpoint findings");
      });
    }
  }
  for (const field of ["node", "block", "statement"]) for (const [name, values, order, bad] of [
    ["ascending", [-0, 0], false, 1], ["descending", [0, -0], true, 1],
    ["duplicate negative", [-0, -0], true, 2], ["duplicate positive", [0, 0], true, 0],
  ]) await suite.test(`store ${field} exact signed-zero key ${name}`, () => {
    const input = bodyFacts(); const supplied = setup(input); withMirEndpoints(supplied);
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [], "whole actual baseline");
    input.liveness.stores = values.map(value => ({ node: field === "node" ? ids.nodeId(value) : 1,
      point: { block: field === "block" ? ids.blockId(value) : 0, statement: field === "statement" ? value : null }, edge: null, observed: false }));
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [
      ...(order ? [violation("stores-order", nodeSite(field === "node" ? values[1] : 1), orderMessage)] : []),
      ...(field === "node" ? [] : Array.from({ length: bad }, () => violation("mir-point-resolves", nodeSite(1), pointMessage))),
    ], "whole signed-zero identity and unchanged point-domain result");
  });
  for (const value of [-1, NaN]) for (const reverse of [false, true]) await suite.test(`subject nullable path is distinct from ${value}/${reverse}`, () => {
    const input = bodyFacts(); const supplied = setup(input);
    const rows = [null, value].map(path => ({ node: 1, role: "value", path, origins: 0 }));
    input.origins.subjects = [clone(rows[0])];
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [], "whole absent-path control");
    input.origins.subjects = reverse ? rows.reverse() : rows;
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [
      ...(reverse ? [violation("subjects-order", nodeSite(1), orderMessage)] : []),
      violation("producer-resolves", nodeSite(1), "A projected fact retains its actual projection-path identity."),
    ], "whole explicit null-first path and actual invalid reference vector");
  });
  const endpointOrders = [
    ["same store node statement ordinal", "stores-order", ["liveness", "stores"],
      [{ node: 1, point: { block: 0, statement: 0 }, edge: null, observed: false }, { node: 1, point: { block: 0, statement: 1 }, edge: null, observed: true }], nodeSite(1)],
    ["same store node terminator last", "stores-order", ["liveness", "stores"],
      [{ node: 1, point: { block: 0, statement: 1 }, edge: null, observed: false }, { node: 1, point: { block: 0, statement: null }, edge: null, observed: true }], nodeSite(1)],
    ["same store node block ordinal", "stores-order", ["liveness", "stores"],
      [{ node: 1, point: { block: 0, statement: null }, edge: null, observed: false }, { node: 1, point: { block: 1, statement: null }, edge: null, observed: true }], nodeSite(1)],
    ["same read node place ordinal", "reads-order", ["origins", "reads"], [{ node: 1, place: 0, origins: 0 }, { node: 1, place: 1, origins: 1 }], nodeSite(1)],
    ["same point statement ordinal", "points-order", ["origins", "points"],
      [{ point: { block: 0, statement: 0 }, place: 0, origins: 0 }, { point: { block: 0, statement: 1 }, place: 0, origins: 1 }], bodySite()],
    ["same point place ordinal", "points-order", ["origins", "points"],
      [{ point: { block: 0, statement: null }, place: 0, origins: 0 }, { point: { block: 0, statement: null }, place: 1, origins: 1 }], bodySite()],
    ["same point block ordinal", "points-order", ["origins", "points"],
      [{ point: { block: 0, statement: null }, place: 0, origins: 0 }, { point: { block: 1, statement: null }, place: 0, origins: 1 }], bodySite()],
    ["same subject node role", "subjects-order", ["origins", "subjects"],
      [{ node: 1, role: "input", path: null, origins: 0 }, { node: 1, role: "value", path: null, origins: 1 }], nodeSite(1)],
    ["same subject role nullable path", "subjects-order", ["origins", "subjects"],
      [{ node: 1, role: "value", path: null, origins: 0 }, { node: 1, role: "value", path: 0, origins: 1 }], nodeSite(1)],
    ["same frontier node kind", "frontiers-order", ["origins", "frontiers"],
      [{ node: 1, kind: "boundary", subject: 0, context: 0 }, { node: 1, kind: "origin", subject: 0, context: 0 }], nodeSite(1)],
    ["same construction node root", "constructions-order", ["origins", "constructions"],
      [{ node: 1, root: nodeRef(1), allocation: nodeRef(3), implementation: null, body: null, regions: [] },
        { node: 1, root: nodeRef(2), allocation: nodeRef(3), implementation: null, body: null, regions: [] }], nodeSite(1)],
    ["same construction root allocation", "constructions-order", ["origins", "constructions"],
      [{ node: 1, root: nodeRef(1), allocation: nodeRef(2), implementation: null, body: null, regions: [] },
        { node: 1, root: nodeRef(1), allocation: nodeRef(3), implementation: null, body: null, regions: [] }], nodeSite(1)],
    ["same construction allocation implementation", "constructions-order", ["origins", "constructions"],
      [{ node: 1, root: nodeRef(1), allocation: nodeRef(2), implementation: null, body: null, regions: [] },
        { node: 1, root: nodeRef(1), allocation: nodeRef(2), implementation: definitions.f, body: null, regions: [] }], nodeSite(1)],
    ["same construction implementation artifact", "constructions-order", ["origins", "constructions"],
      [{ node: 1, root: nodeRef(1), allocation: nodeRef(2), implementation: definitions.f, body: null, regions: [] },
        { node: 1, root: nodeRef(1), allocation: nodeRef(2), implementation: definitions.f, body: instance(), regions: [] }], nodeSite(1)],
    ["qualified captured body", "captures-order", ["liveness", "captures"],
      [{ local: { body, local: 0 }, reads: false, writes: true }, { local: { body: otherBody, local: 0 }, reads: true, writes: false }],
      { kind: "local", local: { body, local: 0 } }],
  ];
  for (const [name, rule, path, rows, site] of endpointOrders) await factOpposite(`canonical ${name}`, (input, supplied) => {
    withMirEndpoints(supplied); put(input, path, clone(rows));
  }, input => { put(input, path, clone(rows).reverse()); }, [violation(rule, site, orderMessage)]);
  for (const segments of [[{ block: 0, first: 0, last: 0 }, { block: 0, first: 0, last: 1 }],
    [{ block: 0, first: 0, last: 1 }, { block: 0, first: 1, last: 1 }],
    [{ block: 0, first: 0, last: 1 }, { block: 1, first: 0, last: 0 }]]) {
    await factOpposite(`canonical live segment complete endpoints ${JSON.stringify(segments)}`, (input, supplied) => {
      withMirEndpoints(supplied); input.liveness.locals = [{ local: 0, segments: clone(segments) }];
    }, input => { input.liveness.locals[0].segments.reverse(); }, [violation("live-segments-order", localSite(0), orderMessage)]);
  }
  const additionalFacts = [
    ["locals-order", input => { input.liveness.bindings = [{ local: 0, addressTaken: false, captured: false }]; },
      input => { input.liveness.bindings.push(clone(input.liveness.bindings[0])); }, localSite(0), orderMessage],
    ["captures-order", input => { input.liveness.captures = [{ local: { body: otherBody, local: 0 }, reads: true, writes: false }]; },
      input => { input.liveness.captures.push(clone(input.liveness.captures[0])); }, { kind: "local", local: { body: otherBody, local: 0 } }, orderMessage],
    ["live-segments-order", input => { input.liveness.locals = [{ local: 0, segments: [{ block: 0, first: 0, last: 0 }] }]; },
      input => { input.liveness.locals[0].segments.push(clone(input.liveness.locals[0].segments[0])); }, localSite(0), orderMessage],
    ["points-order", input => { input.origins.points = [{ point: { block: 0, statement: null }, place: 0, origins: 0 }]; },
      input => { input.origins.points.push(clone(input.origins.points[0])); }, bodySite(), orderMessage],
    ["regions-order", input => { input.origins.instanceRegions = [{ owner: definitions.f, node: nodeRef(1), context: 0 }]; },
      input => { input.origins.instanceRegions.push(clone(input.origins.instanceRegions[0])); }, nodeSite(1), orderMessage],
    ["selected-declarations-order", input => { input.selectedMemoryDeclarations = [definitions.f, definitions.other]; },
      input => { input.selectedMemoryDeclarations.reverse(); }, bodySite(), orderMessage],
    ["pointer-backing-family-exact", input => { input.pointerBacking.pointers = [{ node: 1, returned: false, origins: 1, producers: [{ producer: 0, operation: { family: "typed-location", operation: "allocate", at: nodeRef(1) } }] }]; },
      input => { input.pointerBacking.pointers[0].origins = 0; }, nodeSite(1), "Each pointer backing retains its own correlated producer and exact typed-location or raw-memory operation."],
    ["error-invalidations-order", input => { input.errorStorage.errors = [{ node: 1, origins: 1, writes: [], retention: [], invalidations: [{ at: nodeRef(2), owner: 1, kind: "preserved" }] }]; },
      input => { input.errorStorage.errors[0].invalidations.push(clone(input.errorStorage.errors[0].invalidations[0])); }, nodeSite(1), orderMessage],
    ["error-invalidation-origins-resolve", input => { input.errorStorage.errors = [{ node: 1, origins: 1, writes: [], retention: [], invalidations: [{ at: nodeRef(2), owner: 1, kind: "preserved" }] }]; },
      input => { input.errorStorage.errors[0].invalidations[0].owner = 99; }, nodeSite(1), "An error invalidation retains its actual owner origins in this arena."],
    ["error-invalidation-outcome-exact", input => { input.errorStorage.errors = [{ node: 1, origins: 1, writes: [], retention: [], invalidations: [{ at: nodeRef(2), owner: 1, kind: "invalidated", cause: "overlapping-write", affected: 1 }] }]; },
      input => { input.errorStorage.errors[0].invalidations[0].affected = 0; }, nodeSite(1), "A known empty affected origin cannot be claimed as an overlapping write."],
  ];
  for (const [rule, prepare, amend, site, message] of additionalFacts) await factOpposite(rule, (input, supplied) => {
    prepare(input, supplied);
  }, amend, [violation(rule, site, message)]);
  await factOpposite("instance regions retain their actual lexical declaration inventory", input => {
    input.origins.instanceRegions = [{ owner: definitions.f, node: nodeRef(1), context: 0 }];
  }, input => { input.origins.instanceRegions[0].owner = definitions.missing; },
    [violation("cross-owner-qualified", nodeSite(1), "An instance region retains its actual lexical declaration owner.")]);
  const actualConstruction = input => { input.origins.constructions = [{ node: 1, root: nodeRef(1), allocation: nodeRef(2),
    implementation: definitions.f, body: instance(), regions: [] }]; };
  await factOpposite("constructor body cannot borrow another complete artifact environment", actualConstruction,
    input => { input.origins.constructions[0].body.bindings = { kind: "instantiated", bindings: emptyBindings() }; },
    [violation("cross-owner-qualified", nodeSite(1), "A construction retains its actual selected body, implementation owner and complete artifact environment.")]);
  await factOpposite("constructor implementation retains the actual selected body owner", actualConstruction,
    input => { input.origins.constructions[0].implementation = definitions.other; },
    [violation("cross-owner-qualified", nodeSite(1), "A construction retains its actual selected body, implementation owner and complete artifact environment.")]);
  await factOpposite("memory-binding-error-diagnostic", (input, supplied) => {
    input.memoryBindings = [{ kind: "error", node: 1 }];
    supplied.context.diagnostics = [{ code: { kind: "checker", number: 123, rendered: "TS123" }, severity: "error", site: { kind: "source", origin: sourceOrigin(1) },
      source: "checked", evidence: [], message: "actual checked error", arguments: [], related: [], fix: null }];
  }, (input, supplied) => { supplied.context.diagnostics = []; }, [violation("memory-binding-error-diagnostic", nodeSite(1),
    "An error binding retains an actual error diagnostic from the same complete checked diagnostic vector.")]);
  for (const sparse of [false, true]) await suite.test(`empty facts retain ${sparse ? "sparse" : "empty"} actual diagnostics`, () => {
    const input = emptyFacts(); const supplied = setup(input, []);
    supplied.context.diagnostics = sparse ? new Array(3) : [];
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [], "whole unrelated facts result");
  });
  for (const [name, present] of [
    ["hole only", null],
    ["matching error after hole", { severity: "error", site: { kind: "source", origin: sourceOrigin(1) } }],
    ["warning after hole", { severity: "warning", site: { kind: "source", origin: sourceOrigin(1) } }],
    ["suggestion after hole", { severity: "suggestion", site: { kind: "source", origin: sourceOrigin(1) } }],
    ["file error after hole", { severity: "error", site: { kind: "file", path: "main.ts" } }],
    ["unsited error after hole", { severity: "error", site: { kind: "none" } }],
  ]) await suite.test(`actual diagnostic vector ${name}`, () => {
    const input = bodyFacts(); const supplied = setup(input);
    input.memoryBindings = [{ kind: "error", node: 1 }];
    const actual = { code: { kind: "checker", number: 123, rendered: "TS123" }, severity: "error",
      site: { kind: "source", origin: sourceOrigin(1) }, source: "checked", evidence: [],
      message: "actual checked error", arguments: [], related: [], fix: null };
    supplied.context.diagnostics = [actual];
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [], "whole dense diagnostic control");
    supplied.context.diagnostics = new Array(3);
    if (present !== null) supplied.context.diagnostics[1] = { ...actual, ...present };
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), name === "matching error after hole" ? [] : [
      violation("memory-binding-error-diagnostic", nodeSite(1),
        "An error binding retains an actual error diagnostic from the same complete checked diagnostic vector."),
    ], "whole sparse diagnostic result and all surviving findings");
  });
  for (const [field, limit] of [["maximumProjectionDepth", 2],
    ["maximumOriginAlternatives", 1], ["maximumRelationalRecordsPerBody", 8], ["maximumRelationalReferencesPerBody", 6]]) {
    await factOpposite(`analysis-limits-respected ${field}`, (input, supplied) => { supplied.context.limits[field] = limit; },
      (input, supplied) => { supplied.context.limits[field] = limit - 1; }, [violation("analysis-limits-respected", bodySite(),
        "Published projection depth, alternatives, relational rows and references respect the actual four producer limits.")]);
  }

  const typedValue = (type = 0) => ({ type, convertedType: type, conversion: { kind: "identity" }, narrowing: null, evidenceIndex: null, demand: { kind: "always" } });
  const checkedValues = (input, supplied, count = 1) => {
    supplied.tir.root.statements.nodes = Array.from({ length: count }, (_, index) => {
      const statement = index * 2 + 1; const value = statement + 1;
      return { ...header(statement), kind: "ExpressionStatement", expression: { ...header(value, statement), kind: "Identifier", text: "value",
        tsonic: { ...typedValue(), role: "value", resolution: { kind: "local", local: { body, local: 0 } } } }, tsonic: null };
    });
    input.refinements.integers = Array.from({ length: count }, (_, index) => ({ node: index * 2 + 2, range: null, nonnegative: false }));
  };
  await factOpposite("integer-facts-domain-exact", checkedValues, input => { input.refinements.integers = []; }, [violation("integer-facts-domain-exact", bodySite(),
    "Integer proofs retain every actual checked value occurrence, including explicit absent proofs.")]);
  await factOpposite("integer-facts-order", (input, supplied) => checkedValues(input, supplied, 2), input => { input.refinements.integers.reverse(); },
    [violation("integer-facts-order", nodeSite(2), orderMessage)]);
  await factOpposite("integer-range-valid", (input, supplied) => {
    checkedValues(input, supplied);
  }, input => { input.refinements.integers[0].range = { minimum: -1n, maximum: -2n }; },
    [violation("integer-range-valid", nodeSite(2), "An exact integer interval has ordered bigint endpoints.")]);
  await factOpposite("integer-proofs-consistent", (input, supplied) => {
    checkedValues(input, supplied);
  }, input => { input.refinements.integers[0].range = { minimum: -5n, maximum: -1n };
    input.refinements.integers[0].nonnegative = true; }, [violation("integer-proofs-consistent", nodeSite(2),
    "A published interval and nonnegative proof cannot contradict one another.")]);
  for (const [name, range, nonnegative] of [
    ["zero without an independent guard", { minimum: 0n, maximum: 0n }, false],
    ["positive interval without an independent guard", { minimum: 1n, maximum: 9007199254740993n }, false],
    ["straddling interval with a true guard", { minimum: -5n, maximum: 4n }, true],
    ["straddling interval without a guard", { minimum: -5n, maximum: 4n }, false],
    ["negative interval without a guard", { minimum: -5n, maximum: -1n }, false],
    ["zero with a guard", { minimum: 0n, maximum: 0n }, true],
    ["guard without an interval", null, true],
  ]) await suite.test(`integer claims without a reached MIR witness refuse ${name}`, () => {
    const input = bodyFacts(); const supplied = setup(input); checkedValues(input, supplied);
    input.refinements.integers[0] = { node: 2, range, nonnegative };
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())),
      [violation("integer-proof-exact", nodeSite(2), "A claimed integer interval or nonnegative index must be proved at its reached MIR value occurrence.")],
      "well-formed claims do not supply their own authority");
  });
  await suite.test("a qualified literal occurrence without a reached MIR read does not certify an interval", () => {
    const input = bodyFacts(); const supplied = setup(input);
    supplied.tir.root.statements.nodes = [{ ...header(1), kind: "ExpressionStatement", tsonic: null,
      expression: { ...header(96, 1), kind: "NumericLiteral", text: "0", tokenFlags: [], tsonic: { ...typedValue(), role: "value",
        value: { numerator: 0n, denominator: 1n, negativeZero: false } } } }];
    supplied.context.nodeExists = selected => selected.kind === "body" && selected.value.body === body && [0, 1, 96].includes(selected.value.node);
    input.refinements.integers = [{ node: 96, range: { minimum: 0n, maximum: 0n }, nonnegative: false }];
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())),
      [violation("integer-proof-exact", nodeSite(96), "A claimed integer interval or nonnegative index must be proved at its reached MIR value occurrence.")],
      "a typed literal alone is not a reaching proof");
  });
  await factOpposite("nested callable and default initializer values belong only to their actual bodies", (input, supplied) => {
    const callableBody = ids.encodeBodyId({ owner: definitions.callee, role: "function", ordinal: 0 });
    const defaultBody = ids.encodeBodyId({ owner: definitions.parameter, role: "default-argument", ordinal: 0 });
    supplied.types.signatures.push(signature(1, [{ declaration: definitions.parameter, kind: "default", type: 0, passing: "by-value", initializer: defaultBody, acceptsOmission: true }], null, definitions.callee));
    supplied.types.terms.push({ kind: "callable", calls: [1], constructs: [] });
    const value = (id, parent) => ({ ...header(id, parent), kind: "Identifier", text: "outer", tsonic: {
      ...typedValue(), role: "value", resolution: { kind: "local", local: { body, local: 0 } },
    } });
    supplied.tir.root.statements.nodes = [{ ...header(1), kind: "ExpressionStatement", tsonic: null, expression: {
      ...header(2, 1), kind: "ArrowFunction", modifiers: null, typeParameters: null, type: null, fullSignature: null, asteriskToken: null,
      parameters: { loc: { pos: 3, end: 6 }, nodes: [{ ...header(3, 2), kind: "Parameter", modifiers: null, dotDotDotToken: null, questionToken: null, type: null,
        name: { ...header(4, 3), kind: "Identifier", text: "argument", tsonic: { role: "declaration-name", declaration: { kind: "definition", definition: definitions.parameter }, storage: 0 } },
        initializer: { kind: "ready-default", root: value(5, 3) }, tsonic: { declaration: definitions.parameter, local: { body: callableBody, local: 0 }, storage: 0, passing: "by-value", initializer: defaultBody } }] },
      equalsGreaterThanToken: { ...header(6, 2), kind: "EqualsGreaterThanToken", tsonic: null }, body: value(7, 2),
      tsonic: { ...typedValue(3), callable: { definition: definitions.callee, parameters: [], signatures: [
        { declaration: definitions.callee, role: "api-signature", signature: 1, body: callableBody },
      ], template: { body: callableBody, lexicalBindings: emptyBindings(), dependence: "parametric" }, attributes: [] },
        closure: { kind: "decided", decision: { carrier: 3, captures: [{ local: { body, local: 0 }, capture: "captured-location" }], execution: { kind: "pure" } } } },
    } }];
    supplied.tir.nestedBodies = [callableBody, defaultBody];
    input.refinements.integers = [{ node: 2, range: null, nonnegative: false }];
  }, input => { input.refinements.integers.push({ node: 5, range: null, nonnegative: false }, { node: 7, range: null, nonnegative: false }); },
    [violation("node-resolves", nodeSite(5), "Every fact retains an actual source occurrence in its declared body domain."),
      violation("node-resolves", nodeSite(7), "Every fact retains an actual source occurrence in its declared body domain."),
      violation("integer-facts-domain-exact", bodySite(), "Integer proofs retain every actual checked value occurrence, including explicit absent proofs.")]);
  const countedLoop = (input, supplied, count = 1) => {
    supplied.types.terms.push({ kind: "primitive", primitive: "bool" });
    const name = (id, parent, local) => ({ ...header(id, parent), kind: "Identifier", text: "counter", tsonic: { ...typedValue(), role: "value", resolution: { kind: "local", local: { body, local } } } });
    const literal = (id, parent, value) => ({ ...header(id, parent), kind: "NumericLiteral", text: String(value), tokenFlags: [],
      tsonic: { ...typedValue(), role: "value", value: { numerator: BigInt(value), denominator: 1n, negativeZero: false } } });
    const operation = (operator, result) => ({ kind: "decided", decision: { operation: { kind: "selected", operation: { kind: "native-operator", operator, carrier: "int64" }, operands: operator === "++" ? [0] : [0, 0], result, execution: { kind: "pure" } }, permissionScope: null } });
    supplied.tir.root.statements.nodes = Array.from({ length: count }, (_, local) => {
      const offset = local * 13;
      return { ...header(offset + 1), kind: "ForStatement", tsonic: null,
      initializer: { ...header(offset + 2, offset + 1), kind: "VariableDeclarationList", tsonic: { role: "ordinary" }, declarations: { loc: { pos: offset + 3, end: offset + 6 }, nodes: [
        { ...header(offset + 3, offset + 2), kind: "VariableDeclaration", exclamationToken: null, type: null,
          name: { ...header(offset + 4, offset + 3), kind: "Identifier", text: "counter", tsonic: { role: "declaration-name", declaration: { kind: "local", local: { body, local } }, storage: 0 } },
          initializer: literal(offset + 5, offset + 3, 0), tsonic: { declaration: { kind: "local", local: { body, local } }, storage: 0, initializer: null } },
      ] } }, condition: { ...header(offset + 6, offset + 1), kind: "BinaryExpression", modifiers: null, type: null, left: name(offset + 7, offset + 6, local),
        operatorToken: { ...header(offset + 8, offset + 6), kind: "LessThanToken", tsonic: null }, right: literal(offset + 9, offset + 6, 10),
        tsonic: { ...typedValue(3), role: "comparison", operation: operation("<", 3) } },
      incrementor: { ...header(offset + 10, offset + 1), kind: "PostfixUnaryExpression", operator: "PlusPlusToken", operand: name(offset + 11, offset + 10, local), tsonic: { ...typedValue(), storage: 0, operation: operation("++", 0) } },
      statement: { ...header(offset + 12, offset + 1), kind: "Block", statements: { loc: { pos: offset + 13, end: offset + 14 }, nodes: [{ ...header(offset + 13, offset + 12), kind: "EmptyStatement", tsonic: null }] }, tsonic: null },
    };
    });
    supplied.tir.locals = Array.from({ length: count }, (_, id) => ({ id, declaration: { kind: "body", value: nodeRef(id * 13 + 3) }, name: "counter", role: "binding", capturedFrom: null, mutable: true, storage: 0 }));
    for (const local of supplied.tir.locals.slice(1)) supplied.mir.locals.push({ id: local.id, storage: 0, role: { kind: "user" }, mode: "local",
      source: { body, local: local.id }, origin: sourceOrigin(local.declaration.value.node) });
    supplied.mir.places = supplied.mir.locals.map(local => ({ id: local.id, base: { kind: "local", local: local.id },
      storage: local.storage, origin: local.origin }));
    const integer = value => ({ kind: "number", token: String(value),
      value: { numerator: BigInt(value), denominator: 1n, negativeZero: false } });
    supplied.mir.constants = [
      { id: 0, type: 0, value: { kind: "literal", value: integer(0) } },
      { id: 1, type: 0, value: { kind: "literal", value: integer(10) } },
      { id: 2, type: 3, value: { kind: "literal", value: { kind: "boolean", value: true } } },
    ];
    const temp = storage => {
      const id = supplied.mir.locals.length;
      supplied.mir.locals.push({ id, storage, role: { kind: "temporary" }, mode: "local", source: null, origin: sourceOrigin() });
      supplied.mir.places.push({ id, storage, base: { kind: "local", local: id }, origin: sourceOrigin() });
      return id;
    };
    const instruction = (node, value) => ({ ...value, origin: sourceOrigin(node), tir: nodeRef(node) });
    const place = local => ({ kind: "place", place: local });
    const constant = id => ({ kind: "constant", constant: id });
    const assign = (node, target, value) => instruction(node, { kind: "assign", place: target, value, step: null });
    const mirOperation = ({ operation: decision, permissionScope }) => ({ decision, permissionScope });
    supplied.mir.blocks = supplied.tir.root.statements.nodes.flatMap((statement, local) => {
      const variable = statement.initializer.declarations.nodes[0];
      const comparison = statement.condition;
      const increment = statement.incrementor;
      const guardPlace = temp(3);
      const stepped = temp(0);
      const begin = local * 3;
      return [
        instruction(statement.id, { id: begin,
          statements: [assign(variable.id, local, { kind: "use", operand: constant(0) })],
          terminator: instruction(statement.id, { kind: "goto", target: begin + 1 }) }),
        instruction(statement.id, { id: begin + 1,
          statements: [assign(comparison.id, guardPlace, { kind: "binary", operation: mirOperation(comparison.tsonic.operation.decision),
            left: place(local), right: constant(1) })],
          terminator: instruction(statement.id, { kind: "switch", operand: place(guardPlace), targets: [{ constant: 2, target: begin + 2 }],
            otherwise: begin + 3, step: null }) }),
        instruction(statement.id, { id: begin + 2,
          statements: [assign(increment.id, stepped, { kind: "unary", operation: mirOperation(increment.tsonic.operation.decision), operand: place(local) }),
            assign(increment.id, local, { kind: "use", operand: place(stepped) })],
          terminator: instruction(statement.id, { kind: "goto", target: begin + 1 }) }),
      ];
    });
    supplied.mir.blocks.push(instruction(0, { id: count * 3, statements: [], terminator: instruction(0, { kind: "return", value: null }) }));
    supplied.context.localExists = selected => selected.body === body
      ? supplied.tir.locals.some(local => Object.is(local.id, selected.local)) : selected.body === otherBody && selected.local === 0;
    input.refinements.integers = Array.from({ length: count }, (_, local) => [5, 6, 7, 9, 10, 11].map(node =>
      ({ node: local * 13 + node, range: null, nonnegative: false }))).flat();
    input.refinements.countedLoops = Array.from({ length: count }, (_, local) => ({ statement: local * 13 + 1, counterDeclaration: local * 13 + 3,
      start: nodeRef(local * 13 + 5), bound: local * 13 + 9, body: local * 13 + 12, direction: "ascending", comparison: "exclusive-upper-bound", step: 1 }));
  };
  const loopMessage = "A counted loop retains its actual initialized counter, exclusive upper comparison and unit increment.";
  for (const [name, statements, later, absentCount] of [
    ["ascending", [1, NaN], null, 1], ["descending", [NaN, 1], 1, 1], ["duplicate NaN", [NaN, NaN], NaN, 2],
  ]) await suite.test(`counted loop complete numeric statement ${name}`, () => {
    const input = bodyFacts(); const supplied = setup(input); countedLoop(input, supplied);
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [], "whole actual counted loop control");
    const actual = input.refinements.countedLoops[0];
    input.refinements.countedLoops = statements.map(statement => ({ ...clone(actual), statement: ids.nodeId(statement) }));
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [
      ...(later === null ? [] : [violation("counted-loops-order", nodeSite(later), orderMessage)]),
      ...Array.from({ length: absentCount }, () => [
        violation("counted-loop-endpoints-resolve", nodeSite(NaN), "A counted-loop anchor must retain an actual occurrence in its qualified body."),
        violation("counted-loop-conditions-exact", nodeSite(NaN), loopMessage),
      ]).flat(),
    ], "whole statement order and actual five-endpoint/condition findings");
  });
  await factOpposite("counted-loops-order", countedLoop, input => { input.refinements.countedLoops.push(clone(input.refinements.countedLoops[0])); },
    [violation("counted-loops-order", nodeSite(1), orderMessage)]);
  await factOpposite("counted-loops-order follows actual statement identities in two genuine loops", (input, supplied) => countedLoop(input, supplied, 2),
    input => { input.refinements.countedLoops.reverse(); }, [violation("counted-loops-order", nodeSite(1), orderMessage)]);
  await factOpposite("counted-loops-order reports the actual later duplicated statement", (input, supplied) => countedLoop(input, supplied, 2),
    input => { input.refinements.countedLoops.push(clone(input.refinements.countedLoops[1])); },
    [violation("counted-loops-order", nodeSite(14), orderMessage)]);
  for (const endpoint of ["statement", "counterDeclaration", "start", "bound", "body"]) await factOpposite(`counted-loop-endpoints-resolve ${endpoint}`, countedLoop,
    input => { input.refinements.countedLoops[0][endpoint] = endpoint === "start" ? nodeRef(99) : 99; }, [
      violation("counted-loop-endpoints-resolve", nodeSite(endpoint === "statement" ? 99 : 1), "A counted-loop anchor must retain an actual occurrence in its qualified body."),
      violation("counted-loop-conditions-exact", nodeSite(endpoint === "statement" ? 99 : 1), loopMessage),
    ]);
  await factOpposite("counted-loop-conditions-exact actual comparison counter", countedLoop, (input, supplied) => {
    supplied.tir.root.statements.nodes[0].condition.left.tsonic.resolution.local = { body: otherBody, local: 0 };
  }, [violation("counted-loop-conditions-exact", nodeSite(1), loopMessage)]);
  await factOpposite("counted-loop-conditions-exact actual increment counter", countedLoop, (input, supplied) => {
    supplied.tir.root.statements.nodes[0].incrementor.operand.tsonic.resolution.local = { body: otherBody, local: 0 };
  }, [violation("counted-loop-conditions-exact", nodeSite(1), loopMessage)]);
  await factOpposite("counted-loop start does not borrow an equal numeric node from another body", countedLoop, input => {
    input.refinements.countedLoops[0].start = { body: otherBody, node: 5 };
  }, [
    violation("counted-loop-endpoints-resolve", nodeSite(1), "A counted-loop anchor must retain an actual occurrence in its qualified body."),
    violation("counted-loop-conditions-exact", nodeSite(1), loopMessage),
  ]);
  for (const [endpoint, actual] of [["statement", 12], ["counterDeclaration", 4], ["start", 9], ["bound", 5], ["body", 13]]) {
    await factOpposite(`a resolving ${endpoint} still has its exact counted-loop role`, countedLoop,
      input => { input.refinements.countedLoops[0][endpoint] = endpoint === "start" ? nodeRef(actual) : actual; },
      [violation("counted-loop-conditions-exact", nodeSite(endpoint === "statement" ? actual : 1), loopMessage)]);
  }
  for (const [name, amend] of [
    ["a non-identifier comparison", (input, supplied) => {
      const condition = supplied.tir.root.statements.nodes[0].condition;
      condition.left = { ...clone(condition.right), id: 7 };
    }],
    ["a property-name role without resolution", (input, supplied) => {
      supplied.tir.root.statements.nodes[0].condition.left.tsonic = { role: "property-name", key: { kind: "text", value: "counter" } };
      input.refinements.integers = input.refinements.integers.filter(row => row.node !== 7);
    }],
    ["a different resolution domain", (input, supplied) => {
      supplied.tir.root.statements.nodes[0].condition.left.tsonic.resolution = { kind: "definition", definition: definitions.f, aliases: [] };
    }],
    ["a missing comparison", (input, supplied) => {
      supplied.tir.root.statements.nodes[0].condition = null;
      input.refinements.countedLoops[0].bound = 5;
      input.refinements.integers = input.refinements.integers.filter(row => ![6, 7, 9].includes(row.node));
    }],
    ["a non-exclusive comparison", (input, supplied) => { supplied.tir.root.statements.nodes[0].condition.operatorToken.kind = "LessThanEqualsToken"; }],
    ["a decrement instead of a unit increment", (input, supplied) => { supplied.tir.root.statements.nodes[0].incrementor.operator = "MinusMinusToken"; }],
  ]) await factOpposite(`typed counted-loop evidence rejects ${name}`, countedLoop, amend,
    [violation("counted-loop-conditions-exact", nodeSite(1), loopMessage)]);
  await suite.test("counted-loop syntax names a definition but does not prove an owned counter", () => {
    const input = bodyFacts();
    const supplied = setup(input);
    countedLoop(input, supplied);
    const loop = supplied.tir.root.statements.nodes[0];
    loop.initializer.declarations.nodes[0].tsonic.declaration = { kind: "definition", definition: definitions.f };
    loop.initializer.declarations.nodes[0].name.tsonic.declaration = { kind: "definition", definition: definitions.f };
    for (const reference of [loop.condition.left, loop.incrementor.operand]) reference.tsonic.resolution = { kind: "definition", definition: definitions.f, aliases: [] };
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [
      violation("counted-loop-conditions-exact", nodeSite(1), "A counted loop must be proved by its entry's MIR control flow and owned counter storage."),
    ], "definition identity without a proved local");
    loop.incrementor.operand.tsonic.resolution.definition = definitions.other;
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [
      violation("counted-loop-conditions-exact", nodeSite(1), loopMessage),
    ], "a changed definition does not even resolve to the same counter");
  });
  for (const [name, amend] of [
    ["another counter assignment", supplied => {
      const [preheader, , latch] = supplied.mir.blocks;
      latch.statements.unshift(clone(preheader.statements[0]));
    }],
    ["same storage through a refined place", supplied => {
      const [preheader, , latch] = supplied.mir.blocks;
      const alias = supplied.mir.places.length;
      supplied.mir.places.push({ ...supplied.mir.places[0], id: alias,
        base: { kind: "place", place: 0, projection: { kind: "refined" }, tir: nodeRef(3) } });
      latch.statements.unshift({ ...preheader.statements[0], place: alias });
    }],
    ["a taken address even when candidate escape flags are absent", supplied => {
      const [preheader, , latch] = supplied.mir.blocks;
      latch.statements.unshift({ ...preheader.statements[0], place: latch.statements[0].place,
        value: { kind: "address-of", place: 0, type: 0 } });
    }],
    ["a bypassed increment", supplied => {
      supplied.mir.blocks[2].statements = [];
    }],
  ]) await factOpposite(`counted-loop claim does not survive ${name}`, countedLoop, (_input, supplied) => amend(supplied), [
    violation("counted-loop-conditions-exact", nodeSite(1), "A counted loop must be proved by its entry's MIR control flow and owned counter storage."),
  ]);

  const completePaths = () => ({ kind: "complete", paths: [] });
  const parameter = (declaration = definitions.parameter, type = 0) => ({ declaration, kind: "required", type, passing: "by-value", initializer: null, acceptsOmission: false });
  const summarySite = (provided = 0) => ({ kind: "summary", summary: { kind: "body", execution: { instance: instance(), provided } } });
  const summaryOpposite = async (name, prepare, amend, expected) => suite.test(`summary ${name}`, () => {
    const supplied = setup(); const input = summary();
    prepare(input, supplied);
    const previousKey = clone(input.key);
    input.key.execution.provided = supplied.types.signatures[input.signature].parameters.filter(parameter => parameter !== undefined && parameter.kind !== "rest").length;
    supplied.tir.signature = input.signature;
    supplied.mir.entries = [{ provided: input.key.execution.provided, block: 0 }];
    for (let parameter = 0; parameter < supplied.types.signatures[input.signature].parameters.length; parameter += 1) {
      const previous = callbackKey(previousKey, parameter);
      if (supplied.callbackSignatures.has(previous)) supplied.callbackSignatures.set(callbackKey(input.key, parameter), supplied.callbackSignatures.get(previous));
    }
    supplied.canonicalArenas.set(ownerKey(summaryOwner(input.key)), clone(input.arena));
    supplyScopes(supplied, { kind: "summary", summary: input.key }, supplied.scopeRows.summary);
    equal(completeVerification(product.verifySummary(input, supplied.context, { account: verificationAccount(), conditionRefusal })), [], `summary ${name}: complete valid value`);
    verificationStops(account => product.verifySummary(input, supplied.context, { account, conditionRefusal }));
    const invalid = clone(input); amend(invalid, supplied);
    verificationStops(account => product.verifySummary(invalid, supplied.context, { account, conditionRefusal }));
    const findings = expected.map(finding => {
      const site = finding.site;
      if (site.kind === "summary" && isDeepStrictEqual(site.summary, summaryKey())) return {
        ...finding, site: { kind: "summary", summary: clone(input.key) },
      };
      if ("owner" in site && isDeepStrictEqual(site.owner, summaryOwner(summaryKey()))) return {
        ...finding, site: { ...site, owner: summaryOwner(clone(input.key)) },
      };
      return finding;
    });
    equal(completeVerification(product.verifySummary(invalid, supplied.context, { account: verificationAccount(), conditionRefusal })), findings, `summary ${name}: complete opposite vector`);
  });
  for (const summaryRoot of [false, true]) await suite.test(`${summaryRoot ? "summary writes" : "exit contents"} retain actual logical cells independently of value producer context`, () => {
    const input = summaryRoot ? summary() : bodyFacts();
    input.arena.contexts.push({ id: 1, receiver: null, arguments: [], captures: [] });
    input.arena.boundProducers.push({ id: 1, producer: 0, bindings: emptyBindings(), context: 1 });
    input.arena.cells = [cell(0), cell(1)];
    if (summaryRoot) input.writes = [{ target: 1, value: 0 }];
    else input.origins.exitContents.onReturn = [{ target: 1, value: 0 }];
    const supplied = setup(summaryRoot ? bodyFacts() : input, [emptyScope(), emptyScope(), emptyScope()]);
    const scope = [emptyScope(), emptyScope(), emptyScope()];
    const root = summaryRoot ? { kind: "summary", summary: input.key } : { kind: "body", execution: input.execution };
    supplyScopes(supplied, root, scope);
    if (summaryRoot) supplied.canonicalArenas.set(ownerKey(summaryOwner(input.key)), clone(input.arena));
    const findings = summaryRoot ? completeVerification(product.verifySummary(input, supplied.context, { account: verificationAccount(), conditionRefusal })) : completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount()));
    equal(findings, [], "two equal symbolic cells remain independent of the source producer's two bound value contexts");
    const print = summaryRoot ? product.printSummary : product.printFacts;
    const parse = summaryRoot ? product.parseSummary : product.parseFacts;
    const text = print(input);
    assert.equal(text.includes("SummaryWrite(target=cell:1"), true);
    equal(parse(text), { kind: "parsed", value: input }, "complete binding context survives canonical transport");
    assert.equal(parse(text.replace("SummaryWrite(target=cell:1", "SummaryWrite(target=producer:1")).kind,
      "invalid-text", "the removed unbound-producer write form is rejected");
  });
  const oneParameter = (input, supplied) => {
    supplied.types.signatures[0] = signature(0, [parameter()]);
    input.key.execution.provided = 1;
    supplied.mir.entries = [{ provided: 1, block: 0 }];
    input.parameters = [{ slot: { kind: "parameter", index: 0 }, reads: completePaths(), writes: completePaths() }];
    supplied.canonicalArenas.set(ownerKey(summaryOwner(input.key)), clone(input.arena));
    supplyScopes(supplied, { kind: "summary", summary: input.key }, supplied.scopeRows.summary);
  };
  const bodyPosition = key => ({ kind: "body", execution: key.execution, point: { block: 0, statement: null }, edge: null });
  const unknownExchange = (key, producer, constraint = null, signatures = [1], invocationOnly = false) => ({ kind: "unknown",
    subject: { owner: summaryOwner(key), producer }, boundary: { owner: summaryOwner(key), boundary: 0 }, signatures, constraint, invocationOnly });
  const oneDeclaredCallback = (input, supplied, provided = 1, captures = 0) => {
    oneParameter(input, supplied);
    input.key = { kind: "declared", execution: { request: { definition: definitions.f, endpoint: "api-signature", ordinal: 0, bindings: parametric() }, provided } };
    supplied.signatureRequests.set(signatureRequestKey(input.key.execution.request), 0);
    const entry = product.summaryKey(input.key);
    const slots = { implicitReceiver: false, captures };
    supplied.context.declaredInputsOf = key => product.summaryKey(key) === entry ? slots : null;
    supplied.types.terms.push({ kind: "callable", calls: [1], constructs: [] });
    supplied.types.signatures.push(signature(1, [parameter(definitions.capture)], null, definitions.callee));
    supplied.types.signatures[0].parameters[0].type = 3;
    supplied.callbackSignatures.set(callbackKey(input.key, 0), [1]);
    if (input.arena.producers.length === 0) { input.arena = arena(); supplied.scopeRows.summary = [emptyScope(), emptyScope()]; }
    input.arena.producers[0] = { id: 0, kind: "parameter", index: 0, path: null };
    input.arena.boundaries[0].at = { kind: "node", node: itemRef(definitions.f) };
    input.callbacks = [unknownExchange(input.key, 0, { parameterIndex: 0, timing: "synchronous", rejection: null, inputs: [] })];
    input.initialization.points.unshift({ kind: "before", at: { kind: "declared", execution: input.key.execution, source: itemRef(definitions.f) }, subject: input.callbacks[0].subject });
    input.initialization.rows = [{ point: 0, cell: null, condition: 0 }, { point: 1, cell: null, condition: 0 }];
    supplied.mir.entries = [{ provided: 1, block: 0 }];
    supplied.canonicalArenas.set(ownerKey(summaryOwner(input.key)), clone(input.arena));
    supplyScopes(supplied, { kind: "summary", summary: input.key }, supplied.scopeRows.summary);
  };
  const knownCallbacks = (input, supplied) => {
    oneParameter(input, supplied);
    supplied.types.signatures.push(signature(1, [parameter(definitions.capture)], null, definitions.callee));
    supplied.types.signatures[0].parameters[0].type = supplied.types.terms.length;
    supplied.types.terms.push({ kind: "callable", calls: [1], constructs: [] });
    input.arena.producers[0] = { id: 0, kind: "parameter", index: 0, path: null };
    input.arena.contexts[0].arguments = [{ kind: "provided", origins: 0 }];
    input.arena.contexts.push({ id: 1, receiver: null, arguments: [{ kind: "provided", origins: 1 }], captures: [] });
    const template = clone(supplied.mir.blocks[0]);
    supplied.mir.blocks = [0, 1].map(id => ({ ...clone(template), id,
      terminator: { kind: "call", callee: { kind: "body", instance: { body: otherBody, bindings: parametric() }, captures: [] },
        receiver: null, arguments: [{ kind: "value", passing: "by-value", operand: { kind: "copy", place: 0 } }],
        destination: null, next: id + 1, unwind: { kind: "escape" }, step: null,
        origin: sourceOrigin(id + 1), tir: nodeRef(id + 1) } }));
    supplied.mir.blocks.push({ ...template, id: 2 });
    input.callbacks = [0, 1].map(index => ({ kind: "known", subject: { owner: summaryOwner(input.key), producer: 0 },
      at: { kind: "body", execution: input.key.execution, point: { block: index, statement: null }, edge: null },
      signature: 1, provided: 1, context: index, result: 1, thrown: 0, handle: null,
      timing: index === 0 ? "synchronous" : "deferred", shared: [] }));
    input.initialization.points = input.callbacks.map(exchange => ({ kind: "before", at: exchange.at, subject: exchange.subject })).concat({ kind: "return" });
    input.initialization.rows = input.initialization.points.map((_point, point) => ({ point, cell: null, condition: 0 }));
  };
  await summaryOpposite("known exchanges preserve the same given subject at distinct actual calls and environments", knownCallbacks,
    input => { input.callbacks.reverse(); }, []);
  for (const [name, amend, rule, message] of [
    ["subject", input => { input.callbacks[0].subject.producer = 99; }, "callback-parameter-resolves", "A callback retains its actual arena-qualified given-value subject."],
    ["environment", input => { input.callbacks[0].context = 99; }, "callback-input-resolves", "An actual callback application retains its selected signature and complete environment."],
    ["provided", input => { input.callbacks[0].provided = 0; }, "callback-input-resolves", "A callback retains its actual provided entry, receiver and parameter transport."],
    ["formal", input => { input.callbacks[0].signature = 99; }, "callback-input-resolves", "An actual callback application retains its selected signature and complete environment."],
    ["position", input => { input.callbacks[0].at = { ...input.callbacks[0].at, point: { block: 99, statement: null } }; }, "relational-site-resolves", "A known callback retains its actual selected execution position."],
  ]) await summaryOpposite(`known exchange actual ${name} opposite`, knownCallbacks, amend,
    [violation(rule, summarySite(), message)]);
  await summaryOpposite("known callback derives its entry from the actual omitted slot", (input, supplied) => {
    knownCallbacks(input, supplied);
    supplied.types.signatures[1].parameters[0].kind = "optional";
    supplied.types.signatures[1].parameters[0].acceptsOmission = true;
    input.callbacks[1].provided = 0;
    input.arena.contexts[1].arguments[0] = { kind: "omitted" };
  }, input => { input.callbacks[1].provided = 1; },
  [violation("callback-input-resolves", summarySite(), "A callback retains its actual provided entry, receiver and parameter transport.")]);
  await summaryOpposite("unknown exchange retains its actual boundary rather than a fabricated invocation", oneDeclaredCallback,
    input => { input.callbacks[0].boundary.boundary = 99; },
    [violation("known-negative-distinct", summarySite(), "An ordinary unknown exchange retains its real qualified boundary.")]);
  await summaryOpposite("a boundary-absent admitted constraint still needs actual complete exchange evidence at publication", oneDeclaredCallback,
    (input, supplied) => { input.arena.boundaries = []; supplied.scopeRows.summary.pop(); supplyScopes(supplied, { kind: "summary", summary: input.key }, supplied.scopeRows.summary); },
    [violation("known-negative-distinct", summarySite(), "An ordinary unknown exchange retains its real qualified boundary.")]);
  const initializedSummary = () => {
    const input = summary(); const supplied = setup(); knownCallbacks(input, supplied);
    input.arena.cells = [cell(0), cell(1)];
    const call = supplied.mir.blocks[0].terminator;
    const created = ids.encodeBodyId({ owner: definitions.callee, role: "function", ordinal: 0 });
    const instance = { body: created, bindings: { kind: "instantiated", bindings: emptyBindings() } };
    const signature = supplied.types.signatures[1];
    signature.result = supplied.types.terms.length;
    supplied.types.terms.push({ kind: "declared", facet: "instance", definition: definitions.other, arguments: [1] });
    const target = { ...tir(), body: created, owner: definitions.callee, bindings: instance.bindings,
      signature: signature.id, asynchronous: true, completion: 1, yielded: null, sent: null };
    target.params = signature.parameters.map((formal, local) => parameterSyntax(target, local, formal));
    target.locals = target.params.map(formal => ({ id: formal.tsonic.local.local, declaration: itemRef(formal.tsonic.declaration),
      name: formal.name.text, role: "parameter", capturedFrom: null, mutable: true, storage: formal.tsonic.storage }));
    supplied.bodyRows.set(created, target);
    supplied.bodyOwners.set(created, definitions.callee);
    supplied.context.nativeFacts = nativeFactsFixture();
    const endpoint = { declaration: definitions.callee, role: "api-body", signature: signature.id, body: created };
    call.callee = { kind: "direct", resolution: { activation: instance, decision: { candidate: 0,
      api: endpoint, advertised: endpoint, bindings: emptyBindings(), implementationBindings: emptyBindings(),
      parameters: [{ kind: "argument", argument: 0, parameter: 0, component: null, passing: "by-value" }],
      result: signature.result, completion: { signature: signature.id, completion: target.completion, yielded: null, sent: null },
      activation: supplied.context.nativeFacts.handleActivation } } };
    call.destination = supplied.mir.places.length;
    const local = supplied.mir.locals.length;
    supplied.mir.locals.push({ id: local, role: { kind: "temporary" }, storage: signature.result, mode: "local", source: null, origin: call.origin });
    supplied.mir.places.push({ id: call.destination, base: { kind: "local", local }, storage: signature.result, origin: call.origin });
    input.arena.producers.push({ id: 1, path: null, kind: "handle-formation", at: call.tir, block: 0 });
    input.arena.boundProducers.push({ id: 1, producer: 1, bindings: emptyBindings(), context: 0 });
    supplied.scopeRows.summary.push(emptyScope());
    const subject = input.callbacks[0].subject;
    const handle = { owner: summaryOwner(input.key), producer: 1 };
    input.callbacks[0].handle = handle;
    const computation = { instance, provided: call.arguments.length };
    supplied.context.suspensionEvidenceOf = selected => isDeepStrictEqual(selected, input.key.execution) ? {
      execution: input.key.execution, events: [], handles: [{ producer: 1, context: 0, node: call.tir.node, block: 0, deferred: [], returned: [], unwound: [] }],
    } : null;
    input.unwinds = true;
    input.initialization = { cells: [1, 0],
      events: [{ kind: "callback", subject, exit: "return" }, { kind: "callback", subject, exit: "unwind" },
        { kind: "handle", subject: handle, exit: "return" }, { kind: "handle", subject: handle, exit: "unwind" }],
      conditions: [{ alternatives: [] }, { alternatives: [[]] }, { alternatives: [[0]] }, { alternatives: [[0], [1]] }, { alternatives: [[1]] }, { alternatives: [[2]] }],
      points: [{ kind: "before", at: input.callbacks[0].at, subject }, { kind: "before", at: input.callbacks[1].at, subject },
        { kind: "need", at: input.callbacks[0].at, cell: 0, witness: { read: { kind: "body", value: nodeRef(1) }, via: [] } },
        { kind: "need", at: input.callbacks[1].at, cell: 1, witness: { read: { kind: "body", value: nodeRef(1) }, via: [{ key: input.key, row: 2 }] } },
        { kind: "return" }, { kind: "unwind" }, { kind: "completed", handle, computation, exit: "return" },
        { kind: "completed", handle, computation, exit: "unwind" }],
      rows: [] };
    input.initialization.rows = input.initialization.points.flatMap((_point, point) => [
      { point, cell: null, condition: 0 }, ...(point === 4 ? [{ point, cell: 0, condition: 2 }] : [])]);
    supplied.canonicalArenas.set(ownerKey(summaryOwner(input.key)), clone(input.arena));
    supplyScopes(supplied, { kind: "summary", summary: input.key }, supplied.scopeRows.summary);
    supplied.context.summaryOf = selected => product.summaryKey(selected) === product.summaryKey(input.key) ? input : null;
    return { input, supplied };
  };
  await suite.test("finite initialization witnesses preserve sparse formal/source domains and recursive semantic identity without witness cycles", async () => {
    const { verifyInitialization } = await import("../../packages/host/dist/ir-facts/verify-initialization.js");
    const value = initializedSummary();
    equal(completeVerification(product.verifySummary(value.input, value.supplied.context, { account: verificationAccount(), conditionRefusal })), [], "the whole constructed known Summary is coherent before isolated initialization opposites");
    verificationStops(account => verifyInitialization(value.input, value.supplied.context, { account, conditionRefusal }));
    verificationStops(account => product.verifySummary(value.input, value.supplied.context, { account, conditionRefusal }));
    const text = product.printSummary(value.input);
    equal(product.parseSummary(text), { kind: "parsed", value: value.input }, "full condition/event/read-state/finite-witness transport");
    for (const [name, amend, rule] of [
      ["same source cell twice", input => { input.initialization.cells[1] = 1; }, "initialization-cells-resolve"],
      ["missing source cell", input => { input.initialization.cells[0] = 99; }, "initialization-cells-resolve"],
      ["unqualified event subject", input => { input.initialization.events[0].subject = { owner: owner(), producer: 99 }; }, "initialization-subjects-exact"],
      ["event order", input => { input.initialization.events.reverse(); }, "initialization-order"],
      ["unknown condition event", input => { input.initialization.conditions[2] = { alternatives: [[99]] }; }, "initialization-conditions-canonical"],
      ["duplicate condition", input => { input.initialization.conditions[3] = clone(input.initialization.conditions[2]); }, "initialization-conditions-canonical"],
      ["missing dense condition", input => { delete input.initialization.conditions[3]; }, "initialization-conditions-canonical"],
      ["false identity", input => { input.initialization.conditions[0] = { alternatives: [[]] }; }, "initialization-conditions-canonical"],
      ["wrong row point", input => { input.initialization.rows[0].point = 99; }, "initialization-rows-exact"],
      ["wrong row formal", input => { input.initialization.rows[5].cell = 99; }, "initialization-rows-exact"],
      ["wrong row condition", input => { input.initialization.rows[5].condition = 99; }, "initialization-rows-exact"],
      ["duplicate default", input => { input.initialization.rows.splice(1, 0, clone(input.initialization.rows[0])); }, "initialization-rows-exact"],
      ["redundant sparse row", input => { input.initialization.rows[5].condition = 0; }, "initialization-rows-exact"],
      ["missing point default", input => { input.initialization.rows.shift(); }, "initialization-rows-exact"],
      ["missing dense point", input => { delete input.initialization.points[4]; }, "initialization-rows-exact"],
      ["required formal is not source index", input => { input.initialization.points[2].cell = 99; }, "initialization-cells-resolve"],
      ["missing original read", input => { input.initialization.points[2].witness.read.value.node = 99; }, "initialization-witness"],
      ["wrong original read owner", input => { input.initialization.points[2].witness.read.value.body = otherBody; }, "initialization-witness"],
      ["missing witness row", input => { input.initialization.points[3].witness.via[0].row = 99; }, "initialization-witness"],
      ["non-need witness row", input => { input.initialization.points[3].witness.via[0].row = 0; }, "initialization-witness"],
      ["cyclic witness", input => { input.initialization.points[3].witness.via.push(clone(input.initialization.points[3].witness.via[0])); }, "initialization-witness"],
      ["wrong witness source", input => { input.initialization.points[3].witness.read.value.node = 2; }, "initialization-witness"],
      ["missing exact Summary", (_input, supplied) => { supplied.context.summaryOf = () => null; }, "initialization-witness"],
      ["wrong exact Summary", (input, supplied) => { supplied.context.summaryOf = () => ({ ...input, key: calleeSummaryKey() }); }, "initialization-witness"],
      ["wrong actual position", input => { input.initialization.points[2].at = { ...input.initialization.points[2].at, point: { block: 99, statement: null } }; }, "relational-site-resolves"],
      ["wrong before subject", input => { input.initialization.points[0].subject = { owner: owner(), producer: 99 }; }, "initialization-subjects-exact"],
      ["allocation is not completion handle", input => { input.initialization.points[6].handle = input.callbacks[0].subject; }, "initialization-subjects-exact"],
      ["missing callback before state", input => { input.initialization.points[0] = { kind: "return" }; input.initialization.points[1] = { kind: "unwind" }; }, "initialization-subjects-exact"],
      ["missing normal completion", input => { input.returns = false; }, "initialization-rows-exact"],
    ]) {
      const { input, supplied } = initializedSummary();
      amend(input, supplied);
      const invoke = account => verifyInitialization(input, supplied.context, { account, conditionRefusal });
      assert.equal(completeVerification(invoke(verificationAccount())).some(row => row.rule === rule), true, name);
      verificationStops(invoke);
    }
  });
  await suite.test("finite witness suffixes retain the exact original read and charged source-row chain", async () => {
    const { verifyInitialization } = await import("../../packages/host/dist/ir-facts/verify-initialization.js");
    const make = () => {
      const value = initializedSummary();
      const table = value.input.initialization;
      table.points.splice(4, 0, { kind: "need", at: value.input.callbacks[1].at, cell: 0,
        witness: { read: { kind: "body", value: nodeRef(1) }, via: [{ key: value.input.key, row: 3 }, { key: value.input.key, row: 2 }] } });
      table.rows = table.points.map((_point, point) => ({ point, cell: null, condition: 0 }));
      return value;
    };
    const run = value => account => verifyInitialization(value.input, value.supplied.context, { account, conditionRefusal });
    const actual = make();
    equal(completeVerification(run(actual)(verificationAccount())), [], "two real finite row hops, even within a recursive semantic Summary");
    verificationStops(run(actual));
    for (const [name, amend] of [
      ["sparse source hop", input => { delete input.initialization.points[4].witness.via[0]; }],
      ["sparse suffix", input => { delete input.initialization.points[3].witness.via[0]; }],
      ["wrong suffix row", input => { input.initialization.points[4].witness.via[1].row = 0; }],
      ["wrong suffix key", input => { input.initialization.points[4].witness.via[1].key = calleeSummaryKey(); }],
      ["repeated witness row", input => { input.initialization.points[4].witness.via[1].row = 3; input.initialization.points[3].witness.via[0].row = 3; }],
      ["nonselected source cell", input => { input.initialization.rows[2].cell = 1; }],
    ]) {
      const value = make(); amend(value.input);
      assert.equal(completeVerification(run(value)(verificationAccount())).some(row => row.rule === "initialization-witness"), true, name);
      verificationStops(run(value));
    }
    const input = summary(); const supplied = setup(); oneDeclaredCallback(input, supplied);
    input.initialization.rows[0].condition = 1;
    assert.equal(completeVerification(product.verifySummary(input, supplied.context, { account: verificationAccount(), conditionRefusal }))
      .some(row => row.rule === "initialization-subjects-exact"), true);
    verificationStops(account => product.verifySummary(input, supplied.context, { account, conditionRefusal }));
  });
  await suite.test("saved complete Summary exchanges, histories, result cells and backing use original invocation stops", () => {
    const make = () => {
      const value = initializedSummary();
      const input = value.input;
      value.supplied.types.signatures[1].parameters.push({ ...parameter(), kind: "rest" });
      input.arena.contexts[0].arguments.push({ kind: "provided", origins: 0 });
      input.arena.contexts[1].arguments.push({ kind: "provided", origins: 0 });
      value.supplied.canonicalArenas.set(ownerKey(summaryOwner(input.key)), clone(input.arena));
      input.callbacks[0].shared = [{ target: 0, value: 1 }];
      input.concurrentWrites = [{ target: 0, value: 0 }, { target: 0, value: 1 }, { target: 1, value: 1 }];
      input.contentsOnReturn = [{ target: 0, value: 1 }];
      input.contentsOnUnwind = [{ target: 1, value: 0 }];
      input.completionCells = [{ exit: "return", value: 1, cell: 0, path: null }, { exit: "return", value: 1, cell: 1, path: 0 }];
      input.backing = [{ at: input.callbacks[0].at, operation: { family: "typed-location", operation: "allocate", at: nodeRef(1) },
        pointer: 1, cell: 0, use: { kind: "return" } },
        { at: input.callbacks[1].at, operation: { family: "typed-location", operation: "address-of", at: nodeRef(2) },
          pointer: 1, cell: 1, use: { kind: "argument", callee: calleeSummaryKey(), slot: { kind: "parameter", index: 0 }, passing: "borrow-mut" } }];
      supplyScopes(value.supplied, { kind: "summary", summary: input.key }, value.supplied.scopeRows.summary);
      return value;
    };
    const invoke = value => account => product.verifySummary(value.input, value.supplied.context, { account, conditionRefusal });
    const positive = make();
    equal(completeVerification(invoke(positive)(verificationAccount())), [], "constructed ready complete relations, not a native storage producer certificate");
    verificationStops(invoke(positive));
    for (const [name, amend, rule] of [
      ["result origins", input => { input.callbacks[0].result = 99; }, "callback-input-resolves"],
      ["thrown origins", input => { input.callbacks[0].thrown = 99; }, "callback-input-resolves"],
      ["unqualified handle", input => { input.callbacks[0].handle = { owner: owner(), producer: 99 }; }, "cross-owner-qualified"],
      ["shared write target", input => { input.callbacks[0].shared[0].target = 99; }, "write-origins-resolves"],
      ["shared write value", input => { input.callbacks[0].shared[0].value = 99; }, "write-origins-resolves"],
      ["history target", input => { input.concurrentWrites[0].target = 99; }, "write-origins-resolves"],
      ["history value", input => { input.contentsOnReturn[0].value = 99; }, "write-origins-resolves"],
      ["history order", input => { input.concurrentWrites.reverse(); }, "writes-order"],
      ["result cell", input => { input.completionCells[0].cell = 99; }, "cross-owner-qualified"],
      ["result value", input => { input.completionCells[0].value = 99; }, "cross-owner-qualified"],
      ["result path", input => { input.completionCells[1].path = 99; }, "cross-owner-qualified"],
      ["backing pointer", input => { input.backing[0].pointer = 99; }, "cross-owner-qualified"],
      ["backing cell", input => { input.backing[0].cell = 99; }, "cross-owner-qualified"],
      ["backing position", input => { input.backing[0].at.point.block = 99; }, "relational-site-resolves"],
      ["backing operation", input => { input.backing[0].operation.at.node = 99; }, "relational-site-resolves"],
    ]) {
      const value = make(); amend(value.input);
      assert.equal(completeVerification(invoke(value)(verificationAccount())).some(finding => finding.rule === rule), true, name);
      verificationStops(invoke(value));
    }
    const unknown = summary(); const supplied = setup(); oneDeclaredCallback(unknown, supplied);
    unknown.callbacks[0].constraint = null;
    equal(completeVerification(product.verifySummary(unknown, supplied.context, { account: verificationAccount(), conditionRefusal })), [],
      "genuine unknown invocation need not fabricate an admitted callback constraint");
    verificationStops(account => product.verifySummary(unknown, supplied.context, { account, conditionRefusal }));
    unknown.callbacks[0].signatures = [99];
    assert.equal(completeVerification(product.verifySummary(unknown, supplied.context, { account: verificationAccount(), conditionRefusal }))
      .some(row => row.rule === "callback-parameter-resolves"), true);
    verificationStops(account => product.verifySummary(unknown, supplied.context, { account, conditionRefusal }));
    unknown.callbacks[0].signatures = [];
    assert.equal(completeVerification(product.verifySummary(unknown, supplied.context, { account: verificationAccount(), conditionRefusal }))
      .some(row => row.rule === "callback-parameter-resolves"), true);
    verificationStops(account => product.verifySummary(unknown, supplied.context, { account, conditionRefusal }));
  });
  await suite.test("remaining ready Summary subject, capture-path and original-position errors stop on their own admission", () => {
    for (const [name, prepare, amend] of [
      ["entry", (input, supplied) => { supplied.types.signatures[0].parameters = [parameter()]; input.parameters = [{ slot: { kind: "parameter", index: 0 }, reads: completePaths(), writes: completePaths() }]; }, () => {}],
      ["capture paths", (input, supplied) => { supplied.context.captureCount = () => 1; input.captures = [{ index: 0, reads: completePaths(), writes: completePaths() }]; },
        input => { input.captures[0].reads.paths = [99]; }],
      ["retention position", input => { input.retention = [{ at: bodyPosition(input.key), source: 0, into: { kind: "return" } }]; },
        input => { input.retention[0].at.point.block = 99; }],
    ]) {
      const input = summary(); const supplied = setup();
      prepare(input, supplied); amend(input, supplied);
      const run = account => product.verifySummary(input, supplied.context, { account, conditionRefusal });
      assert.equal(completeVerification(run(verificationAccount())).length > 0, true, name);
      verificationStops(run);
    }
    for (const phase of ["entry", "uncontrolled"]) {
      const input = summary(); const supplied = setup(); oneDeclaredCallback(input, supplied);
      input.arena.cells = [{ ...cell(0), occurrence: { kind: "declared", at: { kind: "node", node: itemRef(definitions.f) } } }];
      input.arena.producers[0] = { id: 0, kind: "cell-content", cell: 0, phase, path: null };
      input.callbacks[0].constraint = null;
      supplied.canonicalArenas.set(ownerKey(summaryOwner(input.key)), clone(input.arena));
      const run = account => product.verifySummary(input, supplied.context, { account, conditionRefusal });
      equal(completeVerification(run(verificationAccount())), [], "content symbols are actual qualified given subjects, never cell singleton evidence");
      verificationStops(run);
      input.arena.producers[0].cell = 99;
      assert.equal(completeVerification(run(verificationAccount())).some(row => row.rule === "summary-finite"), true);
      verificationStops(run);
    }
    const input = bodyFacts(); const supplied = setup(input);
    input.arena.cells = [cell(0), cell(1)];
    input.arena.contexts[0].captures = [{ index: 0, location: 0, cell: 0 }];
    supplied.canonicalArenas.set(ownerKey(owner()), clone(input.arena));
    input.arena.contexts[0].captures[0].cell = 1;
    const run = account => product.verifyFacts(input, supplied.mir, supplied.context, account);
    assert.equal(completeVerification(run(verificationAccount())).some(row => row.rule === "capture-locations-exact"), true);
    verificationStops(run);
  });
  await suite.test("Liveness store node and point report admissions preserve the original stop", () => {
    for (const [node, point, edge] of [[99, { block: 0, statement: null }, null], [1, { block: 99, statement: null }, null],
      [1, { block: 0, statement: null }, "resume"]]) {
      const input = bodyFacts(); const supplied = setup(input);
      input.liveness.stores = [{ node, point, edge }];
      const run = account => product.verifyLiveness(input.liveness, input.execution.instance, supplied.mir, supplied.context, account);
      assert.equal(completeVerification(run(verificationAccount())).length > 0, true);
      verificationStops(run);
    }
  });
  await suite.test("selected Summary positions distinguish real statements, terminator roles and original read owners", async () => {
    const { resolveSummaryPosition } = await import("../../packages/host/dist/ir-facts/verify-position.js");
    const supplied = setup();
    supplied.mir.blocks[0].statements = [{ kind: "storage-live", local: 0 }];
    supplied.mir.blocks[0].terminator = { kind: "call", callee: { kind: "body", instance: instance(), captures: [] },
      receiver: null, arguments: [], destination: null, next: 0, unwind: { kind: "handler", exception: 0, target: 0 },
      step: null, origin: sourceOrigin(1), tir: nodeRef(1) };
    const key = summaryKey();
    for (const [statement, edge, expected] of [[0, null, true], [0, "continue", false], [1, null, false],
      [-0, null, false], [null, "continue", true], [null, "unwind", true], [null, "resume", false]]) {
      const at = { kind: "body", execution: key.execution, point: { block: 0, statement }, edge };
      const reached = resolveSummaryPosition(at, key, supplied.context, verificationAccount());
      assert.equal(reached.kind, "complete");
      assert.equal(reached.value === (expected ? supplied.mir : false), true, "the actual role/position relation");
      verificationStops(account => { const result = resolveSummaryPosition(at, key, supplied.context, account);
        return result.kind === "complete" ? { kind: "complete", violations: [] } : result; });
    }
    const value = initializedSummary();
    value.input.initialization.points[2].witness.read.value.body = otherBody;
    value.input.initialization.points[3].witness.read.value.body = otherBody;
    const { verifyInitialization } = await import("../../packages/host/dist/ir-facts/verify-initialization.js");
    const run = account => verifyInitialization(value.input, value.supplied.context, { account, conditionRefusal });
    assert.equal(completeVerification(run(verificationAccount())).some(row => row.rule === "initialization-witness"), true);
    verificationStops(run);
    value.input.initialization.conditions[4] = { alternatives: [[0]] };
    verificationStops(run);
  });
  await suite.test("shared qualified identity admissions pay before every binding, origin and selected accessor traversal", async () => {
    const checks = await import("../../packages/host/dist/ir-facts/verification.js");
    const vector = emptyBindings();
    for (const family of ["classBindings", "methodBindings", "capturedBindings"])
      vector[family] = [undefined, { kind: "bound", parameter: parameterDef(definitions.f, 0), type: 0 }];
    vector.selfBindings = [undefined, { kind: "rigid", owner: definitions.f }];
    const getter = { signature: 1, bindings: vector };
    const setter = { signature: 2, bindings: vector };
    const selected = { decision: { key: { kind: "text", value: "value" }, origins: [{ kind: "declared", declaration: definitions.field }],
      selectedDeclarations: [definitions.field, undefined], primary: definitions.field, read: 0, write: 0, getter: null, setter: null,
      bindings: emptyBindings(), location: { kind: "data", check: { kind: "none" }, receiver: "in-place" } }, getter: null, setter: null };
    selected.decision.bindings = vector;
    selected.decision.origins.push(undefined);
    selected.getter = getter; selected.setter = setter;
    for (const check of [
      account => checks.admitBindingIdentity(vector, account),
      account => checks.admitSelectionIdentity(selected, account),
      ...[null, "pkg"].flatMap(packageName => [null, "member"].flatMap(memberId => [null, "signature"].map(signatureId => account =>
        checks.admitEscapeIdentity({ kind: "callback", at: { kind: "declared", identity: {
          module: { providerId: "provider", providerVersion: "1", packageName, moduleSpecifier: "library", providerModuleId: "root" },
          exportId: "call", memberId, signatureId }, site: 0 } }, account)))),
    ]) verificationStops(account => check(account) ?? { kind: "complete", violations: [] });
  });
  await suite.test("constructed complete Summary relation codecs retain known exchanges and backing obligations without borrow claims", () => {
    const input = summary(); const supplied = setup(); knownCallbacks(input, supplied);
    input.arena.cells = [cell(0)];
    input.arena.producers.push(...["entry", "uncontrolled"].map((phase, index) => ({ id: index + 1, path: null, kind: "cell-content", cell: 0, phase })));
    input.callbacks[0].handle = { owner: summaryOwner(input.key), producer: 0 };
    input.callbacks[0].shared = [{ target: 0, value: 1 }];
    input.concurrentWrites = [{ target: 0, value: 1 }];
    input.contentsOnReturn = [{ target: 0, value: 0 }];
    input.contentsOnUnwind = [{ target: 0, value: 1 }];
    input.completionCells = [{ exit: "return", value: 1, cell: 0, path: null }, { exit: "return", value: 1, cell: 0, path: 0 }];
    input.backing = ["allocate", "address-of", "bind-pointer", "project-pointer", "reinterpret"].map((operation, index) => ({
      at: input.callbacks[index % 2].at, operation: { family: operation === "reinterpret" ? "raw-memory" : "typed-location", operation, at: nodeRef(1) },
      pointer: 1, cell: 0, use: index === 0 ? { kind: "return" } : { kind: "argument", callee: calleeSummaryKey(),
        slot: index === 1 ? { kind: "receiver" } : { kind: "parameter", index: 0 }, passing: "borrow-shared" } }));
    const text = product.printSummary(input);
    for (const marker of ["known(subject=BoundProducerRef(", "context=context:1", "handle=BoundProducerRef(",
      'SummaryCompletionCell(exit="return", value=origins:1, cell=cell:0, path=null)', "SummaryBacking(at=body(",
      'family="raw-memory"', 'phase="entry"', 'phase="uncontrolled"'])
      assert.equal(text.includes(marker), true, marker);
    equal(product.parseSummary(text), { kind: "parsed", value: input }, "every supplied relation is retained without semantic producer certification");
    for (const changed of [text.replace("SummaryBacking(", "PointerBackingProducer("), text.replace("completionCells=", "oldResultCells="),
      text.replace("provided=1, context=", "context="), text.replace('phase="entry"', 'phase="unknown"'),
      text.replace('passing="borrow-shared"', 'passing="shared"')])
      assert.equal(product.parseSummary(changed).kind, "invalid-text");
  });
  for (const role of ["reads", "writes"]) for (const [name, paths, count] of [
    ["ascending", [0, NaN], 1], ["descending", [NaN, 0], 2], ["duplicate NaN", [NaN, NaN], 2],
  ]) await suite.test(`summary ${role} effect path numeric order ${name}`, () => {
    const input = summary(); const supplied = setup(); oneParameter(input, supplied);
    input.parameters[0][role].paths = [0];
    equal(completeVerification(product.verifySummary(input, supplied.context, { account: verificationAccount(), conditionRefusal })), [], "whole actual parameter path control");
    input.parameters[0][role].paths = paths.map(ids.projectionPathId);
    equal(completeVerification(product.verifySummary(input, supplied.context, { account: verificationAccount(), conditionRefusal })), Array.from({ length: count }, () => violation("summary-finite", summarySite(1),
      "Effect paths are distinct ordered references into the summary's own finite arena.")), "whole path-reference and preceding-key findings");
  });
  for (const [name, indices, count] of [
    ["ascending", [0, NaN], 1], ["descending", [NaN, 0], 2], ["duplicate NaN", [NaN, NaN], 2],
  ]) await suite.test(`value-context capture complete numeric order ${name}`, () => {
    const input = bodyFacts(); input.arena.cells = [cell(0)]; input.arena.contexts[0].captures = [{ index: 0, location: 0, cell: 0 }];
    const supplied = setup(input);
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [], "whole actual captured-location control");
    input.arena.cells = [cell(0)]; input.arena.contexts[0].captures = indices.map(index => ({ index, location: 0, cell: 0 }));
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [
      ...Array.from({ length: count }, () => violation("capture-locations-exact", arenaSite("context", "context", 0),
        "Captures retain distinct ordered indices, bound value subjects and their actual separately supplied logical cells.")),
      violation("capture-locations-exact", arenaSite("context", "context", 0), "A capture vector retains actual storage locations rather than creation-time values."),
    ], "whole numeric capture and unchanged canonical inventory findings");
  });
  for (const summaryRoot of [false, true]) for (const [name, values, descending, absent] of [
    ["ascending NaN", [0, NaN], false, [false, true]], ["descending NaN", [NaN, 0], true, [true, false]],
    ["duplicate NaN", [NaN, NaN], true, [true, true]],
    ["ascending signed zeros", [-0, 0], false, [true, false]], ["descending signed zeros", [0, -0], true, [false, true]],
    ["duplicate negative zero", [-0, -0], true, [true, true]], ["duplicate positive zero", [0, 0], true, [false, false]],
    ["single negative", [-2], false, [true]],
  ]) await suite.test(`${summaryRoot ? "summary" : "facts"} origin alternatives numeric identity ${name}`, () => {
    const input = summaryRoot ? summary() : bodyFacts(); const supplied = summaryRoot ? setup() : setup(input);
    const verify = () => summaryRoot ? completeVerification(product.verifySummary(input, supplied.context, { account: verificationAccount(), conditionRefusal })) : completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount()));
    equal(verify(), [], "whole genuine origin-alternative control");
    input.arena.origins[1].producers = values.map(ids.boundProducerId);
    const site = { kind: "origins", owner: summaryRoot ? summaryOwner(input.key) : owner(), origins: 1 };
    const expected = [];
    for (const [position, missing] of absent.entries()) {
      if (missing) expected.push(violation(summaryRoot ? "summary-finite" : "bound-producer-resolves", site,
        "An origin alternative must reference an actual bound producer in its own arena."));
      if (position === 1 && descending) expected.push(violation(summaryRoot ? "summary-finite" : "origin-alternatives-order", site,
        "Origin alternatives must be distinct and ordered by canonical bound-producer identity."));
    }
    equal(verify(), expected, "whole shared relational numeric order and preserved owning rule projection");
  });
  const summaryNumericReceivers = [
    ["write target", "writes", value => ({ target: ids.boundProducerId(value), value: 0 }), "writes-order",
      "Summary writes are distinct and ordered by target cell and value origins.", "write-origins-resolves",
      "A summary write retains its actual logical cell and value origins in this arena."],
    ["write value", "writes", value => ({ target: 0, value: ids.originsId(value) }), "writes-order",
      "Summary writes are distinct and ordered by target cell and value origins.", "write-origins-resolves",
      "A summary write retains its actual logical cell and value origins in this arena."],
    ["retention source", "retention", (value, input) => ({ at: bodyPosition(input.key), source: ids.boundProducerId(value), into: { kind: "return" } }), "retention-order",
      "Retention entries are distinct and ordered by bound source, exact execution position and complete target identity.", "retention-source-resolves",
      "Every retained source is an actual bound value subject in this exact summary arena."],
  ];
  for (const [receiver, field, row, rule, orderText, missingRule, missingText] of summaryNumericReceivers) {
    for (const [name, values, descending, absent] of [
      ["ascending NaN", [0, NaN], false, [false, true]], ["descending NaN", [NaN, 0], true, [true, false]],
      ["duplicate NaN", [NaN, NaN], true, [true, true]],
      ["ascending signed zeros", [-0, 0], false, [true, false]], ["descending signed zeros", [0, -0], true, [false, true]],
      ["duplicate negative zero", [-0, -0], true, [true, true]], ["duplicate positive zero", [0, 0], true, [false, false]],
      ["single negative", [-2], false, [true]],
    ]) await suite.test(`summary numeric ${receiver} ${name}`, () => {
      const input = summary(); const supplied = setup();
      if (field === "writes") input.arena.cells = [cell(0)];
      if (field === "callbacks") oneDeclaredCallback(input, supplied); else oneParameter(input, supplied);
      input[field] = [row(0, input)];
      equal(completeVerification(product.verifySummary(input, supplied.context, { account: verificationAccount(), conditionRefusal })), [], "whole actual summary numeric control");
      input[field] = values.map(value => row(value, input));
      if (field === "callbacks") {
        input.initialization.points = input[field].map(exchange => ({ kind: "before", at: { kind: "declared", execution: input.key.execution, source: itemRef(definitions.f) }, subject: exchange.subject })).concat({ kind: "return" });
        input.initialization.rows = input.initialization.points.map((_point, point) => ({ point, cell: null, condition: 0 }));
      }
      const expected = [];
      for (const [position, missing] of absent.entries()) {
        const orderFinding = position === 1 && descending ? [violation(rule, { kind: "summary", summary: input.key }, orderText)] : [];
        const missingFinding = missing ? [violation(missingRule, { kind: "summary", summary: input.key }, missingText)] : [];
        expected.push(...(field === "callbacks" || field === "invocationOnlyParameters"
          ? [...orderFinding, ...missingFinding] : [...missingFinding, ...orderFinding]));
      }
      equal(completeVerification(product.verifySummary(input, supplied.context, { account: verificationAccount(), conditionRefusal })), expected, "whole exact numeric summary order and real formal/reference findings");
    });
  }
  const invocationFixture = (input, supplied) => {
    supplied.scopeRows.body = [emptyScope(), emptyScope(), emptyScope(), emptyScope()];
    supplied.types.signatures.push(signature(1, [parameter(definitions.parameter), parameter(definitions.capture)], null, definitions.callee));
    supplied.types.terms.push({ kind: "callable", calls: [1], constructs: [] });
    const endpoint = role => ({ declaration: definitions.callee, role, signature: 1, body: null });
    const resolution = { decision: { candidate: 0, advertised: endpoint("advertised"), api: endpoint("api-signature"), bindings: emptyBindings(), implementationBindings: emptyBindings(),
      parameters: [{ kind: "argument", parameter: 0, argument: 0, component: null, passing: "by-value" }, { kind: "argument", parameter: 1, argument: 1, component: null, passing: "by-value" }],
      completion: { signature: 1, completion: 1, yielded: null, sent: null }, result: 1, activation: null }, activation: null };
    const callee = calleeSummaryKey();
    callee.execution.request.bindings = { kind: "instantiated", bindings: clone(resolution.decision.bindings) };
    supplied.tir.root = { ...header(1), kind: "CallExpression", questionDotToken: null, typeArguments: null,
      expression: { ...header(2, 1), kind: "Identifier", text: "callee", tsonic: { ...typedValue(3), role: "value",
        resolution: { kind: "definition", definition: definitions.callee, aliases: [] } } },
      arguments: { loc: { pos: 3, end: 5 }, nodes: [3, 4].map((id, index) => ({ ...header(id, 1), kind: "NumericLiteral",
        text: String(index + 1), tokenFlags: [], tsonic: { ...typedValue(), role: "value",
          value: { numerator: BigInt(index + 1), denominator: 1n, negativeZero: false } } })) },
      tsonic: { ...typedValue(1), application: { kind: "decided", decision: { callee: resolution, receiver: null,
        arguments: [{ kind: "provided", parameter: 0, expression: 3 }, { kind: "provided", parameter: 1, expression: 4 }] } }, operation: null } };
    input.refinements.integers = [1, 2, 3, 4].map(node => ({ node, range: null, nonnegative: false }));
    supplied.mir.blocks[0].tir = nodeRef(1); supplied.mir.blocks[0].terminator.tir = nodeRef(1);
    supplied.signatureRequests.set(signatureRequestKey(callee.execution.request), 1);
    const selectedOwner = summaryOwner(callee);
    const transports = [definitions.parameter, definitions.capture].map((parameter, index) => ({ kind: "provided", authoredIndex: index, parameter, parameterIndex: index,
      repeated: false, passing: "by-value", actual: 0, formal: { owner: clone(selectedOwner), producer: index }, projection: null }));
    supplied.canonicalArenas.set(ownerKey(selectedOwner), { projections: [], producers: transports.map((value, index) => ({ id: index, path: null, kind: "parameter", index })), contexts: [], boundProducers: [], origins: [], boundaries: [] });
    input.arena.contexts[0].arguments = [{ kind: "provided", origins: 0 }, { kind: "provided", origins: 0 }];
    input.origins.invocations = [{ node: 1, point: { block: 0, statement: null }, kind: "call", alternatives: [{ resolution, context: 0, arguments: transports, result: 0, thrown: 0,
      summary: callee }], boundaries: [] }];
    supplied.mir.constants = [1n, 2n].map((value, id) => ({ id, type: 0, value: { kind: "literal",
      value: { kind: "number", token: String(value), value: { numerator: value, denominator: 1n, negativeZero: false } } } }));
    const block = supplied.mir.blocks[0];
    block.terminator = { origin: block.origin, tir: nodeRef(1), kind: "call", callee: { kind: "direct", resolution }, receiver: null,
      arguments: [0, 1].map(constant => ({ kind: "value", passing: "by-value", operand: { kind: "constant", constant } })),
      destination: null, next: 1, unwind: { kind: "escape" }, step: null };
    supplied.mir.blocks.push({ id: 1, origin: block.origin, tir: nodeRef(1), statements: [],
      terminator: { kind: "return", value: null, origin: block.origin, tir: nodeRef(1) } });
  };
  for (const [name, indices, missing, descending] of [
    ["ascending NaN", [0, NaN], [false, true], false], ["descending NaN", [NaN, 1], [true, false], true],
    ["equal NaN", [NaN, NaN], [true, true], false],
    ["ascending signed zero", [-0, 1], [true, false], false], ["descending signed zero", [0, -0], [false, true], true],
  ]) await suite.test(`authored argument complete numeric order ${name}`, () => {
    const input = bodyFacts(); const supplied = setup(input); invocationFixture(input, supplied);
    supplied.canonicalArenas.set(ownerKey(owner()), clone(input.arena));
    supplyScopes(supplied, { kind: "body", execution: input.execution }, supplied.scopeRows.body);
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [], "whole actual invocation control");
    const arguments_ = input.origins.invocations[0].alternatives[0].arguments;
    for (const [index, value] of indices.entries()) arguments_[index].authoredIndex = value;
    const expected = [];
    for (const [index, absent] of missing.entries()) {
      if (absent) expected.push(violation("argument-transports-total", nodeSite(1), "A transport retains actual nonnegative authored and formal indices."));
      if (index === 1 && descending) expected.push(violation("argument-transports-authored-order", nodeSite(1),
        "Transports retain authored actual evaluation order without inventing a flattened runtime slot."));
    }
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), expected, "whole actual argument-domain and nondecreasing total-order vector");
  });
  const restFixture = (mode, input, supplied) => {
    invocationFixture(input, supplied);
    supplied.types.terms.push({ kind: "array", element: 0, readonly: false });
    const tuple = mode === "dynamic" ? null : mode === "empty" ? [] : [0, 0];
    supplied.types.terms.push(tuple === null ? { kind: "array", element: 0, readonly: false }
      : { kind: "tuple", elements: tuple.map(type => ({ kind: "required", type, declaration: null })), readonly: false });
    const alternative = input.origins.invocations[0].alternatives[0];
    const restIndex = mode === "head" ? 1 : 0;
    const restParameter = parameter(restIndex === 0 ? definitions.parameter : definitions.capture, 4); restParameter.kind = "rest";
    supplied.types.signatures[1].parameters = mode === "head" ? [parameter(), restParameter] : [restParameter];
    alternative.resolution.decision.parameters = mode === "head"
      ? [{ kind: "argument", parameter: 0, argument: 0, component: 0, passing: "by-value" }, { kind: "rest", parameter: 1, arguments: [0], passing: "by-value" }]
      : [{ kind: "rest", parameter: 0, arguments: [0], passing: "by-value" }];
    const call = supplied.tir.root;
    const spread = { ...header(3, 1), kind: "SpreadElement", expression: { ...header(4, 3), kind: "Identifier", text: "tuple",
      tsonic: { ...typedValue(5), role: "value", resolution: { kind: "definition", definition: definitions.other, aliases: [] } } },
      tsonic: { ...typedValue(5), protocol: { kind: "decided", decision: { kind: "spread", asynchronous: false, steps: [], value: 0, completion: 1, sent: null, thrown: 1 } } } };
    call.arguments.nodes = mode === "value" ? [call.arguments.nodes[0]] : [spread];
    call.tsonic.application.decision.arguments = [{ kind: "rest", parameter: restIndex,
      parts: [mode === "value" ? { kind: "value", expression: 3 } : { kind: "spread", expression: 4, tuple }] }];
    if (mode === "head") call.tsonic.application.decision.arguments.unshift({ kind: "provided", parameter: 0, expression: 4 });
    input.refinements.integers = (mode === "value" ? [1, 2, 3] : [1, 2, 3, 4]).map(node => ({ node, range: null, nonnegative: false }));
    const selectedOwner = summaryOwner(alternative.summary);
    supplied.canonicalArenas.set(ownerKey(selectedOwner), { projections: [], producers: supplied.types.signatures[1].parameters.map((formal, index) =>
      ({ id: index, path: null, kind: "parameter", index })), contexts: [], boundProducers: [], origins: [], boundaries: [] });
    input.arena.contexts[0].arguments = mode === "head" ? [{ kind: "provided", origins: 0 }, { kind: "provided", origins: 0 }] : [{ kind: "provided", origins: 0 }];
    const transport = (parameterIndex, projection, repeated = false) => ({ kind: "provided", authoredIndex: 0,
      parameter: supplied.types.signatures[1].parameters[parameterIndex].declaration, parameterIndex, repeated, passing: "by-value", actual: 0,
      formal: { owner: clone(selectedOwner), producer: parameterIndex }, projection });
    if (mode === "empty") alternative.arguments = [];
    else if (mode === "dynamic") {
      input.arena.projections.push({ id: 2, parent: null, projection: { kind: "element" } });
      alternative.arguments = [transport(0, 2, true)];
    } else if (mode === "value") alternative.arguments = [transport(0, null)];
    else {
      input.arena.projections.push({ id: 2, parent: null, projection: { kind: "index", constant: 0n } },
        { id: 3, parent: null, projection: { kind: "index", constant: 1n } });
      alternative.arguments = mode === "head" ? [transport(0, 2), transport(1, 3)] : [transport(0, 2), transport(0, 3)];
    }
  };
  const restMessage = "Rest transports retain every actual unconsumed tuple component or one symbolic repeated sequence, including known empty spreads.";
  await factOpposite("an instantiation annotation is not a typed application record", (input, supplied) => {
    invocationFixture(input, supplied); const call = supplied.tir.root;
    supplied.tir.root = { ...header(1), kind: "ExpressionWithTypeArguments", expression: call.expression, typeArguments: null,
      tsonic: { ...typedValue(3), role: "value", bindings: emptyBindings(), application: null } };
    input.refinements.integers = [1, 2].map(node => ({ node, range: null, nonnegative: false }));
    input.origins.invocations[0].kind = "native-callback";
  }, input => { input.origins.invocations[0].alternatives[0].arguments.pop(); },
  [violation("argument-transports-total", nodeSite(1), "Every non-rest selected formal has its complete actual or explicit omitted transport.")]);
  await factOpposite("the actual tagged-template application arm retains its own typed shape", (input, supplied) => {
    invocationFixture(input, supplied); const call = supplied.tir.root;
    const alternative = input.origins.invocations[0].alternatives[0];
    supplied.types.signatures[1].parameters = []; alternative.resolution.decision.parameters = [];
    alternative.arguments = []; input.arena.contexts[0].arguments = []; call.tsonic.application.decision.arguments = [];
    supplied.types.terms.push({ kind: "string" });
    supplied.tir.root = { ...header(1), kind: "TaggedTemplateExpression", tag: call.expression, questionDotToken: null, typeArguments: null,
      template: { ...header(3, 1), kind: "NoSubstitutionTemplateLiteral", text: "", rawText: "", tokenFlags: [], templateFlags: [],
        tsonic: { ...typedValue(4), role: "value", value: "" } }, tsonic: call.tsonic };
    input.refinements.integers = [1, 2, 3].map(node => ({ node, range: null, nonnegative: false }));
  }, input => { input.origins.invocations[0].alternatives[0].resolution.decision.completion.signature = 99; },
  [violation("signature-resolves", nodeSite(1), "A fact signature resolves in the actual supplied signature table.")]);
  await factOpposite("a supplied deferred application outcome is not re-executed by the facts verifier", (input, supplied) => {
    invocationFixture(input, supplied);
    const evidence = node => ({ type: 0, component: { kind: "body", value: nodeRef(node) }, category: { kind: "known", category: "number" },
      numeric: null, sum: null, nominal: null, pointer: null });
    supplied.tir.root.tsonic.application = { kind: "deferred", deferred: { result: 1, invocation: { rule: "embed", input: {
      context: { occurrence: nodeRef(1), origin: sourceOrigin(1), bindings: emptyBindings() }, from: evidence(3), to: evidence(4), role: "argument",
    } } } };
  }, input => { input.origins.invocations[0].alternatives[0].arguments.pop(); },
  [violation("argument-transports-total", nodeSite(1), "Every non-rest selected formal has its complete actual or explicit omitted transport.")]);
  for (const mode of ["empty", "finite", "dynamic", "value", "head"]) await factOpposite(`actual selected rest ${mode}`, (input, supplied) => restFixture(mode, input, supplied),
    input => {
      const alternative = input.origins.invocations[0].alternatives[0];
      if (mode === "empty") alternative.arguments = [{ kind: "provided", authoredIndex: 0, parameter: definitions.parameter, parameterIndex: 0, repeated: false,
        passing: "by-value", actual: 0, formal: { owner: summaryOwner(alternative.summary), producer: 0 }, projection: null }];
      else if (mode === "value") alternative.arguments[0].repeated = true;
      else if (mode === "head") alternative.arguments[1].projection = 2;
      else alternative.arguments.pop();
    }, [violation("argument-transports-total", nodeSite(1), restMessage)]);
  await factOpposite("absent rest is not an invented empty-rest transport", (input, supplied) => {
    restFixture("empty", input, supplied);
    input.origins.invocations[0].alternatives[0].resolution.decision.parameters[0].arguments = [];
    supplied.tir.root.arguments.nodes = [];
    supplied.tir.root.tsonic.application.decision.arguments = [{ kind: "omitted", parameter: 0, value: { kind: "empty-rest" } }];
    input.refinements.integers = [1, 2].map(node => ({ node, range: null, nonnegative: false }));
  }, input => {
    const alternative = input.origins.invocations[0].alternatives[0];
    alternative.arguments = [{ kind: "provided", authoredIndex: 0, parameter: definitions.parameter, parameterIndex: 0, repeated: false,
      passing: "by-value", actual: 0, formal: { owner: summaryOwner(alternative.summary), producer: 0 }, projection: null }];
  }, [violation("argument-transports-total", nodeSite(1), "A transport retains its actual selected argument, default, omission or rest mapping and correlated origins."),
    violation("argument-transports-total", nodeSite(1), restMessage)]);
  for (const kind of ["default", "omitted"]) for (const overload of [false, true]) await factOpposite(`actual selected ${kind} has no invented authored occurrence (${overload ? "distinct advertised/API arities" : "same signature"})`, (input, supplied) => {
    invocationFixture(input, supplied);
    const alternative = input.origins.invocations[0].alternatives[0];
    const initializer = ids.encodeBodyId({ owner: definitions.capture, role: "default-argument", ordinal: 0 });
    const formal = supplied.types.signatures[1].parameters[1]; formal.kind = kind === "default" ? "default" : "optional";
    formal.acceptsOmission = true;
    formal.initializer = kind === "default" ? initializer : null;
    alternative.resolution.decision.parameters[1] = kind === "default" ? { kind, parameter: 1, initializer } : { kind, parameter: 1, type: 1 };
    const { parameter, parameterIndex, formal: formalProducer } = alternative.arguments[1];
    alternative.arguments[1] = { kind: "omitted", parameter, parameterIndex, formal: formalProducer };
    input.arena.contexts[0].arguments[1] = { kind: "omitted" };
    supplied.tir.root.arguments.nodes.pop();
    supplied.tir.root.tsonic.application.decision.arguments[1] = { kind: "omitted", parameter: 1,
      value: kind === "default" ? { kind: "initializer", instance: { body: initializer, bindings: parametric() } } : { kind: "absence" } };
    input.refinements.integers.pop();
    supplied.mir.blocks[0].terminator.arguments[1] = { kind: "omitted" };
    if (overload) {
      const advertisedId = supplied.types.signatures.length;
      supplied.types.signatures.push(signature(advertisedId, [supplied.types.signatures[1].parameters[0]], null, definitions.callee));
      alternative.resolution.decision.advertised.signature = advertisedId;
      supplied.types.terms[3].calls = [advertisedId];
    }
  }, input => { input.origins.invocations[0].alternatives[0].arguments[1].authoredIndex = 1; },
    [violation("argument-transports-total", nodeSite(1), "An omitted formal carries no authored operand, passing mode, origins or projection.")]);
  await factOpposite("a supplied absence is provided, not an omitted formal", (input, supplied) => {
    invocationFixture(input, supplied);
    const origins = input.arena.origins.length;
    input.arena.origins.push({ id: origins, kind: "complete", producers: [], includesAbsence: true });
    input.arena.contexts[0].arguments[1] = { kind: "provided", origins };
    input.origins.invocations[0].alternatives[0].arguments[1].actual = origins;
  }, input => {
    const args = input.origins.invocations[0].alternatives[0].arguments;
    const { parameter, parameterIndex, formal } = args[1];
    args[1] = { kind: "omitted", parameter, parameterIndex, formal };
  }, [
    violation("argument-transports-total", nodeSite(1), "Transports retain complete selected formals, passing modes and effective actual components exactly once."),
    violation("argument-transports-total", nodeSite(1), "A transport retains its actual MIR provided or omitted disposition."),
    violation("argument-transports-total", nodeSite(1), "An omitted transport must match its selected omission and omitted context slot."),
  ]);
  const invocationCases = [
    ["signature-resolves", (input, supplied) => { input.origins.invocations[0].alternatives[0].resolution.decision.completion.signature = 99; },
      "A fact signature resolves in the actual supplied signature table."],
    ["argument-transports-total", input => { input.origins.invocations[0].alternatives[0].arguments.pop(); },
      "Every non-rest selected formal has its complete actual or explicit omitted transport."],
    ["argument-transports-authored-order", input => { input.origins.invocations[0].alternatives[0].arguments.reverse(); },
      "Transports retain authored actual evaluation order without inventing a flattened runtime slot."],
    ["summary-reference-exact", input => { input.origins.invocations[0].alternatives[0].summary.execution.request.bindings = parametric(); },
      "An invocation names the actual selected declaration and exact instantiated summary environment."],
  ];
  for (const [rule, amend, message] of invocationCases) {
    const expected = [violation(rule, nodeSite(1), message)];
    if (rule === "summary-reference-exact") expected.unshift(...[0, 1].map(() => violation("cross-owner-qualified", nodeSite(1),
      "An argument's formal producer belongs to this exact callee summary and complete binding environment.")));
    await factOpposite(rule, invocationFixture, amend, expected);
  }
  await factOpposite("bindings-complete complete lexical class family", (input, supplied) => {
    invocationFixture(input, supplied);
    const scope = { ...emptyScope(), classParameters: [parameterDef(definitions.callee, 0)] };
    supplied.context.bindingScopeOf = selected => selected === definitions.callee ? scope : emptyScope();
    supplied.scopeRows.body = [emptyScope(), emptyScope(), scope, scope];
    input.origins.invocations[0].alternatives[0].resolution.decision.bindings.classBindings = [{ kind: "rigid", parameter: parameterDef(definitions.callee, 0) }];
    input.origins.invocations[0].alternatives[0].resolution.decision.implementationBindings.classBindings = [{ kind: "rigid", parameter: parameterDef(definitions.callee, 0) }];
  }, input => { input.origins.invocations[0].alternatives[0].resolution.decision.bindings.classBindings = []; },
    [violation("bindings-complete", nodeSite(1), "A binding vector retains every expected class, method, captured and self binding in canonical owner order.")]);
  await factOpposite("missing lexical scope is not an empty environment", (input, supplied) => {
    invocationFixture(input, supplied);
  }, (input, supplied) => { supplied.context.bindingScopeOf = selected => selected === definitions.callee ? null : emptyScope(); },
    Array.from({ length: 5 }, () => violation("bindings-complete", nodeSite(1), "The complete lexical binding scope must resolve in the supplied declaration inventory.")));
  for (const field of ["authoredIndex", "parameterIndex"]) {
    for (const invalid of [-1, -0, 0.5, NaN, Infinity, -Infinity]) await factOpposite(`transport ${field} retains its actual index domain ${String(invalid)}/${Object.is(invalid, -0)}`,
      invocationFixture, input => { input.origins.invocations[0].alternatives[0].arguments[0][field] = invalid; },
      [violation("argument-transports-total", nodeSite(1), "A transport retains actual nonnegative authored and formal indices."),
        ...(field === "parameterIndex" && !Object.is(invalid, -0) ? [violation("argument-transports-total", nodeSite(1), "A transport's formal producer retains its actual declaration parameter position."),
          violation("argument-transports-total", nodeSite(1), "Transports retain complete selected formals, passing modes and effective actual components exactly once."),
          violation("argument-transports-total", nodeSite(1), "Every non-rest selected formal has its complete actual or explicit omitted transport.")] : []),
        ...(field === "authoredIndex" && (Number.isNaN(invalid) || invalid === Infinity) ? [violation("argument-transports-authored-order", nodeSite(1),
          "Transports retain authored actual evaluation order without inventing a flattened runtime slot.")] : [])]);
  }
  await factOpposite("actual context origins cannot be independently permuted", (input, supplied) => { invocationFixture(input, supplied);
    input.arena.contexts[0].arguments = [{ kind: "provided", origins: 0 }, { kind: "provided", origins: 1 }]; input.origins.invocations[0].alternatives[0].arguments[1].actual = 1; },
    input => { input.arena.contexts[0].arguments.reverse(); }, [violation("origin-alternatives-correlated", arenaSite("context", "context", 0),
      "A value context retains its actual receiver and parameter origins without mixing alternatives."),
      ...[0, 1].map(() => violation("argument-transports-total", nodeSite(1), "A transport retains its actual selected argument, default, omission or rest mapping and correlated origins."))]);
  const bodylessDependentInvocation = (input, supplied) => {
    invocationFixture(input, supplied);
    const alternative = input.origins.invocations[0].alternatives[0];
    const identity = definitions.parameter;
    const environment = { ...emptyBindings(), methodBindings: [{ kind: "bound", parameter: identity, type: 0 }] };
    supplied.types.signatures[1].typeParameters = [{ declaration: identity, constraint: null, default: null }];
    supplied.types.signatures.push(signature(2, [parameter(definitions.parameter), parameter(definitions.capture)], null, definitions.other));
    alternative.resolution.decision.advertised = { declaration: definitions.other, role: "advertised", signature: 2, body: null };
    alternative.resolution.decision.implementationBindings = environment;
    alternative.summary.execution.request.bindings = { kind: "instantiated", bindings: clone(environment) };
    const selectedOwner = summaryOwner(alternative.summary);
    for (const transport of alternative.arguments) transport.formal.owner = clone(selectedOwner);
    supplied.canonicalArenas.set(ownerKey(selectedOwner), { projections: [], producers: [
      { id: 0, path: null, kind: "parameter", index: 0 }, { id: 1, path: null, kind: "parameter", index: 1 },
    ], contexts: [], boundProducers: [], origins: [], boundaries: [] });
    supplied.context.bindingScopeOf = definition => definition === definitions.callee ? { ...emptyScope(), methodParameters: [identity] } : emptyScope();
    supplied.context.bindingDependentOf = definition => definition === definitions.callee;
    const expectedScope = { ...emptyScope(), methodParameters: [identity] };
    supplied.scopeRows.body = [emptyScope(), emptyScope(), emptyScope(), expectedScope, expectedScope, expectedScope, expectedScope];
  };
  await factOpposite("bodyless API environment never borrows the advertised namespace", bodylessDependentInvocation,
    input => { input.origins.invocations[0].alternatives[0].resolution.decision.implementationBindings.methodBindings[0].type = 1; },
    [violation("summary-reference-exact", nodeSite(1), "An invocation names the actual selected declaration and exact instantiated summary environment.")]);
  await factOpposite("a selected declared environment does not depend on an effect classifier", invocationFixture,
    (input, supplied) => { supplied.context.bindingDependentOf = () => assert.fail("The actual selected request already owns its environment."); }, []);
  const actualDependentActivation = (input, supplied) => {
    bodylessDependentInvocation(input, supplied);
    const alternative = input.origins.invocations[0].alternatives[0];
    const calleeBody = ids.encodeBodyId({ owner: definitions.callee, role: "function", ordinal: 0 });
    const actual = tir(); actual.body = calleeBody; actual.owner = definitions.callee; actual.signature = 1;
    actual.bindings = clone(alternative.summary.execution.request.bindings); actual.lexicalBindings = clone(alternative.resolution.decision.implementationBindings);
    actual.dependence = "binding-dependent";
    actual.params = supplied.types.signatures[1].parameters.map((formal, local) => parameterSyntax(actual, local, formal));
    actual.locals = actual.params.map(header => ({ id: header.tsonic.local.local, declaration: itemRef(header.tsonic.declaration), name: `parameter${header.tsonic.local.local}`,
      role: "parameter", capturedFrom: null, mutable: true, storage: header.tsonic.storage }));
    supplied.bodyRows.set(calleeBody, actual);
    supplied.bodyOwners.set(calleeBody, definitions.callee);
    supplied.scopeRows.body.splice(4, 0, supplied.scopeRows.body[3]);
    alternative.resolution.decision.api.body = calleeBody;
    alternative.resolution.activation = { body: calleeBody, bindings: clone(alternative.summary.execution.request.bindings) };
    const declaredOwner = summaryOwner(alternative.summary);
    const selectedArena = supplied.canonicalArenas.get(ownerKey(declaredOwner));
    alternative.summary = { kind: "body", execution: { instance: alternative.resolution.activation, provided: alternative.summary.execution.provided } };
    const bodyOwner = summaryOwner(alternative.summary);
    supplied.canonicalArenas.set(ownerKey(bodyOwner), selectedArena);
    for (const argument of alternative.arguments) argument.formal.owner = clone(bodyOwner);
  };
  await factOpposite("activation validates but never replaces the canonical API environment", actualDependentActivation,
    input => { input.origins.invocations[0].alternatives[0].resolution.activation = { body: ids.encodeBodyId({ owner: definitions.callee, role: "function", ordinal: 0 }), bindings: parametric() }; },
    [violation("summary-reference-exact", nodeSite(1), "An invocation names the actual selected declaration and exact instantiated summary environment.")]);
  await factOpposite("activation retains the actual selected body identity", actualDependentActivation,
    (input, supplied) => { supplied.bodyRows.get(input.origins.invocations[0].alternatives[0].resolution.activation.body).body = otherBody; },
    [violation("summary-reference-exact", nodeSite(1), "An invocation names the actual selected declaration and exact instantiated summary environment.")]);
  await factOpposite("activation retains the actual selected declaration owner", actualDependentActivation,
    (input, supplied) => { supplied.bodyRows.get(input.origins.invocations[0].alternatives[0].resolution.activation.body).owner = definitions.other; },
    [violation("summary-reference-exact", nodeSite(1), "An invocation names the actual selected declaration and exact instantiated summary environment."),
      violation("bindings-complete", nodeSite(1), "A binding vector retains every expected class, method, captured and self binding in canonical owner order.")]);

  const formalInventory = (kind, input, supplied) => {
    input.arena.producers[0] = kind === "receiver" ? { id: 0, path: null, kind }
      : { id: 0, path: null, kind, index: 0 };
    if (kind === "parameter") {
      supplied.types.signatures[0].parameters = [parameter()];
      supplied.tir.params = [parameterSyntax(supplied.tir, 0, parameter())];
      supplied.tir.locals = [{ id: 0, declaration: itemRef(definitions.parameter), name: "argument", role: "parameter", capturedFrom: null, mutable: true, storage: 0 }];
      input.arena.contexts[0].arguments = [{ kind: "provided", origins: 1 }];
    } else if (kind === "capture") {
      supplied.tir.captures = [{ local: { body: otherBody, local: 0 }, capture: "captured-location" }];
      supplied.tir.locals = [{ id: 0, declaration: { kind: "body", value: { body: otherBody, node: 1 } }, name: "captured", role: "capture",
        capturedFrom: { body: otherBody, local: 0 }, mutable: true, storage: 0 }];
      input.arena.cells = [cell(0)]; input.arena.contexts[0].captures = [{ index: 0, location: 0, cell: 0 }];
    } else {
      supplied.types.signatures[0].receiver = 0;
      input.arena.contexts[0].receiver = 1;
    }
  };
  for (const kind of ["parameter", "capture", "receiver"]) {
    await factOpposite(`actual ${kind} producer slot is not an unqualified index`, (input, supplied) => formalInventory(kind, input, supplied),
      (input, supplied) => { if (kind === "receiver") supplied.types.signatures[0].receiver = null; else input.arena.producers[0].index = 1; },
      [violation("producer-resolves", arenaSite("producer", "producer", 0), "A producer retains its actual body parameter, receiver or captured-location slot.")]);
    await summaryOpposite(`actual ${kind} producer slot`, (input, supplied) => {
      formalInventory(kind, input, supplied);
      if (kind === "parameter") input.parameters = [{ slot: { kind: "parameter", index: 0 }, reads: completePaths(), writes: completePaths() }];
      if (kind === "receiver") input.parameters = [{ slot: { kind: "receiver" }, reads: completePaths(), writes: completePaths() }];
      if (kind === "capture") {
        input.captures = [{ index: 0, reads: completePaths(), writes: completePaths() }];
        supplied.context.captureCount = selected => (assert.equal(selected.kind === "body" && selected.execution.instance.body === body, true, "actual checked captured-location inventory"), supplied.tir.captures.length);
      }
    }, input => { if (kind === "receiver") input.arena.producers[0] = { id: 0, path: null, kind: "parameter", index: 0 }; else input.arena.producers[0].index = 1; },
    [violation("summary-finite", summarySite(), "A summary producer retains its actual formal, receiver or captured-location slot.")]);
  }
  await factOpposite("no bound incoming producer can inhabit an omitted formal", (input, supplied) => {
    formalInventory("parameter", input, supplied);
    input.arena.contexts[0].arguments = [{ kind: "provided", origins: 0 }];
  }, input => { input.arena.contexts[0].arguments[0] = { kind: "omitted" }; }, [
    violation("origin-alternatives-correlated", arenaSite("context", "context", 0),
      "A value context retains its actual receiver and parameter origins without mixing alternatives."),
    violation("context-arguments-total", arenaSite("bound-producer", "producer", 0), "An omitted formal has no incoming caller value to bind."),
  ]);
  for (const kind of ["parameter", "capture"]) for (const index of [-0, -1, 0.5, NaN, Infinity]) {
    await factOpposite(`typed ${kind} index ${Object.is(index, -0) ? "negative zero" : String(index)}`,
      (input, supplied) => formalInventory(kind, input, supplied), input => { input.arena.producers[0].index = index; }, [
        violation("producer-resolves", arenaSite("producer", "producer", 0), "A formal or captured producer retains its actual nonnegative index."),
        violation("producer-resolves", arenaSite("producer", "producer", 0), "A producer retains its actual body parameter, receiver or captured-location slot."),
      ]);
  }
  await factOpposite("a shared producer retains its own declaration scope", input => {
    input.arena.producers[0] = { id: 0, path: null, kind: "shared", definition: definitions.f };
  }, input => { input.arena.producers[0].definition = definitions.missing; }, [
    violation("producer-resolves", arenaSite("producer", "producer", 0), "A shared producer must name an existing declaration."),
    violation("bindings-complete", arenaSite("bound-producer", "producer", 0), "The complete lexical binding scope must resolve in the supplied declaration inventory."),
  ]);
  await factOpposite("an indirect producer retains its actual anonymous source scope without inventing a declaration", (input, supplied) => {
    input.arena.producers[0] = { id: 0, path: null, kind: "open-call-result", exit: "return", at: nodeRef(1), callee: { kind: "indirect" } };
    supplied.scopeRows.body = [emptyScope()];
  }, input => { input.arena.producers[0].at.node = 99; },
  [violation("relational-site-resolves", nodeSite(99), "A relational site must retain an existing qualified source occurrence.")]);
  await factOpposite("a direct producer retains its actual callee declaration scope", input => {
    input.arena.producers[0] = { id: 0, path: null, kind: "created-call-result", exit: "return", at: nodeRef(1), callee: { kind: "direct", definition: definitions.callee } };
  }, input => { input.arena.producers[0].callee.definition = definitions.missing; }, [
    violation("producer-resolves", arenaSite("producer", "producer", 0), "A direct call-result producer must retain its actual callee declaration."),
    violation("bindings-complete", arenaSite("bound-producer", "producer", 0), "The complete lexical binding scope must resolve in the supplied declaration inventory."),
  ]);
  await factOpposite("a captured context preserves signed-zero index validation", (input, supplied) => formalInventory("capture", input, supplied),
    input => { input.arena.contexts[0].captures[0].index = -0; },
    [violation("capture-locations-exact", arenaSite("context", "context", 0), "Captures retain distinct ordered indices, bound value subjects and their actual separately supplied logical cells.")]);
  for (const [name, prepare, amend, rule, site, message] of [
    ["a live local", input => { input.liveness.locals = [{ local: 0, segments: [] }]; }, input => { input.liveness.locals[0].local = 99; },
      "cross-owner-qualified", localSite(99), "A live local belongs to this actual MIR local table."],
    ["a storage local", input => { input.liveness.bindings = [{ local: 0, addressTaken: true, captured: true }]; }, input => { input.liveness.bindings[0].local = 99; },
      "cross-owner-qualified", localSite(99), "A binding-storage row belongs to a source binding of this actual MIR local table."],
    ["a source binding", input => { input.liveness.bindings = [{ local: 0, addressTaken: false, captured: false }]; }, (input, supplied) => { supplied.mir.locals[0].source = null; },
      "cross-owner-qualified", localSite(0), "A binding-storage row belongs to a source binding of this actual MIR local table."],
    ["a qualified captured local", input => { input.liveness.captures = [{ local: { body: otherBody, local: 0 }, reads: true, writes: false }]; },
      input => { input.liveness.captures[0].local.local = 99; }, "capture-locations-exact", { kind: "local", local: { body: otherBody, local: 99 } },
      "A capture retains its actual qualified outer local."],
    ["an actual MIR block identity", input => { input.liveness.stores = [{ node: 1, point: { block: 0, statement: null }, edge: null, observed: true }]; },
      (input, supplied) => { supplied.mir.blocks[0].id = 1; }, "mir-point-resolves", nodeSite(1), "A MIR point names an actual block and statement, or that block's terminator."],
    ["an actual MIR statement boundary", (input, supplied) => { withMirEndpoints(supplied); input.liveness.stores = [{ node: 1, point: { block: 0, statement: 0 }, edge: null, observed: true }]; },
      input => { input.liveness.stores[0].point.statement = 2; }, "mir-point-resolves", nodeSite(1), "A MIR point names an actual block and statement, or that block's terminator."],
  ]) await factOpposite(`typed references retain ${name}`, prepare, amend, [violation(rule, site, message)]);
  for (const exit of ["onReturn", "onUnwind"]) {
    const prepare = input => { input.arena.cells = [cell(0)]; input.origins.exitContents[exit] = [{ target: 0, value: 0 }, { target: 0, value: 1 }]; };
    await factOpposite(`exit contents ${exit} retain distinct write order`, prepare, input => { input.origins.exitContents[exit].reverse(); },
      [violation("writes-order", bodySite(), orderMessage)]);
    await factOpposite(`exit contents ${exit} retain an actual logical cell`, prepare, input => { input.origins.exitContents[exit][1].target = 9; },
      [violation("cell-role-resolves", bodySite(), "An exit-content write resolves in its actual logical-cell arena.")]);
    await factOpposite(`exit contents ${exit} retain actual origins`, prepare, input => { input.origins.exitContents[exit][1].value = 9; },
      [violation("origins-resolves", bodySite(), "Origins resolve in this exact relational arena.")]);
  }
  await suite.test("the liveness family verifier is the one verifyFacts calls", () => {
    const input = bodyFacts(); const supplied = setup(input);
    input.liveness.bindings = [{ local: 0, addressTaken: true, captured: false }];
    verificationStops(account => product.verifyLiveness(input.liveness, input.execution.instance, supplied.mir, supplied.context, account));
    supplied.canonicalArenas.set(ownerKey({ kind: "body", execution: input.execution }), clone(input.arena));
    supplyScopes(supplied, { kind: "body", execution: input.execution }, supplied.scopeRows.body);
    equal(completeVerification(product.verifyLiveness(input.liveness, input.execution.instance, supplied.mir, supplied.context, verificationAccount())), [], "valid liveness family");
    supplied.mir.locals[0].source = null;
    const expected = [violation("cross-owner-qualified", localSite(0), "A binding-storage row belongs to a source binding of this actual MIR local table.")];
    verificationStops(account => product.verifyLiveness(input.liveness, input.execution.instance, supplied.mir, supplied.context, account));
    equal(completeVerification(product.verifyLiveness(input.liveness, input.execution.instance, supplied.mir, supplied.context, verificationAccount())), expected, "family verifier reports the binding law");
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), expected, "verifyFacts reports the same family violations");
  });
  for (const [name, diagnostic] of [
    ["a source warning", { severity: "warning", site: { kind: "source", origin: sourceOrigin(1) } }],
    ["a source suggestion", { severity: "suggestion", site: { kind: "source", origin: sourceOrigin(1) } }],
    ["a file error", { severity: "error", site: { kind: "file", path: "main.ts" } }],
    ["an unsited error", { severity: "error", site: { kind: "none" } }],
  ]) await factOpposite(`a binding error is not discharged by ${name}`, (input, supplied) => {
    input.memoryBindings = [{ kind: "error", node: 1 }];
    supplied.context.diagnostics = [{ code: { kind: "checker", number: 123, rendered: "TS123" }, severity: "error", site: { kind: "source", origin: sourceOrigin(1) },
      source: "checked", evidence: [], message: "actual checked error", arguments: [], related: [], fix: null }];
  }, (input, supplied) => { Object.assign(supplied.context.diagnostics[0], diagnostic); },
  [violation("memory-binding-error-diagnostic", nodeSite(1), "An error binding retains an actual error diagnostic from the same complete checked diagnostic vector.")]);

  const targetInventory = (kind, input, supplied, isSummary) => {
    if (kind === "parameter") {
      supplied.types.signatures[0].parameters = [parameter()];
      supplied.tir.params = [parameterSyntax(supplied.tir, 0, parameter())];
      if (isSummary) input.parameters = [{ slot: { kind: "parameter", index: 0 }, reads: completePaths(), writes: completePaths() }];
    }
    if (kind === "capture") {
      supplied.tir.captures = [{ local: { body: otherBody, local: 0 }, capture: "captured-location" }];
      if (isSummary) {
        input.captures = [{ index: 0, reads: completePaths(), writes: completePaths() }];
        supplied.context.captureCount = selected => (assert.equal(selected.kind === "body" && selected.execution.instance.body === body, true, "actual retention captured-location inventory"), supplied.tir.captures.length);
      }
    }
    if (kind === "receiver") {
      supplied.types.signatures[0].receiver = 0;
      if (isSummary) input.parameters = [{ slot: { kind: "receiver" }, reads: completePaths(), writes: completePaths() }];
    }
  };
  const retentionTargets = [
    ["shared", { kind: "shared", definition: definitions.f, path: 0 }, target => { target.definition = definitions.missing; },
      "producer-resolves", "A shared target retains its actual declaration.", "cross-owner-qualified", "A retention target retains its actual declaration, formal, capture, path or boundary owner."],
    ["parameter", { kind: "parameter", index: 0, path: 1 }, target => { target.index = 1; },
      "producer-resolves", "An escape retains its actual declaration parameter index.", "cross-owner-qualified", "A retention target retains its actual declaration, formal, capture, path or boundary owner."],
    ["receiver", { kind: "receiver", path: 0 }, target => { target.path = 99; },
      "producer-resolves", "A projected fact retains its actual projection-path identity.", "cross-owner-qualified", "A retention target retains its actual declaration, formal, capture, path or boundary owner."],
    ["capture", { kind: "capture", index: 0, path: 1 }, target => { target.index = 1; },
      "capture-locations-exact", "An escape retains its actual captured-location index.", "cross-owner-qualified", "A retention target retains its actual declaration, formal, capture, path or boundary owner."],
    ["callback", { kind: "callback", at: { kind: "node", node: { kind: "body", value: nodeRef(2) } } }, target => { target.at.node.value.node = 99; },
      "node-resolves", "Every fact retains an actual source occurrence in its declared body domain.", "relational-site-resolves", "A retention target retains its actual source occurrence."],
    ["suspension", { kind: "suspension", at: { kind: "declared", identity: libraryIdentity, site: 0 } }, target => { target.at.site = 1; },
      "declared-site-ordinal", "An escape's declared site retains its actual library export and logical allocation ordinal.", "declared-site-ordinal", "A retention target retains its actual declared allocation ordinal."],
    ["external", { kind: "external", boundary: 0 }, target => { target.boundary = 99; },
      "boundary-resolves", "A boundary resolves in this exact arena.", "cross-owner-qualified", "A retention target retains its actual declaration, formal, capture, path or boundary owner."],
  ];
  for (const [kind, target, amend, factsRule, factsMessage, summaryRule, summaryMessage] of retentionTargets) {
    await factOpposite(`actual complete escape target ${kind}`, (input, supplied) => {
      targetInventory(kind, input, supplied, false);
      input.origins.escapes = [{ point: { block: 0, statement: null }, node: 1, producer: 0, target: clone(target) }];
    }, input => amend(input.origins.escapes[0].target), [violation(factsRule, nodeSite(1), factsMessage)]);
    await summaryOpposite(`actual complete retention target ${kind}`, (input, supplied) => {
      targetInventory(kind, input, supplied, true);
      input.retention = [{ at: bodyPosition(input.key), source: 0, into: clone(target) }];
    }, input => amend(input.retention[0].into), [violation(summaryRule, summarySite(), summaryMessage)]);
  }
  for (const kind of ["return", "throw"]) {
    await factOpposite(`actual complete escape ${kind}`, input => { input.origins.escapes = [{ point: { block: 0, statement: null }, node: 1, producer: 0, target: { kind } }]; },
      input => { input.origins.escapes[0].producer = 99; }, [violation("producer-resolves", nodeSite(1), "A producer reference resolves in its exact declared arena.")]);
    await summaryOpposite(`actual complete retention ${kind}`, input => { input.retention = [{ at: bodyPosition(input.key), source: 0, into: { kind } }]; },
      input => { input.retention[0].source = 99; }, [violation("retention-source-resolves", summarySite(), "Every retained source is an actual bound value subject in this exact summary arena.")]);
  }

  const suspend = (kind, input, supplied) => {
    const terminator = { kind, destination: 0, resume: 0, unwind: { kind: "escape" }, origin: sourceOrigin(1), tir: nodeRef(1) };
    if (kind === "delegate") terminator.iterator = { kind: "place", place: 0 }; else terminator.operand = { kind: "place", place: 0 };
    if (kind !== "await") terminator.return = { destination: 0, target: 0 };
    supplied.mir.blocks[0].terminator = terminator;
    reachedEmptySuspension(kind, input, supplied);
  };
  await suite.test("suspension continuation order is exact even when its length is unchanged", () => {
    const input = bodyFacts(); const supplied = setup(input); suspend("await", input, supplied);
    supplied.canonicalArenas.set(ownerKey(owner()), clone(input.arena));
    input.suspension.suspensions[0].continuations = ["unwind", "resume"];
    const run = account => product.verifyFacts(input, supplied.mir, supplied.context, account);
    assert.equal(completeVerification(run(verificationAccount())).some(row => row.rule === "suspension-continuations-exact"), true);
    verificationStops(run);
  });
  for (const kind of ["await", "yield", "delegate"]) await factOpposite(`suspension-continuations-exact ${kind}`, (input, supplied) => suspend(kind, input, supplied),
    input => { input.suspension.suspensions[0].continuations = ["resume"]; }, [violation("suspension-continuations-exact", nodeSite(1),
      "Suspension continuations retain exact resume, generator-return and unwind obligations.")]);
  await factOpposite("suspensions-order", (input, supplied) => suspend("yield", input, supplied),
    input => { input.suspension.suspensions.push(clone(input.suspension.suspensions[0])); }, [violation("suspensions-order", nodeSite(1), orderMessage),
      violation("suspension-stable-execution", bodySite(), "Reached suspensions, surviving locals and their incoming producers must match the stable provided execution.")]);
  await factOpposite("suspension-input-site actual terminator kind", (input, supplied) => suspend("yield", input, supplied),
    (input, supplied) => { supplied.mir.blocks[0].terminator = { kind: "return", value: null, origin: sourceOrigin(1), tir: nodeRef(1) }; },
    [violation("suspension-input-site", nodeSite(1), "A suspension retains its actual MIR await, yield or delegated-yield occurrence.")]);
  await factOpposite("a continuation write is not survival", (input, supplied) => suspend("yield", input, supplied),
    input => { input.suspension.suspensions[0].values.push({ local: 0, origins: 1, retention: [], continuations: ["return"] }); },
    [violation("suspension-continuations-exact", nodeSite(1), "A surviving local requires a live continuation without an incoming write to that local."),
      violation("suspension-stable-execution", bodySite(), "Reached suspensions, surviving locals and their incoming producers must match the stable provided execution.")]);
  for (const kind of ["await", "yield", "delegate"]) for (const channel of (kind === "await" ? ["awaited", "thrown"] : ["sent", "return", "thrown"])) {
    await suite.test(`actual ${kind} suspension input ${channel}`, () => {
      const input = bodyFacts(); const supplied = setup(); suspend(kind, input, supplied);
      input.arena.producers[0] = { id: 0, path: null, kind: "suspension-input", at: nodeRef(1), block: 0, channel };
      supplied.canonicalArenas.set(ownerKey(owner()), clone(input.arena));
      equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [], "complete actual supported suspension channel vector");
    });
  }
  await factOpposite("await has no generator sent input", (input, supplied) => {
    suspend("await", input, supplied); input.arena.producers[0] = { id: 0, path: null, kind: "suspension-input", at: nodeRef(1), block: 0, channel: "awaited" };
  }, input => { input.arena.producers[0].channel = "sent"; }, [violation("suspension-input-site", arenaSite("producer", "producer", 0),
    "A suspension input retains the actual supported suspension channel and occurrence.")]);
  await factOpposite("suspension error invalidation retains its actual MIR suspension occurrence", (input, supplied) => {
    suspend("await", input, supplied);
    input.errorStorage.errors = [{ node: 2, origins: 1, writes: [], retention: [], invalidations: [{ at: nodeRef(1), owner: 1, kind: "invalidated", cause: "suspension" }] }];
  }, input => { input.errorStorage.errors[0].invalidations[0].at = nodeRef(2); },
    [violation("error-invalidation-outcome-exact", nodeSite(2), "A suspension invalidation retains an actual suspension occurrence.")]);
  await factOpposite("unknown error ownership cannot be claimed as preserved", input => {
    input.errorStorage.errors = [{ node: 1, origins: 1, writes: [], retention: [], invalidations: [{ at: nodeRef(2), owner: 1, kind: "preserved" }] }];
  }, input => { input.arena.origins[1] = { ...input.arena.origins[1], kind: "open", boundaries: [0] }; },
    [violation("error-invalidation-outcome-exact", nodeSite(1), "Unknown error-owner origins cannot be relabelled as a proven preserved owner.")]);
  for (const kind of ["incomplete-origins", "inexact-accessor-footprint", "open-constructor-domain", "opaque-invocation-footprint"]) {
    await factOpposite(`unproven error reason retains its complete ${kind} domain`, input => {
      input.arena.origins[1] = { ...input.arena.origins[1], kind: "open", boundaries: [0] };
      const reason = kind === "inexact-accessor-footprint" ? { kind } : kind === "open-constructor-domain" ? { kind, constructor: 1 } : { kind, affected: 1 };
      input.errorStorage.errors = [{ node: 1, origins: 1, writes: [], retention: [], invalidations: [{ at: nodeRef(2), owner: 1, kind: "unproven", reason, detail: "actual unresolved footprint" }] }];
    }, input => {
      const invalidation = input.errorStorage.errors[0].invalidations[0];
      if (kind === "inexact-accessor-footprint") invalidation.owner = 99;
      else if (kind === "open-constructor-domain") invalidation.reason.constructor = 99;
      else invalidation.reason.affected = 99;
    }, [violation("error-invalidation-origins-resolve", nodeSite(1), kind === "inexact-accessor-footprint"
      ? "An error invalidation retains its actual owner origins in this arena." : "An unproven error reason retains its actual affected or constructor origins.")]);
  }
  for (const kind of ["incomplete-origins", "open-constructor-domain"]) await factOpposite(`unproven ${kind} is not a complete domain`, input => {
    input.arena.origins[1] = { ...input.arena.origins[1], kind: "open", boundaries: [0] };
    input.errorStorage.errors = [{ node: 1, origins: 1, writes: [], retention: [], invalidations: [{ at: nodeRef(2), owner: 1, kind: "unproven",
      reason: kind === "incomplete-origins" ? { kind, affected: 1 } : { kind, constructor: 1 }, detail: "actual open domain" }] }];
  }, input => { const reason = input.errorStorage.errors[0].invalidations[0].reason;
    if (kind === "incomplete-origins") reason.affected = 0; else reason.constructor = 0; },
  [violation("error-invalidation-outcome-exact", nodeSite(1), "An incomplete-domain reason must retain an actually open origin domain.")]);
  await suite.test("actual callback activation retains its qualified formal entry and caller context", () => {
    const input = bodyFacts(); const supplied = setup(); invocationFixture(input, supplied);
    input.origins.activations = [{ node: 2, point: { block: 0, statement: null }, activation: { body: otherBody, bindings: parametric() }, context: 0, caller: 0, entry: clone(input.origins.invocations[0].alternatives[0].arguments[0]) }];
    supplied.canonicalArenas.set(ownerKey(owner()), clone(input.arena));
    supplyScopes(supplied, { kind: "body", execution: input.execution }, supplied.scopeRows.body);
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [], "complete actual callback activation vector");
  });

  const summaryCases = [
    ["definition-resolves", unchanged, (input, supplied) => { supplied.context.definitionExists = () => false; }, summarySite(), "A summary must name an existing declaration in the supplied inventory."],
    ["signature-resolves", unchanged, input => { input.signature = 99; }, summarySite(), "A summary must name an existing declaration-instantiated signature."],
    ["cross-owner-qualified", unchanged, (input, supplied) => { supplied.types.signatures[0].declaration = definitions.other; }, summarySite(), "The summary signature must retain its actual declaration owner."],
    ["captures-total", unchanged, input => { input.captures = [{ index: 0, reads: completePaths(), writes: completePaths() }]; }, summarySite(), "A summary retains every location in the actual declaration capture inventory."],
    ["captures-order", (input, supplied) => { input.captures = [{ index: 0, reads: completePaths(), writes: completePaths() }]; supplied.context.captureCount = () => 1; },
      input => { input.captures[0].index = 1; }, summarySite(), "Capture effects retain the actual dense captured-location order."],
    ["parameters-total", oneParameter, input => { input.parameters = []; }, summarySite(), "Summary effects contain the actual receiver and every declared parameter exactly once."],
    ["parameters-order", oneParameter, input => { input.parameters[0].slot.index = 1; }, summarySite(), "Parameter effects retain receiver-first and declaration parameter order."],
    ["result-origins-resolves", unchanged, input => { input.result = 99; }, summarySite(), "Result origins resolve in this exact summary arena."],
    ["thrown-origins-resolves", unchanged, input => { input.thrown = 99; }, summarySite(), "Thrown origins resolve in this exact summary arena."],
    ["write-origins-resolves", unchanged, input => { input.writes = [{ target: 0, value: 99 }]; }, summarySite(), "A summary write retains its actual logical cell and value origins in this arena."],
    ["retention-source-resolves", unchanged, input => { input.retention = [{ at: bodyPosition(input.key), source: 99, into: { kind: "return" } }]; }, summarySite(), "Every retained source is an actual bound value subject in this exact summary arena."],
    ["known-negative-distinct", oneParameter, input => { input.parameters[0].reads = { kind: "open", paths: [], boundaries: [99] }; }, summarySite(), "An unknown effect retains its real boundary rather than pretending to be no effect."],
    ["summary-binding-dependence", unchanged, input => { input.bindingDependent = true; }, summarySite(), "Summary dependence equals the supplied declaration's actual binding dependence."],
    ["writes-order", input => { input.arena.cells = [cell(0)]; input.writes = [{ target: 0, value: 0 }, { target: 0, value: 1 }]; }, input => { input.writes.reverse(); }, summarySite(), "Summary writes are distinct and ordered by target cell and value origins."],
    ["retention-order", input => { input.retention = [{ at: bodyPosition(input.key), source: 0, into: { kind: "return" } }]; }, input => { input.retention.push(clone(input.retention[0])); }, summarySite(), "Retention entries are distinct and ordered by bound source, exact execution position and complete target identity."],
    ["callback-parameter-resolves", oneDeclaredCallback, input => { input.callbacks[0].constraint.parameterIndex = 99; }, summarySite(), "An admitted callback constraint retains its actual original parameter subject."],
    ["callback-input-resolves", oneDeclaredCallback, input => { input.callbacks[0].constraint.inputs = [{ kind: "argument-element", parameterIndex: 99, sourceParameterIndex: 0 }]; }, summarySite(), "Admitted callback input constraints retain their actual source and destination formals."],
    ["callback-parameter-resolves", oneDeclaredCallback, input => { input.callbacks[0].constraint.parameterIndex = 99; input.callbacks[0].invocationOnly = true; }, summarySite(), "An admitted callback constraint retains its actual original parameter subject."],
    ["relational-site-resolves", unchanged, input => { input.arena.producers[0].at.node.value.node = 99; }, nodeSite(99), "A relational site must retain an existing qualified source occurrence."],
    ["declared-site-ordinal", declaredAllocation,
      input => { input.arena.producers[0].at.site = 1; }, { kind: "declared-site", owner: summaryOwner(summaryKey()), identity: libraryIdentity, site: 1 },
      "A logical site ordinal must name an actual declared allocation site of that export."],
    ["summary-finite", unchanged, input => { input.arena.projections[1].parent = 1; }, { kind: "projection", owner: summaryOwner(summaryKey()), projection: 1 },
      "A projection parent must reference an earlier row of the same arena."],
  ];
  for (const [rule, prepare, amend, site, message] of summaryCases) await summaryOpposite(rule, prepare, amend, [violation(rule, site, message)]);
  await summaryOpposite("missing capture inventory is not zero captures", unchanged, (input, supplied) => { supplied.context.captureCount = () => null; },
    [violation("captures-total", summarySite(), "A summary retains every location in the actual declaration capture inventory.")]);
  await summaryOpposite("missing dependence inventory is not parametric", unchanged, (input, supplied) => { supplied.context.bindingDependentOf = () => null; },
    [violation("summary-binding-dependence", summarySite(), "Summary dependence equals the supplied declaration's actual binding dependence.")]);
  for (const count of [-0, -1, 0.5, NaN, Infinity]) await summaryOpposite(`actual capture count ${Object.is(count, -0) ? "negative zero" : String(count)} is not an empty inventory`,
    unchanged, (input, supplied) => { supplied.context.captureCount = () => count; },
    [violation("captures-total", summarySite(), "A summary retains every location in the actual declaration capture inventory.")]);
  await summaryOpposite("negative zero does not name the first formal", oneParameter,
    input => { input.parameters[0].slot.index = -0; },
    [violation("parameters-order", summarySite(), "Parameter effects retain receiver-first and declaration parameter order.")]);
  await summaryOpposite("negative zero does not name the first captured location", (input, supplied) => {
    input.captures = [{ index: 0, reads: completePaths(), writes: completePaths() }]; supplied.context.captureCount = () => 1;
  }, input => { input.captures[0].index = -0; },
  [violation("captures-order", summarySite(), "Capture effects retain the actual dense captured-location order.")]);
  await summaryOpposite("a parameter slot cannot occupy the receiver position", (input, supplied) => {
    oneParameter(input, supplied); supplied.types.signatures[0].receiver = 0;
    input.parameters.unshift({ slot: { kind: "receiver" }, reads: completePaths(), writes: completePaths() });
  }, input => { input.parameters[0].slot = { kind: "parameter", index: 0 }; },
  [violation("parameters-order", summarySite(), "Parameter effects retain receiver-first and declaration parameter order.")]);
  await summaryOpposite("effect paths retain their actual arena membership", oneParameter,
    input => { input.parameters[0].reads.paths = [99]; },
    [violation("summary-finite", summarySite(), "Effect paths are distinct ordered references into the summary's own finite arena.")]);
  await summaryOpposite("effect path order is independently checked after its first member", (input, supplied) => {
    oneParameter(input, supplied); input.parameters[0].reads.paths = [0, 1];
  }, input => { input.parameters[0].reads.paths.reverse(); },
  [violation("summary-finite", summarySite(), "Effect paths are distinct ordered references into the summary's own finite arena.")]);
  await summaryOpposite("a signature position does not certify a different signature ID", unchanged,
    (input, supplied) => { supplied.types.signatures[0].id = 1; },
    [violation("signature-resolves", summarySite(), "A summary must name an existing declaration-instantiated signature.")]);
  await suite.test("an anonymous supplied signature retains its declared nullable owner boundary", () => {
    const supplied = setup(); supplied.types.signatures[0].declaration = null;
    equal(completeVerification(product.verifySummary(summary(), supplied.context, { account: verificationAccount(), conditionRefusal })), [], "complete nullable-signature-owner vector");
  });
  await summaryOpposite("an invalid callback formal also invalidates its input and rejection channels", oneDeclaredCallback,
    input => { input.callbacks[0].constraint = { parameterIndex: 99, timing: "synchronous", inputs: [{ kind: "argument-element", parameterIndex: 0, sourceParameterIndex: 0 }], rejection: 0 }; }, [
      violation("callback-parameter-resolves", summarySite(), "An admitted callback constraint retains its actual original parameter subject."),
    ]);
  await summaryOpposite("cached unresolved callback data remains unresolved at the repeated occurrence", oneDeclaredCallback,
    (input, supplied) => { supplied.callbackSignatures.set(callbackKey(input.key, 0), null); input.callbacks.push(clone(input.callbacks[0])); }, [
      violation("callback-parameter-resolves", summarySite(), "A callback retains its actual checked callable-signature inventory."),
      violation("callback-parameter-resolves", summarySite(), "A callback retains its actual checked callable-signature inventory."),
    ]);
  for (const signatures of [null, [], [99], [-0]]) {
    await summaryOpposite(`actual callback signatures ${String(signatures)} are not invented from the parameter type`, oneDeclaredCallback,
      (input, supplied) => { supplied.callbackSignatures.set(callbackKey(input.key, 0), signatures); },
      [violation("callback-parameter-resolves", summarySite(), "A callback retains its actual checked callable-signature inventory.")]);
  }
  await summaryOpposite("actual callback signature ID must equal its table position", oneDeclaredCallback,
    (input, supplied) => { supplied.types.signatures[1].id = 2; },
    [violation("callback-parameter-resolves", summarySite(), "A callback retains its actual checked callable-signature inventory.")]);
  const formalSummary = (input, supplied) => {
    oneParameter(input, supplied);
    input.arena = emptySummary().arena;
    input.result = 0;
    supplied.scopeRows.summary = [];
  };
  const formalCallback = (input, supplied, provided = 1) => {
    formalSummary(input, supplied);
    oneDeclaredCallback(input, supplied, provided);
  };
  await summaryOpposite("a sparse declaration formal cannot become an actual callback parameter", formalCallback,
    (input, supplied) => { supplied.types.signatures[0].parameters = new Array(1); },
    [violation("summary-finite", summarySite(), "A summary producer retains its actual formal, receiver or captured-location slot.")]);
  await summaryOpposite("a parameter producer resolves its actual declaration formal rather than the array length", (input, supplied) => {
    formalSummary(input, supplied); input.arena.producers = [{ id: 0, path: null, kind: "parameter", index: 0 }];
  }, (input, supplied) => { supplied.types.signatures[0].parameters = new Array(1); },
  [violation("summary-finite", summarySite(), "A summary producer retains its actual formal, receiver or captured-location slot.")]);
  await summaryOpposite("parameter retention resolves its actual declaration formal rather than the array length", (input, supplied) => {
    formalSummary(input, supplied); input.arena.producers = [arena().producers[0]];
    input.arena.contexts = [{ id: 0, receiver: null, arguments: [], captures: [] }];
    input.arena.boundProducers = [{ id: 0, producer: 0, bindings: emptyBindings(), context: 0 }];
    supplied.scopeRows.summary = [emptyScope()];
    input.retention = [{ at: bodyPosition(input.key), source: 0, into: { kind: "parameter", index: 0, path: null } }];
  }, (input, supplied) => { supplied.types.signatures[0].parameters = new Array(1); },
  [violation("cross-owner-qualified", summarySite(), "A retention target retains its actual declaration, formal, capture, path or boundary owner.")]);
  await summaryOpposite("a callback argument source resolves a different actual declaration formal", (input, supplied) => {
    formalCallback(input, supplied, 2); supplied.types.signatures[0].parameters.push(parameter(definitions.capture));
    input.parameters.push({ slot: { kind: "parameter", index: 1 }, reads: completePaths(), writes: completePaths() });
    input.callbacks[0].constraint.inputs = [{ kind: "argument-element", parameterIndex: 0, sourceParameterIndex: 1 }];
  }, (input, supplied) => {
    const parameters = new Array(2); parameters[0] = parameter(definitions.parameter, 3);
    supplied.types.signatures[0].parameters = parameters;
  }, [violation("callback-input-resolves", summarySite(), "Admitted callback input constraints retain their actual source and destination formals.")]);
  await summaryOpposite("invocation-only resolves its actual declaration formal rather than the array length", (input, supplied) => {
    formalCallback(input, supplied); input.callbacks[0].invocationOnly = true;
  }, (input, supplied) => { supplied.types.signatures[0].parameters = new Array(1); },
  [violation("summary-finite", summarySite(), "A summary producer retains its actual formal, receiver or captured-location slot.")]);
  await summaryOpposite("a callback input resolves the actual supplied callable formal", (input, supplied) => {
    formalCallback(input, supplied); input.callbacks[0].constraint.inputs = [{ kind: "argument-element", parameterIndex: 0, sourceParameterIndex: 0 }];
  }, (input, supplied) => { supplied.types.signatures[1].parameters = new Array(1); },
  [violation("callback-input-resolves", summarySite(), "Admitted callback input constraints retain their actual source and destination formals.")]);
  await summaryOpposite("callback rejection resolves the actual supplied callable formal", (input, supplied) => {
    formalCallback(input, supplied); input.callbacks[0].constraint.rejection = 0;
  }, (input, supplied) => { supplied.types.signatures[1].parameters = new Array(1); },
  [violation("callback-input-resolves", summarySite(), "An admitted rejection channel names an actual callback formal.")]);
  for (const order of [[1, 2], [2, 1]]) await summaryOpposite(`every actual callable formal is present under signature order ${order.join(",")}`,
    (input, supplied) => {
      formalCallback(input, supplied);
      supplied.types.signatures.push(signature(2, [parameter(definitions.capture)], null, definitions.other));
      supplied.callbackSignatures.set(callbackKey(input.key, 0), order); input.callbacks[0].signatures = order;
      input.callbacks[0].constraint.inputs = [{ kind: "argument-element", parameterIndex: 0, sourceParameterIndex: 0 }];
    }, (input, supplied) => { supplied.types.signatures[2].parameters = new Array(1); },
    [violation("callback-input-resolves", summarySite(), "Admitted callback input constraints retain their actual source and destination formals.")]);
  await summaryOpposite("duplicate checked callable-signature inventory is not a new formal domain", formalCallback,
    (input, supplied) => { supplied.callbackSignatures.set(callbackKey(input.key, 0), [1, 1]); },
    [violation("callback-parameter-resolves", summarySite(), "A callback retains its actual checked callable-signature inventory.")]);
  await summaryOpposite("a cached missing callback formal remains missing for its rejection channel", (input, supplied) => {
    formalCallback(input, supplied);
    input.callbacks[0].constraint.inputs = [{ kind: "argument-element", parameterIndex: 0, sourceParameterIndex: 0 }];
    input.callbacks[0].constraint.rejection = 0;
  }, (input, supplied) => { supplied.types.signatures[1].parameters = new Array(1); }, [
    violation("callback-input-resolves", summarySite(), "Admitted callback input constraints retain their actual source and destination formals."),
    violation("callback-input-resolves", summarySite(), "An admitted rejection channel names an actual callback formal."),
  ]);
  await summaryOpposite("two callback parameters share the same complete signature set under opposite input orders", (input, supplied) => {
    formalCallback(input, supplied, 2);
    supplied.types.signatures.push(signature(2, [parameter(definitions.capture)], null, definitions.other));
    supplied.types.terms.push({ kind: "callable", calls: [1, 2], constructs: [] });
    supplied.types.signatures[0].parameters = [parameter(definitions.parameter, 4), parameter(definitions.capture, 4)];
    input.parameters.push({ slot: { kind: "parameter", index: 1 }, reads: completePaths(), writes: completePaths() });
    supplied.callbackSignatures.set(callbackKey(input.key, 0), [1, 2]); input.callbacks[0].signatures = [1, 2];
    supplied.callbackSignatures.set(callbackKey(input.key, 1), [2, 1]);
    input.arena.producers.push({ id: 1, kind: "parameter", index: 1, path: null });
    input.arena.boundProducers.push({ id: 1, producer: 1, bindings: emptyBindings(), context: 0 });
    supplied.scopeRows.summary.push(emptyScope());
    input.callbacks = [0, 1].map(parameterIndex => unknownExchange(input.key, parameterIndex, { parameterIndex, timing: "synchronous", rejection: 0,
      inputs: [{ kind: "argument-element", parameterIndex: 0, sourceParameterIndex: parameterIndex }] }, supplied.callbackSignatures.get(callbackKey(input.key, parameterIndex))));
    input.initialization.points.unshift({ kind: "before", at: { kind: "declared", execution: input.key.execution, source: itemRef(definitions.f) }, subject: input.callbacks[1].subject });
    input.initialization.rows = input.initialization.points.map((_point, point) => ({ point, cell: null, condition: 0 }));
  }, (input, supplied) => { supplied.types.signatures[2].parameters = new Array(1); }, [
    violation("callback-input-resolves", summarySite(), "Admitted callback input constraints retain their actual source and destination formals."),
    violation("callback-input-resolves", summarySite(), "An admitted rejection channel names an actual callback formal."),
    violation("callback-input-resolves", summarySite(), "Admitted callback input constraints retain their actual source and destination formals."),
    violation("callback-input-resolves", summarySite(), "An admitted rejection channel names an actual callback formal."),
  ]);
  await summaryOpposite("two equal-arity callback parameters retain distinct complete signature sets", (input, supplied) => {
    formalCallback(input, supplied, 2);
    supplied.types.signatures.push(signature(2, [parameter(definitions.capture)], null, definitions.other));
    supplied.types.terms.push({ kind: "callable", calls: [2], constructs: [] });
    supplied.types.signatures[0].parameters.push(parameter(definitions.capture, 4));
    input.parameters.push({ slot: { kind: "parameter", index: 1 }, reads: completePaths(), writes: completePaths() });
    supplied.callbackSignatures.set(callbackKey(input.key, 1), [2]);
    input.arena.producers.push({ id: 1, kind: "parameter", index: 1, path: null });
    input.arena.boundProducers.push({ id: 1, producer: 1, bindings: emptyBindings(), context: 0 });
    supplied.scopeRows.summary.push(emptyScope());
    input.callbacks = [0, 1].map(parameterIndex => unknownExchange(input.key, parameterIndex, { parameterIndex, timing: "synchronous", rejection: 0,
      inputs: [{ kind: "argument-element", parameterIndex: 0, sourceParameterIndex: parameterIndex }] }, supplied.callbackSignatures.get(callbackKey(input.key, parameterIndex))));
    input.initialization.points.unshift({ kind: "before", at: { kind: "declared", execution: input.key.execution, source: itemRef(definitions.f) }, subject: input.callbacks[1].subject });
    input.initialization.rows = input.initialization.points.map((_point, point) => ({ point, cell: null, condition: 0 }));
  }, (input, supplied) => { supplied.types.signatures[2].parameters = new Array(1); }, [
    violation("callback-input-resolves", summarySite(), "Admitted callback input constraints retain their actual source and destination formals."),
    violation("callback-input-resolves", summarySite(), "An admitted rejection channel names an actual callback formal."),
  ]);
  for (const channel of ["input", "rejection"]) await summaryOpposite(`negative-zero ${channel} does not alias a cached actual callable formal`,
    (input, supplied) => {
      formalCallback(input, supplied);
      input.callbacks[0].constraint.inputs = [{ kind: "argument-element", parameterIndex: 0, sourceParameterIndex: 0 }];
      input.callbacks[0].constraint.rejection = 0;
    }, input => {
      if (channel === "input") input.callbacks[0].constraint.inputs[0].parameterIndex = -0;
      else input.callbacks[0].constraint.rejection = -0;
    }, [violation("callback-input-resolves", summarySite(), channel === "input"
      ? "Admitted callback input constraints retain their actual source and destination formals."
      : "An admitted rejection channel names an actual callback formal.")]);
  for (const kind of ["optional", "union", "param"]) {
    await summaryOpposite(`actual ${kind} callback signature inventory supplies channel shape`, (input, supplied) => {
      oneDeclaredCallback(input, supplied);
      if (kind === "optional") supplied.types.terms.push({ kind, value: 3 });
      if (kind === "union") supplied.types.terms.push({ kind, members: [1, 3] });
      if (kind === "param") {
        const identity = definitions.parameter;
        supplied.types.terms.push({ kind, parameter: identity });
        supplied.types.signatures[0].typeParameters = [{ declaration: identity, constraint: 3, default: null }];
      }
      supplied.types.signatures[0].parameters[0].type = 4;
      input.callbacks[0].constraint.inputs = [{ kind: "argument-element", parameterIndex: 0, sourceParameterIndex: 0 }];
    }, input => { input.callbacks[0].constraint.inputs[0].parameterIndex = 1; },
    [violation("callback-input-resolves", summarySite(), "Admitted callback input constraints retain their actual source and destination formals.")]);
  }
  await summaryOpposite("every actual callback signature owns the channel", (input, supplied) => {
    oneDeclaredCallback(input, supplied);
    supplied.types.signatures.push(signature(2, [parameter(definitions.parameter), parameter(definitions.capture)], null, definitions.other));
    supplied.callbackSignatures.set(callbackKey(input.key, 0), [2, 1]); input.callbacks[0].signatures = [2, 1];
    input.callbacks[0].constraint.inputs = [{ kind: "argument-element", parameterIndex: 0, sourceParameterIndex: 0 }];
  }, input => { input.callbacks[0].constraint.inputs[0].parameterIndex = 1; },
  [violation("callback-input-resolves", summarySite(), "Admitted callback input constraints retain their actual source and destination formals.")]);
  await summaryOpposite("a later wider callback signature cannot replace an earlier smaller formal domain", (input, supplied) => {
    oneDeclaredCallback(input, supplied);
    supplied.types.signatures.push(signature(2, [parameter(definitions.parameter), parameter(definitions.capture)], null, definitions.other));
    supplied.callbackSignatures.set(callbackKey(input.key, 0), [1, 2]); input.callbacks[0].signatures = [1, 2];
    input.callbacks[0].constraint.inputs = [{ kind: "argument-element", parameterIndex: 0, sourceParameterIndex: 0 }];
  }, input => { input.callbacks[0].constraint.inputs[0].parameterIndex = 1; },
  [violation("callback-input-resolves", summarySite(), "Admitted callback input constraints retain their actual source and destination formals.")]);
  await summaryOpposite("a genuine zero-formal callable is not a missing signature", (input, supplied) => {
    oneDeclaredCallback(input, supplied); supplied.types.signatures[1].parameters = [];
  }, input => { input.callbacks[0].constraint.rejection = 0; },
  [violation("callback-input-resolves", summarySite(), "An admitted rejection channel names an actual callback formal.")]);
  for (const kind of ["receiver-element", "receiver-rejection"]) {
    await summaryOpposite(`actual ${kind} channel requires its receiver slot`, (input, supplied) => {
      oneDeclaredCallback(input, supplied); supplied.types.signatures[0].receiver = 0;
      input.parameters.unshift({ slot: { kind: "receiver" }, reads: completePaths(), writes: completePaths() });
      input.callbacks[0].constraint.inputs = [{ kind, parameterIndex: 0 }];
    }, (input, supplied) => { supplied.types.signatures[0].receiver = null; input.parameters.shift(); },
    [violation("callback-input-resolves", summarySite(), "Admitted callback input constraints retain their actual source and destination formals.")]);
  }
  await summaryOpposite("callback argument source retains the actual summary formal", (input, supplied) => {
    oneDeclaredCallback(input, supplied); input.callbacks[0].constraint.inputs = [{ kind: "argument-element", parameterIndex: 0, sourceParameterIndex: 0 }];
  }, input => { input.callbacks[0].constraint.inputs[0].sourceParameterIndex = 1; },
  [violation("callback-input-resolves", summarySite(), "Admitted callback input constraints retain their actual source and destination formals.")]);
  for (const [field, limit] of [["maximumProjectionDepth", 2], ["maximumOriginAlternatives", 1],
    ["maximumRelationalRecordsPerBody", 8], ["maximumRelationalReferencesPerBody", 6]]) {
    await summaryOpposite(`published limit ${field}`, (input, supplied) => { supplied.context.limits[field] = limit; },
      (input, supplied) => { supplied.context.limits[field] = limit - 1; },
      [violation("summary-finite", summarySite(), "The published summary arena respects the actual producer's finite record, reference, path and alternative limits.")]);
  }
  for (const actualOwner of [null, definitions.other]) {
    await summaryOpposite(`actual summary body ownership ${actualOwner} is not reconstructed from the opaque ID`, unchanged,
      (input, supplied) => { supplied.bodyOwners.set(body, actualOwner); },
      actualOwner === null ? [
        violation("definition-resolves", summarySite(), "A summary must name an existing declaration in the supplied inventory."),
        violation("cross-owner-qualified", summarySite(), "The summary signature must retain its actual declaration owner."),
        violation("signature-resolves", summarySite(), "The summary retains the signature of its exact selected execution request."),
        violation("summary-binding-dependence", summarySite(), "Summary dependence equals the supplied declaration's actual binding dependence."),
        ...["bound-producer", "boundary"].map(kind => violation("bindings-complete",
          kind === "bound-producer" ? { kind, owner: summaryOwner(summaryKey()), producer: 0 }
            : { kind, owner: summaryOwner(summaryKey()), boundary: 0 },
          "Every definition-null binding-vector occurrence retains its actual source scope in declared field order.")),
      ] : [violation("cross-owner-qualified", summarySite(), "The summary signature must retain its actual declaration owner.")]);
  }
  for (const kind of ["callback", "suspension"]) {
    await summaryOpposite(`actual ${kind} retention owner is unresolved`, input => {
      input.retention = [{ at: bodyPosition(input.key), source: 0, into: { kind, at: { kind: "node", node: { kind: "body", value: nodeRef(1) } } } }];
    }, input => { input.retention[0].into.at.node.value.body = otherBody; },
    [violation("cross-owner-qualified", summarySite(), "A retention target retains its actual summary declaration owner.")]);
  }
  for (const [field, prepare, amend] of [
    ["maximumProjectionDepth", input => { input.arena.projections = []; },
      input => { input.arena.projections = [{ id: 0, parent: null, projection: { kind: "deref" } }]; }],
    ["maximumOriginAlternatives", input => { input.arena.origins[1].producers = []; input.arena.origins[1].includesAbsence = true; },
      input => { input.arena.origins[1].producers = [0]; }],
    ["maximumRelationalReferencesPerBody", input => { input.arena.projections = []; input.arena.boundProducers = []; input.arena.boundaries = [];
      for (const origins of input.arena.origins) origins.producers = []; input.arena.origins[1].includesAbsence = true; },
    input => { input.arena.projections = [{ id: 0, parent: null, projection: { kind: "deref" } }, { id: 1, parent: 0, projection: { kind: "element" } }]; }],
  ]) {
    await summaryOpposite(`known zero published ${field} is not unknown`, (input, supplied) => { prepare(input); supplied.context.limits[field] = 0;
      if (field === "maximumRelationalReferencesPerBody") supplied.scopeRows.summary = []; },
      amend, [violation("summary-finite", summarySite(), "The published summary arena respects the actual producer's finite record, reference, path and alternative limits.")]);
  }
  await summaryOpposite("bindings-complete", (input, supplied) => {
    Object.assign(input, emptySummary()); supplied.scopeRows.summary = [];
    supplied.context.bindingScopeOf = () => ({ ...emptyScope(), classParameters: [parameterDef(definitions.f, 0)] });
  }, input => { input.key.execution.instance.bindings = { kind: "instantiated", bindings: emptyBindings() }; }, [
    violation("cross-owner-qualified", { kind: "summary", summary: { kind: "body", execution: { instance: { body, bindings: { kind: "instantiated", bindings: emptyBindings() } }, provided: 0 } } },
      "The actual relational owner must resolve to its canonical arena."), violation("bindings-complete",
    { kind: "summary", summary: { kind: "body", execution: { instance: { body, bindings: { kind: "instantiated", bindings: emptyBindings() } }, provided: 0 } } },
    "A binding vector retains every expected class, method, captured and self binding in canonical owner order.")]);

  const member = (primary = definitions.field) => ({ decision: { key: { kind: "text", value: "value" }, origins: [{ kind: "declared", declaration: primary }],
    selectedDeclarations: [primary], primary, read: 0, write: 0, getter: null, setter: null, bindings: emptyBindings(), location: { kind: "data", check: { kind: "none" }, receiver: "in-place" } }, getter: null, setter: null });
  await suite.test("relational equality distinguishes independent operands from shared identity and pays before opening either", async () => {
    const { createAccount, accountFailure } = await import("../../packages/host/dist/dataflow/index.js");
    const { sameSource, sameSummary } = await import("../../packages/host/dist/ir-facts/verify-position.js");
    const { sameFieldProjection } = await import("../../packages/host/dist/ir-facts/verify-relations.js");
    const original = member(), key = summaryKey(), site = { kind: "body", value: nodeRef(1) };
    const account = maximumWork => createAccount({ maximumWork, maximumResultEntries: 0 });
    for (const compare of [meter => sameFieldProjection(original, original, meter),
      meter => sameSummary(key, { ...key }, meter), meter => sameSource(site, { ...site }, meter)]) {
      const none = account(0);
      assert.equal(compare(none) === accountFailure(none), true);
      const shared = compare(account(1));
      assert.equal(shared === true || shared.value === true, true);
    }
    const distinct = structuredClone(original);
    assert.equal(sameFieldProjection(original, distinct, verificationAccount()), true);
    distinct.decision.primary = definitions.other;
    assert.equal(sameFieldProjection(original, distinct, verificationAccount()), false);
    const noRecords = account(100000);
    assert.equal(sameFieldProjection(original, distinct, noRecords) === accountFailure(noRecords), true);
    const peer = structuredClone(key);
    assert.equal(sameSummary(key, peer, verificationAccount()).value, true);
    peer.execution.provided++;
    assert.equal(sameSummary(key, peer, verificationAccount()).value, false);
    assert.equal(sameSource(site, { kind: "body", value: { body: otherBody, node: site.value.node } }, verificationAccount()).value, false);
    const crossed = { kind: "body", value: { node: site.value.node + 1, get body() { assert.fail("foreign node opens no namespace"); } } };
    assert.equal(sameSource(site, crossed, account(1)).value, false);
  });
  await factOpposite("physical field path uniqueness is independent of the selected access arms", (input, supplied) => {
    const read = member();
    read.decision.location.receiver = "by-reference";
    read.decision.write = null;
    const write = member(definitions.other);
    write.decision.location.receiver = "by-reference";
    write.decision.read = null;
    input.arena.projections.push({ id: 2, parent: null, projection: { kind: "field", member: read } },
      { id: 3, parent: null, projection: { kind: "field", member: write } });
    supplied.scopeRows.body = [emptyScope(), emptyScope()];
  }, input => {
    const read = input.arena.projections[2].projection.member;
    const write = input.arena.projections[3].projection.member;
    write.decision = { ...read.decision, read: null, write: write.decision.write };
  }, [violation("projection-unique", arenaSite("projection", "projection", 3), "A parent and selected projection must identify exactly one arena row.")]);
  const memoryField = (id = 0, primary = definitions.field) => ({ id, occurrence: itemRef(primary), owner: 3,
    selector: itemRef(primary), selection: itemRef(primary), member: { key: { kind: "text", value: "value" },
      origins: [{ kind: "declared", declaration: primary }], selectedDeclarations: [primary], primary, bindings: emptyBindings() },
    value: 0, layout: 0, byteOffset: 0n, byteAlignment: 8n });
  const withField = (input, supplied) => {
    supplied.scopeRows.metadata = [emptyScope()];
    supplied.types.terms.push({ kind: "declared", definition: definitions.layout, arguments: [], facet: "instance", extent: null });
    input.layouts.push({ ...clone(input.layouts[0]), id: 1, source: 3, byteSize: 16n, stride: 16n, fields: [0] });
    input.fields = [memoryField()]; input.root = 1;
  };
  const withArray = (input, supplied) => {
    supplied.types.terms[2].extent.length = 0n;
    input.layouts.push({ ...clone(input.layouts[0]), id: 1, source: 2, byteSize: 0n, stride: 0n, kind: "array", length: 0n, runtimeBase: "bigint", element: 0 });
    delete input.layouts[1].fields; input.root = 1;
  };
  for (const kind of ["not-local-element-access", "open-origin-domain", "nonlocal-or-projected-origin", "sparse-or-spread-literal", "callable-boundary",
    "alias-declaration-missing", "different-origin-domain", "binding-not-plain", "initialization-not-block-local", "unproven-capture",
    "assignment-result-exposed", "unproven-use", "no-local-allocation"]) await factOpposite(`saved closed-array reason ${kind} keeps its own endpoint`, input => {
    if (kind === "open-origin-domain") input.arena.origins[1] = { ...input.arena.origins[1], kind: "open", boundaries: [0] };
    input.closedArrays = [{ node: 1, kind: "unproven", reason: kind === "open-origin-domain" ? { kind, origins: 1 } : { kind, at: nodeRef(2) } }];
  }, input => { const reason = input.closedArrays[0].reason;
    if (kind === "open-origin-domain") reason.origins = 99; else reason.at.node = 99; },
  [violation(kind === "open-origin-domain" ? "origins-resolves" : "node-resolves", nodeSite(1), kind === "open-origin-domain"
    ? "Origins resolve in this exact relational arena." : "Every fact retains an actual source occurrence in its declared body domain.")]);
  for (const field of ["references", "literals"]) await factOpposite(`closed-array ${field} retain qualified actual occurrences`, (input, supplied) => {
    input.closedArrays = [{ node: 1, kind: "closed", declarations: [{ kind: "definition", definition: definitions.field }], references: [nodeRef(2)], literals: [nodeRef(3)], elements: [member()] }];
    supplied.scopeRows.body.push(emptyScope());
  }, input => { input.closedArrays[0][field][0].body = otherBody; },
    [violation("cross-owner-qualified", nodeSite(1), "A local fact cannot borrow the same numeric node index from another body.")]);
  const metadataSite = () => ({ kind: "metadata", metadata: { definition: definitions.layout, bindings: parametric() } });
  const metadataOpposite = async (name, prepare, amend, expected) => suite.test(`metadata ${name}`, () => {
    const input = metadata(); const supplied = setup();
    prepare(input, supplied); supplied.metadataRows.set(definitions.layout, clone(input));
    supplyScopes(supplied, { kind: "metadata", metadata: input.key }, supplied.scopeRows.metadata);
    equal(completeVerification(product.verifyMetadata(input, supplied.context, verificationAccount())), [], `metadata ${name}: complete valid value`);
    verificationStops(account => product.verifyMetadata(input, supplied.context, account));
    const invalid = clone(input); amend(invalid, supplied);
    verificationStops(account => product.verifyMetadata(invalid, supplied.context, account));
    equal(completeVerification(product.verifyMetadata(invalid, supplied.context, verificationAccount())), expected, `metadata ${name}: complete opposite vector`);
  });
  const bindingMessage = "A binding vector retains every expected class, method, captured and self binding in canonical owner order.";
  const inventoryMessage = "The source-scope occurrence inventory must resolve for actual definition-null binding vectors.";
  const missingScopeMessage = "Every definition-null binding-vector occurrence retains its actual source scope in declared field order.";
  const extraScopeMessage = "The source-scope inventory has no extra definition-null binding-vector occurrence.";
  const scopedMember = (definition = definitions.other) => {
    const identity = parameterDef(definition, 0);
    const scope = { ...emptyScope(), classParameters: [identity] };
    const selected = member(); selected.decision.primary = null; selected.decision.selectedDeclarations = [];
    selected.decision.origins = [{ kind: "mapped", owner: itemRef(definition), key: { kind: "text", value: "value" } }];
    selected.decision.bindings.classBindings = [{ kind: "rigid", parameter: identity }];
    return { scope, selected };
  };
  const provenanceCases = [
    ["mapped item", selected => { selected.origins = [{ kind: "mapped", owner: itemRef(definitions.other), key: { kind: "text", value: "value" } }]; },
      selected => { selected.origins[0].owner.value.node = ids.nodeId(99); }, "node-resolves",
      "A selected member origin retains its actual qualified source occurrence."],
    ["mapped body", selected => { selected.origins = [{ kind: "mapped", owner: { kind: "body", value: { body: otherBody, node: ids.nodeId(0) } }, key: { kind: "number", value: { numerator: 1n, denominator: 1n, negativeZero: false } } }]; },
      selected => { selected.origins[0].owner.value.node = ids.nodeId(99); }, "node-resolves",
      "A selected member origin retains its actual qualified source occurrence."],
    ["source data property", selected => { selected.origins = [{ kind: "source-member", occurrence: { body: otherBody, node: ids.nodeId(0) } }]; },
      selected => { selected.origins[0].occurrence.node = ids.nodeId(99); }, "node-resolves",
      "A selected data-property member origin retains its actual qualified source occurrence."],
    ["declared origin", selected => { selected.origins = [{ kind: "declared", declaration: definitions.other }]; },
      selected => { selected.origins[0].declaration = definitions.missing; }, "producer-resolves",
      "A selected member origin retains its actual declaration."],
    ["class prototype", selected => { selected.origins = [{ kind: "class-prototype", owner: definitions.other }]; },
      selected => { selected.origins[0].owner = definitions.missing; }, "producer-resolves",
      "A selected member origin retains its actual declaration."],
    ["selected symbol", selected => { selected.key = { kind: "symbol", declaration: definitions.other }; },
      selected => { selected.key.declaration = definitions.missing; }, "producer-resolves",
      "A selected member symbol key retains its actual declaration."],
    ["mapped symbol", selected => { selected.origins = [{ kind: "mapped", owner: itemRef(definitions.other), key: { kind: "symbol", declaration: definitions.other } }]; },
      selected => { selected.origins[0].key.declaration = definitions.missing; }, "producer-resolves",
      "A selected member symbol key retains its actual declaration."],
  ];
  await factOpposite("a null-primary mapped origin still resolves its independently supplied item occurrence", (input, supplied) => {
    const selected = member(); selected.decision.primary = null; selected.decision.selectedDeclarations = [];
    selected.decision.origins = [{ kind: "mapped", owner: itemRef(definitions.other), key: { kind: "text", value: "value" } }];
    input.arena.projections.push({ id: 2, parent: null, projection: { kind: "field", member: selected } });
    supplied.scopeRows.body = [emptyScope()];
  }, input => { input.arena.projections[2].projection.member.decision.origins[0].owner.value.node = ids.nodeId(99); },
  [violation("node-resolves", arenaSite("projection", "projection", 2), "A selected member origin retains its actual qualified source occurrence.")]);
  for (const [name, prepare, amend, rule, message] of provenanceCases) {
    for (const kind of ["field", "method-value"]) {
      await factOpposite(`${kind} ${name} resolves its genuine qualified provenance`, (input, supplied) => {
        const selected = member(); prepare(selected.decision);
        input.arena.projections.push({ id: 2, parent: null, projection: { kind, member: selected } });
        supplied.scopeRows.body.unshift(emptyScope());
      }, input => amend(input.arena.projections[2].projection.member.decision),
      [violation(rule, arenaSite("projection", "projection", 2), message)]);
      await summaryOpposite(`${kind} ${name} retains the summary result projection`, (input, supplied) => {
        const selected = member(); prepare(selected.decision);
        input.arena.projections.push({ id: 2, parent: null, projection: { kind, member: selected } });
        supplied.scopeRows.summary.unshift(emptyScope());
      }, input => amend(input.arena.projections[2].projection.member.decision),
      [violation("summary-finite", { kind: "projection", owner: summaryOwner(summary().key), projection: 2 }, message)]);
    }
    await factOpposite(`closed-array ${name} resolves its genuine qualified provenance`, (input, supplied) => {
      const selected = member(); prepare(selected.decision);
      input.closedArrays = [{ node: 1, kind: "closed", declarations: [], references: [], literals: [], elements: [selected] }];
      supplied.scopeRows.body.push(emptyScope());
    }, input => amend(input.closedArrays[0].elements[0].decision), [violation(rule, nodeSite(1), message)]);
    await metadataOpposite(`physical ${name} retains all selected-member findings`, (input, supplied) => {
      withField(input, supplied); prepare(input.fields[0].member);
    }, input => amend(input.fields[0].member), [
      violation("member-correspondence-exact", metadataSite(), "A field retains its complete selected member group, primary and value correspondence."),
      violation("member-correspondence-exact", metadataSite(), message),
    ]);
  }
  for (const kind of ["field", "method-value"]) {
    await factOpposite(`canonical ${kind} member scope is not its enclosing body`, (input, supplied) => {
      const { scope, selected } = scopedMember();
      input.arena.projections.push({ id: 2, parent: null, projection: { kind, member: selected } });
      supplied.scopeRows.body = [scope];
    }, input => { input.arena.projections[2].projection.member.decision.bindings.classBindings = []; },
    [violation("bindings-complete", arenaSite("projection", "projection", 2), bindingMessage)]);
    await summaryOpposite(`canonical ${kind} member scope is not its enclosing summary`, (input, supplied) => {
      const { scope, selected } = scopedMember();
      input.arena.projections.push({ id: 2, parent: null, projection: { kind, member: selected } });
      supplied.scopeRows.summary = [scope];
    }, input => { input.arena.projections[2].projection.member.decision.bindings.classBindings = []; },
    [violation("bindings-complete", { kind: "projection", owner: summaryOwner(summary().key), projection: 2 }, bindingMessage)]);
  }
  for (const field of ["read", "write"]) await factOpposite(`selected member ${field} uses the actual type-table boundary`, (input, supplied) => {
    input.arena.projections.push({ id: 2, parent: null, projection: { kind: "field", member: member() } });
    supplied.scopeRows.body.unshift(emptyScope());
  }, input => { input.arena.projections[2].projection.member.decision[field] = 99; },
  [violation("type-resolves", arenaSite("projection", "projection", 2), "A selected member type resolves in the actual supplied type table.")]);
  await factOpposite("a selected declaration group is a genuine definition boundary", (input, supplied) => {
    input.arena.projections.push({ id: 2, parent: null, projection: { kind: "field", member: member() } });
    supplied.scopeRows.body.unshift(emptyScope());
  }, input => { input.arena.projections[2].projection.member.decision.selectedDeclarations = [definitions.missing]; },
  [violation("producer-resolves", arenaSite("projection", "projection", 2), "A selected member retains its actual selected declaration group.")]);
  for (const [name, amend, rule, message] of [
    ["declaration", endpoint => { endpoint.declaration = definitions.missing; }, "producer-resolves", "A selected member endpoint retains its actual declaration."],
    ["signature", endpoint => { endpoint.signature = 99; }, "signature-resolves", "A selected member endpoint resolves in the actual supplied signature table."],
  ]) await factOpposite(`a selected member endpoint retains its actual ${name}`, (input, supplied) => {
    const selected = member(); selected.decision.getter = { declaration: definitions.f, role: "api-signature", signature: 0, body: null }; selected.decision.location = { kind: "accessor" };
    input.arena.projections.push({ id: 2, parent: null, projection: { kind: "method-value", member: selected } });
    supplied.scopeRows.body.unshift(emptyScope());
  }, input => amend(input.arena.projections[2].projection.member.decision.getter),
  [violation(rule, arenaSite("projection", "projection", 2), message)]);
  const accessorSelection = (input, supplied) => {
    supplied.types.signatures.push(signature(1, [], null, definitions.callee));
    const selected = member();
    selected.decision.getter = { declaration: definitions.callee, role: "api-signature", signature: 1, body: null };
    selected.decision.location = { kind: "accessor" };
    selected.getter = { signature: 1, bindings: emptyBindings() };
    input.arena.projections.push({ id: 2, parent: null, projection: { kind: "method-value", member: selected } });
    supplied.scopeRows.body = [emptyScope(), emptyScope(), emptyScope()];
  };
  await factOpposite("a selected accessor retains its actual applied signature", accessorSelection,
    input => { input.arena.projections[2].projection.member.getter.signature = 99; },
    [violation("signature-resolves", arenaSite("projection", "projection", 2), "A selected member completion retains its actual signature.")]);
  for (const slot of ["result", "bound-self", "crossed-self"]) await factOpposite(`a selected accessor retains its actual ${slot} ${slot === "crossed-self" ? "owner" : "type"}`, (input, supplied) => {
    accessorSelection(input, supplied);
    const selected = input.arena.projections[2].projection.member;
    if (slot === "result") selected.decision.read = 0;
    else {
      selected.getter.bindings.selfBindings = [{ kind: "bound", owner: definitions.callee, type: 0 }];
      const scope = supplied.context.bindingScopeOf;
      supplied.context.bindingScopeOf = declaration => declaration === definitions.callee
        ? { ...emptyScope(), selfOwners: [definitions.callee] } : scope(declaration);
    }
  }, input => {
    const selected = input.arena.projections[2].projection.member;
    if (slot === "result") selected.decision.read = 99;
    else if (slot === "bound-self") selected.getter.bindings.selfBindings[0].type = 99;
    else selected.getter.bindings.selfBindings[0].owner = definitions.f;
  }, [violation(slot === "crossed-self" ? "bindings-complete" : "type-resolves", arenaSite("projection", "projection", 2), slot === "result"
    ? "A selected member type resolves in the actual supplied type table." : slot === "bound-self"
      ? "Every bound type resolves in the actual supplied canonical type table."
      : "A binding vector retains every expected class, method, captured and self binding in canonical owner order.")]);
  await factOpposite("bound member types fail at the type boundary rather than inventing a scope mismatch", (input, supplied) => {
    const { selected, scope } = scopedMember();
    selected.decision.bindings.classBindings = [{ kind: "bound", parameter: parameterDef(definitions.other, 0), type: 0 }];
    input.arena.projections.push({ id: 2, parent: null, projection: { kind: "field", member: selected } });
    supplied.scopeRows.body = [scope];
  }, input => { input.arena.projections[2].projection.member.decision.bindings.classBindings[0].type = 99; },
  [violation("type-resolves", arenaSite("projection", "projection", 2), "Every bound type resolves in the actual supplied canonical type table.")]);
  await summaryOpposite("bound member type failures use the existing summary rule domain", (input, supplied) => {
    const { selected, scope } = scopedMember();
    selected.decision.bindings.classBindings = [{ kind: "bound", parameter: parameterDef(definitions.other, 0), type: 0 }];
    input.arena.projections.push({ id: 2, parent: null, projection: { kind: "field", member: selected } });
    supplied.scopeRows.summary = [scope];
  }, input => { input.arena.projections[2].projection.member.decision.bindings.classBindings[0].type = 99; },
  [violation("summary-finite", { kind: "projection", owner: summaryOwner(summary().key), projection: 2 }, "Every bound type resolves in the actual supplied canonical type table.")]);
  await factOpposite("canonical closed-array member scope is not its enclosing body", (input, supplied) => {
    const { scope, selected } = scopedMember();
    input.closedArrays = [{ node: 1, kind: "closed", declarations: [], references: [], literals: [], elements: [selected] }];
    supplied.scopeRows.body.push(scope);
  }, input => { input.closedArrays[0].elements[0].decision.bindings.classBindings = []; },
  [violation("bindings-complete", nodeSite(1), bindingMessage)]);
  await metadataOpposite("canonical physical member scope is not its enclosing layout", (input, supplied) => {
    withField(input, supplied); const { scope, selected } = scopedMember();
    const decision = selected.decision;
    input.fields[0].member = { key: decision.key, origins: decision.origins, selectedDeclarations: decision.selectedDeclarations,
      primary: decision.primary, bindings: decision.bindings };
    supplied.scopeRows.metadata = [scope];
  }, input => { input.fields[0].member.bindings.classBindings = []; }, [
    violation("member-correspondence-exact", metadataSite(), "A field retains its complete selected member group, primary and value correspondence."),
    violation("bindings-complete", metadataSite(), bindingMessage),
  ]);
  await metadataOpposite("physical member bindings retain their actual selected type domain", (input, supplied) => {
    withField(input, supplied);
    const { scope, selected } = scopedMember();
    const decision = selected.decision;
    decision.bindings.classBindings = [{ kind: "bound", parameter: scope.classParameters[0], type: 0 }];
    input.fields[0].member = { key: decision.key, origins: decision.origins, selectedDeclarations: decision.selectedDeclarations,
      primary: decision.primary, bindings: decision.bindings };
    supplied.scopeRows.metadata = [scope];
  }, input => { input.fields[0].member.bindings.classBindings[0].type = 99; }, [
    violation("member-correspondence-exact", metadataSite(), "A field retains its complete selected member group, primary and value correspondence."),
    violation("type-resolves", metadataSite(), "Every bound type resolves in the actual supplied canonical type table."),
  ]);
  await metadataOpposite("physical selected declarations cannot repeat within one field", withField,
    input => { input.fields[0].member.selectedDeclarations.push(definitions.field); }, [
      violation("selected-declarations-order", metadataSite(), "Selected field declarations must be distinct and ordered by identity."),
      violation("member-correspondence-exact", metadataSite(), "A field retains its complete selected member group, primary and value correspondence."),
    ]);
  await factOpposite("a genuine member declaration is the sole authoritative scope for its binding vector", (input, supplied) => {
    const { scope, selected } = scopedMember(); selected.decision.primary = definitions.field; selected.decision.selectedDeclarations = [definitions.field];
    input.arena.projections.push({ id: 2, parent: null, projection: { kind: "field", member: selected } });
    supplied.scopeRows.body = [scope];
    supplied.context.bindingScopeOf = selected => selected === definitions.field ? scope : emptyScope();
  }, (input, supplied) => { supplied.context.bindingScopeOf = () => emptyScope(); },
  [violation("bindings-complete", arenaSite("projection", "projection", 2), bindingMessage)]);
  await factOpposite("shared member vectors count once per occurrence, not once per object", (input, supplied) => {
    const { scope, selected } = scopedMember();
    input.closedArrays = [{ node: 1, kind: "closed", declarations: [], references: [], literals: [], elements: [selected, selected] }];
    supplied.scopeRows.body.push(scope, scope);
  }, (input, supplied) => { supplyScopes(supplied, { kind: "body", execution: input.execution }, supplied.scopeRows.body.slice(0, -1)); },
  [violation("bindings-complete", nodeSite(1), missingScopeMessage)]);
  await factOpposite("distinct member scope occurrences retain their declared order", (input, supplied) => {
    const first = scopedMember(); const second = scopedMember(definitions.callee);
    input.closedArrays = [{ node: 1, kind: "closed", declarations: [], references: [], literals: [], elements: [first.selected, second.selected] }];
    supplied.scopeRows.body.push(first.scope, second.scope);
  }, (input, supplied) => { supplyScopes(supplied, { kind: "body", execution: input.execution },
    [supplied.scopeRows.body[1], supplied.scopeRows.body[0]]); },
  [violation("bindings-complete", nodeSite(1), bindingMessage), violation("bindings-complete", nodeSite(1), bindingMessage)]);
  for (const kind of ["null", "empty", "missing", "extra", "wrong-root"]) {
    const change = (supplied, target, scopes) => {
      if (kind === "wrong-root") supplied.scopeInventories.delete(targetKey(target));
      else supplyScopes(supplied, target, kind === "null" ? null : kind === "empty" ? []
        : kind === "missing" ? scopes.slice(0, -1) : [...scopes, emptyScope()]);
    };
    const anonymousMember = (input, supplied) => {
      const { scope, selected } = scopedMember();
      input.arena.projections.push({ id: 2, parent: null, projection: { kind: "field", member: selected } });
      supplied.scopeRows.body = [scope];
      supplied.scopeRows.summary = [scope];
    };
    await factOpposite(`body ${kind} anonymous scope inventory is not a guessed empty environment`, anonymousMember,
      (input, supplied) => change(supplied, { kind: "body", execution: input.execution }, supplied.scopeRows.body),
      [violation("bindings-complete", kind === "missing" || kind === "empty" ? arenaSite("projection", "projection", 2) : bodySite(),
          kind === "extra" ? extraScopeMessage : kind === "missing" || kind === "empty" ? missingScopeMessage : inventoryMessage)]);
    await summaryOpposite(`summary ${kind} anonymous scope inventory is target-qualified`, anonymousMember,
      (input, supplied) => change(supplied, { kind: "summary", summary: input.key }, supplied.scopeRows.summary),
      [violation("bindings-complete", kind === "missing" || kind === "empty" ? { kind: "projection", owner: summaryOwner(summary().key), projection: 2 } : summarySite(),
          kind === "extra" ? extraScopeMessage : kind === "missing" || kind === "empty" ? missingScopeMessage : inventoryMessage)]);
    await metadataOpposite(`metadata ${kind} anonymous scope inventory is target-qualified`, (input, supplied) => {
      withField(input, supplied);
      const { scope, selected } = scopedMember();
      const decision = selected.decision;
      input.fields[0].member = { key: decision.key, origins: decision.origins, selectedDeclarations: decision.selectedDeclarations,
        primary: decision.primary, bindings: decision.bindings };
      supplied.scopeRows.metadata = [scope];
    },
      (input, supplied) => change(supplied, { kind: "metadata", metadata: input.key }, supplied.scopeRows.metadata),
      [violation("bindings-complete", metadataSite(), kind === "extra" ? extraScopeMessage
        : kind === "empty" || kind === "missing" ? missingScopeMessage : inventoryMessage)]);
  }
  await factOpposite("an instantiated root uses its declaration scope, not an anonymous scope occurrence", (input, supplied) => {
    const identity = definitions.parameter;
    const scope = { ...emptyScope(), methodParameters: [identity] };
    const vector = { ...emptyBindings(), methodBindings: [{ kind: "bound", parameter: identity, type: 0 }] };
    input.execution.instance.bindings = { kind: "instantiated", bindings: clone(vector) };
    input.arena.boundProducers[0].bindings = clone(vector); input.arena.boundaries[0].bindings = clone(vector);
    supplied.tir.bindings = clone(input.execution.instance.bindings); supplied.mir.bindings = clone(input.execution.instance.bindings);
    supplied.tir.lexicalBindings = clone(vector); supplied.tir.dependence = "binding-dependent";
    supplied.types.signatures[0].typeParameters = [{ declaration: identity, constraint: null, default: null }];
    supplied.context.bindingScopeOf = selected => selected === definitions.f ? scope : emptyScope();
    supplied.scopeRows.body = [scope, scope, scope];
  }, (input, supplied) => { supplyScopes(supplied, { kind: "body", execution: input.execution },
    [emptyScope(), supplied.scopeRows.body[1], supplied.scopeRows.body[2]]); },
  []);
  await factOpposite("a rigid binding is part of a bound producer's correlated alternative", (input, supplied) => {
    const identity = definitions.parameter;
    const scope = { ...emptyScope(), methodParameters: [identity] };
    const vector = { ...emptyBindings(), methodBindings: [{ kind: "rigid", parameter: identity }] };
    input.arena.boundProducers[0].bindings = clone(vector); input.arena.boundaries[0].bindings = clone(vector);
    supplied.types.signatures[0].typeParameters = [{ declaration: identity, constraint: null, default: null }];
    supplied.context.bindingScopeOf = selected => selected === definitions.f ? scope : emptyScope();
    supplied.scopeRows.body = [scope, scope];
  }, input => { input.arena.boundProducers[0].bindings = { ...emptyBindings(), methodBindings: [{ kind: "bound", parameter: definitions.parameter, type: 0 }] }; },
  [violation("origin-alternatives-correlated", arenaSite("bound-producer", "producer", 0),
    "Producer, complete type bindings and value context remain one canonical correlated alternative.")]);
  const nestedMetadataReferences = (input, supplied) => {
    const record = metadata(); withField(record, supplied); record.key.bindings = { kind: "instantiated", bindings: emptyBindings() };
    supplied.metadataRows.set(definitions.layout, record);
    const layout = { metadata: record.key, layout: 1 }; const field = { metadata: record.key, field: 0 };
    input.rawLocations = [{ node: 2, operation: "to-raw", pointee: 0, layout: { metadata: record.key, layout: 0 }, context: 0, bindings: emptyBindings() }];
    input.fieldBindings = [{ node: 3, result: 0, owner: 3, fieldExpression: nodeRef(1), field, pointer: nodeRef(2), pointee: 0, context: 0, bindings: emptyBindings() }];
    input.recordBindings = [{ node: 4, result: 0, layoutExpression: nodeRef(1), layout, context: 0, bindings: emptyBindings(), fields: [{ expression: nodeRef(2), binding: 3 }] }];
    supplied.scopeRows.body = Array.from({ length: 8 }, () => emptyScope());
  };
  await factOpposite("known reference declarations do not acquire an anonymous scope inventory", nestedMetadataReferences,
    (input, supplied) => { supplyScopes(supplied, { kind: "body", execution: input.execution }, [...supplied.scopeRows.body, emptyScope()]); },
    []);
  await factOpposite("a known nested reference ignores unrelated anonymous source scopes", nestedMetadataReferences,
    (input, supplied) => { const scopes = clone(supplied.scopeRows.body); scopes[2] = scopedMember().scope;
      supplyScopes(supplied, { kind: "body", execution: input.execution }, scopes); },
    []);
  await factOpposite("callback activation and construction declarations supply their scopes without an anonymous inventory", (input, supplied) => {
    actualDependentActivation(input, supplied);
    const alternative = input.origins.invocations[0].alternatives[0]; const argument = alternative.arguments[0];
    input.origins.callbacks = [{ node: 2, argument: clone(argument), timing: "synchronous", rejection: null, inputs: [] }];
    input.origins.activations = [{ node: 3, point: { block: 0, statement: null }, activation: clone(alternative.resolution.activation), context: 0, caller: 0, entry: clone(argument) }];
    input.origins.constructions = [{ node: 4, root: nodeRef(4), allocation: nodeRef(3), implementation: definitions.callee,
      body: clone(alternative.resolution.activation), regions: [] }];
    const scope = supplied.scopeRows.body[3]; supplied.scopeRows.body.push(scope, scope, scope, scope);
  }, (input, supplied) => { supplyScopes(supplied, { kind: "body", execution: input.execution }, supplied.scopeRows.body.slice(0, -1)); },
  []);
  await metadataOpposite("the selected field root has its own complete scope inventory", (input, supplied) => {
    withField(input, supplied); input.kind = "memory-field"; input.root = 0;
  }, input => { input.root = 99; },
  [violation("root-resolves", metadataSite(), "The metadata root must resolve in its own selected layout or field arena.")]);
  const metadataCases = [
    ["definition-resolves", unchanged, (input, supplied) => { supplied.context.definitionExists = selected => selected !== definitions.layout; }, "The metadata declaration must exist in the supplied definition inventory."],
    ["cross-owner-qualified", unchanged, (input, supplied) => { supplied.metadataRows.get(definitions.layout).kind = "memory-field"; }, "The metadata kind must belong to the same declaration and complete binding environment."],
    ["type-resolves", unchanged, (input, supplied) => { supplied.types.terms = []; }, "A layout source type must exist in the supplied canonical type table."],
    ["occurrence-resolves", unchanged, (input, supplied) => { supplied.context.nodeExists = () => false; }, "Every layout occurrence must retain its original qualified source identity."],
    ["layout-id-dense", input => { input.layouts.push({ ...clone(input.layouts[0]), id: 1 }); }, input => { input.layouts[1].id = 9; }, "Layout IDs must equal their dense arena positions."],
    ["field-id-dense", (input, supplied) => { withField(input, supplied); input.layouts[1].fields = []; }, input => { input.fields[0].id = 9; }, "Memory-field IDs must equal their dense arena positions."],
    ["root-resolves", unchanged, input => { input.root = 99; }, "The metadata root must resolve in its own selected layout or field arena."],
    ["layout-element-precedes", withArray, input => { input.layouts[1].element = 99; }, "An array element must reference an existing earlier layout."],
    ["layout-fields-resolve", withField, input => { input.layouts[1].fields = [99]; }, "A value layout must retain each selected physical field exactly once."],
    ["layout-size-exact", unchanged, input => { input.layouts[0].byteSize = 7n; }, "Layout size must equal its finalized authored value."],
    ["layout-alignment-valid", unchanged, input => { input.layouts[0].byteAlignment = 4n; }, "Layout alignment must equal its finalized authored value."],
    ["layout-stride-exact", unchanged, input => { input.layouts[0].stride = 16n; }, "Layout stride must equal its finalized authored value."],
    ["field-offset-exact", withField, input => { input.fields[0].byteOffset = 8n; }, "A field offset must equal its finalized authored value."],
    ["field-alignment-valid", withField, input => { input.fields[0].byteAlignment = 4n; }, "A field alignment must equal its finalized authored value."],
    ["selected-declarations-order", (input, supplied) => { withField(input, supplied); input.fields[0].member.selectedDeclarations.push(definitions.other);
    }, input => { input.fields[0].member.selectedDeclarations.reverse(); },
      "Selected field declarations must be distinct and ordered by identity."],
    ["member-correspondence-exact", withField, input => { input.fields[0].member.primary = definitions.other; }, "A field retains its complete selected member group, primary and value correspondence."],
    ["data-layout-reference-resolves", unchanged, (input, supplied) => { supplied.metadataRows.set(definitions.abi64, null); }, "Every layout must name an actual finalized data-layout declaration."],
    ["array-extent-exact", withArray, input => { input.layouts[1].runtimeBase = "number"; }, "An array retains its exact fixed extent, runtime base and selected element type."],
    ["layout-geometry-consistent", (input, supplied) => { withField(input, supplied); input.fields.push(memoryField(1, definitions.other)); supplied.scopeRows.metadata.push(emptyScope()); },
      input => { input.layouts[1].fields.push(1); }, "Distinct nonempty physical fields must not overlap."],
  ];
  for (const [rule, prepare, amend, message] of metadataCases) await metadataOpposite(rule, prepare, amend,
    [...(rule === "layout-fields-resolve" || rule === "layout-geometry-consistent" ? [violation("layout-fields-resolve", metadataSite(), "A value layout retains its complete finalized physical field vector in authored order.")] : []),
      violation(rule, metadataSite(), message), ...(rule === "layout-id-dense"
        ? [violation("cross-owner-qualified", metadataSite(), "A layout retains its actual finalized row and local identity in the selected metadata.")]
        : rule === "field-id-dense" ? [violation("cross-owner-qualified", metadataSite(), "A field retains its actual finalized row and local identity in the selected metadata.")] : []), ...(rule === "selected-declarations-order"
        ? [violation("member-correspondence-exact", metadataSite(), "A field retains its complete selected member group, primary and value correspondence.")] : [])]);
  const mappedField = (input, supplied) => {
    withField(input, supplied);
    const field = input.fields[0]; field.member.primary = null; field.member.selectedDeclarations = [];
    field.member.origins = [{ kind: "mapped", owner: itemRef(definitions.layout), key: { kind: "text", value: "value" } }];
  };
  await metadataOpposite("a genuine mapped field retains its known empty declaration group", mappedField,
    input => { input.fields[0].member.key = { kind: "text", value: "different-field" }; },
    [violation("member-correspondence-exact", metadataSite(), "A field retains its complete selected member group, primary and value correspondence.")]);
  await metadataOpposite("self-consistent field data cannot replace the finalized captured selection", withField,
    input => { input.fields[0].member.origins = [{ kind: "class-prototype", owner: definitions.other }]; },
    [violation("member-correspondence-exact", metadataSite(), "A field retains its complete selected member group, primary and value correspondence.")]);
  for (const symbol of ["global-this", "undefined"])
    await metadataOpposite(`intrinsic ${symbol} provenance does not authorize a different physical field`, withField,
      input => { input.fields[0].member.origins = [{ kind: "intrinsic", symbol }]; },
      [violation("member-correspondence-exact", metadataSite(), "A field retains its complete selected member group, primary and value correspondence.")]);
  for (const key of [{ kind: "text", value: "other" },
    { kind: "number", value: { numerator: 1n, denominator: 1n, negativeZero: false } },
    { kind: "symbol", declaration: definitions.other }])
    await metadataOpposite(`a physical field retains the actual selected ${key.kind} key`, withField,
      input => { input.fields[0].member.key = key; },
      [violation("member-correspondence-exact", metadataSite(), "A field retains its complete selected member group, primary and value correspondence.")]);
  await metadataOpposite("finalized physical fields cannot disappear", withField, input => { input.layouts[1].fields = []; },
    [violation("layout-fields-resolve", metadataSite(), "A value layout retains its complete finalized physical field vector in authored order.")]);
  await metadataOpposite("finalized array cannot be relabelled as an opaque value", withArray, input => {
    const current = input.layouts[1];
    input.layouts[1] = { id: current.id, occurrence: current.occurrence, source: current.source, dataLayout: current.dataLayout,
      byteSize: current.byteSize, byteAlignment: current.byteAlignment, stride: current.stride, kind: "value", fields: [] };
  }, [violation("layout-geometry-consistent", metadataSite(), "A layout retains its actual finalized value or array shape.")]);
  for (const width of [32, 64]) await metadataOpposite(`selected ${width}-bit address domain exactly at and one beyond`, input => {
    input.layouts[0].dataLayout = definitions[`abi${width}`];
    input.layouts[0].byteSize = (1n << BigInt(width)) - 1n;
    input.layouts[0].byteAlignment = 1n; input.layouts[0].stride = input.layouts[0].byteSize;
  }, input => { input.layouts[0].byteSize += 1n; input.layouts[0].stride += 1n; }, [
    violation("layout-size-exact", metadataSite(), "The exact layout size must fit the selected ABI address domain."),
    violation("layout-stride-exact", metadataSite(), "The exact stride must contain the value, preserve alignment and fit the selected ABI."),
    violation("layout-size-exact", metadataSite(), "Layout size must equal its finalized authored value."),
    violation("layout-stride-exact", metadataSite(), "Layout stride must equal its finalized authored value."),
  ]);
  await metadataOpposite("alignment cannot be zero", unchanged, input => { input.layouts[0].byteAlignment = 0n; }, [
    violation("layout-alignment-valid", metadataSite(), "Layout alignment must be an exact positive power of two in the selected ABI."),
    violation("layout-alignment-valid", metadataSite(), "Layout alignment must equal its finalized authored value."),
  ]);
  await metadataOpposite("stride must contain the value", unchanged, input => { input.layouts[0].stride = 0n; }, [
    violation("layout-stride-exact", metadataSite(), "The exact stride must contain the value, preserve alignment and fit the selected ABI."),
    violation("layout-stride-exact", metadataSite(), "Layout stride must equal its finalized authored value."),
  ]);
  await metadataOpposite("negative array length is not an empty exact extent", withArray,
    input => { input.layouts[1].length = -1n; },
    [violation("array-extent-exact", metadataSite(), "An array retains its exact fixed extent, runtime base and selected element type.")]);
  await metadataOpposite("nonempty array geometry cannot borrow a zero-length layout", withArray,
    input => { input.layouts[1].length = 1n; }, [
      violation("array-extent-exact", metadataSite(), "An array retains its exact fixed extent, runtime base and selected element type."),
      violation("layout-geometry-consistent", metadataSite(), "Array size and alignment must contain every selected element at its exact stride."),
    ]);
  await metadataOpposite("an array retains its element ABI identity", withArray,
    input => { input.layouts[1].dataLayout = definitions.abi32; }, [
      violation("cross-owner-qualified", metadataSite(), "A layout cannot borrow another source type or ABI identity."),
      violation("data-layout-reference-resolves", metadataSite(), "An array and its selected element must retain the same ABI declaration."),
    ]);
  await metadataOpposite("a field retains its child ABI identity", withField,
    input => { input.layouts[0].dataLayout = definitions.abi32; }, [
      violation("cross-owner-qualified", metadataSite(), "A layout cannot borrow another source type or ABI identity."),
      violation("data-layout-reference-resolves", metadataSite(), "A physical field cannot select a child from a different ABI declaration."),
    ]);
  await metadataOpposite("negative field offset remains an exact signed bigint defect", withField, input => { input.fields[0].byteOffset = -8n; }, [
    violation("layout-geometry-consistent", metadataSite(), "A field extent and selected alignment must fit the containing layout."),
    violation("field-offset-exact", metadataSite(), "A field offset must be an exact nonnegative integer."),
    violation("field-offset-exact", metadataSite(), "A field offset must equal its finalized authored value."),
  ]);
  for (const [name, amend] of [
    ["unresolved", (input, supplied) => { supplied.metadataRows.set(definitions.abi64, null); }],
    ["a different record kind", (input, supplied) => { supplied.metadataRows.set(definitions.abi64, metadata()); }],
    ["a different declaration", (input, supplied) => { supplied.metadataRows.get(definitions.abi64).key.definition = definitions.abi32; }],
    ["a different fingerprint", (input, supplied) => { supplied.metadataRows.get(definitions.abi64).fingerprint = "other"; }],
    ["a different byte order", (input, supplied) => { supplied.metadataRows.get(definitions.abi64).byteOrder = "big"; }],
    ["a different address width", (input, supplied) => { supplied.metadataRows.get(definitions.abi64).addressWidth = 32; }],
  ]) await suite.test(`the genuine ABI reader distinguishes ${name}`, () => {
    const supplied = setup(); const input = abi(64);
    equal(completeVerification(product.verifyMetadata(input, supplied.context, verificationAccount())), [], "complete actual ABI positive");
    amend(input, supplied);
    verificationStops(account => product.verifyMetadata(input, supplied.context, account));
    equal(completeVerification(product.verifyMetadata(input, supplied.context, verificationAccount())), [violation("data-layout-reference-resolves", { kind: "metadata", metadata: input.key },
      "The data-layout record must retain its selected ABI identity and descriptor.")], `complete ABI ${name} vector`);
  });
  await suite.test("a data-layout source occurrence is a genuine reader boundary", () => {
    const supplied = setup(); const input = abi(64);
    equal(completeVerification(product.verifyMetadata(input, supplied.context, verificationAccount())), [], "complete actual ABI source positive");
    input.occurrence.value.node = 99;
    verificationStops(account => product.verifyMetadata(input, supplied.context, account));
    equal(completeVerification(product.verifyMetadata(input, supplied.context, verificationAccount())), [violation("occurrence-resolves", { kind: "metadata", metadata: input.key },
      "The data-layout occurrence must retain its original qualified source identity.")], "complete ABI source vector");
  });
  for (const [name, field, value, expected] of [
    ["negative size", "byteSize", -1n, [
      ["layout-size-exact", "The exact layout size must fit the selected ABI address domain."],
      ["layout-size-exact", "Layout size must equal its finalized authored value."],
    ]],
    ["negative stride", "stride", -1n, [
      ["layout-stride-exact", "The exact stride must contain the value, preserve alignment and fit the selected ABI."],
      ["layout-stride-exact", "Layout stride must equal its finalized authored value."],
    ]],
    ["non-power-of-two alignment", "byteAlignment", 3n, [
      ["layout-alignment-valid", "Layout alignment must be an exact positive power of two in the selected ABI."],
      ["layout-stride-exact", "The exact stride must contain the value, preserve alignment and fit the selected ABI."],
      ["layout-alignment-valid", "Layout alignment must equal its finalized authored value."],
    ]],
    ["out-of-domain alignment", "byteAlignment", 1n << 64n, [
      ["layout-alignment-valid", "Layout alignment must be an exact positive power of two in the selected ABI."],
      ["layout-stride-exact", "The exact stride must contain the value, preserve alignment and fit the selected ABI."],
      ["layout-alignment-valid", "Layout alignment must equal its finalized authored value."],
    ]],
  ]) await metadataOpposite(`exact geometry retains ${name}`, unchanged, input => { input.layouts[0][field] = value; },
    expected.map(([rule, message]) => violation(rule, metadataSite(), message)));
  for (const field of ["occurrence", "selector", "selection"]) await metadataOpposite(`physical ${field} retains its actual item occurrence`, withField,
    input => { input.fields[0][field].value.node = 99; },
    [violation("occurrence-resolves", metadataSite(), "A field retains its actual authored occurrence, selector and selection.")]);
  await metadataOpposite("a duplicate physical row does not borrow its first occurrence's coverage", withField,
    input => { input.layouts[1].fields.push(0); }, [
      violation("layout-fields-resolve", metadataSite(), "A value layout retains its complete finalized physical field vector in authored order."),
      violation("layout-fields-resolve", metadataSite(), "A value layout must retain each selected physical field exactly once."),
    ]);
  await metadataOpposite("a resolving self element still violates earlier-layout and type correspondence", withArray,
    input => { input.layouts[1].element = 1; }, [
      violation("layout-element-precedes", metadataSite(), "An array element must reference an existing earlier layout."),
      violation("array-extent-exact", metadataSite(), "An array retains its exact fixed extent, runtime base and selected element type."),
    ]);
  await metadataOpposite("a missing field child retains all owning-layer violations", withField,
    input => { input.fields[0].layout = 99; }, [
      violation("layout-fields-resolve", metadataSite(), "A physical field must name an existing earlier child layout."),
      violation("layout-fields-resolve", metadataSite(), "Every field must reference an existing selected child layout."),
      violation("cross-owner-qualified", metadataSite(), "A field cannot borrow another owner, value type or selected child layout."),
    ]);
  await metadataOpposite("a self field child is not an earlier physical layout", withField,
    input => { input.fields[0].layout = 1; }, [
      violation("layout-fields-resolve", metadataSite(), "A physical field must name an existing earlier child layout."),
      violation("member-correspondence-exact", metadataSite(), "A field's value type must equal its selected child layout source type."),
      violation("cross-owner-qualified", metadataSite(), "A field cannot borrow another owner, value type or selected child layout."),
    ]);
  await metadataOpposite("zero field alignment is not merely a finalized-value difference", withField,
    input => { input.fields[0].byteAlignment = 0n; }, [
      violation("layout-geometry-consistent", metadataSite(), "A field extent and selected alignment must fit the containing layout."),
      violation("field-alignment-valid", metadataSite(), "A field offset must preserve its selected positive power-of-two alignment."),
      violation("field-alignment-valid", metadataSite(), "A field alignment must equal its finalized authored value."),
    ]);
  await metadataOpposite("physical member origins retain genuine declaration evidence without runtime decisions", withField,
    input => { input.fields[0].member.origins[0].declaration = definitions.missing; }, [
      violation("member-correspondence-exact", metadataSite(), "A field retains its complete selected member group, primary and value correspondence."),
      violation("member-correspondence-exact", metadataSite(), "A selected member origin retains its actual declaration."),
    ]);
  await metadataOpposite("physical member primary retains its actual selected declaration", withField,
    input => { input.fields[0].member.primary = null; }, [
      violation("member-correspondence-exact", metadataSite(), "A field retains its complete selected member group, primary and value correspondence."),
    ]);
  await metadataOpposite("bindings-complete", (input, supplied) => {
    supplied.context.bindingScopeOf = () => ({ ...emptyScope(), classParameters: [parameterDef(definitions.layout, 0)] });
  }, input => { input.key.bindings = { kind: "instantiated", bindings: emptyBindings() }; }, [
    violation("cross-owner-qualified", { kind: "metadata", metadata: { definition: definitions.layout, bindings: { kind: "instantiated", bindings: emptyBindings() } } },
      "The metadata kind must belong to the same declaration and complete binding environment."),
    violation("bindings-complete", { kind: "metadata", metadata: { definition: definitions.layout, bindings: { kind: "instantiated", bindings: emptyBindings() } } },
      "A binding vector retains every expected class, method, captured and self binding in canonical owner order."),
  ]);

  const factTransport = async (name, path, needle, row, authored) => {
    const input = emptyFacts(); put(input, path, [row]);
    await textCase(name, input, emptyFactsText.replace(needle, `${needle.slice(0, -2)}${arrayText([authored])}`), product.printFacts, product.parseFacts);
  };
  await factTransport("live segment transport", ["liveness", "locals"], "locals=[]", { local: 0, segments: [{ block: 0, first: 0, last: 1 }] },
    `LocalLiveRange(local=l:0, segments=${arrayText(["LiveSegment(block=b:0, first=0, last=1)"])})`);
  for (const addressTaken of [false, true]) await factTransport(`binding storage addressTaken ${addressTaken}`, ["liveness", "bindings"], "bindings=[]", { local: 0, addressTaken, captured: true },
    `BindingStorageFact(local=l:0, addressTaken=${addressTaken}, captured=true)`);
  for (const exit of ["onReturn", "onUnwind"]) {
    const input = emptyFacts(); input.origins.exitContents[exit] = [{ target: 0, value: 1 }];
    const field = `${exit}=[]`;
    await textCase(`exit contents ${exit} transport`, input, emptyFactsText.replace(field, `${exit}=${arrayText(["SummaryWrite(target=cell:0, value=origins:1)"])}`), product.printFacts, product.parseFacts);
  }
  await factTransport("qualified live capture transport", ["liveness", "captures"], "captures=[]", { local: { body: otherBody, local: 0 }, reads: true, writes: true },
    `CaptureFact(local=LocalRef(body=body:"${otherBody}", local=l:0), reads=true, writes=true)`);
  const refinementRows = [
    [{ node: 1, guards: [2], kind: "proven" }, `proven(node=n:1, guards=${arrayText(["n:2"])})`],
    [{ node: 1, guards: [], kind: "unproven", reason: { kind: "guard-not-proven", detail: "unknown" } }, 'unproven(node=n:1, guards=[], reason=guard-not-proven(detail="unknown"))'],
    [{ node: 1, guards: [2], kind: "unproven", reason: { kind: "invalidated", sites: [{ kind: "write", at: nodeRef(3) }, { kind: "call", at: nodeRef(4) }] } },
      `unproven(node=n:1, guards=${arrayText(["n:2"])}, reason=invalidated(sites=${arrayText([`write(at=${nodeText(3)})`, `call(at=${nodeText(4)})`])}))`],
  ];
  for (const [row, authored] of refinementRows) await factTransport(`refinement transport ${row.kind} ${row.reason?.kind ?? "complete"}`, ["refinements", "refinements"], "refinements=[]", row, authored);
  await factTransport("exact interval transport beyond the JS integer cap", ["refinements", "integers"], "integers=[]", { node: 1, range: { minimum: -9007199254740993n, maximum: 9007199254740993n }, nonnegative: false },
    "IntegerFact(node=n:1, range=IntegerRange(minimum=-9007199254740993n, maximum=9007199254740993n), nonnegative=false)");
  const loopRecord = { statement: 1, counterDeclaration: 3, start: nodeRef(5), bound: 9, body: 12, direction: "ascending", comparison: "exclusive-upper-bound", step: 1 };
  const loopText = `CountedLoopFact(statement=n:1, counterDeclaration=n:3, start=${nodeText(5)}, bound=n:9, body=n:12, direction="ascending", comparison="exclusive-upper-bound", step=1)`;
  await factTransport("all five counted-loop endpoints transport", ["refinements", "countedLoops"], "countedLoops=[]", loopRecord, loopText);
  await suite.test("a counted-loop start cannot decode without its owning body", () => {
    const bareStart = loopText.replace(nodeText(5), "n:5");
    const text = emptyFactsText.replace("countedLoops=[]", `countedLoops=${arrayText([bareStart])}`);
    assert.equal(product.parseFacts(text).kind, "invalid-text");
  });
  await suite.test("literal numeric unions reject other well-formed numbers at their own field", () => {
    const text = emptyFactsText.replace("countedLoops=[]", `countedLoops=${arrayText([loopText.replace("step=1", "step=0")])}`);
    const offset = text.indexOf("step=0") + 5; const before = text.slice(0, offset).split("\n");
    malformed(product.parseFacts, text, offset, ["1"], "0", "counted-loop step is literal one", before.length, before.at(-1).length + 1);
    const wrongWidth = abiText(64).replace("addressWidth=64", "addressWidth=NaN");
    malformed(product.parseMetadata, wrongWidth, wrongWidth.indexOf("NaN"), ["32", "64"], "NaN", "ABI width literal union");
  });
  await factTransport("point-place origins transport", ["origins", "points"], "points=[]", { point: { block: 0, statement: null }, place: 0, origins: 1 },
    "PointPlaceOrigins(point=MirPoint(block=b:0, statement=null), place=p:0, origins=origins:1)");
  await factTransport("read origins transport", ["origins", "reads"], "OriginFacts(points=[], reads=[]", { node: 1, place: 0, origins: 1 },
    "ReadOriginsFact(node=n:1, place=p:0, origins=origins:1)");
  for (const role of ["input", "value", "member", "return", "receiver"]) await factTransport(`subject origins ${role}`, ["origins", "subjects"], "subjects=[]", { node: 1, role, path: 0, origins: 1 },
    `SubjectOriginsFact(node=n:1, role="${role}", path=path:0, origins=origins:1)`);
  for (const operation of ["initialization", "mutation"]) for (const destination of ["binding", "member", "element", "pointer"]) {
    const row = { point: { block: 0, statement: null }, node: 1, operation, destination, targets: [0], owner: 0, values: [{ source: nodeRef(2), origins: 1, reason: { kind: "value-source-unproven", detail: "unknown" } },
      { source: null, origins: 0, reason: null }], boundaries: [0] };
    const authored = `WriteFact(point=MirPoint(block=b:0, statement=null), node=n:1, operation="${operation}", destination="${destination}", targets=${arrayText(["bound:0"])}, owner=bound:0, values=${arrayText([
      `WrittenOrigins(source=${nodeText(2)}, origins=origins:1, reason=value-source-unproven(detail="unknown"))`, "WrittenOrigins(source=null, origins=origins:0, reason=null)",
    ])}, boundaries=${arrayText(["boundary:0"])})`;
    await factTransport(`complete write transport ${operation}/${destination}`, ["origins", "writes"], "writes=[]", row, authored);
  }
  const escapeRows = [
    [{ kind: "return" }, "return()"], [{ kind: "throw" }, "throw()"],
    [{ kind: "shared", definition: definitions.f, path: 0 }, `shared(definition=def:"${definitions.f}", path=path:0)`],
    [{ kind: "parameter", index: 0, path: 0 }, "parameter(index=0, path=path:0)"], [{ kind: "receiver", path: 0 }, "receiver(path=path:0)"],
    [{ kind: "capture", index: 0, path: null }, "capture(index=0, path=null)"],
    [{ kind: "callback", at: { kind: "node", node: { kind: "body", value: nodeRef(2) } } }, `callback(at=node(node=body(value=${nodeText(2)})))`],
    [{ kind: "suspension", at: { kind: "declared", identity: libraryIdentity, site: 0 } }, `suspension(at=declared(identity=${libraryText}, site=0))`],
    [{ kind: "external", boundary: 0 }, "external(boundary=boundary:0)"],
  ];
  for (const [target, authored] of escapeRows) await factTransport(`escape transport ${target.kind}`, ["origins", "escapes"], "escapes=[]", { point: { block: 0, statement: null }, node: 1, producer: 0, target },
    `EscapeFact(point=MirPoint(block=b:0, statement=null), node=n:1, producer=producer:0, target=${authored})`);

  const endpointText = role => `HirCallableEndpoint(declaration=def:"${definitions.callee}", role="${role}", signature=sig:1, body=null)`;
  const argumentText = (index, parameter) => `provided(parameter=def:"${parameter}", parameterIndex=${index}, formal=ProducerRef(owner=summary(key=${calleeSummaryText}), producer=producer:${index}), authoredIndex=${index}, repeated=false, passing="by-value", actual=origins:0, projection=null)`;
  const applicationText = `ApplicationDecision(candidate=0, advertised=${endpointText("advertised")}, api=${endpointText("api-signature")}, bindings=${bindingsText}, implementationBindings=${bindingsText}, parameters=${arrayText([
    'argument(parameter=0, argument=0, component=null, passing="by-value")', 'argument(parameter=1, argument=1, component=null, passing="by-value")',
  ])}, completion=CompletionEndpoint(signature=sig:1, completion=t:1, yielded=null, sent=null), result=t:1, activation=null)`;
  const resolvedText = `ResolvedCallee(decision=${applicationText}, activation=null)`;
  const accessorText = `TirAccessorApplication(signature=sig:1, bindings=${bindingsText})`;
  for (const passing of ["by-value", "byref-readonly", "byref-readwrite", "byref-writeonly-must-init", "borrow-shared", "borrow-mut", "move"]) {
    const input = bodyFacts(); invocationFixture(input, setup());
    const row = input.origins.invocations[0];
    for (const argument of row.alternatives[0].arguments) argument.passing = passing;
    for (const mapping of row.alternatives[0].resolution.decision.parameters) mapping.passing = passing;
    const callee = resolvedText.replaceAll('passing="by-value"', `passing="${passing}"`);
    const argumentsText = [argumentText(0, definitions.parameter), argumentText(1, definitions.capture)].map(text => text.replace('passing="by-value"', `passing="${passing}"`));
    await factTransport(`all declared passing-mode wire values ${passing}`, ["origins", "invocations"], "invocations=[]", row,
      `call(node=n:1, point=MirPoint(block=b:0, statement=null), alternatives=${arrayText([`InvocationAlternative(resolution=${callee}, context=context:0, arguments=${arrayText(argumentsText)}, result=origins:0, thrown=origins:0, summary=${calleeSummaryText})`])}, boundaries=[])`);
  }
  for (const kind of ["default", "omitted"]) {
    const input = bodyFacts(); invocationFixture(input, setup());
    const row = input.origins.invocations[0]; const alternative = row.alternatives[0];
    const { parameter, parameterIndex, formal } = alternative.arguments[1];
    alternative.arguments[1] = { kind: "omitted", parameter, parameterIndex, formal };
    alternative.resolution.decision.parameters[1] = kind === "default" ? { kind, parameter: 1, initializer: body } : { kind, parameter: 1, type: 1 };
    const authoredMapping = kind === "default" ? `default(parameter=1, initializer=body:"${body}")` : "omitted(parameter=1, type=t:1)";
    const callee = resolvedText.replace('argument(parameter=1, argument=1, component=null, passing="by-value")', authoredMapping);
    await factTransport(`omitted transport retains ${kind} disposition without any authored operand`, ["origins", "invocations"], "invocations=[]", row,
      `call(node=n:1, point=MirPoint(block=b:0, statement=null), alternatives=${arrayText([`InvocationAlternative(resolution=${callee}, context=context:0, arguments=${arrayText([
        argumentText(0, definitions.parameter), `omitted(parameter=def:"${definitions.capture}", parameterIndex=1, formal=ProducerRef(owner=summary(key=${calleeSummaryText}), producer=producer:1))`,
      ])}, result=origins:0, thrown=origins:0, summary=${calleeSummaryText})`])}, boundaries=[])`);
  }
  {
    const input = bodyFacts(); const supplied = setup(); restFixture("dynamic", input, supplied);
    const row = input.origins.invocations[0];
    const callee = resolvedText.replace(`parameters=${arrayText([
      'argument(parameter=0, argument=0, component=null, passing="by-value")', 'argument(parameter=1, argument=1, component=null, passing="by-value")',
    ])}`, `parameters=${arrayText([`rest(parameter=0, arguments=${arrayText(["0"])}, passing="by-value")`])}`);
    const authored = argumentText(0, definitions.parameter).replace("repeated=false", "repeated=true").replace("projection=null", "projection=path:2");
    await factTransport("symbolic repeated sequence remains one explicit transport", ["origins", "invocations"], "invocations=[]", row,
      `call(node=n:1, point=MirPoint(block=b:0, statement=null), alternatives=${arrayText([`InvocationAlternative(resolution=${callee}, context=context:0, arguments=${arrayText([authored])}, result=origins:0, thrown=origins:0, summary=${calleeSummaryText})`])}, boundaries=[])`);
  }
  await suite.test("an accessor rejects its null binding environment and an ordinary application at the exact field", () => {
    const decision = `MemberSelection(decision=MemberDecision(key=text(value="value"), origins=${arrayText([`declared(declaration=def:"${definitions.field}")`])}, selectedDeclarations=${arrayText([`def:"${definitions.field}"`])}, primary=def:"${definitions.field}", read=t:0, write=t:0, getter=null, setter=null, bindings=${bindingsText}, location=data(check=none(), receiver="in-place")), getter=${accessorText}, setter=null)`;
    const expected = emptyFactsText.replace("projections=[]", `projections=${arrayText([
      `ProjectionPath(id=path:0, parent=null, projection=field(member=${decision}))`,
    ])}`);
    const accessor = expected.indexOf(accessorText);
    const invalid = expected.replace(accessorText, accessorText.replace(`bindings=${bindingsText}`, "bindings=null"));
    const offset = invalid.indexOf("bindings=null", accessor) + "bindings=".length;
    const before = invalid.slice(0, offset).split("\n");
    malformed(product.parseFacts, invalid, offset, ["BindingVector"], "null", "null API environment", before.length, before.at(-1).length + 1);
    const ordinary = expected.replace(accessorText, resolvedText);
    const position = ordinary.slice(0, accessor).split("\n");
    malformed(product.parseFacts, ordinary, accessor, ["TirAccessorApplication"], "ResolvedCallee", "ordinary application in an accessor role",
      position.length, position.at(-1).length + 1);
  });
  await suite.test("an accessor that states its own list of captured locals is rejected at that field", () => {
    const decision = `MemberSelection(decision=MemberDecision(key=text(value="value"), origins=${arrayText([`declared(declaration=def:"${definitions.field}")`])}, selectedDeclarations=${arrayText([`def:"${definitions.field}"`])}, primary=def:"${definitions.field}", read=t:0, write=t:0, getter=null, setter=null, bindings=${bindingsText}, location=data(check=none(), receiver="in-place")), getter=${accessorText}, setter=null)`;
    const text = emptyFactsText.replace("projections=[]", `projections=${arrayText([`ProjectionPath(id=path:0, parent=null, projection=field(member=${decision}))`])}`);
    const end = text.indexOf(accessorText) + accessorText.length - 1;
    for (const [field, value] of [["captures", "[]"], ["activation", "null"]]) {
      const earlier = `${text.slice(0, end)}, ${field}=${value}${text.slice(end)}`;
      const offset = end + 2;
      const before = earlier.slice(0, offset).split("\n");
      malformed(product.parseFacts, earlier, offset, ["end of record"], field, "a static accessor arm cannot name runtime evidence", before.length, before.at(-1).length + 1);
    }
  });
  await suite.test("an unknown value and a missing last field are rejected at the location or accessor binding field", () => {
    const getter = `TirAccessorApplication(signature=sig:1, bindings=${fullBindingsText})`;
    const decision = `MemberSelection(decision=MemberDecision(key=text(value="value"), origins=${arrayText([`declared(declaration=def:"${definitions.field}")`])}, selectedDeclarations=${arrayText([`def:"${definitions.field}"`])}, primary=def:"${definitions.field}", read=t:0, write=t:0, getter=null, setter=null, bindings=${bindingsText}, location=data(check=required(failure="unwind"), receiver="by-reference")), getter=${getter}, setter=null)`;
    const text = emptyFactsText.replace("projections=[]", `projections=${arrayText([`ProjectionPath(id=path:0, parent=null, projection=field(member=${decision}))`])}`);
    const refused = (changed, offset, expected, found, label) => {
      const before = changed.slice(0, offset).split("\n");
      malformed(product.parseFacts, changed, offset, expected, found, label, before.length, before.at(-1).length + 1);
    };
    for (const [slot, unknown, values, found] of [
      ['location=data(check=required(failure="unwind"), receiver="by-reference")', "proved()", ["data", "static", "method", "accessor"], "proved"],
      [`bindings=${fullBindingsText}`, "unqualified()", ["BindingVector"], "unqualified"],
    ]) {
      const start = text.indexOf(slot);
      equal(start >= 0 && text.indexOf(slot, start + 1) === -1, true, `${slot} is stated once`);
      equal(text.slice(start - 2, start) === ", " && text[start + slot.length] === ")", true, `${slot} is the last field of its record`);
      const value = start + slot.indexOf("=") + 1;
      refused(text.slice(0, value) + unknown + text.slice(start + slot.length), value, values, found, `unknown value of ${slot}`);
      refused(text.slice(0, start - 2) + text.slice(start + slot.length), start - 2, [slot.slice(0, slot.indexOf("="))], ")", `missing ${slot}`);
    }
    const check = text.indexOf('check=required(failure="unwind")') + "check=".length;
    refused(text.replace('check=required(failure="unwind")', "check=proved()"), check, ["none", "required"], "proved", "unknown check");
    refused(text.replace('required(failure="unwind")', 'required(failure="none")'), check + "required(failure=".length, ['"unwind"', '"abort"'], '"none"', "a required check cannot fail by none");
    const receiver = text.indexOf('receiver="by-reference"') + "receiver=".length;
    refused(text.replace('receiver="by-reference"', 'receiver="proved"'), receiver, ['"in-place"', '"by-reference"'], '"proved"', "unknown receiver");
  });
  for (const activation of ["at-creation", "when-first-driven"]) {
    const input = bodyFacts(); invocationFixture(input, setup());
    const row = input.origins.invocations[0]; row.alternatives[0].resolution.decision.activation = activation;
    await factTransport(`handle activation transport ${activation}`, ["origins", "invocations"], "invocations=[]", row,
      `call(node=n:1, point=MirPoint(block=b:0, statement=null), alternatives=${arrayText([`InvocationAlternative(resolution=${resolvedText.replace("result=t:1, activation=null", `result=t:1, activation="${activation}"`)}, context=context:0, arguments=${arrayText([
        argumentText(0, definitions.parameter), argumentText(1, definitions.capture),
      ])}, result=origins:0, thrown=origins:0, summary=${calleeSummaryText})`])}, boundaries=[])`);
  }
  for (const kind of ["call", "construct", "getter", "setter", "native-callback"]) {
    const input = bodyFacts(); const supplied = setup(); invocationFixture(input, supplied);
    const row = input.origins.invocations[0]; row.kind = kind;
    await factTransport(`invocation transport ${kind}`, ["origins", "invocations"], "invocations=[]", row,
      `${kind}(node=n:1, point=MirPoint(block=b:0, statement=null), alternatives=${arrayText([`InvocationAlternative(resolution=${resolvedText}, context=context:0, arguments=${arrayText([
        argumentText(0, definitions.parameter), argumentText(1, definitions.capture),
      ])}, result=origins:0, thrown=origins:0, summary=${calleeSummaryText})`])}, boundaries=[])`);
  }
  for (const [mapping, authored] of [[{ kind: "default", parameter: 0, initializer: body }, `default(parameter=0, initializer=body:"${body}")`],
    [{ kind: "omitted", parameter: 0, type: 1 }, "omitted(parameter=0, type=t:1)"],
    [{ kind: "rest", parameter: 0, arguments: [0, 1], passing: "move" }, `rest(parameter=0, arguments=${arrayText(["0", "1"])}, passing="move")`],
    [{ kind: "argument", parameter: 0, argument: 0, component: 1, passing: "borrow-shared" }, 'argument(parameter=0, argument=0, component=1, passing="borrow-shared")']]) {
    const input = bodyFacts(); invocationFixture(input, setup());
    const row = input.origins.invocations[0].alternatives[0].resolution;
    row.decision.parameters = [mapping]; row.decision.implementationBindings = fullBindings;
    row.decision.completion.yielded = 0; row.decision.completion.sent = 1;
    row.activation = { body, bindings: { kind: "instantiated", bindings: fullBindings } };
    const application = applicationText.replace(`implementationBindings=${bindingsText}`, `implementationBindings=${fullBindingsText}`)
      .replace(`parameters=${arrayText(['argument(parameter=0, argument=0, component=null, passing="by-value")', 'argument(parameter=1, argument=1, component=null, passing="by-value")'])}`, `parameters=${arrayText([authored])}`)
      .replace("yielded=null, sent=null", "yielded=t:0, sent=t:1");
    const resolved = `ResolvedCallee(decision=${application}, activation=BodyInstance(body=body:"${body}", bindings=instantiated(bindings=${fullBindingsText})))`;
    await factTransport(`ordinary invocation retains complete ${mapping.kind} argument transport`, ["origins", "invocations"], "invocations=[]",
      input.origins.invocations[0], `call(node=n:1, point=MirPoint(block=b:0, statement=null), alternatives=${arrayText([
        `InvocationAlternative(resolution=${resolved}, context=context:0, arguments=${arrayText([argumentText(0, definitions.parameter), argumentText(1, definitions.capture)])}, result=origins:0, thrown=origins:0, summary=${calleeSummaryText})`,
      ])}, boundaries=[])`);
  }
  {
    const selected = member();
    selected.decision.location = { kind: "accessor" };
    selected.decision.getter = { declaration: definitions.callee, role: "api-body", signature: 1, body };
    selected.decision.setter = { declaration: definitions.callee, role: "api-signature", signature: 1, body: null };
    selected.getter = { signature: 1, bindings: fullBindings };
    selected.setter = { signature: 1, bindings: emptyBindings() };
    const getter = `TirAccessorApplication(signature=sig:1, bindings=${fullBindingsText})`;
    const getEndpoint = `HirCallableEndpoint(declaration=def:"${definitions.callee}", role="api-body", signature=sig:1, body=body:"${body}")`;
    const decision = `MemberDecision(key=text(value="value"), origins=${arrayText([`declared(declaration=def:"${definitions.field}")`])}, selectedDeclarations=${arrayText([`def:"${definitions.field}"`])}, primary=def:"${definitions.field}", read=t:0, write=t:0, getter=${getEndpoint}, setter=${endpointText("api-signature")}, bindings=${bindingsText}, location=accessor())`;
    await arenaTextCase("selected accessor retains full bindings and its separate qualified endpoint", "projections",
      [{ id: 0, parent: null, projection: { kind: "method-value", member: selected } }],
      [`ProjectionPath(id=path:0, parent=null, projection=method-value(member=MemberSelection(decision=${decision}, getter=${getter}, setter=${accessorText})))`]);
  }
  for (const timing of ["synchronous", "deferred", "unknown"]) {
    const input = bodyFacts(); invocationFixture(input, setup()); const argument = input.origins.invocations[0].alternatives[0].arguments[0];
    const inputs = [{ kind: "argument-element", parameterIndex: 0, sourceParameterIndex: 1 }, { kind: "receiver-element", parameterIndex: 1 }, { kind: "receiver-rejection", parameterIndex: 2 }];
    await factTransport(`callback channels transport ${timing}`, ["origins", "callbacks"], "callbacks=[]", { node: 1, argument, timing, rejection: 2, inputs },
      `CallbackEntry(node=n:1, argument=${argumentText(0, definitions.parameter)}, timing="${timing}", rejection=2, inputs=${arrayText([
        "argument-element(parameterIndex=0, sourceParameterIndex=1)", "receiver-element(parameterIndex=1)", "receiver-rejection(parameterIndex=2)",
      ])})`);
  }
  await factTransport("complete bound activation transport", ["origins", "activations"], "activations=[]", { node: 1, point: { block: 0, statement: null }, activation: instance(), context: 0, caller: 1, entry: null },
    `BoundActivation(node=n:1, point=MirPoint(block=b:0, statement=null), activation=${instanceText}, context=context:0, caller=context:1, entry=null)`);
  await suite.test("CD13 a declaration target text needs a declared arm and its one field", () => {
    const closed = target => emptyFactsText.replace("closedArrays=[]",
      `closedArrays=${arrayText([`closed(node=n:1, declarations=${arrayText([target])}, references=[], literals=[], elements=[])`])}`);
    const at = (text, offset) => [text.slice(0, offset).split("\n").length, offset - text.lastIndexOf("\n", offset)];
    const unknown = closed(`binding(local=LocalRef(body=body:"${body}", local=l:0))`);
    const unknownOffset = unknown.indexOf("binding(");
    malformed(product.parseFacts, unknown, unknownOffset, ["local", "definition"], "binding", "an undeclared arm label is refused at the label with both declared arms",
      ...at(unknown, unknownOffset));
    const missing = closed("local()");
    const missingOffset = missing.indexOf("local()") + "local(".length;
    malformed(product.parseFacts, missing, missingOffset, ["local"], ")", "an arm without its field is refused at the closing parenthesis",
      ...at(missing, missingOffset));
    const former = closed(`def:"${definitions.field}"`);
    const formerOffset = former.indexOf(`def:"${definitions.field}"`, former.indexOf("declarations="));
    malformed(product.parseFacts, former, formerOffset, ["local", "definition"], "def", "the former bare definition identity is not read as a declaration target",
      ...at(former, formerOffset));
  });
  await suite.test("the removed activation definition field is not read", () => {
    const text = emptyFactsText.replace("activations=[]", `activations=${arrayText([`BoundActivation(node=n:1, point=MirPoint(block=b:0, statement=null), definition=def:"${definitions.f}", context=context:0, caller=context:1, entry=null)`])}`);
    const offset = text.indexOf("definition=def:");
    malformed(product.parseFacts, text, offset, ["activation"], "definition", "an activation text with the former definition field is refused at that field",
      2, offset - text.lastIndexOf("\n", offset));
  });
  {
    const input = bodyFacts(); invocationFixture(input, setup()); const entry = input.origins.invocations[0].alternatives[0].arguments[0];
    await factTransport("complete bound activation formal entry transport", ["origins", "activations"], "activations=[]", { node: 1, point: { block: 0, statement: null }, activation: instance(), context: 0, caller: null, entry },
      `BoundActivation(node=n:1, point=MirPoint(block=b:0, statement=null), activation=${instanceText}, context=context:0, caller=null, entry=${argumentText(0, definitions.parameter)})`);
    for (const passing of ["by-value", "byref-readonly", "byref-readwrite", "byref-writeonly-must-init", "borrow-shared", "borrow-mut", "move"]) {
      const argument = { ...entry, passing };
      await factTransport(`actual transport passing mode ${passing}`, ["origins", "callbacks"], "callbacks=[]", { node: 1, argument, timing: "unknown", rejection: null, inputs: [] },
        `CallbackEntry(node=n:1, argument=${argumentText(0, definitions.parameter).replace('passing="by-value"', `passing="${passing}"`)}, timing="unknown", rejection=null, inputs=[])`);
    }
  }
  for (const kind of ["origin", "boundary"]) await factTransport(`value frontier transport ${kind}`, ["origins", "frontiers"], "frontiers=[]", { node: 1, kind, subject: 0, context: 0 },
    `${kind}(node=n:1, subject=producer:0, context=context:0)`);
  const region = { owner: definitions.f, node: nodeRef(2), context: 0 };
  const regionText = `InstanceRegion(owner=def:"${definitions.f}", node=${nodeText(2)}, context=context:0)`;
  await factTransport("qualified instance region transport", ["origins", "instanceRegions"], "instanceRegions=[]", region, regionText);
  await factTransport("complete inherited constructor region transport", ["origins", "constructions"], "constructions=[]", { node: 1, root: nodeRef(1), allocation: nodeRef(2), implementation: definitions.f, body: instance(), regions: [region] },
    `ConstructionAlternative(node=n:1, root=${nodeText(1)}, allocation=${nodeText(2)}, implementation=def:"${definitions.f}", body=${instanceText}, regions=${arrayText([regionText])})`);
  for (const kind of ["await", "yield", "delegate"]) {
    const continuations = kind === "await" ? ["resume", "unwind"] : ["resume", "return", "unwind"];
    await factTransport(`suspension transport ${kind}`, ["suspension", "suspensions"], "suspensions=[]", { block: 2, node: 1, kind, continuations,
      values: [{ local: 0, origins: 1, retention: [{ source: 0, into: { kind: "return" } }], continuations: ["resume"] }] },
      `${kind}(block=b:2, node=n:1, continuations=${arrayText(continuations.map(role => JSON.stringify(role)))}, values=${arrayText([`SuspensionValue(local=l:0, origins=origins:1, retention=${arrayText(["RetentionFact(source=producer:0, into=return())"])}, continuations=${arrayText(['"resume"'])})`])})`);
  }

  const errorRows = [
    [{ kind: "preserved", at: nodeRef(2), owner: 1 }, `preserved(at=${nodeText(2)}, owner=origins:1)`],
    [{ kind: "invalidated", at: nodeRef(2), owner: 1, cause: "suspension" }, `invalidated(at=${nodeText(2)}, owner=origins:1, cause="suspension")`],
    [{ kind: "invalidated", at: nodeRef(2), owner: 1, cause: "overlapping-write", affected: 0 }, `invalidated(at=${nodeText(2)}, owner=origins:1, cause="overlapping-write", affected=origins:0)`],
    ...[[{ kind: "incomplete-origins", affected: 0 }, "incomplete-origins(affected=origins:0)"],
      [{ kind: "inexact-accessor-footprint" }, "inexact-accessor-footprint()"], [{ kind: "open-constructor-domain", constructor: 0 }, "open-constructor-domain(constructor=origins:0)"],
      [{ kind: "opaque-invocation-footprint", affected: 0 }, "opaque-invocation-footprint(affected=origins:0)"]].map(([reason, text]) => [
      { kind: "unproven", at: nodeRef(2), owner: 1, reason, detail: "unknown" }, `unproven(at=${nodeText(2)}, owner=origins:1, reason=${text}, detail="unknown")`,
    ]),
  ];
  for (const [row, authored] of errorRows) await factTransport(`error invalidation transport ${row.kind}/${row.reason?.kind ?? row.cause ?? "preserved"}`,
    ["errorStorage", "errors"], "errors=[]", { node: 1, origins: 1, writes: [2], retention: [], invalidations: [row] },
    `ErrorStorageFact(node=n:1, origins=origins:1, writes=${arrayText(["n:2"])}, retention=[], invalidations=${arrayText([authored])})`);
  for (const [family, operation] of [["typed-location", "allocate"], ["typed-location", "address-of"], ["typed-location", "bind-pointer"], ["typed-location", "project-pointer"], ["raw-memory", "reinterpret"]]) {
    await factOpposite(`actual pointer backing ${family}/${operation} keeps its own qualified source`, input => {
      input.pointerBacking.pointers = [{ node: 1, returned: true, origins: 1,
        producers: [{ producer: 0, operation: { family, operation, at: nodeRef(2) } }] }];
    }, input => { input.pointerBacking.pointers[0].producers[0].operation.at.body = otherBody; },
    [violation("cross-owner-qualified", nodeSite(1), "A local fact cannot borrow the same numeric node index from another body.")]);
    await factTransport(`pointer backing transport ${family}/${operation}`, ["pointerBacking", "pointers"], "pointers=[]", { node: 1, returned: true, origins: 1, producers: [{ producer: 0, operation: { family, operation, at: nodeRef(2) } }] },
      `PointerBackingFact(node=n:1, returned=true, origins=origins:1, producers=${arrayText([`PointerBackingProducer(producer=bound:0, operation=PointerBackingOperation(family="${family}", operation="${operation}", at=${nodeText(2)}))`])})`);
  }
  const layoutReference = { metadata: { definition: definitions.layout, bindings: parametric() }, layout: 0 };
  const fieldReference = { metadata: { definition: definitions.layout, bindings: parametric() }, field: 0 };
  const layoutReferenceText = `MetadataLayoutRef(metadata=${keyText("layout")}, layout=layout:0)`;
  const fieldReferenceText = `MetadataFieldRef(metadata=${keyText("layout")}, field=field:0)`;
  for (const operation of ["to-raw", "reinterpret"]) await factTransport(`raw location transport ${operation}`, ["rawLocations"], "rawLocations=[]",
    { node: 1, operation, pointee: 0, layout: layoutReference, context: 0, bindings: emptyBindings() },
    `RawLocationFact(node=n:1, operation="${operation}", pointee=t:0, layout=${layoutReferenceText}, context=context:0, bindings=${bindingsText})`);
  const boundField = node => ({ node, result: 0, owner: 3, fieldExpression: nodeRef(2), field: fieldReference, pointer: nodeRef(3), pointee: 0, context: 0, bindings: emptyBindings() });
  await factTransport("field binding retains selector pointer and full metadata identity", ["fieldBindings"], "fieldBindings=[]", boundField(1),
    `MemoryFieldBindingFact(node=n:1, result=t:0, owner=t:3, fieldExpression=${nodeText(2)}, field=${fieldReferenceText}, pointer=${nodeText(3)}, pointee=t:0, context=context:0, bindings=${bindingsText})`);
  await factTransport("record binding retains each authored field expression", ["recordBindings"], "recordBindings=[]",
    { node: 1, result: 3, layoutExpression: nodeRef(2), layout: layoutReference, context: 0, bindings: emptyBindings(), fields: [{ expression: nodeRef(3), binding: 4 }] },
    `MemoryRecordBindingFact(node=n:1, result=t:3, layoutExpression=${nodeText(2)}, layout=${layoutReferenceText}, context=context:0, bindings=${bindingsText}, fields=${arrayText([`BoundRecordField(expression=${nodeText(3)}, binding=n:4)`])})`);
  for (const [row, text] of [[{ kind: "bound", node: 1, record: 2 }, "bound(node=n:1, record=n:2)"], [{ kind: "error", node: 1 }, "error(node=n:1)"]]) {
    await factTransport(`memory inventory transport ${row.kind}`, ["memoryBindings"], "memoryBindings=[]", row, text);
  }
  for (const kind of ["not-local-element-access", "open-origin-domain", "nonlocal-or-projected-origin", "sparse-or-spread-literal", "callable-boundary", "alias-declaration-missing", "different-origin-domain", "binding-not-plain", "initialization-not-block-local", "unproven-capture", "assignment-result-exposed", "unproven-use", "no-local-allocation"]) {
    const reason = kind === "open-origin-domain" ? { kind, origins: 1 } : { kind, at: nodeRef(2) };
    await factTransport(`closed-array refusal transport ${kind}`, ["closedArrays"], "closedArrays=[]", { node: 1, kind: "unproven", reason },
      `unproven(node=n:1, reason=${kind}(${kind === "open-origin-domain" ? "origins=origins:1" : `at=${nodeText(2)}`}))`);
  }
  await factOpposite("field-bindings-order", (input, supplied) => {
    const record = metadata(); withField(record, supplied); supplied.metadataRows.set(definitions.layout, record);
    input.fieldBindings = [boundField(1), boundField(2)];
    supplied.scopeRows.body.push(emptyScope(), emptyScope());
  }, input => { input.fieldBindings.reverse(); }, [violation("field-bindings-order", nodeSite(1), orderMessage)]);

  const selectionText = (key, origins, primary = `def:"${definitions.field}"`, getter = "null", setter = "null") =>
    `MemberSelection(decision=MemberDecision(key=${key}, origins=${arrayText(origins)}, selectedDeclarations=${arrayText([`def:"${definitions.field}"`])}, primary=${primary}, read=t:0, write=t:0, getter=${getter}, setter=${setter}, bindings=${bindingsText}, location=data(check=none(), receiver="in-place")), getter=null, setter=null)`;
  await suite.test("member origin text rejects an unrecognized native symbol at its containing occurrence", () => {
    const member = selectionText('text(value="value")', ['intrinsic(symbol="invented")']);
    const row = `ProjectionPath(id=path:0, parent=null, projection=field(member=${member}))`;
    const text = emptyFactsText.replace("projections=[]", `projections=${arrayText([row])}`);
    const offset = text.indexOf("intrinsic(symbol=");
    const lines = text.slice(0, offset).split("\n");
    malformed(product.parseFacts, text, offset, ["global-this", "undefined"], "intrinsic",
      "a native symbol has only the two genuine members of the transport domain", lines.length, lines.at(-1).length + 1);
  });
  for (const [key, authored] of [[{ kind: "text", value: "value" }, 'text(value="value")'], [{ kind: "number", value: { numerator: 0n, denominator: 1n, negativeZero: true } }, "number(value=ExactRational(numerator=0n, denominator=1n, negativeZero=true))"],
    [{ kind: "symbol", declaration: definitions.field }, `symbol(declaration=def:"${definitions.field}")`]]) {
    const selected = member(); selected.decision.key = key;
    selected.decision.origins = [{ kind: "declared", declaration: definitions.field }, { kind: "class-prototype", owner: definitions.layout },
      { kind: "mapped", owner: { kind: "body", value: nodeRef(1) }, key: { kind: "text", value: "value" } },
      { kind: "intrinsic", symbol: "global-this" }, { kind: "intrinsic", symbol: "undefined" }, { kind: "source-member", occurrence: nodeRef(1) }];
    const expected = selectionText(authored, [`declared(declaration=def:"${definitions.field}")`, `class-prototype(owner=def:"${definitions.layout}")`,
      `mapped(owner=body(value=${nodeText(1)}), key=text(value="value"))`, 'intrinsic(symbol="global-this")', 'intrinsic(symbol="undefined")',
      `source-member(occurrence=${nodeText(1)})`]);
    await arenaTextCase(`full field member key transport ${key.kind}`, "projections", [{ id: 0, parent: null, projection: { kind: "field", member: selected } }],
      [`ProjectionPath(id=path:0, parent=null, projection=field(member=${expected}))`]);
    await factTransport(`closed array complete selected member ${key.kind}`, ["closedArrays"], "closedArrays=[]", { node: 1, kind: "closed", declarations: [{ kind: "local", local: { body, local: 0 } }, { kind: "definition", definition: definitions.field }], references: [nodeRef(2)], literals: [nodeRef(3)], elements: [selected] },
      `closed(node=n:1, declarations=${arrayText([`local(local=LocalRef(body=body:"${body}", local=l:0))`, `definition(definition=def:"${definitions.field}")`])}, references=${arrayText([nodeText(2)])}, literals=${arrayText([nodeText(3)])}, elements=${arrayText([expected])})`);
  }
  {
    const selected = member();
    selected.decision.origins = [{ kind: "mapped", owner: itemRef(definitions.layout), key: { kind: "symbol", declaration: definitions.field } }];
    selected.decision.primary = null; selected.decision.read = null; selected.decision.write = null;
    const expected = selectionText('text(value="value")', [`mapped(owner=item(value=ItemNodeRef(owner=def:"${definitions.layout}", node=n:0)), key=symbol(declaration=def:"${definitions.field}"))`], "null")
      .replace("read=t:0, write=t:0", "read=null, write=null");
    await arenaTextCase("item-owned mapped member with genuine absent primary and read/write slots", "projections", [{ id: 0, parent: null, projection: { kind: "field", member: selected } }],
      [`ProjectionPath(id=path:0, parent=null, projection=field(member=${expected}))`]);
  }
  for (const accessor of ["getter", "setter"]) for (const role of ["advertised", "api-signature", "api-body"]) {
    const selected = member(); selected.decision[accessor] = { declaration: definitions.callee, role, signature: 1, body };
    selected.decision.location = { kind: "accessor" };
    const expected = selectionText('text(value="value")', [`declared(declaration=def:"${definitions.field}")`])
      .replace('location=data(check=none(), receiver="in-place")', "location=accessor()")
      .replace(`${accessor}=null`, `${accessor}=HirCallableEndpoint(declaration=def:"${definitions.callee}", role="${role}", signature=sig:1, body=body:"${body}")`);
    await arenaTextCase(`member ${accessor}/${role} endpoint retains its actual body identity`, "projections", [{ id: 0, parent: null, projection: { kind: "method-value", member: selected } }],
      [`ProjectionPath(id=path:0, parent=null, projection=method-value(member=${expected}))`]);
  }
  for (const [check, checkText] of [[{ kind: "none" }, "none()"], [{ kind: "required", failure: "unwind" }, 'required(failure="unwind")'],
    [{ kind: "required", failure: "abort" }, 'required(failure="abort")']]) for (const receiver of ["in-place", "by-reference"]) {
    const selected = member(); selected.decision.location = { kind: "data", check, receiver };
    const expected = selectionText('text(value="value")', [`declared(declaration=def:"${definitions.field}")`])
      .replace('location=data(check=none(), receiver="in-place")', `location=data(check=${checkText}, receiver="${receiver}")`);
    await arenaTextCase(`member data location transport ${checkText} ${receiver}`, "projections", [{ id: 0, parent: null, projection: { kind: "field", member: selected } }],
      [`ProjectionPath(id=path:0, parent=null, projection=field(member=${expected}))`]);
  }
  for (const timing of ["synchronous", "deferred"]) {
    const input = emptySummary();
    input.key = { kind: "declared", execution: { request: { definition: definitions.f, endpoint: "api-signature", ordinal: 0, bindings: parametric() }, provided: 0 } };
    const declaredExecutionText = `DeclaredExecution(request=SignatureRequest(definition=def:"${definitions.f}", endpoint="api-signature", ordinal=0, bindings=parametric()), provided=0)`;
    const declaredKeyText = `declared(execution=${declaredExecutionText})`;
    const atText = `declared(execution=${declaredExecutionText}, source=item(value=ItemNodeRef(owner=def:"${definitions.f}", node=n:0)))`;
    input.parameters = [{ slot: { kind: "receiver" }, reads: { kind: "open", paths: [0], boundaries: [0] }, writes: completePaths() },
      { slot: { kind: "parameter", index: 0 }, reads: completePaths(), writes: { kind: "complete", paths: [1] } }];
    input.captures = [{ index: 0, reads: completePaths(), writes: { kind: "open", paths: [], boundaries: [0] } }];
    input.writes = [{ target: 0, value: 0 }];
    input.retention = [{ at: { kind: "declared", execution: input.key.execution, source: itemRef(definitions.f) }, source: 0, into: { kind: "return" } }];
    input.callbacks = [unknownExchange(input.key, 0, { parameterIndex: 0, timing, rejection: 1,
      inputs: [{ kind: "argument-element", parameterIndex: 0, sourceParameterIndex: 1 }, { kind: "receiver-element", parameterIndex: 1 }, { kind: "receiver-rejection", parameterIndex: 2 }] }, [1], true)];
    input.suspends = true; input.bindingDependent = true;
    const expected = emptySummaryText.replace(`key=${bodySummaryText}`, `key=${declaredKeyText}`).replace("parameters=[]", `parameters=${arrayText([
      `ParameterEffect(slot=receiver(), reads=open(paths=${arrayText(["path:0"])}, boundaries=${arrayText(["boundary:0"])}), writes=complete(paths=[]))`,
      `ParameterEffect(slot=parameter(index=0), reads=complete(paths=[]), writes=complete(paths=${arrayText(["path:1"])}))`,
    ])}`).replace("captures=[]", `captures=${arrayText([`CaptureEffect(index=0, reads=complete(paths=[]), writes=open(paths=[], boundaries=${arrayText(["boundary:0"])}))`])}`)
      .replace("writes=[]", `writes=${arrayText(["SummaryWrite(target=cell:0, value=origins:0)"])}`)
      .replace("retention=[]", `retention=${arrayText([`SummaryRetention(source=bound:0, at=${atText}, into=return())`])}`)
      .replace("callbacks=[]", `callbacks=${arrayText([`unknown(subject=BoundProducerRef(owner=summary(key=${declaredKeyText}), producer=bound:0), boundary=OpenBoundaryRef(owner=summary(key=${declaredKeyText}), boundary=boundary:0), signatures=${arrayText(["sig:1"])}, constraint=SummaryCallback(parameterIndex=0, timing="${timing}", rejection=1, inputs=${arrayText([
        "argument-element(parameterIndex=0, sourceParameterIndex=1)", "receiver-element(parameterIndex=1)", "receiver-rejection(parameterIndex=2)",
      ])}), invocationOnly=true)`])}`).replace("suspends=false, bindingDependent=false", "suspends=true, bindingDependent=true");
    await textCase(`full declared unknown constraint transport ${timing}`, input, expected, product.printSummary, product.parseSummary);
  }

  const metadataOccurrence = `item(value=ItemNodeRef(owner=def:"${definitions.layout}", node=n:0))`;
  const baseLayoutText = `value(id=layout:0, occurrence=${metadataOccurrence}, source=t:0, dataLayout=def:"${definitions.abi64}", byteSize=8n, byteAlignment=8n, stride=8n, fields=[])`;
  const physicalOccurrence = `item(value=ItemNodeRef(owner=def:"${definitions.field}", node=n:0))`;
  const physicalMemberText = `MemberStorageSelection(key=text(value="value"), origins=${arrayText([`declared(declaration=def:"${definitions.field}")`])}, selectedDeclarations=${arrayText([`def:"${definitions.field}"`])}, primary=def:"${definitions.field}", bindings=${bindingsText})`;
  const physicalFieldText = `MemoryField(id=field:0, occurrence=${physicalOccurrence}, owner=t:3, selector=${physicalOccurrence}, selection=${physicalOccurrence}, member=${physicalMemberText}, value=t:0, layout=layout:0, byteOffset=0n, byteAlignment=8n)`;
  for (const kind of ["memory-layout", "memory-field"]) {
    const input = metadata(); withField(input, setup()); input.kind = kind; if (kind === "memory-field") input.root = 0;
    const expected = `${kind}(key=${keyText("layout")}, root=${kind === "memory-layout" ? "layout:1" : "field:0"}, layouts=${arrayText([baseLayoutText,
      `value(id=layout:1, occurrence=${metadataOccurrence}, source=t:3, dataLayout=def:"${definitions.abi64}", byteSize=16n, byteAlignment=8n, stride=16n, fields=${arrayText(["field:0"])})`,
    ])}, fields=${arrayText([physicalFieldText])})\n`;
    await textCase(`complete physical metadata transport ${kind}`, input, expected, product.printMetadata, product.parseMetadata);
  }
  for (const [name, replacement] of [["runtime selection", selectionText('text(value="value")', [`declared(declaration=def:"${definitions.field}")`])],
    ["runtime read", physicalMemberText.replace(", bindings=", ", read=t:0, bindings=")],
    ["runtime accessor", physicalMemberText.replace(", bindings=", ", getter=null, bindings=")]]) {
    await suite.test(`physical metadata codec rejects former ${name} payloads`, () => {
      const input = metadata(); withField(input, setup());
      const current = product.printMetadata(input);
      const invalid = current.replace(physicalMemberText, replacement);
      assert.notEqual(invalid, current, "the independent old-form opposite actually changes the selected physical field");
      assert.equal(product.parseMetadata(invalid).kind, "invalid-text", "runtime member decisions are not physical layout evidence");
    });
  }
  for (const width of [32, 64]) await suite.test(`actual selected ${width}-bit metadata and exact array extents`, () => {
    const input = metadata(); const supplied = setup();
    input.layouts[0].dataLayout = definitions[`abi${width}`];
    const length = width === 64 ? 9007199254740993n : 17n;
    const runtimeBase = width === 64 ? "bigint" : "number";
    supplied.types.terms[2].extent = { length, runtimeBase };
    input.layouts.push({ id: 1, occurrence: itemRef(definitions.layout), source: 2, dataLayout: definitions[`abi${width}`],
      byteSize: length * 8n, byteAlignment: 8n, stride: length * 8n, kind: "array", length, runtimeBase, element: 0 });
    input.root = 1; supplied.metadataRows.set(definitions.layout, clone(input));
    equal(completeVerification(product.verifyMetadata(input, supplied.context, verificationAccount())), [], "full exact authored extent and selected ABI vector");
    const expected = `memory-layout(key=${keyText("layout")}, root=layout:1, layouts=${arrayText([
      baseLayoutText.replace(`def:"${definitions.abi64}"`, `def:"${definitions[`abi${width}`]}"`),
      `array(id=layout:1, occurrence=${metadataOccurrence}, source=t:2, dataLayout=def:"${definitions[`abi${width}`]}", byteSize=${length * 8n}n, byteAlignment=8n, stride=${length * 8n}n, length=${length}n, runtimeBase="${runtimeBase}", element=layout:0)`,
    ])}, fields=[])\n`;
    equal(product.printMetadata(input), expected, "complete independently authored exact bigint array text");
    equal(product.parseMetadata(expected), { kind: "parsed", value: input }, "complete exact bigint array value");
  });
  await suite.test("packed physical alignment is distinct from the child type alignment", () => {
    const input = metadata(); const supplied = setup(); withField(input, supplied);
    input.layouts[1].byteSize = 24n; input.layouts[1].stride = 24n; input.layouts[1].byteAlignment = 1n;
    input.fields[0].byteOffset = 1n; input.fields[0].byteAlignment = 1n;
    const second = memoryField(1, definitions.capture); second.byteOffset = 9n; second.byteAlignment = 1n;
    input.fields.push(second); input.layouts[1].fields.push(1);
    supplied.metadataRows.set(definitions.layout, clone(input));
    supplyScopes(supplied, { kind: "metadata", metadata: input.key }, [emptyScope(), emptyScope()]);
    equal(completeVerification(product.verifyMetadata(input, supplied.context, verificationAccount())), [], "full packed layout retains 8-byte child alignment and independently authored 1-byte placement");
  });
  await suite.test("several zero-sized physical fields occupy no bytes and do not overlap", () => {
    const input = metadata(); const supplied = setup(); withField(input, supplied);
    supplied.types.terms.push({ kind: "declared", definition: definitions.other, arguments: [], facet: "instance", extent: null });
    supplied.context.nominalOf = definition => ({ kind: "declared", facets: definition === definitions.other ? ["instance"] : ["instance", "value"] });
    input.layouts[0].source = 4; input.layouts[0].byteSize = 0n; input.layouts[0].stride = 0n;
    input.layouts[1].byteSize = 0n; input.layouts[1].stride = 0n;
    input.fields[0].value = 4;
    const second = memoryField(1, definitions.capture); second.value = 4;
    input.fields.push(second); input.layouts[1].fields.push(1); supplied.metadataRows.set(definitions.layout, clone(input));
    supplyScopes(supplied, { kind: "metadata", metadata: input.key }, [emptyScope(), emptyScope()]);
    equal(completeVerification(product.verifyMetadata(input, supplied.context, verificationAccount())), [], "full zero-sized geometry vector");
  });
  for (const timing of ["synchronous", "deferred"]) await suite.test(`complete callback effects ${timing} use independent actual signature and capture inventories`, () => {
    const input = summary(); const supplied = setup(); oneDeclaredCallback(input, supplied, 1, 1);
    supplied.types.signatures[0].receiver = 0;
    supplied.types.signatures[1].parameters = [parameter(definitions.parameter), parameter(definitions.capture), parameter(definitions.other)];
    input.parameters.unshift({ slot: { kind: "receiver" }, reads: { kind: "open", paths: [0], boundaries: [0] }, writes: completePaths() });
    input.captures = [{ index: 0, reads: completePaths(), writes: { kind: "complete", paths: [1] } }];
    input.callbacks[0].constraint = { parameterIndex: 0, timing, rejection: 2, inputs: [{ kind: "receiver-element", parameterIndex: 0 }, { kind: "receiver-rejection", parameterIndex: 1 },
      { kind: "argument-element", parameterIndex: 2, sourceParameterIndex: 0 }] };
    input.retention = [{ at: { kind: "declared", execution: input.key.execution, source: itemRef(definitions.f) }, source: 0, into: { kind: "callback", at: { kind: "node", node: itemRef(definitions.f) } } }];
    supplied.canonicalArenas.set(ownerKey(summaryOwner(input.key)), clone(input.arena));
    equal(completeVerification(product.verifySummary(input, supplied.context, { account: verificationAccount(), conditionRefusal })), [], "full known/open effects and actual callback channel vector");
  });

  for (const kind of ["live", "storage"]) for (const mode of ["missing", "wrong-id", "negative-zero"]) {
    await factOpposite(`${kind} local requires an actual ${mode} row rather than its in-range position`, input => {
      if (kind === "live") input.liveness.locals = [{ local: 0, segments: [] }];
      else input.liveness.bindings = [{ local: 0, addressTaken: true, captured: true }];
    }, (input, supplied) => {
      if (mode === "missing") supplied.mir.locals = new Array(1);
      else supplied.mir.locals[0].id = mode === "negative-zero" ? -0 : 1;
    }, [violation("cross-owner-qualified", localSite(0), kind === "live"
      ? "A live local belongs to this actual MIR local table." : "A binding-storage row belongs to a source binding of this actual MIR local table.")]);
  }
  for (const kind of ["store", "origin", "segment"]) await factOpposite(`${kind} point cannot resolve to an in-range sparse statement`, (input, supplied) => {
    withMirEndpoints(supplied);
    if (kind === "store") input.liveness.stores = [{ node: 1, point: { block: 0, statement: 0 }, edge: null, observed: true }];
    if (kind === "origin") input.origins.points = [{ point: { block: 0, statement: 0 }, place: 0, origins: 0 }];
    if (kind === "segment") input.liveness.locals = [{ local: 0, segments: [{ block: 0, first: 0, last: 2 }] }];
  }, (input, supplied) => { supplied.mir.blocks[0].statements = new Array(2); }, [violation(
    kind === "segment" ? "live-segments-bounds" : kind === "store" ? "mir-point-resolves" : "point-refs-resolve",
    kind === "segment" ? localSite(0) : kind === "store" ? nodeSite(1) : bodySite(), kind === "segment"
      ? "A live interval contains ordered actual statement or terminator positions in its own block."
      : "A MIR point names an actual block and statement, or that block's terminator.")]);
  await factOpposite("a selected in-range sparse MIR block is absent without dereferencing unrelated peer rows", input => {
    input.liveness.stores = [{ node: 1, point: { block: 0, statement: null }, edge: null, observed: true }];
  }, (input, supplied) => { supplied.mir.blocks = new Array(1); },
  [violation("mir-point-resolves", nodeSite(1), "A MIR point names an actual block and statement, or that block's terminator.")]);
  await factOpposite("a live segment's later endpoint requires its own actual statement", (input, supplied) => {
    withMirEndpoints(supplied); input.liveness.locals = [{ local: 0, segments: [{ block: 0, first: 0, last: 1 }] }];
  }, (input, supplied) => { delete supplied.mir.blocks[0].statements[1]; },
  [violation("live-segments-bounds", localSite(0), "A live interval contains ordered actual statement or terminator positions in its own block.")]);
  for (const mode of ["missing", "wrong-id", "negative-zero"]) await factOpposite(`a place requires its actual ${mode} selected row`, input => {
    input.initialization.reads = [{ node: 1, place: 0, assigned: true }];
  }, (input, supplied) => {
    if (mode === "missing") supplied.mir.places = new Array(1); else supplied.mir.places[0].id = mode === "negative-zero" ? -0 : 1;
  }, [violation("place-resolves", nodeSite(1), "A place reference resolves in this exact MIR body.")]);
  for (const kind of ["parameter", "capture", "receiver"]) {
    for (const mode of kind === "receiver" ? ["missing", "wrong-id", "negative-zero"] : ["missing"]) {
      await factOpposite(`actual ${kind} producer and escape reject the ${mode} selected slot`, (input, supplied) => {
        formalInventory(kind, input, supplied);
        input.origins.escapes = [{ point: { block: 0, statement: null }, node: 1, producer: 0, target: kind === "receiver" ? { kind, path: null } : { kind, index: 0, path: null } }];
      }, (input, supplied) => {
        if (kind === "parameter") supplied.tir.params = [];
        if (kind === "capture") supplied.tir.captures = new Array(1);
        if (kind === "receiver") {
          if (mode === "missing") supplied.types.signatures = new Array(1); else supplied.types.signatures[0].id = mode === "negative-zero" ? -0 : 1;
        }
      }, [violation("producer-resolves", arenaSite("producer", "producer", 0), "A producer retains its actual body parameter, receiver or captured-location slot."),
        violation(kind === "capture" ? "capture-locations-exact" : "producer-resolves", nodeSite(1), kind === "capture"
          ? "An escape retains its actual captured-location index." : kind === "parameter"
            ? "An escape retains its actual declaration parameter index." : "A receiver escape retains an actual receiver slot.")]);
    }
  }
  await factOpposite("a fact type cannot resolve to an in-range missing term", (input, supplied) => {
    input.rawLocations = [{ node: 1, operation: "to-raw", pointee: 0, layout: { metadata: metadata().key, layout: 0 }, context: 0, bindings: emptyBindings() }];
    supplied.scopeRows.body.push(emptyScope());
  }, (input, supplied) => { supplied.types.terms = new Array(1); },
  [violation("type-resolves", nodeSite(1), "A fact type resolves in the actual supplied type table.")]);
  for (const field of ["read", "write"]) {
    await factOpposite(`selected ${field} requires an existing in-range type term`, (input, supplied) => {
      accessorSelection(input, supplied); supplied.types.terms.push({ kind: "primitive", primitive: "int32" });
      const selected = input.arena.projections[2].projection.member;
      selected.decision[field] = 3;
    }, (input, supplied) => { delete supplied.types.terms[3]; },
    [violation("type-resolves", arenaSite("projection", "projection", 2), "A selected member type resolves in the actual supplied type table.")]);
  }
  for (const field of ["endpoint", "application"]) for (const mode of ["missing", "wrong-id"]) {
    await factOpposite(`selected ${field} requires an actual ${mode} signature row`, (input, supplied) => {
      accessorSelection(input, supplied); supplied.types.signatures.push(signature(2, [], null, definitions.callee));
      const selected = input.arena.projections[2].projection.member;
      if (field === "endpoint") selected.decision.getter.signature = 2;
      else selected.getter.signature = 2;
    }, (input, supplied) => {
      if (mode === "missing") delete supplied.types.signatures[2]; else supplied.types.signatures[2].id = 3;
    }, [violation("signature-resolves", arenaSite("projection", "projection", 2), field === "application"
      ? "A selected member completion retains its actual signature." : "A selected member endpoint resolves in the actual supplied signature table.")]);
  }
  await factOpposite("bound member type lookup cannot confuse an in-range hole with a supplied term", (input, supplied) => {
    const { selected, scope } = scopedMember();
    supplied.types.terms.push({ kind: "primitive", primitive: "int32" });
    selected.decision.bindings.classBindings = [{ kind: "bound", parameter: parameterDef(definitions.other, 0), type: 3 }];
    input.arena.projections.push({ id: 2, parent: null, projection: { kind: "field", member: selected } });
    supplied.scopeRows.body = [scope];
  }, (input, supplied) => { delete supplied.types.terms[3]; },
  [violation("type-resolves", arenaSite("projection", "projection", 2), "Every bound type resolves in the actual supplied canonical type table.")]);
  for (const mode of ["missing", "wrong-id"]) await factOpposite(`an invocation completion requires an actual ${mode} signature row`, (input, supplied) => {
    invocationFixture(input, supplied);
    supplied.types.signatures.push(signature(2, supplied.types.signatures[1].parameters, null, definitions.callee));
    input.origins.invocations[0].alternatives[0].resolution.decision.completion.signature = 2;
  }, (input, supplied) => {
    if (mode === "missing") delete supplied.types.signatures[2]; else supplied.types.signatures[2].id = 3;
  }, [violation("signature-resolves", nodeSite(1), "A fact signature resolves in the actual supplied signature table.")]);
  await metadataOpposite("a value layout requires its actual in-range source term without any binding inputs", unchanged,
    (input, supplied) => { supplied.types.terms = new Array(1); },
    [violation("type-resolves", metadataSite(), "A layout source type must exist in the supplied canonical type table.")]);
  for (const field of ["owner", "value"]) await metadataOpposite(`a physical field requires its actual ${field} term`, withField,
    (input, supplied) => { delete supplied.types.terms[field === "owner" ? 3 : 0]; }, [
      violation("type-resolves", metadataSite(), "A layout source type must exist in the supplied canonical type table."),
      violation("type-resolves", metadataSite(), "A field owner and value must resolve in the supplied canonical type table."),
    ]);
  for (const mode of ["missing", "wrong-id", "negative-zero"]) {
    await factOpposite(`a foreign formal requires its actual ${mode} producer row`, invocationFixture, (input, supplied) => {
      const actual = supplied.canonicalArenas.get(ownerKey(summaryOwner(input.origins.invocations[0].alternatives[0].summary)));
      if (mode === "missing") delete actual.producers[0]; else actual.producers[0].id = mode === "negative-zero" ? -0 : 2;
    }, [violation("producer-resolves", nodeSite(1), "The actual formal producer resolves in its declared foreign arena.")]);
  }

  const contextIdentityMessage = "A value context retains its actual canonical owner and local identity.";
  const boundIdentityMessage = "Producer, complete type bindings and value context remain one canonical correlated alternative.";
  const layoutIdentityMessage = "A layout retains its actual finalized row and local identity in the selected metadata.";
  const fieldIdentityMessage = "A field retains its actual finalized row and local identity in the selected metadata.";
  const summaryArenaSite = (kind, key, id) => ({ kind, owner: summaryOwner(summary().key), [key]: id });
  for (const [kind, prepare, amend, expected] of [
    ["effect path", oneParameter, input => { input.arena.projections[0].id = 9; }, [
      violation("summary-finite", summaryArenaSite("projection", "projection", 9), "Projection IDs must equal their dense arena positions."),
      violation("summary-finite", summaryArenaSite("projection", "projection", 1), "A projection parent must reference an earlier row of the same arena."),
      violation("summary-finite", summarySite(), "Effect paths are distinct ordered references into the summary's own finite arena."),
    ]],
    ["result origins", unchanged, input => { input.arena.origins[1].id = 9; }, [
      violation("summary-finite", summaryArenaSite("origins", "origins", 9), "Origins IDs must equal their dense arena positions."),
      violation("result-origins-resolves", summarySite(), "Result origins resolve in this exact summary arena."),
    ]],
    ["thrown origins", unchanged, input => { input.arena.origins[0].id = 9; }, [
      violation("summary-finite", summaryArenaSite("origins", "origins", 9), "Origins IDs must equal their dense arena positions."),
      violation("thrown-origins-resolves", summarySite(), "Thrown origins resolve in this exact summary arena."),
    ]],
    ["write logical cell", input => { input.arena.cells = [cell(0)]; input.writes = [{ target: 0, value: 0 }]; }, input => { input.arena.cells[0].id = 9; }, [
      violation("summary-finite", summaryArenaSite("cell", "cell", 0), "Logical cell IDs equal their dense positions in this exact arena."),
      violation("write-origins-resolves", summarySite(), "A summary write retains its actual logical cell and value origins in this arena."),
    ]],
    ["retained bound value subject", input => { input.retention = [{ at: bodyPosition(input.key), source: 0, into: { kind: "return" } }]; }, input => { input.arena.boundProducers[0].id = 9; }, [
      violation("summary-finite", summaryArenaSite("bound-producer", "producer", 9), "Bound-producer IDs must equal their dense arena positions."),
      violation("summary-finite", summaryArenaSite("bound-producer", "producer", 9), "Producer, complete type bindings and value context remain one canonical correlated alternative."),
      violation("summary-finite", { kind: "origins", owner: summaryOwner(summaryKey()), origins: 1 }, "An origin alternative must reference an actual bound producer in its own arena."),
      violation("retention-source-resolves", summarySite(), "Every retained source is an actual bound value subject in this exact summary arena."),
    ]],
    ["unknown effect boundary", (input, supplied) => {
      oneParameter(input, supplied); input.parameters[0].reads = { kind: "open", paths: [], boundaries: [0] };
    }, input => { input.arena.boundaries[0].id = 9; }, [
      violation("summary-finite", summaryArenaSite("boundary", "boundary", 9), "Boundary IDs must equal their dense arena positions."),
      violation("known-negative-distinct", summarySite(), "An unknown effect retains its real boundary rather than pretending to be no effect."),
    ]],
    ["external retention boundary", input => { input.retention = [{ at: bodyPosition(input.key), source: 0, into: { kind: "external", boundary: 0 } }]; }, input => { input.arena.boundaries[0].id = 9; }, [
      violation("summary-finite", summaryArenaSite("boundary", "boundary", 9), "Boundary IDs must equal their dense arena positions."),
      violation("cross-owner-qualified", summarySite(), "A retention target retains its actual declaration, formal, capture, path or boundary owner."),
    ]],
  ]) await summaryOpposite(`an in-range ${kind} still requires the actual row identity`, (input, supplied) => {
    prepare(input, supplied); if (kind === "effect path") input.parameters[0].reads.paths = [0];
  }, amend, expected);
  await factOpposite("an actually selected added context cannot invent canonical arity or captures", input => {
    input.origins.frontiers = [{ node: 1, kind: "origin", subject: 0, context: 0 }];
  }, input => {
    input.arena.contexts.push({ id: 1, receiver: null, arguments: [{ kind: "provided", origins: 1 }], captures: [] });
    input.origins.frontiers[0].context = 1;
  }, [violation("context-resolves", arenaSite("context", "context", 1), contextIdentityMessage)]);
  for (const mode of ["missing", "wrong-id", "negative-zero"]) {
    await factOpposite(`a used context requires its ${mode} canonical row`, input => {
      input.origins.frontiers = [{ node: 1, kind: "origin", subject: 0, context: 0 }];
    }, (input, supplied) => {
      const actual = supplied.canonicalArenas.get(ownerKey(owner()));
      if (mode === "missing") actual.contexts = new Array(1); else actual.contexts[0].id = mode === "negative-zero" ? -0 : 1;
    }, [violation("context-resolves", arenaSite("context", "context", 0), contextIdentityMessage)]);
    await factOpposite(`an actual origin requires its ${mode} canonical bound alternative`, unchanged, (input, supplied) => {
      const actual = supplied.canonicalArenas.get(ownerKey(owner()));
      if (mode === "missing") actual.boundProducers = new Array(1); else actual.boundProducers[0].id = mode === "negative-zero" ? -0 : 1;
    }, [violation("origin-alternatives-correlated", arenaSite("bound-producer", "producer", 0), boundIdentityMessage)]);
    await summaryOpposite(`a used context requires its ${mode} canonical summary row`, input => {
      input.arena.boundProducers[0].context = 0;
    }, (input, supplied) => {
      const actual = supplied.canonicalArenas.get(ownerKey(summaryOwner(input.key)));
      if (mode === "missing") actual.contexts = new Array(1); else actual.contexts[0].id = mode === "negative-zero" ? -0 : 1;
    }, [violation("summary-finite", { kind: "context", owner: summaryOwner(summary().key), context: 0 }, contextIdentityMessage)]);
    await metadataOpposite(`a selected layout requires its ${mode} canonical identity`, unchanged, (input, supplied) => {
      const actual = supplied.metadataRows.get(definitions.layout);
      if (mode === "missing") actual.layouts = new Array(1); else actual.layouts[0].id = mode === "negative-zero" ? -0 : 1;
    }, [violation("cross-owner-qualified", metadataSite(), layoutIdentityMessage)]);
    await metadataOpposite(`a selected physical field requires its ${mode} canonical identity`, (input, supplied) => {
      withField(input, supplied); input.kind = "memory-field"; input.root = 0;
    }, (input, supplied) => {
      const actual = supplied.metadataRows.get(definitions.layout);
      if (mode === "missing") actual.fields = new Array(1); else actual.fields[0].id = mode === "negative-zero" ? -0 : 1;
    }, [violation("cross-owner-qualified", metadataSite(), fieldIdentityMessage)]);
  }
  await metadataOpposite("a locally valid selected new root cannot supply unauthored geometry", unchanged, input => {
    input.layouts.push({ ...clone(input.layouts[0]), id: 1, byteSize: 16n, stride: 16n }); input.root = 1;
  }, [violation("cross-owner-qualified", metadataSite(), layoutIdentityMessage)]);
  await metadataOpposite("a newly selected field retains canonical identity and its actual declaration scope", (input, supplied) => {
    withField(input, supplied); input.kind = "memory-field"; input.root = 0;
  }, input => {
    input.fields.push(memoryField(1, definitions.other)); input.root = 1;
  }, [violation("cross-owner-qualified", metadataSite(), fieldIdentityMessage)]);

  // The captured locations of a call are the rows of its activation body (K-3283): the call site states no list of its own.
  const captureLocations = () => [{ body: otherBody, local: 0 }, { body, local: 0 }, { body, local: 1 }];
  const rowsOf = locals => locals.map(local => ({ local: clone(local), capture: "captured-location" }));
  const capturedActivation = (input, supplied, reversed = false) => {
    actualDependentActivation(input, supplied);
    const alternative = input.origins.invocations[0].alternatives[0];
    const actual = supplied.bodyRows.get(alternative.resolution.activation.body);
    const locations = captureLocations(); const selected = reversed ? [locations[1], locations[0]] : [locations[0], locations[1]];
    actual.captures = rowsOf(selected);
    for (const [index, capturedFrom] of selected.entries()) actual.locals.push({ id: index + 2, declaration: { kind: "body", value: { body: capturedFrom.body, node: 1 } },
      name: `capture${index}`, role: "capture", capturedFrom: clone(capturedFrom), mutable: true, storage: 0 });
    supplied.context.localExists = selected => locations.some(actual => actual.body === selected.body && Object.is(actual.local, selected.local));
    input.arena.producers.push({ id: 1, path: null, kind: "shared", definition: definitions.other });
    input.arena.boundProducers.push({ id: 1, producer: 1, bindings: emptyBindings(), context: 0 });
    input.arena.cells = [cell(0), cell(1)]; input.arena.contexts[0].captures = [{ index: 0, location: reversed ? 1 : 0, cell: 0 }, { index: 1, location: reversed ? 0 : 1, cell: 1 }];
    supplied.scopeRows.body.splice(1, 0, emptyScope());
  };
  const invocationCaptureMessage = "Each invocation alternative retains its own complete actual captured-location vector.";
  const invocationLocationMessage = "An invocation capture retains its actual qualified local location.";
  for (const reversed of [false, true]) for (const [mode, expected] of [
    ["context one capture short", [violation("invocation-contexts-correlated", nodeSite(1), invocationCaptureMessage)]],
    ["body row twice", [violation("invocation-contexts-correlated", nodeSite(1), invocationCaptureMessage)]],
    ["body row missing", [violation("invocation-contexts-correlated", nodeSite(1), invocationCaptureMessage)]],
    ["body row hole", [violation("capture-locations-exact", nodeSite(1), invocationLocationMessage),
      violation("invocation-contexts-correlated", nodeSite(1), invocationCaptureMessage)]],
    ["body row naming no local", [violation("capture-locations-exact", nodeSite(1), invocationLocationMessage),
      violation("invocation-contexts-correlated", nodeSite(1), invocationCaptureMessage)]],
  ]) {
    await factOpposite(`selected invocation capture: ${mode}, in actual ${reversed ? "reverse" : "forward"} order`,
      (input, supplied) => capturedActivation(input, supplied, reversed), (input, supplied) => {
        const rows = supplied.bodyRows.get(input.origins.invocations[0].alternatives[0].resolution.activation.body).captures;
        // the canonical arena changes with the input, so only the correlation with the body's rows is judged
        if (mode === "context one capture short") for (const arena of [input.arena, supplied.canonicalArenas.get(ownerKey(owner()))]) arena.contexts[0].captures.pop();
        if (mode === "body row twice") rows[1] = clone(rows[0]);
        if (mode === "body row missing") rows.pop();
        if (mode === "body row hole") delete rows[1];
        if (mode === "body row naming no local") rows[1].local = { body: otherBody, local: 9 };
      }, expected);
  }
  await factOpposite("a bodyless alternative captures nothing: its context states no captured location", (input, supplied) => {
    capturedActivation(input, supplied);
    const alternative = input.origins.invocations[0].alternatives[0];
    const before = summaryOwner(alternative.summary);
    const resolution = alternative.resolution;
    const bindings = clone(resolution.activation.bindings);
    alternative.summary = { kind: "declared", execution: { request: { ...calleeSummaryKey().execution.request, bindings }, provided: 2 } };
    const after = summaryOwner(alternative.summary);
    supplied.canonicalArenas.set(ownerKey(after), supplied.canonicalArenas.get(ownerKey(before)));
    for (const argument of alternative.arguments) argument.formal.owner = clone(after);
    resolution.activation = null; resolution.decision.api.body = null; supplied.scopeRows.body.splice(5, 1);
    input.arena.cells = [cell(0)]; input.arena.contexts[0].captures = [];
  }, (input, supplied) => {
    for (const arena of [input.arena, supplied.canonicalArenas.get(ownerKey(owner()))]) arena.contexts[0].captures = [{ index: 0, location: 0, cell: 0 }];
  }, [violation("invocation-contexts-correlated", nodeSite(1), invocationCaptureMessage)]);
  await factOpposite("each dynamic alternative is held to its own selected body's rows rather than the syntax candidate's", (input, supplied) => {
    invocationFixture(input, supplied);
    const locations = captureLocations(); const first = input.origins.invocations[0].alternatives[0];
    const selectedBody = ids.encodeBodyId({ owner: definitions.callee, role: "function", ordinal: 0 });
    supplied.types.signatures.push(signature(2, [parameter(definitions.parameter), parameter(definitions.capture)], null, definitions.other));
    input.arena.producers.push({ id: 1, path: null, kind: "shared", definition: definitions.other });
    input.arena.boundProducers.push({ id: 1, producer: 1, bindings: emptyBindings(), context: 0 });
    input.arena.cells = [cell(0)]; input.arena.contexts[0].captures = [{ index: 0, location: 0, cell: 0 }, { index: 1, location: 1, cell: 0 }];
    input.arena.contexts.push({ id: 1, receiver: null, arguments: [{ kind: "provided", origins: 0 }, { kind: "provided", origins: 0 }], captures: [{ index: 0, location: 1, cell: 0 }] });
    first.resolution.activation = { body: selectedBody, bindings: { kind: "instantiated",
      bindings: clone(first.resolution.decision.implementationBindings) } }; first.resolution.decision.api.body = selectedBody;
    const second = clone(first); second.context = 1; second.summary.execution.request.definition = definitions.other;
    second.resolution.activation.body = otherBody; second.resolution.decision.advertised.declaration = definitions.other;
    second.resolution.decision.advertised.signature = 2; second.resolution.decision.api.declaration = definitions.other;
    second.resolution.decision.api.signature = 2; second.resolution.decision.api.body = otherBody;
    second.resolution.decision.completion.signature = 2;
    for (const argument of second.arguments) argument.formal.owner.key.execution.request.definition = definitions.other;
    input.origins.invocations[0].alternatives.push(second);
    for (const [bodyId, definitionId, signatureId, captured] of [[selectedBody, definitions.callee, 1, [locations[0], locations[1]]], [otherBody, definitions.other, 2, [locations[1]]]]) {
      const actual = tir(); actual.body = bodyId; actual.owner = definitionId; actual.signature = signatureId;
      actual.bindings = clone(first.resolution.activation.bindings);
      actual.params = [definitions.parameter, definitions.capture].map((declaration, local) => parameterSyntax(actual, local, parameter(declaration)));
      actual.captures = rowsOf(captured);
      actual.locals = actual.params.map(parameter => ({ id: parameter.local, declaration: itemRef(parameter.declaration),
        name: `parameter${parameter.local}`, role: "parameter", capturedFrom: null, mutable: true, storage: 0 }));
      for (const [index, capturedFrom] of captured.entries()) actual.locals.push({ id: index + 2,
        declaration: { kind: "body", value: { body: capturedFrom.body, node: 1 } }, name: `capture${index}`,
        role: "capture", capturedFrom: clone(capturedFrom), mutable: true, storage: 0 });
      supplied.bodyRows.set(bodyId, actual); supplied.bodyOwners.set(bodyId, definitionId);
    }
    supplied.context.localExists = selected => locations.some(actual => actual.body === selected.body && Object.is(actual.local, selected.local));
    supplied.canonicalArenas.set(ownerKey(summaryOwner(second.summary)), { projections: [],
      producers: [{ id: 0, path: null, kind: "parameter", index: 0 }, { id: 1, path: null, kind: "parameter", index: 1 }],
      contexts: [], boundProducers: [], origins: [], boundaries: [] });
    supplied.scopeRows.body = [emptyScope(), emptyScope(), emptyScope(), emptyScope(), emptyScope(), emptyScope(), emptyScope()];
  }, (input, supplied) => {
    for (const arena of [input.arena, supplied.canonicalArenas.get(ownerKey(owner()))]) arena.contexts[1].captures.push({ index: 1, location: 0, cell: 0 });
  }, [violation("invocation-contexts-correlated", nodeSite(1), invocationCaptureMessage)]);
  await suite.test("selected accessor signatures are opened only after their actual role admission", async () => {
    const { collectSelectionChecks } = await import("../../packages/host/dist/ir-facts/verify-relations.js");
    const { accountFailure, createAccount, remainingWork } = await import("../../packages/host/dist/dataflow/index.js");
    const limits = { maximumWork: 10000, maximumResultEntries: 10000 };
    for (const role of ["getter", "setter"]) {
      const input = bodyFacts();
      const supplied = setup(input);
      accessorSelection(input, supplied);
      const selection = input.arena.projections[2].projection.member;
      const selected = selection.getter;
      if (role === "setter") {
        selection.setter = selected;
        selection.getter = null;
        selection.decision.setter = selection.decision.getter;
        selection.decision.getter = null;
      }
      const signature = selected.signature;
      let account = createAccount(limits);
      const reads = [];
      Object.defineProperty(selected, "signature", { get() {
        reads.push(limits.maximumWork - remainingWork(account));
        return signature;
      } });
      const site = arenaSite("projection", "projection", 2);
      const findings = [];
      const verify = () => collectSelectionChecks(selection, site, supplied.context, findings, account);
      assert.equal(verify(), null);
      assert.deepEqual(findings, []);
      assert.equal(reads.length, 1);
      const before = reads[0] - 1;
      reads.length = 0;
      account = createAccount({ ...limits, maximumWork: before });
      const refused = verify();
      assert.notEqual(refused, null);
      assert.equal(refused === accountFailure(account), true);
      assert.equal(verify() === refused, true);
      assert.deepEqual(reads, []);
    }
  });

  await suite.test("every numeric identity decoder rejects a different prefix, string payload and bare scalar at its actual field", () => {
    const read = emptyFactsText.replace("reads=[]", `reads=${arrayText(["InitializationFact(node=n:0, place=p:0, assigned=false)"])}`);
    const bound = emptyFactsText.replace("boundProducers=[]", `boundProducers=${arrayText([
      `BoundProducer(id=bound:0, producer=producer:0, bindings=${bindingsText}, context=context:0)`,
    ])}`);
    const paths = emptyFactsText.replace("projections=[]", `projections=${arrayText(["ProjectionPath(id=path:0, parent=null, projection=deref())"])}`);
    const boundary = emptyFactsText.replace("boundaries=[]", `boundaries=${arrayText([
      `external-input(id=boundary:0, at=node(node=body(value=${nodeText(0)})), subject=producer:0, owner=null, bindings=${bindingsText}, context=context:0, detail="unknown")`,
    ])}`);
    const locals = emptyFactsText.replace("locals=[]", `locals=${arrayText(["LocalLiveRange(local=l:0, segments=[])"])}`);
    const stores = emptyFactsText.replace("stores=[]", `stores=${arrayText(["StoreLiveness(node=n:0, point=MirPoint(block=b:0, statement=null), edge=null, observed=false)"])}`);
    const field = `memory-field(key=${keyText("layout")}, root=field:0, layouts=[], fields=[])`;
    const layout = `memory-layout(key=${keyText("layout")}, root=layout:0, layouts=[], fields=[])`;
    const raw = emptyFactsText.replace("rawLocations=[]", `rawLocations=${arrayText([
      `RawLocationFact(node=n:0, operation="to-raw", pointee=t:0, layout=${layoutReferenceText}, context=context:0, bindings=${bindingsText})`,
    ])}`);
    const vectors = [[product.parseFacts, read, "n"], [product.parseFacts, read, "p"], [product.parseFacts, stores, "b"],
      [product.parseFacts, bound, "bound"], [product.parseFacts, bound, "producer"], [product.parseFacts, bound, "context"],
      [product.parseFacts, paths, "path"], [product.parseFacts, boundary, "boundary"], [product.parseFacts, locals, "l"],
      [product.parseSummary, emptySummaryText, "origins"], [product.parseSummary, emptySummaryText, "sig"],
      [product.parseMetadata, field, "field"], [product.parseMetadata, layout, "layout"], [product.parseFacts, raw, "t"]];
    const transported = [
      value => { const input = emptyFacts(); input.initialization.reads = [{ node: ids.nodeId(value), place: 0, assigned: false }]; return input; },
      value => { const input = emptyFacts(); input.initialization.reads = [{ node: 0, place: ids.placeId(value), assigned: false }]; return input; },
      value => { const input = emptyFacts(); input.liveness.stores = [{ node: 0, point: { block: ids.blockId(value), statement: null }, edge: null, observed: false }]; return input; },
      ...[["id", ids.boundProducerId], ["producer", ids.producerId], ["context", ids.valueContextId]].map(([field, construct]) => value => {
        const input = emptyFacts(); input.arena.boundProducers = [{ id: 0, producer: 0, bindings: emptyBindings(), context: 0, [field]: construct(value) }]; return input;
      }),
      value => { const input = emptyFacts(); input.arena.projections = [{ id: ids.projectionPathId(value), parent: null, projection: { kind: "deref" } }]; return input; },
      value => { const input = emptyFacts(); input.arena.boundaries = [{ ...arena().boundaries[0], id: ids.openBoundaryId(value), at: { kind: "node", node: { kind: "body", value: nodeRef(0) } } }]; return input; },
      value => { const input = emptyFacts(); input.liveness.locals = [{ local: ids.localId(value), segments: [] }]; return input; },
      value => { const input = emptySummary(); input.arena.origins[0].id = ids.originsId(value); return input; },
      value => { const input = emptySummary(); input.signature = ids.sigId(value); return input; },
      value => ({ key: { definition: definitions.layout, bindings: parametric() }, kind: "memory-field", root: ids.memoryFieldId(value), layouts: [], fields: [] }),
      value => ({ key: { definition: definitions.layout, bindings: parametric() }, kind: "memory-layout", root: ids.layoutId(value), layouts: [], fields: [] }),
      value => { const input = emptyFacts(); input.rawLocations = [{ node: 0, operation: "to-raw", pointee: ids.tyId(value),
        layout: clone(layoutReference), context: 0, bindings: emptyBindings() }]; return input; },
    ];
    for (const [index, [parse, text, prefix]] of vectors.entries()) {
      for (const [value, spelling] of [[-0, "-0"], [NaN, "NaN"], [Infinity, "+Infinity"], [-Infinity, "-Infinity"], [-1, "-1"], [0.5, "0.5"]]) {
        equal(parse(text.replace(`${prefix}:0`, `${prefix}:${spelling}`)), { kind: "parsed", value: transported[index](value) },
          `complete owner-constructed ${prefix} numeric payload ${spelling}`);
      }
    }
    for (const [parse, text, prefix] of vectors) for (const replacement of ["q:0", `${prefix}:\"zero\"`, "0"]) {
      const marker = `${prefix}:0`; const payload = replacement === `${prefix}:\"zero\"`;
      const offset = text.indexOf(marker) + (payload ? prefix.length + 1 : 0); const invalid = text.replace(marker, replacement);
      const before = invalid.slice(0, offset).split("\n");
      malformed(parse, invalid, offset, payload ? ["number"] : [prefix + ":number"], payload ? '"zero"' : replacement === "q:0" ? "q" : "0",
        `complete numeric identity ${prefix}/${replacement}`, before.length, before.at(-1).length + 1);
    }
  });

  for (const [name, suffix, expected, found] of [
    ["missing final close", "", [")"], null],
    ["unexpected final token", "]", [",", ")"], "]"],
  ]) await suite.test(`original raw finish-record ${name}`, () => {
    const prefix = "DependencyInventory(operations=[], dependencies=[], components=[]";
    equal(product.parseDependencyInventory(prefix + ")"), { kind: "parsed", value: { operations: [], dependencies: [], components: [] } }, "complete ordered record control");
    malformed(product.parseDependencyInventory, prefix + suffix, prefix.length, expected, found, "complete final-record frame failure");
  });
  await suite.test("original raw empty record requires its closing punctuation", () => {
    equal(product.parseSummary(emptySummaryText), { kind: "parsed", value: emptySummary() }, "complete zero-field parametric record control");
    const text = `Summary(key=body(execution=Execution(instance=BodyInstance(body=body:"${body}", bindings=parametric(0`;
    malformed(product.parseSummary, text, text.length - 1, [")"], "0", "zero-field record cannot accept a scalar");
  });
  await suite.test("original raw numeric literal membership preserves lexical and kind precedence", () => {
    const valid = abiText(64);
    equal(product.parseMetadata(valid), { kind: "parsed", value: abi(64) }, "complete actual numeric literal-union control");
    const number = valid.replace("addressWidth=64", "addressWidth=1e+");
    malformed(product.parseMetadata, number, number.indexOf("1e+"), ["finite decimal number"], "1", "malformed numeric literal is lexical");
    const string = valid.replace('byteOrder="little"', "byteOrder=1e+");
    malformed(product.parseMetadata, string, string.indexOf("1e+"), ['"little"', '"big"'], "1", "wrong literal kind precedes a later numeric token error");
  });
  await suite.test("original raw sequence at end and nonempty non-array are distinct typed failures", () => {
    const incomplete = "DependencyInventory(operations=[";
    malformed(product.parseDependencyInventory, incomplete, incomplete.length, ["]"], null, "sequence opening at end of input");
    const input = emptyFacts(); input.arena.origins = [{ id: 0, producers: [], includesAbsence: false, kind: "open", boundaries: [0] }];
    const marker = `boundaries=${arrayText(["boundary:0"])}`;
    const row = `open(id=origins:0, producers=[], includesAbsence=false, ${marker})`;
    const text = emptyFactsText.replace("origins=[], boundaries=[]", `origins=${arrayText([row])}, boundaries=[]`);
    equal(product.parseFacts(text), { kind: "parsed", value: input }, "complete genuinely declared nonempty origins tuple control");
    const invalid = text.replace(marker, "boundaries=null");
    const offset = invalid.indexOf("boundaries=null") + "boundaries=".length; const before = invalid.slice(0, offset).split("\n");
    malformed(product.parseFacts, invalid, offset, ["nonempty array"], "null", "nonempty tuple wrong kind", before.length, before.at(-1).length + 1);
  });
  await suite.test("original raw numeric identity rejects malformed numeric payload at its lexical site", () => {
    const input = emptyFacts(); input.arena.projections = [{ id: 0, parent: null, projection: { kind: "deref" } }];
    const text = emptyFactsText.replace("projections=[]", `projections=${arrayText(["ProjectionPath(id=path:0, parent=null, projection=deref())"])}`);
    equal(product.parseFacts(text), { kind: "parsed", value: input }, "complete numeric identity valid root");
    const invalid = text.replace("path:0", "path:1e+");
    const offset = invalid.indexOf("1e+"); const before = invalid.slice(0, offset).split("\n");
    malformed(product.parseFacts, invalid, offset, ["finite decimal number"], "1", "numeric identity lexical failure", before.length, before.at(-1).length + 1);
  });
  {
    const input = bodyFacts(); invocationFixture(input, setup());
    const row = input.origins.invocations[0]; row.boundaries = [0];
    await factTransport("original raw invocation boundary nonempty whole transport", ["origins", "invocations"], "invocations=[]", row,
      `call(node=n:1, point=MirPoint(block=b:0, statement=null), alternatives=${arrayText([`InvocationAlternative(resolution=${resolvedText}, context=context:0, arguments=${arrayText([argumentText(0, definitions.parameter), argumentText(1, definitions.capture)])}, result=origins:0, thrown=origins:0, summary=${calleeSummaryText})`])}, boundaries=${arrayText(["boundary:0"])})`);
  }
  await factTransport("original raw error retention nonempty whole transport", ["errorStorage", "errors"], "errors=[]",
    { node: 1, origins: 1, writes: [], retention: [{ source: 0, into: { kind: "return" } }], invalidations: [] },
    `ErrorStorageFact(node=n:1, origins=origins:1, writes=[], retention=${arrayText(["RetentionFact(source=producer:0, into=return())"])}, invalidations=[])`);
  {
    const input = emptyFacts(); input.selectedMemoryDeclarations = [definitions.f];
    await textCase("original raw selected memory declaration nonempty whole transport", input,
      emptyFactsText.replace("selectedMemoryDeclarations=[]", `selectedMemoryDeclarations=${arrayText([`def:"${definitions.f}"`])}`), product.printFacts, product.parseFacts);
  }
  for (const missing of [[0], [1], [0, 1]]) await factOpposite(`borrowed selected formal holes ${missing.join("+")}`, invocationFixture,
    (input, supplied) => {
      const original = supplied.types.signatures[1].parameters;
      const parameters = new Array(2);
      for (const [index, value] of original.entries()) if (!missing.includes(index)) parameters[index] = value;
      supplied.types.signatures[1].parameters = parameters;
    }, missing.map(() => violation("argument-transports-total", nodeSite(1),
      "Transports retain complete selected formals, passing modes and effective actual components exactly once.")));
  await factOpposite("original raw invocation retains boundary references", (input, supplied) => {
    invocationFixture(input, supplied); input.origins.invocations[0].boundaries = [0];
  }, input => { input.origins.invocations[0].boundaries = [99]; },
  [violation("boundary-resolves", nodeSite(1), "A boundary resolves in this exact arena.")]);
  for (const channel of ["yielded", "sent"]) await factOpposite(`original raw selected completion ${channel}`, (input, supplied) => {
    invocationFixture(input, supplied); input.origins.invocations[0].alternatives[0].resolution.decision.completion[channel] = 0;
  }, input => { input.origins.invocations[0].alternatives[0].resolution.decision.completion[channel] = 99; },
  [violation("type-resolves", nodeSite(1), "A fact type resolves in the actual supplied type table.")]);
  await factOpposite("original raw selected receiver and actual context disagree", invocationFixture,
    (input, supplied) => { supplied.types.signatures[1].receiver = 0; },
    [violation("context-arguments-total", nodeSite(1), "Each invocation context retains every actual selected parameter and receiver slot.")]);

  await factOpposite("original raw actual producer projection requires the selected dense row identity", input => {
    input.arena.projections = [{ id: 0, parent: null, projection: { kind: "deref" } }];
    input.arena.producers[0].path = 0;
  }, input => { input.arena.projections[0].id = 99; }, [
    violation("projection-id-dense", arenaSite("projection", "projection", 99), "Projection IDs must equal their dense arena positions."),
    violation("producer-resolves", arenaSite("producer", "producer", 0), "A producer projection must resolve in its own relational arena."),
  ]);
  await factOpposite("original raw actual boundary owner requires the selected dense producer identity", input => {
    input.arena.producers.push({ id: 1, path: null, kind: "shared", definition: definitions.other });
    input.arena.boundaries[0].owner = 1;
  }, input => { input.arena.producers[1].id = 99; }, [
    violation("producer-id-dense", arenaSite("producer", "producer", 99), "Producer IDs must equal their dense arena positions."),
    violation("producer-resolves", arenaSite("boundary", "boundary", 0), "A boundary retains its actual subject and optional mutation-owner producer."),
  ]);
  await suite.test("original raw shared syntax child identity is not an inline object cycle", () => {
    const input = bodyFacts(); const supplied = setup(input);
    const child = { ...header(1), kind: "EmptyStatement", tsonic: null };
    supplied.tir.root.statements.nodes = [child, clone(child)];
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [], "complete repeated actual node identity result");
    supplied.tir.root.statements.nodes = [child, { ...header(2), kind: "EmptyStatement", tsonic: null }];
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [], "complete distinct actual node identity control");
  });
  const unsupportedRefinement = violation("refinement-role-exact", nodeSite(1),
    "A refinement must describe a selected field narrowing or an independently provable index check.");
  for (const [name, row, expected] of [
    ["unresolved guard", { node: 1, kind: "proven", guards: [99] },
      [violation("node-resolves", nodeSite(99), "Every fact retains an actual source occurrence in its declared body domain."), unsupportedRefinement]],
    ["unresolved invalidation", { node: 1, kind: "unproven", guards: [2], reason: { kind: "invalidated", sites: [{ kind: "write", at: nodeRef(99) }] } },
      [unsupportedRefinement, violation("node-resolves", nodeSite(1), "Every fact retains an actual source occurrence in its declared body domain.")]],
    ["valid guard identity with no refinement role", { node: 1, guards: [2], kind: "unproven", reason: { kind: "guard-not-proven", detail: "unknown" } },
      [unsupportedRefinement]],
  ]) await factOpposite(`raw refinement claims retain their exact findings: ${name}`, unchanged,
    input => { input.refinements.refinements = [row]; }, expected);
  await suite.test("original raw genuine prefix unit increment remains a counted loop", () => {
    const input = bodyFacts(); const supplied = setup(input); countedLoop(input, supplied);
    supplied.tir.root.statements.nodes[0].incrementor.kind = "PrefixUnaryExpression";
    supplied.tir.root.statements.nodes[0].incrementor.tsonic.role = "update";
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [], "complete genuine prefix unit increment control");
  });
  await factOpposite("original raw counted loop rejects a different genuine incrementor expression", countedLoop,
    (input, supplied) => {
      const statement = supplied.tir.root.statements.nodes[0];
      statement.incrementor = { ...clone(statement.incrementor.operand), ...header(10, 1) };
      input.refinements.integers = input.refinements.integers.filter(row => row.node !== 11);
    }, [violation("counted-loop-conditions-exact", nodeSite(1), loopMessage)]);
  const writtenFixture = input => {
    input.origins.writes = [{ point: { block: 0, statement: null }, node: 1, operation: "mutation", destination: "binding", targets: [0], owner: 0,
      values: [{ source: null, origins: 0, reason: null }, { source: nodeRef(2), origins: 1, reason: null }], boundaries: [0] }];
  };
  for (const target of ["targets", "owner"]) await factOpposite(`original raw written bound producer ${target}`, writtenFixture,
    input => { if (target === "targets") input.origins.writes[0].targets = [99]; else input.origins.writes[0].owner = 99; },
    [violation("bound-producer-resolves", nodeSite(1), "A producer reference resolves in its exact declared arena.")]);
  await factOpposite("original raw written origin preserves its actual qualified source", writtenFixture,
    input => { input.origins.writes[0].values[1].source.node = 99; },
    [violation("node-resolves", nodeSite(1), "Every fact retains an actual source occurrence in its declared body domain.")]);
  await factOpposite("original raw actual error writes retain their own occurrence sites", input => {
    input.errorStorage.errors = [{ node: 1, origins: 1, writes: [2], retention: [{ source: 0, into: { kind: "return" } }], invalidations: [] }];
  }, input => { input.errorStorage.errors[0].writes = [99]; },
  [violation("node-resolves", nodeSite(99), "Every fact retains an actual source occurrence in its declared body domain.")]);
  await factOpposite("original raw overlapping write retains its actual affected origins", input => {
    input.errorStorage.errors = [{ node: 1, origins: 1, writes: [], retention: [],
      invalidations: [{ kind: "invalidated", at: nodeRef(2), owner: 1, cause: "overlapping-write", affected: 1 }] }];
  }, input => { input.errorStorage.errors[0].invalidations[0].affected = 99; },
  [violation("error-invalidation-origins-resolve", nodeSite(1), "An overlapping error write retains its actual affected origins.")]);
  await factOpposite("original raw selected memory declarations require actual definitions", input => {
    input.selectedMemoryDeclarations = [definitions.f];
  }, input => { input.selectedMemoryDeclarations = [definitions.missing]; },
  [violation("cross-owner-qualified", bodySite(), "Every selected memory declaration retains its actual declaration identity.")]);
  await factOpposite("original raw closed array retains its actual checked declaration", input => {
    input.closedArrays = [{ node: 1, kind: "closed", declarations: [{ kind: "definition", definition: definitions.field }], references: [], literals: [], elements: [] }];
  }, input => { input.closedArrays[0].declarations = [{ kind: "definition", definition: definitions.missing }]; },
  [violation("cross-owner-qualified", nodeSite(1), "A closed array retains actual checked declaration identities.")]);
  // Closed-array declaration targets (SCHEMA-MIGRATION.md 5.3, vectors 5.5). The body has two block-local bindings.
  const closedLocal = (local, owner = body) => ({ kind: "local", local: { body: owner, local } });
  const closedDefinition = definition => ({ kind: "definition", definition });
  const closedLocalMessage = "A closed array's local declaration is a local of this actual checked body.";
  const closedDefinitionMessage = "A closed array retains actual checked declaration identities.";
  const closedDeclarations = declarations => (input, supplied) => {
    supplied.tir.locals = [0, 1].map(id => ({ id, declaration: { kind: "body", value: nodeRef(id + 2) }, name: `binding${id}`,
      role: "binding", capturedFrom: null, mutable: false, storage: 0 }));
    input.closedArrays = [{ node: 1, kind: "closed", declarations, references: [], literals: [], elements: [] }];
  };
  const closedOrder = violation("closed-array-declarations-order", nodeSite(1), orderMessage);
  for (const [name, valid, invalid, expected] of [
    ["CD5 locals in descending index", [closedLocal(0), closedLocal(1)], [closedLocal(1), closedLocal(0)], [closedOrder]],
    ["CD5b a local of a later body before a local of this body", [closedLocal(0)], [closedLocal(0, otherBody), closedLocal(0)],
      body < otherBody ? [closedOrder, violation("cross-owner-qualified", nodeSite(1), closedLocalMessage)] : [violation("cross-owner-qualified", nodeSite(1), closedLocalMessage)]],
    ["CD6 a repeated local", [closedLocal(0)], [closedLocal(0), closedLocal(0)], [closedOrder]],
    ["CD7 a definition before a local", [closedLocal(0), closedDefinition(definitions.field)], [closedDefinition(definitions.field), closedLocal(0)], [closedOrder]],
    ["CD8 definitions in descending identity", [definitions.field, definitions.layout].sort().map(closedDefinition),
      [definitions.field, definitions.layout].sort().reverse().map(closedDefinition), [closedOrder]],
    ["CD8 a repeated definition", [closedDefinition(definitions.field)], [closedDefinition(definitions.field), closedDefinition(definitions.field)], [closedOrder]],
    ["CD9 a local index outside the checked body", [closedLocal(1)], [closedLocal(7)], [violation("cross-owner-qualified", nodeSite(1), closedLocalMessage)]],
    ["CD10 a local of another body", [closedLocal(0)], [closedLocal(0, otherBody)], [violation("cross-owner-qualified", nodeSite(1), closedLocalMessage)]],
    ["CD11 a definition outside the inventory", [closedDefinition(definitions.field)], [closedDefinition(definitions.missing)],
      [violation("cross-owner-qualified", nodeSite(1), closedDefinitionMessage)]],
  ]) await factOpposite(`closed-array declarations: ${name}`, closedDeclarations(valid),
    input => { input.closedArrays[0].declarations = invalid; }, expected);

  const callbackFixture = (input, supplied) => {
    const foreign = summaryOwner(calleeSummaryKey());
    const argument = { kind: "provided", authoredIndex: 0, parameter: definitions.parameter, parameterIndex: 0, repeated: false, passing: "by-value", actual: 0,
      formal: { owner: foreign, producer: 0 }, projection: null };
    input.origins.callbacks = [{ node: 1, argument, timing: "synchronous", rejection: null, inputs: [] }];
    supplied.canonicalArenas.set(ownerKey(foreign), { projections: [], producers: [{ id: 0, path: null, kind: "parameter", index: 0 }],
      contexts: [], boundProducers: [], origins: [], boundaries: [] });
  };
  await factOpposite("a callback entry cannot turn an omitted formal into an authored callable", callbackFixture,
    input => {
      const row = input.origins.callbacks[0];
      const { parameter, parameterIndex, formal } = row.argument;
      row.argument = { kind: "omitted", parameter, parameterIndex, formal };
      assert.equal(product.parseFacts(product.printFacts(input)).kind, "invalid-text");
    }, [violation("argument-transports-total", nodeSite(1), "A callback argument requires an actual provided transport.")]);
  for (const [name, input, badField] of [
    ["argument formal", { kind: "argument-element", parameterIndex: 0, sourceParameterIndex: 0 }, "parameterIndex"],
    ["argument source", { kind: "argument-element", parameterIndex: 0, sourceParameterIndex: 0 }, "sourceParameterIndex"],
    ["receiver element", { kind: "receiver-element", parameterIndex: 1 }, "parameterIndex"],
    ["receiver rejection", { kind: "receiver-rejection", parameterIndex: 2 }, "parameterIndex"],
  ]) await factOpposite(`original raw callback input ${name}`, (facts, supplied) => {
    callbackFixture(facts, supplied); facts.origins.callbacks[0].inputs = [clone(input)];
  }, facts => { facts.origins.callbacks[0].inputs[0][badField] = NaN; },
  [violation("argument-transports-total", nodeSite(1), "A callback input retains actual nonnegative formal channel indices.")]);
  await factOpposite("original raw formal owner absence is not an empty foreign arena", callbackFixture,
    (input, supplied) => { supplied.canonicalArenas.delete(ownerKey(input.origins.callbacks[0].argument.formal.owner)); },
    [violation("cross-owner-qualified", nodeSite(1), "A formal producer retains a resolving qualified relational owner.")]);
  await factOpposite("original raw formal parameter declaration resolves independently", callbackFixture,
    input => { input.origins.callbacks[0].argument.parameter = definitions.missing; },
    [violation("argument-transports-total", nodeSite(1), "A transport retains its actual parameter declaration.")]);
  await factOpposite("original raw instantiated body formal owner supplies its actual binding scope", (input, supplied) => {
    callbackFixture(input, supplied);
    const selected = { kind: "body", execution: { instance: { body: otherBody, bindings: { kind: "instantiated", bindings: emptyBindings() } }, provided: 1 } };
    const actual = tir(); actual.body = otherBody; actual.owner = definitions.other; actual.bindings = clone(selected.execution.instance.bindings);
    actual.signature = 1;
    actual.params = [parameterSyntax(actual, 0, parameter())];
    actual.locals = [{ id: 0, declaration: itemRef(definitions.parameter), name: "argument", role: "parameter", capturedFrom: null, mutable: true, storage: 0 }];
    supplied.types.signatures.push(signature(1, [parameter()], null, definitions.other));
    supplied.bodyRows.set(otherBody, actual);
    const previous = input.origins.callbacks[0].argument.formal.owner;
    supplied.canonicalArenas.set(ownerKey(selected), clone(supplied.canonicalArenas.get(ownerKey(previous))));
    input.origins.callbacks[0].argument.formal.owner = selected;
    supplied.scopeRows.body.push(emptyScope());
  }, (input, supplied) => { supplied.canonicalArenas.delete(ownerKey(input.origins.callbacks[0].argument.formal.owner)); },
  [violation("cross-owner-qualified", nodeSite(1), "A formal producer retains a resolving qualified relational owner.")]);
  // Activations carry the complete instantiated body (SCHEMA-MIGRATION.md 5.4, vectors 5.5).
  const activationOwnerMessage = "An activation retains its actual executed body and its existing owner declaration.";
  const activationSelectedMessage = "A direct activation binding retains the complete selected instance of its actual MIR callee.";
  const activationContextMessage = "A direct activation binding retains the selected invocation alternative at its exact MIR point and value context.";
  const activationOccurrenceMessage = "An activation binding retains its actual MIR call occurrence and qualified source node.";
  const invocationOccurrenceMessage = "An invocation retains its actual MIR call occurrence and qualified source node.";
  const callbackActivation = (node, overrides = {}) => (input, supplied) => {
    invocationFixture(input, supplied);
    input.origins.activations = [{ node, point: { block: 0, statement: null }, activation: { body: otherBody, bindings: parametric() }, context: 0, caller: null,
      entry: clone(input.origins.invocations[0].alternatives[0].arguments[0]), ...overrides }];
  };
  await factOpposite("AC7a an activated body without an owner in the inventory", callbackActivation(2),
    (input, supplied) => { supplied.bodyOwners.set(otherBody, null); },
    [violation("producer-resolves", nodeSite(2), activationOwnerMessage)]);
  await factOpposite("AC7b an activated body whose owner is not an existing definition", callbackActivation(2),
    (input, supplied) => { supplied.bodyOwners.set(otherBody, definitions.missing); },
    [violation("producer-resolves", nodeSite(2), activationOwnerMessage)]);
  await factOpposite("AC9a an activation caller context must resolve", callbackActivation(2, { caller: 0 }),
    input => { input.origins.activations[0].caller = 99; },
    [violation("context-resolves", nodeSite(2), "A value context resolves in this exact arena.")]);
  await factOpposite("AC9b an activation entry formal producer must resolve", callbackActivation(2),
    input => { input.origins.activations[0].entry.formal.producer = 99; },
    [violation("producer-resolves", nodeSite(2), "The actual formal producer resolves in its declared foreign arena.")]);
  // A direct activation: the invocation alternative at node 1 selects the instantiated callee body.
  const directActivation = (input, supplied) => {
    actualDependentActivation(input, supplied);
    const alternative = input.origins.invocations[0].alternatives[0];
    input.origins.activations = [{ node: 1, point: { block: 0, statement: null }, activation: clone(alternative.resolution.activation), context: 0, caller: null, entry: null }];
    supplied.mir.blocks[0].terminator.callee = { kind: "direct", resolution: alternative.resolution };
    supplied.scopeRows.body.push(supplied.scopeRows.body[3]);
  };
  await factOpposite("a direct activation retains an actual call point rather than an unrelated return", directActivation,
    input => { input.origins.activations[0].point.block = 1; },
    [violation("cross-owner-qualified", nodeSite(1), activationOccurrenceMessage)]);
  for (const invalid of [{ block: 99, statement: null }, { block: 0, statement: 0 }]) {
    await factOpposite(`an unresolved direct activation point ${invalid.block}/${invalid.statement}`, directActivation,
      input => { input.origins.activations[0].point = invalid; }, [
        violation("mir-point-resolves", nodeSite(1), "A MIR point names an actual block and statement, or that block's terminator."),
        violation("cross-owner-qualified", nodeSite(1), activationOccurrenceMessage),
      ]);
  }
  await factOpposite("AC4 an identical complete activation is refused", callbackActivation(2),
    input => { input.origins.activations.push(clone(input.origins.activations[0])); },
    [violation("activations-order", nodeSite(2), orderMessage)]);
  await factOpposite("AC4 an identical instantiated activation is refused while its declaration scope remains ready", directActivation,
    input => { input.origins.activations.push(clone(input.origins.activations[0])); },
    [violation("activations-order", nodeSite(1), orderMessage)]);
  await factOpposite("AC7a' a direct activation of a body that no alternative selects and that has no owner", directActivation,
    (input, supplied) => { input.origins.activations[0].activation = { body: otherBody, bindings: parametric() }; supplied.bodyOwners.set(otherBody, null); },
    [violation("producer-resolves", nodeSite(1), activationOwnerMessage), violation("cross-owner-qualified", nodeSite(1), activationSelectedMessage)]);
  await factOpposite("a direct activation at a node without an invocation is not a selected instance", directActivation,
    input => { input.origins.activations[0].node = 2; },
    [violation("cross-owner-qualified", nodeSite(2), activationOccurrenceMessage)]);
  await factOpposite("a direct activation under another value context is not the selected instance", (input, supplied) => {
    directActivation(input, supplied);
    input.arena.contexts.push({ id: input.arena.contexts.length, receiver: null, arguments: [{ kind: "provided", origins: 0 }, { kind: "provided", origins: 0 }], captures: [] });
  }, input => { input.origins.activations[0].context = input.arena.contexts.length - 1; },
    [violation("cross-owner-qualified", nodeSite(1), activationContextMessage)]);
  await factOpposite("a direct activation is not selected by a bodyless alternative", (input, supplied) => {
    invocationFixture(input, supplied);
    input.origins.activations = [{ node: 2, point: { block: 0, statement: null }, activation: { body: otherBody, bindings: parametric() }, context: 0, caller: null,
      entry: clone(input.origins.invocations[0].alternatives[0].arguments[0]) }];
  }, input => { input.origins.activations[0].node = 1; input.origins.activations[0].entry = null; },
    [violation("cross-owner-qualified", nodeSite(1), activationSelectedMessage)]);
  // The selected-instance membership (K-3177) keeps the earlier predicate on malformed numbers and repeated rows.
  await factOpposite("a direct activation under a context that is not a number is never the selected instance", directActivation,
    input => { input.origins.activations[0].context = NaN; },
    [violation("context-resolves", nodeSite(1), "A value context resolves in this exact arena."),
      violation("cross-owner-qualified", nodeSite(1), activationContextMessage)]);
  await factOpposite("an alternative and an activation whose contexts are both not numbers do not select one another", directActivation,
    input => { input.origins.invocations[0].alternatives[0].context = NaN; input.origins.activations[0].context = NaN; },
    [violation("context-resolves", nodeSite(1), "A value context resolves in this exact arena."),
      violation("context-resolves", nodeSite(1), "A value context resolves in this exact arena."),
      violation("cross-owner-qualified", nodeSite(1), activationContextMessage)]);
  await factOpposite("a direct activation at node negative zero is not selected by the invocation at another node", directActivation,
    input => { input.origins.activations[0].node = -0; },
    [violation("node-resolves", nodeSite(-0), nodeMessage), violation("cross-owner-qualified", nodeSite(-0), activationOccurrenceMessage)]);
  await factOpposite("the invocation at node zero is not a repeat of the row at node negative zero and selects its direct activation", directActivation,
    input => {
      input.origins.invocations[0].node = 0;
      input.origins.invocations.unshift({ node: -0, point: { block: 0, statement: null }, kind: "call", alternatives: [], boundaries: [] });
      input.origins.activations[0].node = 0;
    },
    [violation("invocations-order", nodeSite(0), orderMessage),
      violation("node-resolves", nodeSite(-0), nodeMessage), violation("cross-owner-qualified", nodeSite(-0), invocationOccurrenceMessage),
      violation("node-resolves", nodeSite(0), nodeMessage), violation("cross-owner-qualified", nodeSite(0), invocationOccurrenceMessage),
      violation("node-resolves", nodeSite(0), nodeMessage), violation("cross-owner-qualified", nodeSite(0), activationOccurrenceMessage)]);
  await factOpposite("only the first invocation row of a node selects its direct activations", directActivation,
    input => { input.origins.invocations.unshift({ node: 1, point: { block: 0, statement: null }, kind: "call", alternatives: [], boundaries: [] }); },
    [violation("invocations-order", nodeSite(1), orderMessage), violation("cross-owner-qualified", nodeSite(1), activationContextMessage)]);
  // AC2, AC5, AC6: one declaration, one value context, two complete instances that differ only in implementation bindings.
  const twoInstances = (input, supplied) => {
    actualDependentActivation(input, supplied);
    const first = input.origins.invocations[0].alternatives[0];
    const second = clone(first);
    second.resolution.decision.implementationBindings.methodBindings[0].type = 2;
    second.summary.execution.instance.bindings.bindings.methodBindings[0].type = 2;
    second.resolution.activation.bindings.bindings.methodBindings[0].type = 2;
    const secondOwner = summaryOwner(second.summary);
    for (const transport of second.arguments) transport.formal.owner = clone(secondOwner);
    supplied.canonicalArenas.set(ownerKey(secondOwner), clone(supplied.canonicalArenas.get(ownerKey(summaryOwner(first.summary)))));
    input.origins.invocations.push({ ...input.origins.invocations[0], point: { block: 1, statement: null }, alternatives: [second] });
    const block = supplied.mir.blocks[0];
    block.terminator.callee = { kind: "direct", resolution: first.resolution };
    supplied.mir.blocks[1].terminator = { ...block.terminator, callee: { kind: "direct", resolution: second.resolution }, next: 2 };
    supplied.mir.blocks.push({ id: 2, origin: block.origin, tir: nodeRef(1), statements: [],
      terminator: { kind: "return", value: null, origin: block.origin, tir: nodeRef(1) } });
    const rows = new Map([first, second].map(alternative => {
      const actual = clone(supplied.bodyRows.get(alternative.resolution.activation.body));
      actual.bindings = clone(alternative.resolution.activation.bindings); actual.lexicalBindings = clone(alternative.resolution.decision.implementationBindings);
      return [ids.encodeKey([alternative.resolution.activation.body, alternative.resolution.activation.bindings.bindings.methodBindings[0].type]), actual];
    }));
    const base = supplied.context.tirBody;
    supplied.context.tirBody = selected => selected.bindings.kind === "instantiated"
      ? rows.get(ids.encodeKey([selected.body, selected.bindings.bindings.methodBindings[0].type])) : base(selected);
    const scope = supplied.scopeRows.body[3];
    supplied.scopeRows.body.push(emptyScope(), scope, scope, scope, scope, scope);
    input.origins.activations = [first, second].map((alternative, block) => ({ node: 1, point: { block, statement: null }, activation: clone(alternative.resolution.activation), context: 0, caller: null, entry: null }));
    supplied.scopeRows.body.push(scope, scope);
  };
  await factOpposite("AC2/AC5 two instances of one declaration under one value context are distinct ordered activations", twoInstances,
    input => { input.origins.activations.reverse(); },
    [violation("activations-order", nodeSite(1), orderMessage)]);
  await factOpposite("invocations retain actual point order for two calls sharing one source node", twoInstances,
    input => { input.origins.invocations.reverse(); },
    [violation("invocations-order", nodeSite(1), orderMessage)]);
  await factOpposite("AC6 an activation whose complete instance no alternative selects", twoInstances,
    input => { input.origins.activations[1].activation.bindings.bindings.methodBindings[0].type = 3; },
    [violation("cross-owner-qualified", nodeSite(1), activationSelectedMessage)]);
  await factOpposite("AC7c an activation instance whose vector does not fit its owner scope", directActivation,
    input => { input.origins.activations[0].activation.bindings.bindings.methodBindings = []; },
    [violation("cross-owner-qualified", nodeSite(1), activationSelectedMessage), violation("bindings-complete", nodeSite(1), bindingMessage)]);
  // AC3, AC8: same node and instance; contexts, callers and entries order the rows.
  await factOpposite("AC3/AC8 contexts, callers and entries complete the activation order", (input, supplied) => {
    invocationFixture(input, supplied);
    input.arena.contexts.push({ id: input.arena.contexts.length, receiver: null, arguments: [{ kind: "provided", origins: 0 }, { kind: "provided", origins: 0 }], captures: [] });
    const entries = input.origins.invocations[0].alternatives[0].arguments.map(clone);
    const row = (context, caller, entry) => ({ node: 2, point: { block: 0, statement: null }, activation: { body: otherBody, bindings: parametric() }, context, caller, entry });
    input.origins.activations = [row(0, null, entries[0]), row(0, null, entries[1]), row(0, 0, entries[0]), row(0, 1, entries[0]), row(1, null, entries[0])];
  }, input => { const rows = input.origins.activations; input.origins.activations = [rows[1], rows[0], rows[3], rows[2], rows[4]]; },
    [violation("activations-order", nodeSite(2), orderMessage), violation("activations-order", nodeSite(2), orderMessage)]);
  await factOpposite("an argument-sourced activation cannot borrow an omitted formal", (input, supplied) => {
    invocationFixture(input, supplied);
    input.origins.activations = [{ node: 2, point: { block: 0, statement: null }, activation: { body: otherBody, bindings: parametric() },
      context: 0, caller: null, entry: clone(input.origins.invocations[0].alternatives[0].arguments[0]) }];
  }, input => {
    const { parameter, parameterIndex, formal } = input.origins.activations[0].entry;
    input.origins.activations[0].entry = { kind: "omitted", parameter, parameterIndex, formal };
  }, [violation("argument-transports-total", nodeSite(2), "An argument-sourced activation retains an actual provided transport.")]);
  await factOpposite("AC10 two bodies of one definition are two activations", (input, supplied) => {
    invocationFixture(input, supplied);
    const initializer = ids.encodeBodyId({ owner: definitions.other, role: "initializer", ordinal: 0 });
    supplied.bodyOwners.set(initializer, definitions.other);
    const entry = clone(input.origins.invocations[0].alternatives[0].arguments[0]);
    input.origins.activations = [otherBody, initializer].sort().map(selected => ({ node: 2, point: { block: 0, statement: null }, activation: { body: selected, bindings: parametric() }, context: 0, caller: null, entry: clone(entry) }));
  }, input => { input.origins.activations.reverse(); },
    [violation("activations-order", nodeSite(2), orderMessage)]);
  await factOpposite("original raw construction implementation must exist", input => {
    input.origins.constructions = [{ node: 1, root: nodeRef(1), allocation: nodeRef(2), implementation: definitions.callee, body: null, regions: [] }];
  }, input => { input.origins.constructions[0].implementation = definitions.missing; },
  [violation("producer-resolves", nodeSite(1), "A construction retains its actual selected implementation declaration.")]);
  await factOpposite("original raw construction region carries its actual lexical owner", input => {
    input.origins.constructions = [{ node: 1, root: nodeRef(1), allocation: nodeRef(2), implementation: definitions.callee, body: null,
      regions: [{ node: nodeRef(3), owner: definitions.callee, context: 0 }] }];
  }, input => { input.origins.constructions[0].regions[0].owner = definitions.missing; },
  [violation("cross-owner-qualified", nodeSite(1), "Each constructor region retains its actual lexical declaration owner.")]);
  for (const [root, expectedRule, message] of [
    ["facts", "relational-site-resolves", "An escape retains an existing declared library export."],
    ["summary", "relational-site-resolves", "A retention target retains its actual library export."],
  ]) {
    const prepare = (input, supplied) => {
      const target = { kind: "callback", at: { kind: "declared", identity: clone(libraryIdentity), site: 0 } };
      if (root === "facts") input.origins.escapes = [{ point: { block: 0, statement: null }, node: 1, producer: 0, target }];
      else input.retention = [{ at: bodyPosition(input.key), source: 0, into: target }];
    };
    const opposite = (input, supplied) => { supplied.context.libraryExportExists = selected => {
      equal(selected, libraryIdentity, "the actual unresolved library identity"); return false;
    }; };
    if (root === "facts") await factOpposite("original raw unresolved declared escape export", prepare, opposite,
      [violation(expectedRule, nodeSite(1), message)]);
    else await summaryOpposite("original raw unresolved declared retention export", prepare, opposite,
      [violation(expectedRule, summarySite(), message)]);
  }
  await factOpposite("original raw missing selected signature is not a fabricated empty signature", (input, supplied) => {
    invocationFixture(input, supplied);
    const alternative = input.origins.invocations[0].alternatives[0];
    supplied.types.signatures[1].parameters = [];
    alternative.resolution.decision.parameters = []; alternative.arguments = [];
    supplied.tir.root.arguments.nodes = []; supplied.tir.root.tsonic.application.decision.arguments = [];
    input.arena.contexts[0].arguments = [];
    input.refinements.integers = [1, 2].map(node => ({ node, range: null, nonnegative: false }));
  }, input => { input.origins.invocations[0].alternatives[0].resolution.decision.api.signature = 99; },
  [violation("signature-resolves", nodeSite(1), "A fact signature resolves in the actual supplied signature table."),
    violation("summary-reference-exact", nodeSite(1), "An invocation names the actual selected declaration and exact instantiated summary environment.")]);
  await factOpposite("original raw repeated authored tuple consumes two distinct actual components", (input, supplied) => {
    restFixture("finite", input, supplied);
    const alternative = input.origins.invocations[0].alternatives[0];
    supplied.types.signatures[1].parameters = [parameter(definitions.parameter), parameter(definitions.capture)];
    alternative.resolution.decision.parameters = [0, 1].map(index => ({ kind: "argument", parameter: index, argument: 0, component: index, passing: "by-value" }));
    alternative.arguments[1].parameter = definitions.capture; alternative.arguments[1].parameterIndex = 1; alternative.arguments[1].formal.producer = 1;
    supplied.tir.root.tsonic.application.decision.arguments = [0, 1].map(parameter => ({ kind: "provided", parameter, expression: 4 }));
    input.arena.contexts[0].arguments = [{ kind: "provided", origins: 0 }, { kind: "provided", origins: 0 }];
    supplied.canonicalArenas.set(ownerKey(alternative.arguments[0].formal.owner), { projections: [],
      producers: [0, 1].map(index => ({ id: index, path: null, kind: "parameter", index })), contexts: [], boundProducers: [], origins: [], boundaries: [] });
  }, input => { input.origins.invocations[0].alternatives[0].resolution.decision.parameters[1].component = 99; },
  [violation("argument-transports-total", nodeSite(1), "A transport retains its actual selected argument, default, omission or rest mapping and correlated origins.")]);
  await factOpposite("original raw rest membership retains both authored and shape findings", (input, supplied) => {
    restFixture("finite", input, supplied);
  }, (input, supplied) => { supplied.tir.root.tsonic.application.decision.arguments[0].parts[0].expression = 2; }, [
    violation("argument-transports-total", nodeSite(1), "Rest transports retain their actual selected authored spread and value occurrences."),
    violation("argument-transports-total", nodeSite(1), restMessage),
  ]);
  await factOpposite("original raw missing rest projection retains both reference and shape findings", (input, supplied) => {
    restFixture("finite", input, supplied);
  }, input => { input.origins.invocations[0].alternatives[0].arguments[0].projection = 99; }, [
    violation("producer-resolves", nodeSite(1), "A projected fact retains its actual projection-path identity."),
    violation("argument-transports-total", nodeSite(1), restMessage),
  ]);

  await factOpposite("original raw static block owns its actual nested value domain", (input, supplied) => {
    const nested = ids.encodeBodyId({ owner: definitions.layout, role: "class-static-initializer", ordinal: 0 });
    supplied.types.terms.push({ kind: "declared", definition: definitions.layout, arguments: [], facet: "instance", extent: null });
    const root = { ...header(4, 3), kind: "Block", statements: { loc: { pos: 5, end: 7 }, nodes: [
      { ...header(5, 4), kind: "ExpressionStatement", tsonic: null, expression: { ...header(6, 5), kind: "NumericLiteral", text: "1", tokenFlags: [],
        tsonic: { ...typedValue(), role: "value", value: { numerator: 1n, denominator: 1n, negativeZero: false } } } },
    ] }, tsonic: null };
    supplied.tir.root.statements.nodes = [{ ...header(1), kind: "ClassDeclaration", modifiers: null, typeParameters: null, heritageClauses: null,
      name: { ...header(2, 1), kind: "Identifier", text: "Widget", tsonic: { role: "declaration-name", declaration: { kind: "definition", definition: definitions.layout }, storage: 3 } },
      members: { loc: { pos: 3, end: 7 }, nodes: [{ ...header(3, 1), kind: "ClassStaticBlockDeclaration", modifiers: null, body: root,
        tsonic: { template: { body: nested, lexicalBindings: emptyBindings(), dependence: "parametric" } } }] },
      tsonic: { definition: definitions.layout, parameters: [], type: 3, heritage: [], members: [], attributes: [] } }];
    supplied.tir.nestedBodies = [nested];
    supplied.bodyRows.set(nested, { ...tir(), body: nested, owner: definitions.layout, root: clone(root) });
    supplied.bodyOwners.set(nested, definitions.layout);
  }, input => { input.refinements.integers = [{ node: 6, range: null, nonnegative: false }]; }, [
    violation("node-resolves", nodeSite(6), "Every fact retains an actual source occurrence in its declared body domain."),
    violation("integer-facts-domain-exact", bodySite(), "Integer proofs retain every actual checked value occurrence, including explicit absent proofs."),
  ]);
  await suite.test("original raw instantiated self binding keys use both actual self arms", () => {
    const scope = { ...emptyScope(), selfOwners: [definitions.f, definitions.other] };
    const input = emptyFacts();
    input.execution.instance.bindings = { kind: "instantiated", bindings: { ...emptyBindings(), selfBindings: [
      { kind: "bound", owner: definitions.f, type: 0 }, { kind: "rigid", owner: definitions.other },
    ] } };
    const supplied = setup(input, [scope]);
    supplied.tir.bindings = clone(input.execution.instance.bindings); supplied.mir.bindings = clone(input.execution.instance.bindings);
    supplied.context.bindingScopeOf = selected => selected === definitions.f ? clone(scope) : emptyScope();
    supplied.canonicalArenas.set(ownerKey({ kind: "body", execution: input.execution }), clone(input.arena));
    supplyScopes(supplied, { kind: "body", execution: input.execution }, [scope]);
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [], "complete canonical instantiated self binding vector");
    supplied.context.bindingScopeOf = selected => selected === definitions.f
      ? { ...emptyScope(), selfOwners: [definitions.other, definitions.f] } : emptyScope();
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [violation("bindings-complete", { kind: "execution", execution: input.execution }, bindingMessage)],
      "complete independently declared reversed self-owner scope refusal");
  });
  const physicalRecord = supplied => {
    const record = metadata(); withField(record, supplied);
    supplied.metadataRows.set(definitions.layout, clone(record));
    return record;
  };
  await factOpposite("original raw raw-location pointee retains actual selected layout source", (input, supplied) => {
    input.rawLocations = [{ node: 1, operation: "to-raw", pointee: 0, layout: clone(layoutReference), context: 0, bindings: emptyBindings() }];
    supplied.scopeRows.body.push(emptyScope());
  }, input => { input.rawLocations[0].pointee = 1; },
  [violation("cross-owner-qualified", nodeSite(1), "A raw location retains its actual selected pointee layout.")]);
  await factOpposite("original raw field binding owner retains actual physical correspondence", (input, supplied) => {
    physicalRecord(supplied); input.fieldBindings = [boundField(1)]; supplied.scopeRows.body.push(emptyScope());
  }, input => { input.fieldBindings[0].owner = 0; },
  [violation("cross-owner-qualified", nodeSite(1), "A bound field retains its exact authored owner and pointee correspondence.")]);
  await factOpposite("original raw memory bound occurrence names an actual complete record row", (input, supplied) => {
    input.recordBindings = [{ node: 2, result: 0, layoutExpression: nodeRef(3), layout: clone(layoutReference), context: 0, bindings: emptyBindings(), fields: [] }];
    input.memoryBindings = [{ kind: "bound", node: 1, record: 2 }]; supplied.scopeRows.body.push(emptyScope());
  }, input => { input.memoryBindings[0].record = 99; },
  [violation("metadata-reference-resolves", nodeSite(1), "A bound memory occurrence retains its actual complete record-binding row.")]);
  await metadataOpposite("original raw physical owner mismatch retains both existing checks", withField,
    input => { input.fields[0].owner = 0; }, [
      violation("cross-owner-qualified", metadataSite(), "A physical field must retain its actual owner type."),
      violation("cross-owner-qualified", metadataSite(), "A field cannot borrow another owner, value type or selected child layout."),
    ]);
  await metadataOpposite("original raw repeated physical declaration retains geometry and member findings", (input, supplied) => {
    withField(input, supplied);
    const second = memoryField(1, definitions.other); second.byteOffset = 8n;
    input.fields.push(second); input.layouts[1].fields.push(1); supplied.scopeRows.metadata.push(emptyScope());
  }, input => { input.fields[1].member.primary = definitions.field; }, [
    violation("layout-geometry-consistent", metadataSite(), "A layout cannot repeat the same selected physical declaration."),
    violation("member-correspondence-exact", metadataSite(), "A field retains its complete selected member group, primary and value correspondence."),
  ]);
  await metadataOpposite("original raw missing selected physical declaration retains complete selected group", withField,
    input => { input.fields[0].member.selectedDeclarations = [definitions.missing]; }, [
      violation("definition-resolves", metadataSite(), "A selected physical declaration must exist in the supplied definition inventory."),
      violation("member-correspondence-exact", metadataSite(), "A field retains its complete selected member group, primary and value correspondence."),
      violation("member-correspondence-exact", metadataSite(), "A selected member retains its actual selected declaration group."),
    ]);

  await suite.test("failed comparison occurrences with identical labels retain both complete values", () => {
    const sparse = new Array(2); sparse[1] = undefined;
    const comparisons = [
      { actual: { number: -0, special: NaN, wide: 9007199254740993n, sparse }, expected: { number: 0, special: NaN, wide: 9007199254740993n, sparse } },
      { actual: [Infinity, -Infinity, undefined, "second actual"], expected: [Infinity, -Infinity, undefined, "second expected"] },
    ];
    const retained = [];
    for (const { actual, expected } of comparisons) {
      let message = "";
      assert.throws(() => equal(actual, expected, "same complete comparison label"), error => {
        message = error.message; return error.code === "ERR_ASSERTION";
      });
      const paths = /; complete actual: (.*?); complete expected: (.*?); readable values:/u.exec(message);
      assert.equal(paths !== null, true, "bounded failure names both complete retained files");
      retained.push({ actual: paths[1], expected: paths[2] });
    }
    assert.equal(new Set(retained.flatMap(value => [value.actual, value.expected])).size, 4, "each failed occurrence has its own actual and expected files");
    for (const [index, files] of retained.entries()) {
      assert.equal(isDeepStrictEqual(deserialize(readFileSync(files.actual)), comparisons[index].actual), true, "complete earlier actual survives a later same-label failure");
      assert.equal(isDeepStrictEqual(deserialize(readFileSync(files.expected)), comparisons[index].expected), true, "complete earlier expected survives a later same-label failure");
    }
  });

  await suite.test("authored adjacent descriptors execute the real owning ports with complete outcomes", async () => {
    const invalid = result => ({ kind: "refused", diagnostics: [{ code: "invalid-text", message: `Expected ${result.expected.join(" or ")}`,
      site: { offset: result.offset, line: result.line, column: result.column, expected: result.expected, found: result.found } }] });
    const deps = {
      modules: ["ir-facts"], evidenceDirectory: resolve(repository, ".temp/host-case-evidence"), canonical: path => realpathSync(resolve(repository, path)) === resolve(repository, path) ? path : null,
      readText: path => readFileSync(resolve(repository, path), "utf8"), list: path => readdirSync(resolve(repository, path)), decode: text => JSON.parse(text),
      adapters: {
        function: async input => { const parsed = product.parseDependencyInventory(input.text); return parsed.kind === "parsed" ? { kind: "accepted", value: parsed.value, diagnostics: [] } : invalid(parsed); },
        verifier: async input => { const parsed = product.parseDependencyInventory(input.text); if (parsed.kind === "invalid-text") return invalid(parsed);
          const diagnostics = completeVerification(product.verifyDependencyInventory(parsed.value, setup().context, verificationAccount()));
          return diagnostics.length === 0 ? { kind: "accepted", value: [], diagnostics: [] } : { kind: "refused", diagnostics: diagnostics.map(value => ({ code: value.rule,
            message: value.detail.map(part => part.value).join(""), site: value.site })) }; },
      },
    };
    for (const [level, name] of [["function", "dependency-inventory-empty"], ["function", "dependency-inventory-invalid"], ["verifier", "dependency-inventory-empty"], ["verifier", "dependency-inventory-missing-component"]]) {
      const path = `test/host-cases/ir-facts/${level}/${name}.case.json`;
      const expected = JSON.parse(readFileSync(resolve(repository, `test/host-cases/ir-facts/${level}/${name}.expected.json`), "utf8"));
      equal(await runCase(deps, path), { status: "passed", path, outcome: expected }, `${level}/${name}: full real owning result`);
    }
  });

  await suite.test("100000-level body and summary projection chains print parse and verify linearly", () => {
    const rows = Array.from({ length: 100000 }, (_, id) => ({ id, parent: id === 0 ? null : id - 1, projection: { kind: "index", constant: 0n } }));
    const authored = arrayText(rows.map(row => `ProjectionPath(id=path:${row.id}, parent=${row.parent === null ? "null" : `path:${row.parent}`}, projection=index(constant=0n))`));
    const input = emptyFacts(); input.arena.projections = rows;
    const expected = emptyFactsText.replace("projections=[]", `projections=${authored}`);
    equal(product.printFacts(input), expected, "complete independently authored 100000-link body text");
    equal(product.parseFacts(expected), { kind: "parsed", value: input }, "complete 100000-link body decode");
    const supplied = setup(input, []);
    equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [], "complete 100000-link body verifier");
    const retained = emptySummary(); retained.arena.projections = rows;
    const summaryExpected = emptySummaryText.replace("projections=[]", `projections=${authored}`);
    equal(product.printSummary(retained), summaryExpected, "complete independently authored 100000-link summary text");
    equal(product.parseSummary(summaryExpected), { kind: "parsed", value: retained }, "complete 100000-link summary decode");
    supplied.canonicalArenas.set(ownerKey(summaryOwner(retained.key)), clone(retained.arena));
    supplyScopes(supplied, { kind: "summary", summary: retained.key }, []);
    equal(completeVerification(product.verifySummary(retained, supplied.context, { account: verificationAccount(), conditionRefusal })), [], "complete 100000-link summary verifier");
  });
  await suite.test("100000-level exact metadata element chain uses actual type and ABI data", () => {
    const input = metadata(); const supplied = setup();
    supplied.types.terms = [{ kind: "primitive", primitive: "int64" }];
    for (let id = 1; id < 100000; id += 1) {
      supplied.types.terms.push({ kind: "fixed-array", element: id - 1, extent: { length: 1n, runtimeBase: "bigint" } });
      input.layouts.push({ id, occurrence: itemRef(definitions.layout), source: id, dataLayout: definitions.abi64,
        byteSize: 8n, byteAlignment: 8n, stride: 8n, kind: "array", length: 1n, runtimeBase: "bigint", element: id - 1 });
    }
    input.root = 99999; supplied.metadataRows.set(definitions.layout, clone(input));
    const occurrence = `item(value=ItemNodeRef(owner=def:"${definitions.layout}", node=n:0))`;
    const layouts = [`value(id=layout:0, occurrence=${occurrence}, source=t:0, dataLayout=def:"${definitions.abi64}", byteSize=8n, byteAlignment=8n, stride=8n, fields=[])`];
    for (let id = 1; id < 100000; id += 1) layouts.push(`array(id=layout:${id}, occurrence=${occurrence}, source=t:${id}, dataLayout=def:"${definitions.abi64}", byteSize=8n, byteAlignment=8n, stride=8n, length=1n, runtimeBase="bigint", element=layout:${id - 1})`);
    const expected = `memory-layout(key=${keyText("layout")}, root=layout:99999, layouts=${arrayText(layouts)}, fields=[])\n`;
    equal(product.printMetadata(input), expected, "complete independently authored 100000-link metadata text");
    equal(product.parseMetadata(expected), { kind: "parsed", value: input }, "complete 100000-link metadata decode");
    equal(completeVerification(product.verifyMetadata(input, supplied.context, verificationAccount())), [], "complete 100000-link metadata verifier");
  });
  await suite.test("Facts selects an actual provided-count entry, including valid zero, without an ordinal default", () => {
    for (const provided of [0, 1, 2]) {
      const input = emptyFacts(); input.execution.provided = provided;
      const supplied = setup(input, []);
      const parameters = [definitions.parameter, definitions.capture].map(declaration => ({ declaration, kind: "optional", type: 0, passing: "by-value", initializer: null, acceptsOmission: true }));
      supplied.types.signatures[0].parameters = parameters;
      supplied.tir.params = parameters.map((formal, local) => parameterSyntax(supplied.tir, local, formal));
      supplied.tir.locals = supplied.tir.params.map(header => ({ id: header.tsonic.local.local, declaration: itemRef(header.tsonic.declaration),
        name: "parameter", role: "parameter", capturedFrom: null, mutable: true, storage: 0 }));
      supplied.mir.locals = parameters.map((parameter, id) => ({ id, storage: parameter.type, role: { kind: "parameter", index: id }, mode: parameter.passing,
        source: { body, local: id }, origin: sourceOrigin(id) }));
      supplied.mir.entries = [2, 1, 0].map(provided => ({ provided, block: 0 }));
      equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [], "the explicitly selected entry resolves in the complete authored entry table");
      supplied.mir.entries = [];
      verificationStops(account => product.verifyFacts(input, supplied.mir, supplied.context, account));
      assert.equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())).some(row => row.rule === "execution-entry-exact"), true);
    }
    for (const provided of [-0, -1, 0.5, NaN, Infinity, 1]) {
      const input = emptyFacts(); input.execution.provided = provided;
      const supplied = setup(input, []);
      assert.equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())).some(row => row.rule === "execution-entry-exact"), true,
        "invalid or absent provided counts never select entry zero");
    }
    const input = emptyFacts(); const supplied = setup(input, []);
    supplied.mir.entries = [{ provided: 0, block: 0 }, { provided: 2, block: 0 }];
    input.execution.provided = 1;
    assert.equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())).some(row => row.rule === "execution-entry-exact"), true);
    supplied.mir.entries = [{ provided: 1, block: 0 }, { provided: 2, block: 0 }];
    input.execution.provided = 0;
    assert.equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())).some(row => row.rule === "execution-entry-exact"), true);
  });

  await suite.test("declared Summary owners use their complete selected request and genuine item or body source witness", () => {
    for (const source of [itemRef(definitions.callee), { kind: "body", value: nodeRef(1) }]) {
      const supplied = setup(); const input = summary();
      input.key = { kind: "declared", execution: { request: { definition: definitions.callee, endpoint: "api-signature", ordinal: 2, bindings: parametric() }, provided: 0 } };
      input.signature = 1;
      supplied.types.signatures.push({ ...signature(1, [], null, definitions.callee), owner: clone(source) });
      supplied.signatureRequests.set(signatureRequestKey(input.key.execution.request), 1);
      const entry = product.summaryKey(input.key);
      supplied.context.declaredInputsOf = key => product.summaryKey(key) === entry ? { implicitReceiver: false, captures: 0 } : null;
      supplied.context.declarationSourceOf = definition => definition === definitions.callee ? source : itemRef(definition);
      input.arena.producers[0].at = { kind: "node", node: clone(source) };
      input.arena.boundaries[0].at = { kind: "node", node: clone(source) };
      input.retention = [{ at: { kind: "declared", execution: input.key.execution, source: clone(source) }, source: 0, into: { kind: "callback", at: { kind: "node", node: clone(source) } } }];
      supplied.canonicalArenas.set(ownerKey(summaryOwner(input.key)), clone(input.arena));
      supplyScopes(supplied, { kind: "summary", summary: input.key }, [emptyScope(), emptyScope()]);
      equal(completeVerification(product.verifySummary(input, supplied.context, { account: verificationAccount(), conditionRefusal })), [], "a real ready selected declaration occurrence supplies the bodyless source provenance");
      for (const absent of [null, source.kind === "body" ? itemRef(definitions.callee) : { kind: "body", value: nodeRef(0) },
        source.kind === "body" ? { ...source, value: { ...source.value, node: 2 } } : itemRef(definitions.other)]) {
        supplied.context.declarationSourceOf = () => absent;
        assert.equal(completeVerification(product.verifySummary(input, supplied.context, { account: verificationAccount(), conditionRefusal })).some(row => row.rule === "cross-owner-qualified"), true);
      }
      supplied.context.declarationSourceOf = () => source;
      for (const provided of [-0, -1, 0.5, NaN, Infinity, 1]) {
        const changed = clone(input); changed.key.execution.provided = provided;
        assert.equal(completeVerification(product.verifySummary(changed, supplied.context, { account: verificationAccount(), conditionRefusal })).some(row => row.rule === "summary-entry-exact"), true);
      }
      supplied.types.signatures[1].parameters = [{ ...parameter(), kind: "rest" }];
      input.parameters = [{ slot: { kind: "parameter", index: 0 }, reads: completePaths(), writes: completePaths() }];
      equal(completeVerification(product.verifySummary(input, supplied.context, { account: verificationAccount(), conditionRefusal })), [], "rest is not counted as a supplied fixed argument");
    }
    const value = emptySummary();
    value.key = { kind: "declared", execution: { request: { definition: definitions.callee, endpoint: "api-signature", ordinal: 2, bindings: parametric() }, provided: 0 } };
    const authored = emptySummaryText.replace(bodySummaryText,
      `declared(execution=DeclaredExecution(request=SignatureRequest(definition=def:"${definitions.callee}", endpoint="api-signature", ordinal=2, bindings=parametric()), provided=0))`);
    equal(product.printSummary(value), authored, "complete independently authored declared execution wire");
    equal(product.parseSummary(authored), { kind: "parsed", value }, "complete declared execution record round trip");
  });

  await suite.test("flow memory references keep their own exact metadata proof after static observations move out", () => {
    for (const kind of ["layout", "field"]) for (const missing of ["absent", "wrong-family", "wrong-row"]) {
      const input = bodyFacts(); const supplied = setup(input);
      physicalRecord(supplied);
      if (kind === "layout") input.rawLocations = [{ node: 1, operation: "to-raw", pointee: 0, layout: clone(layoutReference), context: 0, bindings: emptyBindings() }];
      else input.fieldBindings = [boundField(1)];
      supplied.canonicalArenas.set(ownerKey(owner()), clone(input.arena));
      supplied.scopeRows.body.push(emptyScope());
      supplyScopes(supplied, { kind: "body", execution: input.execution }, supplied.scopeRows.body);
      equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())), [], "complete real flow-memory fixture before its independent metadata opposite");
      if (missing === "absent") supplied.metadataRows.set(definitions.layout, null);
      else if (missing === "wrong-family") supplied.metadataRows.set(definitions.layout, { ...abi(64), key: metadata().key });
      else if (kind === "layout") input.rawLocations[0].layout.layout = 99;
      else input.fieldBindings[0].field.field = 99;
      verificationStops(account => product.verifyFacts(input, supplied.mir, supplied.context, account));
      assert.equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())).some(row => row.rule === "metadata-reference-resolves"), true);
    }
    const input = bodyFacts(); const supplied = setup(input);
    input.origins.escapes = [{ point: { block: 0, statement: null }, node: 1, producer: 0,
      target: { kind: "callback", at: { kind: "node", node: itemRef(definitions.f) } } }];
    verificationStops(account => product.verifyFacts(input, supplied.mir, supplied.context, account));
    assert.equal(completeVerification(product.verifyFacts(input, supplied.mir, supplied.context, verificationAccount())).some(row => row.rule === "cross-owner-qualified"), true);
  });

  async function verifyFreshDeclarations() {
    const module = hostCatalogue.find(row => row.name === "ir-facts");
    const tooling = process.env.TSONIC_TOOLING_ROOT === undefined ? repository : realpathSync(process.env.TSONIC_TOOLING_ROOT);
    const areas = JSON.parse(readFileSync(resolve(repository, "test/architecture/quarantine/areas.json"), "utf8"));
    const deps = isolationDeps(tooling, areas.areas.map(area => area.directory));
    const interfaces = ["ids/contract", "ids/index", "diag/contract", "diag/index", "ir-types/contract", "ir-types/index", "ir-hir/contract", "ir-hir/index",
      "ir-infer/contract", "ir-tir/contract", "ir-tir/index", "ir-mir/contract", "ir-mir/index", "snapshot/contract", "dataflow/contract", "dataflow/index"].map(name => `packages/host/src/${name}.ts`);
    const files = new Map();
    const visit = directory => {
      for (const entry of readdirSync(resolve(repository, directory), { withFileTypes: true })) {
        const path = `${directory}/${entry.name}`;
        assert.equal(entry.isSymbolicLink(), false, "strict declaration sources are actual originals");
        if (entry.isDirectory()) visit(path);
        else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts")) files.set(path, readFileSync(resolve(repository, path), "utf8"));
      }
    };
    for (const name of ["ids", "diag", "ir-types", "ir-hir", "ir-infer", "ir-tir", "ir-mir", "snapshot", "dataflow", "step"]) visit(`packages/host/src/${name}`);
    const graph = await deps.graph(files);
    const production = new Set(interfaces);
    for (const path of production) for (const edge of graph) if (edge.source === path && edge.target !== null) {
      assert.equal(files.has(edge.target), true, "the actual public dependency closure stays in the admitted original owners");
      production.add(edge.target);
    }
    let stage;
    try {
      const report = await compileIsolated({ ...deps, discard: directory => { stage = directory; } }, module, {
        root: repository, sourceFiles, interfaceSources: interfaces, declarationSources: [...production], outputDirectory: ".temp/ir-facts-isolation",
      });
      const evidence = resolve(repository, ".analysis/20261110-host-f-ir-facts"); mkdirSync(evidence, { recursive: true });
      writeFileSync(resolve(evidence, "strict-isolation.json"), JSON.stringify(report, null, 2));
      equal(report.findings, [], "whole strict isolation has no source, private, SDK or inventory escape");
      assert.equal(report.status, "passed", "whole strict isolation compiles actual implementations against fresh actual dependency declarations");
      const consumer = resolve(stage, "consumer"); cpSync(resolve(stage, "owner-declarations"), consumer, { recursive: true });
      for (const entry of report.provenance) {
        const path = resolve(consumer, relative(repository, entry.source).replace(/\.ts$/u, ".d.ts"));
        mkdirSync(dirname(path), { recursive: true }); copyFileSync(entry.declaration, path);
      }
      const prefix = [
        'import { printFacts, parseFacts, verifyFacts, verifyLiveness, printSummary, parseSummary, verifySummary, printMetadata, parseMetadata, verifyMetadata, printDependencyInventory, parseDependencyInventory, verifyDependencyInventory } from "./packages/host/src/ir-facts/index.js";',
        'import type { BodyFacts, Summary, MetadataRecord, DependencyInventory, FactsVerificationContext } from "./packages/host/src/ir-facts/contract.js";',
        'import type { DataflowAccount, CallerRefusal } from "./packages/host/src/dataflow/contract.js";',
        "declare const account: DataflowAccount; declare const conditionRefusal: CallerRefusal;",
        'import type { MirBody } from "./packages/host/src/ir-mir/contract.js";',
        "declare const facts: BodyFacts; declare const summary: Summary; declare const metadata: MetadataRecord; declare const graph: DependencyInventory; declare const context: FactsVerificationContext; declare const mir: MirBody;",
        'const values = [printFacts(facts), parseFacts(""), verifyFacts(facts, mir, context, account), printSummary(summary), parseSummary(""), verifySummary(summary, context, { account, conditionRefusal }), printMetadata(metadata), parseMetadata(""), verifyMetadata(metadata, context, account), printDependencyInventory(graph), parseDependencyInventory(""), verifyDependencyInventory(graph, context, account), verifyLiveness(facts.liveness, facts.execution.instance, mir, context, account)]; void values;',
      ].join("\n");
      const cases = [["all-ports", "", []], ["removed-accountless-facts", "verifyFacts(facts, mir, context);", [2554]], ["removed-accountless-summary", "verifySummary(summary, context);", [2554]], ["sparse-diagnostics", [
        'import type { Diagnostic } from "./packages/host/src/diag/contract.js";',
        "const diagnostics: readonly Diagnostic[] = new Array<Diagnostic>(3);",
        "const supplied: FactsVerificationContext = { ...context, diagnostics };",
        "verifyFacts(facts, mir, supplied, account);",
      ].join("\n"), []], ["total-numeric-identity-references", [
        'import { nodeId, openBoundaryId } from "./packages/host/src/ids/index.js";',
        'import type { ExecutionDependency } from "./packages/host/src/ir-facts/contract.js";',
        "declare const actual: ExecutionDependency;",
        "const supplied: ExecutionDependency = { ...actual, at: { ...actual.at, node: nodeId(NaN) } };",
        "verifyDependencyInventory({ ...graph, dependencies: [supplied] }, context, account);",
        "void openBoundaryId(-0);",
      ].join("\n"), []], ["sparse-signature-parameters", [
        'import type { Signature, SignatureParameter } from "./packages/host/src/ir-types/contract.js";',
        "declare const actualSignature: Signature;",
        "const parameters: readonly SignatureParameter[] = new Array<SignatureParameter>(1);",
        "const suppliedSignature: Signature = { ...actualSignature, parameters };",
        "verifySummary(summary, { ...context, types: { ...context.types, signatures: [suppliedSignature] } }, { account, conditionRefusal });",
        "verifyFacts(facts, mir, { ...context, types: { ...context.types, signatures: [suppliedSignature] } }, account);",
      ].join("\n"), []], ["sparse-verifier-peer-rows", [
        'import type { TypeTerm, Signature } from "./packages/host/src/ir-types/contract.js";',
        'import type { BodyCaptureRow } from "./packages/host/src/ir-infer/contract.js";',
        'import type { TirBody, TypedPhase } from "./packages/host/src/ir-tir/contract.js";',
        'import type { ParameterDeclaration } from "./packages/host/src/ir-hir/contract.js";',
        'import type { MirBlock, MirLocal, MirStatement } from "./packages/host/src/ir-mir/contract.js";',
        "declare const actualBlock: MirBlock; declare const actualTir: TirBody;",
        "const terms: readonly TypeTerm[] = new Array<TypeTerm>(1);",
        "const signatures: readonly Signature[] = new Array<Signature>(1);",
        "const blocks: readonly MirBlock[] = new Array<MirBlock>(1);",
        "const locals: readonly MirLocal[] = new Array<MirLocal>(1);",
        "const statements: readonly MirStatement[] = new Array<MirStatement>(1);",
        "const peerBlock: MirBlock = { ...actualBlock, statements };",
        "const peerTir: TirBody = { ...actualTir, params: new Array<ParameterDeclaration<TypedPhase>>(1), captures: new Array<BodyCaptureRow>(2) };",
        "verifyFacts(facts, { ...mir, blocks: [peerBlock], locals }, { ...context, types: { ...context.types, terms, signatures }, tirBody: () => peerTir }, account);",
        "verifyFacts(facts, { ...mir, blocks }, context, account);",
      ].join("\n"), []], ["facts-readonly", "facts.execution.instance.body = facts.execution.instance.body;", [2540]],
        ["facts-current-source-scope-root", 'context.sourceBindingScopesOf({ kind: "body", execution: facts.execution });', []],
        ["facts-retired-scope-reader", 'context.bindingScopesOf({ kind: "body", instance: facts.execution.instance });', [2551]],
        ["facts-retired-instance-scope-root", 'context.sourceBindingScopesOf({ kind: "body", instance: facts.execution.instance });', [2353]],
        ["tir-current-instance-scope-root", [
          'import type { TirBody, TirVerifierInput } from "./packages/host/src/ir-tir/contract.js";',
          'declare const typed: TirVerifierInput; declare const actualTir: TirBody;',
          'typed.bindingScopesOf({ kind: "body", instance: facts.execution.instance }, actualTir, null);',
        ].join("\n"), []],
        ["summary-readonly", "summary.result = summary.result;", [2540]], ["metadata-readonly", "metadata.key.definition = metadata.key.definition;", [2540]],
        ["inventory-readonly", "graph.dependencies = [];", [2540]], ["producer-vector-readonly", "facts.arena.producers.push(facts.arena.producers[0]);", [2339]],
        ...["parseFacts", "parseSummary", "parseMetadata", "parseDependencyInventory"].map(name => [name, `${name}(0);`, [2345]]),
        ["printFacts", "printFacts(summary);", [2740]], ["printSummary", "printSummary(facts);", [2740]],
        ["printMetadata", "printMetadata(graph);", [2345]], ["printDependencyInventory", "printDependencyInventory(metadata);", [2345]],
        ["verifyFacts", "verifyFacts(summary, mir, context, account);", [2740]], ["verifySummary", "verifySummary(facts, context, { account, conditionRefusal });", [2740]],
        ["verifyLiveness", "verifyLiveness(facts.liveness, facts.execution.instance, mir, context, 0);", [2345]],
        ["verifyMetadata", "verifyMetadata(graph, context, account);", [2345]], ["verifyDependencyInventory", "verifyDependencyInventory(metadata, context, account);", [2345]],
      ];
      const results = [];
      for (const [name, statement, expected] of cases) {
        const path = `${name}.ts`; writeFileSync(resolve(consumer, path), `${prefix}\n${statement}\n`);
        const config = `${name}.json`; writeFileSync(resolve(consumer, config), JSON.stringify({ compilerOptions: {
          strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noUnusedLocals: true, noUnusedParameters: true,
          noImplicitReturns: true, noFallthroughCasesInSwitch: true, skipLibCheck: false, noEmit: true, target: "es2022", lib: ["es2022"],
          module: "nodenext", moduleResolution: "nodenext", types: [],
        }, files: [path] }));
        const result = deps.run(consumer, resolve(consumer, config)); results.push({ name, ...result });
        const actual = [...result.diagnostics.matchAll(/error TS(\d+):/gu)].map(match => Number(match[1]));
        equal(actual, expected, `${name}: exact independently expected strict consumer diagnostics`, result);
        assert.equal(result.status, expected.length === 0 ? 0 : 1, `${name}: actual compiler terminal status`);
        assert.equal(result.loadedFiles.includes(resolve(consumer, "packages/host/src/ir-facts/index.d.ts")), true, `${name}: actual fresh declaration consumer`);
        assert.equal(result.loadedFiles.every(path => path.startsWith(`${consumer}/`) || deps.platform.language.includes(path)), true, `${name}: no source or platform escape`);
      }
      writeFileSync(resolve(evidence, "strict-consumers.json"), JSON.stringify(results, null, 2));
    } finally { if (stage !== undefined) deps.discard(stage); }
  }

  await suite.test("all current actual emitted runtime product files have nonempty source-identified 100 percent coverage", async () => {
    const productPaths = sourceNames.map(name => resolve(repository, `packages/host/dist/ir-facts/${name}.js`));
    const coverage = await post("Profiler.takePreciseCoverage");
    const result = coverage.result.filter(script => productPaths.some(path => pathToFileURL(path).href === script.url));
    const sources = [];
    for (const script of result) {
      const source = await post("Debugger.getScriptSource", { scriptId: script.scriptId });
      sources.push({ scriptId: script.scriptId, url: script.url, text: source.scriptSource });
    }
    const raw = [{ result, sources }];
    const report = checkCoverage({ canonical: path => realpathSync(path), readText: path => readFileSync(path, "utf8"), parse: parseSources,
      project: (url, text) => url.startsWith("file:") && productPaths.includes(fileURLToPath(url)) ? { path: fileURLToPath(url), text } : null,
    }, [...productPaths, ...["contract", "conditions-data", "initialization-data", "cells-data", "relations-data", "arena-data", "summary-data", "application-data"].map(name => resolve(repository, `packages/host/src/ir-facts/${name}.ts`))], raw);
    const evidence = resolve(repository, ".analysis/20261110-host-f-ir-facts"); mkdirSync(evidence, { recursive: true });
    writeFileSync(resolve(evidence, "product-coverage.json"), JSON.stringify(report, null, 2));
    writeFileSync(resolve(evidence, "product-source-identity.json"), JSON.stringify({ sources: sourceHashes,
      emitted: productPaths.map(path => [path, hash(readFileSync(path))]) }, null, 2));
    equal(sourceFiles.map(path => [path, hash(readFileSync(resolve(repository, path)))]), sourceHashes, "all actual original source inputs remain unchanged throughout the whole proof");
    equal(report.findings, [], "actual product coverage has no exclusions, empty reports, source-identity mismatches or uncovered logic");
    equal(report.files, [...productPaths.map(path => ({ path: realpathSync(path), sourceHash: hash(readFileSync(path)), status: "covered", lines: 100, branches: 100, functions: 100 })),
      ...["contract", "conditions-data", "initialization-data", "cells-data", "relations-data", "arena-data", "summary-data", "application-data"].map((name, index) => ({ path: realpathSync(resolve(repository, `packages/host/src/ir-facts/${name}.ts`)), sourceHash: sourceHashes[index][1], status: "not-applicable", lines: null, branches: null, functions: null }))],
    "every actual runtime product owner is nonempty 100/100/100; the eight actual type-only declarations are N/A");
  });
});
import { typeParameterDeclaration as parameterDef } from "./fixtures/type-parameter-declarations.mjs";
