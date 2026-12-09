import { conditionRefusal } from "./fixtures/facts-verification.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { copyFileSync, cpSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { Session } from "node:inspector";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import { checkCoverage } from "../architecture/host/coverage.mjs";
import { hostCatalogue } from "../architecture/host/catalogue.mjs";
import { parseSources } from "../architecture/host/import-graph.mjs";
import { compileIsolated, isolationDeps } from "../architecture/host/isolation.mjs";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const sourceNames = ["index", "summary-key", "escape-key", "summary-equals", "conditions", "apply-summary", "apply-values",
  "apply-initialization", "execution-entry", "mir-point", "verification", "relational-keys"];
const sourceFiles = ["contract", "conditions-data", "initialization-data", "cells-data", "relations-data", "arena-data",
  "summary-data", "application-data", "dependency-data", ...sourceNames].map(name => `packages/host/src/ir-facts/${name}.ts`);
const hash = text => createHash("sha256").update(text).digest("hex");
const sourceHashes = sourceFiles.map(path => [path, hash(readFileSync(resolve(repository, path)))]);
const equal = (actual, expected, label) => assert.deepEqual(actual, expected, label);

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

  const { summaryPositionCases } = await import("./fixtures/facts-summary-position.mjs");
  await summaryPositionCases(suite);
  const { escapeKeyCases } = await import("./fixtures/facts-escape-key.mjs");
  await escapeKeyCases(suite);
  const { conditionCases } = await import("./fixtures/facts-conditions.mjs");
  await conditionCases(suite);
  const { applyValueCases } = await import("./fixtures/facts-apply-values.mjs");
  await applyValueCases(suite);
  const { applyInitializationCases } = await import("./fixtures/facts-apply-initialization.mjs");
  await applyInitializationCases(suite);
  const { applySummaryCases } = await import("./fixtures/facts-apply-summary.mjs");
  await applySummaryCases(suite);
  await suite.test("every exported value is an exact current own-contract port", () => {
    assert.deepEqual(Object.keys(product).sort(), ["admitArtifactIdentity", "admitBindingIdentity", "admitSelectionIdentity",
      "admitStorageIdentity", "admitSummaryIdentity", "applySummary", "bindInitialization",
      "conditionAnd", "conditionEquals", "conditionOr", "conditionSubstitute", "dependencyReasonData", "escapeTargetKey",
      "fieldProjectionIdentityData", "projectCallFields", "staticDeclarationKey", "staticInitializationCellOf",
      "staticInitializationOf", "summaryEquals", "summaryKey", "summaryPositionKey"].sort());
  });

  await suite.test("a stored call value keeps its exact producer in an applied field exit and Summary equality", async () => {
    const { loadFrontFixture } = await import("./fixtures/front/checked-module.mjs");
    const { nativeInt32Input } = await import("./fixtures/native-int32-input.mjs");
    const { observeAnalysis } = await import("./fixtures/analysis-observations.mjs");
    const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
    const { createAccount } = await import("../../packages/host/dist/dataflow/index.js");
    const input = await nativeInt32Input(await loadFrontFixture(), `
      class Value { text: string; }
      class Holder { field: Value; }
      function replace(holder: Holder, choice: boolean): void {
        if (choice) holder.field = new Value();
        else holder.field = new Value();
      }
      export function read(holder: Holder, choice: boolean): Value {
        replace(holder, choice);
        return holder.field;
      }
    `, true, ["read"]);
    const { result, summaries } = observeAnalysis(() => analyzeHostProgram(input));
    assert.equal(result.kind, "ok", result.diagnostics[0]?.message);
    const summary = summaries.find(row => row.key.kind === "body" && row.key.execution.instance.body.includes(";read]"));
    const stored = summary.arena.producers.filter(row => row.kind === "stored-call-value");
    assert.equal(stored.length, 2);
    assert.deepEqual(stored[0].at, stored[1].at);
    assert.notEqual(stored[0].source, stored[1].source);
    const account = () => createAccount({ maximumWork: 100000, maximumResultEntries: 10000 });
    assert.deepEqual(product.summaryEquals(summary, structuredClone(summary), account()), { kind: "complete", value: true });
    const crossed = { ...summary, arena: { ...summary.arena, producers: summary.arena.producers.map(row =>
      row === stored[0] ? { ...row, source: stored[1].source } : row) } };
    assert.deepEqual(product.summaryEquals(summary, crossed, account()), { kind: "complete", value: false });
    assert.equal(stored[0].completion, "created-call-result");
    for (const completion of [null, "immutable-call-result"]) {
      const different = { ...summary, arena: { ...summary.arena, producers: summary.arena.producers.map(row =>
        row === stored[0] ? { ...row, completion } : row) } };
      assert.deepEqual(product.summaryEquals(summary, different, account()), { kind: "complete", value: false });
    }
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
        'import { applySummary, summaryEquals } from "./packages/host/src/ir-facts/index.js";',
        'import type { Summary, MetadataRecord, DependencyInventory, SummaryApplicationInput, SummaryApplicationLimits } from "./packages/host/src/ir-facts/contract.js";',
        'import type { DataflowAccount } from "./packages/host/src/dataflow/contract.js";',
        "declare const account: DataflowAccount; declare const input: SummaryApplicationInput; declare const limits: SummaryApplicationLimits;",
        "declare const summary: Summary; declare const metadata: MetadataRecord; declare const graph: DependencyInventory;",
        "void [applySummary(input, limits), summaryEquals(summary, summary, account), metadata, graph];",
      ].join("\n");
      const cases = [
        ["all-ports", "", []],
        ["summary-readonly", "summary.result = summary.result;", [2540]],
        ["metadata-readonly", "metadata.key.definition = metadata.key.definition;", [2540]],
        ["inventory-readonly", "graph.dependencies = [];", [2540]],
        ["producer-vector-readonly", "summary.arena.producers.push(summary.arena.producers[0]);", [2339]],
        ["removed-body-report", 'import type { BodyFacts } from "./packages/host/src/ir-facts/contract.js"; export type Report = BodyFacts;', [2305]],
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
