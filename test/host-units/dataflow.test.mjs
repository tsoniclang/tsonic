import { observeAnalysis } from "./fixtures/analysis-observations.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { Session } from "node:inspector";
import { basename, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { after, before, test } from "node:test";
import { checkCoverage } from "../architecture/host/coverage.mjs";
import { hostCatalogue } from "../architecture/host/catalogue.mjs";
import { parseSources, readImportGraph } from "../architecture/host/import-graph.mjs";
import { sourceFindings } from "../architecture/host/source-rules.mjs";
import { compileIsolated, isolationDeps } from "../architecture/host/isolation.mjs";
import { runCase } from "../host-cases/case.mjs";

const repository = fileURLToPath(new URL("../../", import.meta.url));
const tooling = process.env.TSONIC_HOST_TOOLING_ROOT ?? repository;
const runtimeNames = ["index", "account", "solve", "graph", "ordering", "dominators", "loops", "components"];
const sourceFiles = ["contract", ...runtimeNames].map(name => `packages/host/src/dataflow/${name}.ts`);
const runtimeFiles = runtimeNames.map(name => resolve(repository, `packages/host/dist/dataflow/${name}.js`));
const caseDirectory = "test/host-cases/dataflow/function";
const casePaths = readdirSync(resolve(repository, caseDirectory)).filter(name => name.endsWith(".case.json")).sort()
  .map(name => `${caseDirectory}/${name}`);
const limits = { maximumWork: 1_000_000, maximumResultEntries: 1_000_000 };
const interfaceNames = ["ids", "diag", "ir-types", "ir-hir", "ir-infer", "ir-tir", "ir-mir", "step"];
const interfaceSources = [...interfaceNames.map(name => `packages/host/src/${name}/contract.ts`),
  "packages/host/src/diag/index.ts", "packages/host/src/ir-mir/index.ts"];
const quarantineRoots = JSON.parse(readFileSync(resolve(repository, "test/architecture/quarantine/areas.json"), "utf8"))
  .areas.map(area => area.directory);
const session = new Session();
const post = (method, parameters = {}) => new Promise((done, reject) => {
  session.post(method, parameters, (error, result) => error === null ? done(result) : reject(error));
});
let product;
let mir;
let identities;
let fixtureIdentity;

function complete(actual, expected, label) {
  assert.equal(isDeepStrictEqual(actual, expected), true, label);
}

before(async () => {
  assert.equal(process.env.TSONIC_TEST_ADMISSION !== undefined, true, "aggregate process-group admission is required");
  session.connect();
  await post("Debugger.enable");
  await post("Profiler.enable");
  await post("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
  product = await import("../../packages/host/dist/dataflow/index.js");
  mir = await import("../../packages/host/dist/ir-mir/index.js");
  identities = await import("../../packages/host/dist/ids/index.js");
  const module = identities.encodeModuleId({ package: identities.encodePackageId("dataflow"), path: "entry.ts" });
  const definition = identities.encodeDefId({ module, segments: [{ name: "entry", ordinal: 0 }] });
  const body = identities.encodeBodyId({ owner: definition, role: "function", ordinal: 0 });
  fixtureIdentity = { module, definition, body };
});

function evaluate(input) {
  switch (input.operation) {
    case "predecessors": return product.predecessors(input.graph, product.createAccount(input.limits));
    case "orderGraph": return product.orderGraph(input.graph, input.roots, product.createAccount(input.limits));
    case "dominators": return product.dominators(input.graph, input.entry, product.createAccount(input.limits));
    case "naturalLoops": return product.naturalLoops(input.graph, input.entry, product.createAccount(input.limits));
    case "stronglyConnectedComponents": return product.stronglyConnectedComponents(input.graph, product.createAccount(input.limits));
  }
  throw new Error(`Unrecognised authored operation ${input.operation}`);
}

for (const path of casePaths) {
  test(`dataflow authored function case ${basename(path, ".case.json")}`, async () => {
    const result = await runCase({
      modules: ["dataflow"],
      evidenceDirectory: resolve(repository, ".temp/host-case-evidence"),
      canonical: path => relative(repository, realpathSync(resolve(repository, path))).split("\\").join("/"),
      readText: path => readFileSync(resolve(repository, path), "utf8"),
      list: path => readdirSync(resolve(repository, path)),
      decode: (text, format) => { assert.equal(format, "json"); return JSON.parse(text); },
      adapters: { function: input => ({ kind: "accepted", value: evaluate(JSON.parse(input.text)), diagnostics: [] }) },
    }, path);
    assert.equal(result.status, "passed", JSON.stringify(result.status === "failed" ? result : { path }));
  });
}

function site() {
  return { origin: { module: fixtureIdentity.module, start: 0, length: 1, derived: [] },
    tir: { body: fixtureIdentity.body, node: identities.nodeId(0) } };
}

// Records that can be a protocol step carry their step; none of these fixtures is a protocol step.
const steppedTerminators = new Set(["switch", "call", "invoke", "await", "yield", "delegate"]);
const unstepped = record => record.kind === "assign" || steppedTerminators.has(record.kind) ? { step: null, ...record } : record;

function fixtureBody(terminators, statementRows) {
  assert.equal(terminators.length, statementRows.length, "all fixture statement rows are explicit");
  return {
    body: fixtureIdentity.body,
    bindings: { kind: "parametric" },
    // One entry at block 0 for a body with blocks; the fixture has no parameters.
    entries: terminators.length === 0 ? [] : [{ provided: 0, block: identities.blockId(0) }],
    locals: [{ id: identities.localId(0), storage: identities.tyId(0), role: { kind: "user" }, mode: "local", source: null, origin: site().origin }],
    constants: [
      { id: identities.constId(0), type: identities.tyId(0), value: { kind: "literal", value: { kind: "absence" } } },
      { id: identities.constId(1), type: identities.tyId(0), value: { kind: "literal", value: { kind: "boolean", value: true } } },
    ],
    places: [{ id: identities.placeId(0), base: { kind: "local", local: identities.localId(0) }, storage: identities.tyId(0), origin: site().origin }],
    blocks: terminators.map((terminator, index) => ({ ...site(), id: identities.blockId(index),
      statements: statementRows[index].map(statement => ({ ...site(), ...unstepped(statement) })),
      terminator: { ...site(), ...unstepped(terminator) } })),
    result: identities.tyId(0),
  };
}


function operation() {
  return { decision: { kind: "selected", operation: { kind: "discard" }, operands: [identities.tyId(0)],
    result: identities.tyId(0), execution: { kind: "pure" } }, permissionScope: null };
}

function resolution() {
  const bindings = { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] };
  return {
    decision: {
      candidate: 0,
      advertised: { declaration: fixtureIdentity.definition, role: "advertised", signature: identities.sigId(0), body: null },
      api: { declaration: fixtureIdentity.definition, role: "api-signature", signature: identities.sigId(0), body: null },
      bindings,
      implementationBindings: bindings,
      parameters: [],
      completion: { signature: identities.sigId(0), completion: identities.tyId(0), yielded: null, sent: null },
      result: identities.tyId(0),
      activation: null,
    },
    activation: null,
  };
}

test("the actual MIR graph admits each case row and target before reading either", () => {
  const makeBody = () => fixtureBody([{ kind: "switch", operand: { kind: "constant", constant: 0 },
    targets: [{ constant: 0, target: 1 }, { constant: 1, target: 2 }], otherwise: 1 },
  { kind: "return", value: null }, { kind: "return", value: null }], [[], [], []]);
  for (const dimension of ["maximumWork", "maximumResultEntries"]) {
    for (let maximum = 0; maximum <= 6; maximum += 1) {
      const body = makeBody();
      const first = body.blocks[0].terminator;
      const reads = [];
      const rows = first.targets.map((row, index) => ({ ...row, get target() { reads.push(`target:${index}`); return row.target; } }));
      first.targets = new Proxy(rows, { get(target, property) {
        if (property === "0" || property === "1") reads.push(`row:${property}`);
        return Reflect.get(target, property);
      } });
      const fallback = first.otherwise;
      Object.defineProperty(first, "otherwise", { get() { reads.push("otherwise"); return fallback; } });
      const account = product.createAccount({ maximumWork: 6, maximumResultEntries: 6, [dimension]: maximum });
      const result = product.graphOfMir(body, account);
      assert.deepEqual(reads, ["row:0", "target:0", "row:1", "target:1", "otherwise"]
        .slice(0, maximum < 2 ? 0 : maximum < 3 ? 2 : maximum < 4 ? 4 : 5));
      if (maximum === 6) complete(result, { kind: "complete", value: { successors: [[1, 2, 1], [], []] } }, "same original MIR edges");
      else {
        assert.equal(result, product.accountFailure(account));
        assert.equal(product.graphOfMir(new Proxy({}, { get() { assert.fail("A sticky stop does not read another body."); } }), account), result);
      }
    }
  }
});

test("graphOfMir covers every terminator and every failure arm in declared order", () => {
  const operand = { kind: "constant", constant: identities.constId(0) };
  const escape = { kind: "escape" };
  const handler = { kind: "handler", exception: identities.placeId(0), target: identities.blockId(2) };
  const call = { callee: { kind: "direct", resolution: resolution() }, receiver: null,
    arguments: [], destination: null, next: identities.blockId(1) };
  const invoke = { operation: operation(), operands: [operand], destination: null, next: identities.blockId(1) };
  const suspension = { destination: identities.placeId(0), resume: identities.blockId(1),
    return: { destination: identities.placeId(0), target: identities.blockId(3) } };
  const terminators = [
    { kind: "goto", target: identities.blockId(1) },
    { kind: "switch", operand, targets: [{ constant: identities.constId(0), target: identities.blockId(2) },
      { constant: identities.constId(1), target: identities.blockId(3) }], otherwise: identities.blockId(4) },
    { kind: "switch", operand, targets: [], otherwise: identities.blockId(4) },
    { kind: "call", ...call, unwind: escape },
    { kind: "call", ...call, unwind: handler },
    { kind: "invoke", ...invoke, unwind: escape },
    { kind: "invoke", ...invoke, unwind: handler },
    { kind: "await", route: "immediate", operand, destination: identities.placeId(0), resume: identities.blockId(1), unwind: escape },
    { kind: "await", route: "immediate", operand, destination: identities.placeId(0), resume: identities.blockId(1), unwind: handler },
    { kind: "yield", operand: null, ...suspension, unwind: escape },
    { kind: "yield", operand, ...suspension, unwind: handler },
    { kind: "delegate", iterator: operand, ...suspension, unwind: escape },
    { kind: "delegate", iterator: operand, ...suspension, unwind: handler },
    { kind: "throw", operand, unwind: escape },
    { kind: "throw", operand, unwind: handler },
    { kind: "return", value: null },
    { kind: "unreachable" },
    // A check has a normal edge and, only when its failure goes to a handler, an unwind edge (graph law 1).
    { kind: "check", place: identities.placeId(0), next: identities.blockId(1), unwind: escape },
    { kind: "check", place: identities.placeId(0), next: identities.blockId(1), unwind: handler },
    { kind: "check", place: identities.placeId(0), next: identities.blockId(1), unwind: { kind: "abort" } },
    // A failure that ends the process and a control point that cannot fail have no edge.
    { kind: "invoke", ...invoke, unwind: { kind: "abort" } },
    { kind: "invoke", ...invoke, unwind: { kind: "none" } },
  ];
  const body = fixtureBody(terminators, terminators.map(() => []));
  assert.deepEqual(product.graphOfMir(body, product.createAccount(limits)), {
    kind: "complete", value: { successors: [[1], [2, 3, 4], [4], [1], [1, 2], [1], [1, 2], [1], [1, 2], [1, 3], [1, 3, 2],
      [1, 3], [1, 3, 2], [], [2], [], [], [1], [1, 2], [1], [1], [1]],
    },
  });
});

test("all graph ports preserve their complete empty results at zero budgets", () => {
  const graph = { successors: [] };
  const zero = { maximumWork: 0, maximumResultEntries: 0 };
  complete(product.predecessors(graph, product.createAccount(zero)), { kind: "complete", value: [] }, "empty predecessors");
  complete(product.orderGraph(graph, [], product.createAccount(zero)), { kind: "complete", value: { preorder: [], postorder: [], reachable: [] } },
    "empty ordering");
  complete(product.dominators(graph, 0, product.createAccount(zero)), { kind: "complete", value: { immediate: [], reachable: [] } },
    "C2942 empty dominators has no invented entry");
  complete(product.naturalLoops(graph, 0, product.createAccount(zero)), { kind: "complete", value: [] }, "C2942 empty loops");
  complete(product.stronglyConnectedComponents(graph, product.createAccount(zero)),
    { kind: "complete", value: { components: [], componentOf: [] } }, "empty components");
  complete(product.graphOfMir(fixtureBody([], []), product.createAccount(limits)), { kind: "complete", value: { successors: [] } }, "empty typed MIR edge projection");
});

test("ordering preserves authored roots and successors rather than sorting the DFS", () => {
  const graph = { successors: [[1, 2], [3], [3], [], []] };
  complete(product.orderGraph(graph, [0], product.createAccount(limits)), { kind: "complete", value: {
    preorder: [0, 1, 3, 2], postorder: [3, 1, 2, 0], reachable: [true, true, true, true, false],
  } }, "authored diamond traversal");
  complete(product.orderGraph({ ...graph, successors: [[2, 1], [3], [3], [], []] }, [0], product.createAccount(limits)),
    { kind: "complete", value: { preorder: [0, 2, 3, 1], postorder: [3, 2, 1, 0], reachable: [true, true, true, true, false] } },
    "the second authored successor order");
  complete(product.orderGraph(graph, [4, 0, 4], product.createAccount(limits)), { kind: "complete", value: {
    preorder: [4, 0, 1, 3, 2], postorder: [4, 3, 1, 2, 0], reachable: [true, true, true, true, true],
  } }, "isolated root and repeated root");
  complete(product.orderGraph(graph, [], product.createAccount(limits)), { kind: "complete", value: {
    preorder: [], postorder: [], reachable: [false, false, false, false, false],
  } }, "no roots does not fabricate reachability");
});

test("vertex identity is exactly its dense adjacency position", () => {
  const graph = { successors: [[1], [2], [0], [4], [1]] };
  complete(product.predecessors(graph, product.createAccount(limits)), { kind: "complete", value: [[2], [0, 4], [1], [], [3]] },
    "numeric index predecessors retain every distinct position");
  complete(product.stronglyConnectedComponents(graph, product.createAccount(limits)),
    { kind: "complete", value: { components: [[0, 1, 2], [3], [4]], componentOf: [0, 0, 0, 1, 2] } },
    "distinct adjacency positions never collapse vertices");
  complete(product.dominators(graph, 0, product.createAccount(limits)), { kind: "complete", value: {
    immediate: [null, 0, 1, null, null], reachable: [true, true, true, false, false],
  } }, "unreachable incoming predecessors cannot change dominance");
  complete(product.naturalLoops(graph, 0, product.createAccount(limits)),
    { kind: "complete", value: [{ header: 0, backEdges: [2], members: [0, 1, 2] }] },
    "unreachable predecessors never join a natural loop");
  complete(product.stronglyConnectedComponents({ successors: [[3], [2], [1], [2]] }, product.createAccount(limits)),
    { kind: "complete", value: { components: [[0], [1, 2], [3]], componentOf: [0, 1, 1, 2] } },
    "the second-pass SCC root2 is not its minimum1; result order ignores discovery order");
});

test("semidominator compression and final idom correction retain complete dominance", () => {
  const graph = { successors: [[1, 2], [2, 4], [3], [], [3], [3]] };
  complete(product.dominators(graph, 0, product.createAccount(limits)), { kind: "complete", value: {
    immediate: [null, 0, 0, 0, 1, null], reachable: [true, true, true, true, true, false],
  } }, "node3 semi1 is not its immediate dominator0; node5 is unreachable");
  complete(product.dominators({ successors: [[], [2], []] }, 1, product.createAccount(limits)),
    { kind: "complete", value: { immediate: [null, null, 1], reachable: [false, true, true] } },
    "a nonzero actual entry has null idom and does not activate node0");
});

test("nested natural loops and irreducible components keep distinct complete meanings", () => {
  const graph = { successors: [[1], [2, 5], [3, 4], [2], [1], []] };
  complete(product.naturalLoops(graph, 0, product.createAccount(limits)), { kind: "complete", value: [
    { header: 1, backEdges: [4], members: [1, 2, 3, 4] },
    { header: 2, backEdges: [3], members: [2, 3] },
  ] }, "header order is canonical even when header2 is discovered first");
  const irreducible = { successors: [[1, 2], [3], [3], [1, 2]] };
  complete(product.naturalLoops(irreducible, 0, product.createAccount(limits)), { kind: "complete", value: [] },
    "an irreducible SCC is not fabricated into a natural loop");
  complete(product.stronglyConnectedComponents(irreducible, product.createAccount(limits)),
    { kind: "complete", value: { components: [[0], [1, 2, 3]], componentOf: [0, 1, 1, 1] } },
    "the same irreducible component still belongs to the SCC partition");
  complete(product.naturalLoops({ successors: [[0, 0]] }, 0, product.createAccount(limits)),
    { kind: "complete", value: [{ header: 0, backEdges: [0], members: [0] }] },
    "duplicate self-edges do not duplicate backedges or membership");
  complete(product.naturalLoops({ successors: [[1], [2], [3, 4], [1], [1]] }, 0, product.createAccount(limits)),
    { kind: "complete", value: [{ header: 1, backEdges: [3, 4], members: [1, 2, 3, 4] }] },
    "overlapping reverse membership shares one header union without losing a second backedge");
});

test("every graph work/result-entry limit admits its hand-derived boundary and refuses every smaller allowance", () => {
  const chain = { successors: [[1], [2], []] };
  const correction = { successors: [[1, 2], [2, 4], [3], [], [3]] };
  const loop = { successors: [[1], [2, 3, 4], [1], [1], []] };
  const cases = [
    { name: "predecessors", work: 13, entries: 5, run: budget => product.predecessors(chain, product.createAccount(budget)),
      expected: [[], [0], [1]] },
    { name: "ordering", work: 23, entries: 9, run: budget => product.orderGraph(chain, [0], product.createAccount(budget)),
      expected: { preorder: [0, 1, 2], postorder: [2, 1, 0], reachable: [true, true, true] } },
    { name: "components", work: 45, entries: 9, run: budget => product.stronglyConnectedComponents(chain, product.createAccount(budget)),
      expected: { components: [[0], [1], [2]], componentOf: [0, 1, 2] } },
    { name: "dominators", work: 75, entries: 10, run: budget => product.dominators(correction, 0, product.createAccount(budget)),
      expected: { immediate: [null, 0, 0, 0, 1], reachable: [true, true, true, true, true] } },
    { name: "loops", work: 123, entries: 6, run: budget => product.naturalLoops(loop, 0, product.createAccount(budget)),
      expected: [{ header: 1, backEdges: [2, 3], members: [1, 2, 3] }] },
  ];
  // Chain: build8; DFS6; SCC extra16; correction graph: build16+DFS12+init5+LT28+final4=65.
  // Shared-header loops: dom61+tree24+scan11+two reverse memberships6=102. No runtime count oracle.
  for (const entry of cases) {
    complete(entry.run({ maximumWork: entry.work, maximumResultEntries: entry.entries }),
      { kind: "complete", value: entry.expected }, `${entry.name} exactly at both limits`);
    complete(entry.run({ maximumWork: entry.work + 1, maximumResultEntries: entry.entries + 1 }),
      { kind: "complete", value: entry.expected }, `${entry.name} one allowance above both requirements`);
    for (let maximumWork = 0; maximumWork < entry.work; maximumWork += 1) {
      complete(entry.run({ maximumWork, maximumResultEntries: entry.entries }),
        { kind: "resource-limit", dimension: "work", maximum: maximumWork }, `${entry.name} work ${maximumWork}`);
    }
    for (let maximumResultEntries = 0; maximumResultEntries < entry.entries; maximumResultEntries += 1) {
      complete(entry.run({ maximumWork: entry.work, maximumResultEntries }),
        { kind: "resource-limit", dimension: "result-entries", maximum: maximumResultEntries },
        `${entry.name} result entries ${maximumResultEntries}`);
    }
  }
});

test("pure graph construction pays for each indexed successor row before reading it", () => {
  const expectedReads = [[1, "row:0"], [2, "row:1"], [3, "row:2"], [5, "edge:0:0"], [6, "edge:0:1"],
    [7, "edge:0:2"], [9, "edge:1:0"]];
  const exact = { maximumWork: 16, maximumResultEntries: 6 };
  for (const [field, dimension] of [["maximumWork", "work"], ["maximumResultEntries", "result-entries"]]) {
    for (let maximum = 0; maximum <= exact[field]; maximum += 1) {
      const rows = [[2, 1, 2], [2], []];
      const reads = [];
      const successors = new Proxy(rows.map((row, index) => new Proxy(row, {
        get(target, property) {
          if (typeof property === "string" && /^[0-9]+$/.test(property)) reads.push(`edge:${index}:${property}`);
          return Reflect.get(target, property);
        },
      })), {
        get(target, property) {
          if (typeof property === "string" && /^[0-9]+$/.test(property)) reads.push(`row:${property}`);
          return Reflect.get(target, property);
        },
      });
      const account = product.createAccount({ ...exact, [field]: maximum });
      const result = product.predecessors({ successors }, account);
      const admitted = field === "maximumWork" ? maximum : maximum < rows.length ? 0 : exact.maximumWork;
      assert.deepEqual(reads, expectedReads.filter(([work]) => work <= admitted).map(([, read]) => read),
        `pure graph ${dimension} ${maximum}`);
      if (maximum === exact[field]) {
        complete(result, { kind: "complete", value: [[], [0], [0, 1]] }, "exact graph costs and predecessor order");
        assert.equal(product.remainingWork(account), 0);
      } else {
        complete(result, { kind: "resource-limit", dimension, maximum }, "pure graph refuses without a partial result");
        assert.equal(result === product.accountFailure(account), true);
        assert.equal(product.predecessors({
          get successors() { assert.fail("A stopped graph does not read another successor vector."); },
        }, account) === result, true);
      }
    }
  }
});

test("zero-work isolated and repeated-edge families obey the same literal accounting", () => {
  const isolated = { successors: [[]] };
  complete(product.predecessors(isolated, product.createAccount({ maximumWork: 3, maximumResultEntries: 1 })),
    { kind: "complete", value: [[]] }, "isolated predecessor row build2/entry1");
  complete(product.orderGraph(isolated, [0], product.createAccount({ maximumWork: 7, maximumResultEntries: 3 })),
    { kind: "complete", value: { preorder: [0], postorder: [0], reachable: [true] } }, "isolated ordering4/3");
  complete(product.dominators(isolated, 0, product.createAccount({ maximumWork: 7, maximumResultEntries: 2 })),
    { kind: "complete", value: { immediate: [null], reachable: [true] } }, "isolated dominance5/2");
  complete(product.naturalLoops(isolated, 0, product.createAccount({ maximumWork: 10, maximumResultEntries: 0 })),
    { kind: "complete", value: [] }, "a loop-free result has zero published entries");
  complete(product.stronglyConnectedComponents(isolated, product.createAccount({ maximumWork: 11, maximumResultEntries: 3 })),
    { kind: "complete", value: { components: [[0]], componentOf: [0] } }, "isolated SCC6/3");
  const repeated = { successors: [[1, 1], [0]] };
  complete(product.stronglyConnectedComponents(repeated, product.createAccount({ maximumWork: 29, maximumResultEntries: 5 })),
    { kind: "complete", value: { components: [[0, 1]], componentOf: [0, 0] } },
    "6V+2E+Ep=12+6+2=20, duplicate edges remain charged");
});

test("standalone graph density/range and actual invalid maxima are caller defects, not refusals", () => {
  const valid = { successors: [[]] };
  const ports = [
    budget => product.predecessors(valid, product.createAccount(budget)),
    budget => product.orderGraph(valid, [0], product.createAccount(budget)),
    budget => product.dominators(valid, 0, product.createAccount(budget)),
    budget => product.naturalLoops(valid, 0, product.createAccount(budget)),
    budget => product.stronglyConnectedComponents(valid, product.createAccount(budget)),
  ];
  for (const port of ports) for (const field of ["maximumWork", "maximumResultEntries"]) {
    for (const maximum of [-1, 0.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      assert.throws(() => port({ ...limits, [field]: maximum }),
        { name: "TypeError", message: `${field} must be a nonnegative safe integer` });
    }
  }
  for (const row of [undefined, null]) {
    assert.throws(() => product.predecessors({ successors: [row] }, product.createAccount(limits)),
      { name: "TypeError", message: "vertex 0 is missing" });
  }
  assert.throws(() => product.predecessors({ successors: new Array(1) }, product.createAccount(limits)),
    { name: "TypeError", message: "vertex 0 is missing" });
  for (const target of [-1, 0.5, NaN, Infinity, 1]) {
    assert.throws(() => product.predecessors({ successors: [[target]] }, product.createAccount(limits)),
      { name: "TypeError", message: `edge target ${target} is missing` });
    assert.throws(() => product.orderGraph(valid, [target], product.createAccount(limits)),
      { name: "TypeError", message: `root ${target} is missing` });
  }
  assert.throws(() => product.predecessors({ successors: [new Array(1)] }, product.createAccount(limits)),
    { name: "TypeError", message: "edge target undefined is missing" });
});

test("a hundred-thousand-vertex chain stays iterative with complete exact graph results", () => {
  const depth = 100_000;
  const vertices = Array.from({ length: depth }, (unusedValue, index) => index);
  const graph = { successors: vertices.map(index => index + 1 < depth ? [index + 1] : []) };
  const budget = { maximumWork: 8_000_000, maximumResultEntries: depth * 3 };
  complete(product.predecessors(graph, product.createAccount(budget)),
    { kind: "complete", value: vertices.map(index => index === 0 ? [] : [index - 1]) }, "complete deep predecessor rows");
  complete(product.orderGraph(graph, [0], product.createAccount(budget)), { kind: "complete", value: {
    preorder: vertices, postorder: [...vertices].reverse(), reachable: vertices.map(() => true),
  } }, "complete deep traversal");
  complete(product.dominators(graph, 0, product.createAccount(budget)), { kind: "complete", value: {
    immediate: vertices.map(index => index === 0 ? null : index - 1), reachable: vertices.map(() => true),
  } }, "complete deep dominator tree");
  complete(product.naturalLoops(graph, 0, product.createAccount(budget)), { kind: "complete", value: [] }, "no invented deep loop");
  complete(product.stronglyConnectedComponents(graph, product.createAccount(budget)),
    { kind: "complete", value: { components: vertices.map(index => [index]), componentOf: vertices } },
    "complete deep SCC partition");
});

function finiteLattice(stateBound = 16) {
  return { bottom: [], overflow: null, stateBound,
    join: (left, right) => {
      if (left === null || right === null) return null;
      const joined = new Set(left);
      for (const member of right) if (!joined.has(member)) {
        if (joined.size === stateBound) return null;
        joined.add(member);
      }
      return [...joined].sort((left, right) => left - right);
    },
    equals: isDeepStrictEqual,
    isOverflow: state => state === null };
}

function scalarProblem(direction) {
  const lattice = { bottom: 0, overflow: -1, stateBound: 1,
    join: (left, right) => left === -1 || right === -1 ? -1 : Math.max(left, right),
    equals: Object.is, isOverflow: state => state === -1 };
  return { direction, lattice, boundary: 1,
    statement: (unusedStatement, state) => state,
    terminator: direction === "forward"
      ? (terminator, state) => terminator.kind === "goto" ? [{ target: terminator.target, state }] : []
      : (unusedTerminator, successors, boundaryState) => successors.reduce((state, edge) => lattice.join(state, edge.state),
        boundaryState === null ? 0 : boundaryState) };
}

function unionStatement(lattice, member) {
  return (statement, state) => state === null ? null : statement.kind === "storage-live"
    ? lattice.join(state, [member]) : state.filter(value => value !== member);
}

function unionForwardTerminator(lattice) {
  return (terminator, state) => terminator.kind === "switch"
    ? [{ target: identities.blockId(1), state: lattice.join(state, [1]) },
      { target: identities.blockId(2), state: lattice.join(state, [2]) }]
    : terminator.kind === "goto" ? [{ target: terminator.target, state: state === null ? null : [...state] }] : [];
}

function unionBackwardTerminator(lattice) {
  return (unusedTerminator, successors, boundaryState) => successors.reduce((state, edge) => lattice.join(state, edge.state),
    boundaryState === null ? [] : boundaryState);
}

function chainBody(length) {
  return fixtureBody(Array.from({ length }, (unusedValue, index) => index + 1 < length
    ? { kind: "goto", target: identities.blockId(index + 1) } : { kind: "return", value: null }),
  Array.from({ length }, () => []));
}

// An execution is a body instance and an entry, named by its supplied count (COMMON-DATA section 1); body facts are per
// execution. The body below offers supplied count 1 at block 0 and supplied count 0 at block 1, a prologue that block 0
// does not reach. The position of an entry in the list is not its name:
//   block 0: goto 3      block 1: [storage-live] goto 0      block 2: return      block 3: return
function twoEntryBody() {
  const body = fixtureBody([
    { kind: "goto", target: identities.blockId(3) },
    { kind: "goto", target: identities.blockId(0) },
    { kind: "return", value: null },
    { kind: "return", value: null },
  ], [[], [{ kind: "storage-live", local: identities.localId(0) }], [], []]);
  const parsed = structuredClone({ ...body,
    entries: [{ provided: 1, block: identities.blockId(0) }, { provided: 0, block: identities.blockId(1) }] });
  return parsed;
}

test("solve starts at the block of the selected entry and nowhere else", () => {
  const body = twoEntryBody();
  // The boundary is 1; the prologue's statement raises the state to 2; an unreached block keeps bottom, 0.
  const lattice = { bottom: 0, overflow: -1, stateBound: 2, join: (left, right) => left === -1 || right === -1 ? -1 : Math.max(left, right),
    equals: Object.is, isOverflow: state => state === -1 };
  const problem = { direction: "forward", lattice, boundary: 1,
    statement: (statement, state) => statement.kind === "storage-live" ? 2 : state,
    terminator: (terminator, state) => terminator.kind === "goto" ? [{ target: terminator.target, state }] : [] };
  // Supplied count 1: the boundary applies at block 0. The prologue of the other entry is not part of this execution:
  // block 1 is unreached and its statement does not change these facts.
  complete(product.solve(body, 1, problem, product.createAccount(limits)), { kind: "complete", value: {
    entry: [1, 0, 0, 1], exit: [1, 0, 0, 1], reachable: [true, false, false, true] } }, "supplied count 1");
  // Supplied count 0: its block is not reachable from block 0. The boundary applies at block 1 and not again at
  // block 0, which this execution enters with the prologue's state.
  complete(product.solve(body, 0, problem, product.createAccount(limits)), { kind: "complete", value: {
    entry: [2, 1, 0, 2], exit: [2, 2, 0, 2], reachable: [true, true, false, true] } }, "supplied count 0");
  // The same body with its entries listed in the other order gives the same two results: the count names the entry.
  const reordered = { ...body, entries: [...body.entries].reverse() };
  complete(product.solve(reordered, 1, problem, product.createAccount(limits)), product.solve(body, 1, problem, product.createAccount(limits)), "count 1, reordered");
  complete(product.solve(reordered, 0, problem, product.createAccount(limits)), product.solve(body, 0, problem, product.createAccount(limits)), "count 0, reordered");
  // A backward problem is bounded by the same execution: only blocks reached from the selected entry take part.
  const backward = product.solve(body, 0, scalarProblem("backward"), product.createAccount(limits));
  assert.equal(backward.kind, "complete");
  assert.deepEqual(backward.value.reachable, [true, true, false, true]);
  assert.deepEqual(product.solve(body, 1, scalarProblem("backward"), product.createAccount(limits)).value.reachable, [true, false, false, true]);
});

test("a supplied count the body does not offer is an invariant failure, never block 0", () => {
  const body = twoEntryBody();
  for (const provided of [2, -1, 0.5, Number.NaN])
    assert.throws(() => product.solve(body, provided, scalarProblem("forward"), product.createAccount(limits)),
      error => error instanceof Error && error.message.includes("the body offers no entry for the supplied count"), String(provided));
});

test("solve retains complete forward per-edge unions, statement order and unreachable bottom", () => {
  const body = fixtureBody([
    { kind: "switch", operand: { kind: "constant", constant: identities.constId(0) },
      targets: [{ constant: identities.constId(1), target: identities.blockId(1) }], otherwise: identities.blockId(2) },
    { kind: "goto", target: identities.blockId(3) }, { kind: "goto", target: identities.blockId(3) },
    { kind: "return", value: null }, { kind: "return", value: null },
  ], [[], [{ kind: "storage-live", local: identities.localId(0) }, { kind: "storage-dead", local: identities.localId(0) }],
    [{ kind: "storage-live", local: identities.localId(0) }], [], [{ kind: "storage-dead", local: identities.localId(0) }]]);
  const lattice = finiteLattice();
  const visits = [];
  const statementTransfer = unionStatement(lattice, 3);
  const problem = { direction: "forward", lattice, boundary: [7],
    statement: (statement, state) => {
      visits.push(statement.kind);
      return statementTransfer(statement, state);
    },
    terminator: unionForwardTerminator(lattice) };
  complete(product.solve(body, 0, problem, product.createAccount(limits)), { kind: "complete", value: {
    entry: [[7], [1, 7], [2, 7], [1, 2, 3, 7], []],
    exit: [[7], [1, 7], [2, 3, 7], [1, 2, 3, 7], []], reachable: [true, true, true, true, false],
  } }, "forward entry/exit are block boundaries, not the terminator's separate edge contributions");
  complete(visits, ["storage-live", "storage-live", "storage-dead"], "RPO visits block2 then both block1 statements");
});

test("backward liveness passes exit boundary explicitly and reverses statements without post-join forcing", () => {
  const body = fixtureBody([{ kind: "goto", target: identities.blockId(1) }, { kind: "return", value: null },
    { kind: "return", value: null }], [[{ kind: "storage-live", local: identities.localId(0) },
    { kind: "storage-dead", local: identities.localId(0) }], [], []]);
  const lattice = finiteLattice();
  const observed = [];
  const terminatorTransfer = unionBackwardTerminator(lattice);
  const problem = { direction: "backward", lattice, boundary: [7],
    statement: unionStatement(lattice, 1),
    terminator: (terminator, successors, boundaryState) => {
      observed.push({ kind: terminator.kind, successors, boundaryState });
      return terminatorTransfer(terminator, successors, boundaryState);
    } };
  complete(product.solve(body, 0, problem, product.createAccount(limits)), { kind: "complete", value: {
    entry: [[1, 7], [7], []], exit: [[7], [7], []], reachable: [true, true, false],
  } }, "backward reverse live/dead order generates1 and never activates unreachable exit2");
  complete(observed, [{ kind: "return", successors: [], boundaryState: [7] },
    { kind: "goto", successors: [{ target: identities.blockId(1), state: [7] }], boundaryState: null }],
  "no fake boundary edge or callback for unreachable return");
  const kill = { ...problem, statement: (unusedStatement, state) => state, terminator: () => [] };
  complete(product.solve(chainBody(1), 0, kill, product.createAccount(limits)), { kind: "complete", value: {
    entry: [[]], exit: [[7]], reachable: [true],
  } }, "C2945 constant-bottom terminator kills entry while the actual exit retains boundary7");
});

test("all three actual statement arms pass through unchanged in forward or reverse order", () => {
  const body = fixtureBody([{ kind: "return", value: null }], [[
    { kind: "assign", place: identities.placeId(0), value: { kind: "use", operand: { kind: "constant", constant: identities.constId(0) } } },
    { kind: "storage-live", local: identities.localId(0) }, { kind: "storage-dead", local: identities.localId(0) },
  ]]);
  for (const direction of ["forward", "backward"]) {
    const statements = [];
    complete(product.solve(body, 0, { ...scalarProblem(direction), statement: (statement, state) => {
      statements.push(statement); return state;
    } }, product.createAccount(limits)), { kind: "complete", value: { entry: [1], exit: [1], reachable: [true] } },
    `${direction} preserves actual complete block-boundary states`);
    complete(statements, direction === "forward" ? body.blocks[0].statements : [...body.blocks[0].statements].reverse(),
      `${direction} forwards every complete original statement payload rather than translating its arm`);
  }
});

test("backward preserves original duplicate successor slots and seeds each reachable exit independently", () => {
  const body = fixtureBody([{ kind: "switch", operand: { kind: "constant", constant: identities.constId(0) },
    targets: [{ constant: identities.constId(1), target: identities.blockId(1) }], otherwise: identities.blockId(1) },
  { kind: "return", value: null }, { kind: "return", value: null }], [[], [], []]);
  const observed = [];
  const scalar = scalarProblem("backward");
  const problem = { ...scalar, terminator: (terminator, successors, boundaryState) => {
    observed.push({ kind: terminator.kind, successors, boundaryState });
    return scalar.terminator(terminator, successors, boundaryState);
  } };
  complete(product.solve(body, 0, problem, product.createAccount(limits)), { kind: "complete", value: {
    entry: [1, 1, 0], exit: [1, 1, 0], reachable: [true, true, false],
  } }, "duplicate CFG edges remain actual callback inputs while unreachable exit2 stays bottom");
  complete(observed, [{ kind: "return", successors: [], boundaryState: 1 },
    { kind: "switch", successors: [{ target: identities.blockId(1), state: 1 },
      { target: identities.blockId(1), state: 1 }], boundaryState: null }], "complete actual successor order and multiplicity");
  const exits = fixtureBody([{ kind: "switch", operand: { kind: "constant", constant: identities.constId(0) },
    targets: [{ constant: identities.constId(1), target: identities.blockId(1) }], otherwise: identities.blockId(2) },
  { kind: "return", value: null }, { kind: "return", value: null }], [[], [], []]);
  complete(product.solve(exits, 0, scalarProblem("backward"), product.createAccount(limits)), { kind: "complete", value: {
    entry: [1, 1, 1], exit: [1, 1, 1], reachable: [true, true, true],
  } }, "both reachable exits receive the boundary; source block does not receive a fabricated seed");
});

const finiteCleanup = "try { if (flag) return flag; throw flag; } finally { if (flag) flag = !flag; }";
const nonfiniteCleanup = "try { return flag; } finally { for (;;) { flag = !flag; } }";

async function authoredCleanupBody(statements, returns, unwinds) {
  const { loadFrontFixture } = await import("./fixtures/front/checked-module.mjs");
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const fixture = await loadFrontFixture();
  const source = `export function run(flag: boolean, other: boolean): boolean { ${statements} }`;
  const input = analysisInput(fixture, "sdk-minimal", source, ["run"]);
  const { result: published, summaries: publishedSummaries } = observeAnalysis(() => analyzeHostProgram(input));
  assert.equal(published.kind, "ok", source);
  const selected = published.value.modules.find(chapter => chapter.module === input.snapshot.entryPoint).bodies
    .find(row => row.kind === "selected" && row.tir.root.kind === "Block");
  assert.ok(selected !== undefined, source);
  const summary = publishedSummaries.find(row => row.key.kind === "body"
    && row.key.execution.instance.body === selected.tir.body && row.key.execution.provided === 2);
  assert.deepEqual([summary?.returns, summary?.unwinds], [returns, unwinds], source);
  return selected.mir;
}

const sumPaths = (state, row) => state | row.state;
const qualifiedLattice = { bottom: 0, overflow: -1, stateBound: 32, join: (left, right) => left | right,
  equals: Object.is, isOverflow: state => state === -1 };
const successorRows = (...pairs) => pairs.map(([target, state]) => ({ target, state }));

function qualifiedProblem(direction, onResume = () => {}) {
  return { direction, lattice: qualifiedLattice, boundary: 1, statement: (statement, state) => state,
    terminator: direction === "forward" ? (term, state, account, block, resumed) => {
      if (resumed !== null) {
        onResume(resumed, state);
        return successorRows([resumed, state]);
      }
      switch (term.kind) {
        case "switch": return [...term.targets.map(row => row.target), term.otherwise]
          .map((target, index) => ({ target, state: (1 << (index + 1)) | state }));
        case "goto": return successorRows([term.target, state]);
        case "cleanup-enter": return successorRows([term.entry, state]);
        case "throw": assert.equal(term.unwind.kind, "carry"); return successorRows([term.unwind.target, state]);
        case "return": case "unwind-propagate": return [];
        default: assert.fail(`unexpected authored terminator ${term.kind}`);
      }
    } : (term, successors, boundary) => {
      if (term.kind === "cleanup-resume") {
        assert.equal(successors.length, 1);
        onResume(successors[0].target, successors[0].state);
      }
      const end = term.kind === "return" ? 2 : term.kind === "unwind-propagate" ? 4 : 0;
      return successors.reduce(sumPaths, (boundary ?? 0) | end);
    } };
}

function checkQualifiedLimits(body, run, label, expected, work, entries) {
  const admitted = { maximumWork: work, maximumResultEntries: entries };
  complete(run(body, product.createAccount(admitted)), { kind: "complete", value: expected },
    `${label} exact qualified work and result entries`);
  for (const [field, dimension] of [["maximumWork", "work"], ["maximumResultEntries", "result-entries"]]) {
    for (let maximum = 0; maximum < admitted[field]; maximum += 1) {
      const account = product.createAccount({ ...admitted, [field]: maximum });
      const stop = run(body, account);
      complete(stop, { kind: "resource-limit", dimension, maximum }, `${label} qualified ${dimension} ${maximum}`);
      assert.equal(stop === product.accountFailure(account), true);
      assert.equal(run({ get blocks() { assert.fail("A stopped operation read a MIR body."); } }, account) === stop, true);
    }
  }
}

function checkQualifiedSolveLimits(body, problem, expected, work, entries) {
  checkQualifiedLimits(body, (actual, account) => product.solve(actual, 2, problem, account), problem.direction, expected, work, entries);
}

test("MIR graph construction pays for each indexed authored block before reading it", async () => {
  const original = await authoredCleanupBody(nonfiniteCleanup, false, false);
  const physical = [0, 1, 2, 3];
  assert.equal(original.blocks.length, physical.length);
  const exact = { maximumWork: 150, maximumResultEntries: 46 };
  const firstQualified = original.blocks.findIndex(block => mir.isMirCompletionControl(block.terminator));
  assert.ok(firstQualified >= 0);
  const physicalTerminators = physical.slice(0, firstQualified + 1).map(block => [block + 1, block]);
  const input = (account, reads, terminators, maximumWork) => ({
    ...original,
    blocks: new Proxy(original.blocks.map((block, index) => new Proxy(block, {
      get(target, property) {
        if (property === "terminator") terminators.push([maximumWork - product.remainingWork(account), index]);
        return Reflect.get(target, property);
      },
    })), {
      get(target, property) {
        if (typeof property === "string" && /^[0-9]+$/.test(property)) {
          reads.push([maximumWork - product.remainingWork(account), Number(property)]);
        }
        return Reflect.get(target, property);
      },
    }),
  });
  function stopped(result, account, dimension, maximum) {
    complete(result, { kind: "resource-limit", dimension, maximum }, "MIR graph refuses without a partial result");
    assert.equal(result === product.accountFailure(account), true);
    assert.equal(product.solve({
      get blocks() { assert.fail("A stopped solve does not read another block vector."); },
    }, 2, qualifiedProblem("forward"), account) === result, true);
  }
  for (let maximumWork = 0; maximumWork < physical.length; maximumWork += 1) {
    const account = product.createAccount({ ...exact, maximumWork });
    const reads = [];
    const terminators = [];
    const result = product.solve(input(account, reads, terminators, maximumWork), 2, qualifiedProblem("forward"), account);
    assert.deepEqual(reads, physical.slice(0, maximumWork).map(block => [block + 1, block]), `MIR work ${maximumWork}`);
    assert.deepEqual(terminators, physicalTerminators.filter(([work]) => work <= maximumWork), `MIR terminator work ${maximumWork}`);
    stopped(result, account, "work", maximumWork);
  }
  const account = product.createAccount(exact);
  const admitted = [];
  const admittedTerminators = [];
  complete(product.solve(input(account, admitted, admittedTerminators, exact.maximumWork), 2, qualifiedProblem("forward"), account),
    { kind: "complete", value: { entry: [1, 1, 0, 1], exit: [1, 1, 0, 1], reachable: [true, true, false, true] } },
    "the qualified endless cleanup at the exact cost of its selected root");
  assert.equal(product.remainingWork(account), 0);
  assert.deepEqual(admitted.slice(0, physical.length), physical.map(block => [block + 1, block]));
  assert.deepEqual(admittedTerminators.filter(([work]) => work <= physical.length), physicalTerminators);
  assert.deepEqual(admitted.slice(physical.length).map(([, block]) => block), [0, 1, 3, 3],
    "qualified traversal reopens physical targets only for their actual occurrences");
  for (let maximumWork = physical.length; maximumWork < exact.maximumWork; maximumWork += 1) {
    const account = product.createAccount({ ...exact, maximumWork });
    const reads = [];
    const terminators = [];
    const result = product.solve(input(account, reads, terminators, maximumWork), 2, qualifiedProblem("forward"), account);
    assert.deepEqual(reads, admitted.filter(([work]) => work <= maximumWork), `qualified MIR work ${maximumWork}`);
    assert.deepEqual(terminators, admittedTerminators.filter(([work]) => work <= maximumWork), `qualified MIR terminator work ${maximumWork}`);
    stopped(result, account, "work", maximumWork);
  }
  for (let maximumResultEntries = 0; maximumResultEntries < exact.maximumResultEntries; maximumResultEntries += 1) {
    const account = product.createAccount({ ...exact, maximumResultEntries });
    const reads = [];
    const terminators = [];
    const result = product.solve(input(account, reads, terminators, exact.maximumWork), 2, qualifiedProblem("forward"), account);
    assert.deepEqual(reads, admitted.slice(0, reads.length), `qualified MIR entries ${maximumResultEntries}`);
    assert.deepEqual(terminators, admittedTerminators.slice(0, terminators.length), `qualified MIR terminator entries ${maximumResultEntries}`);
    const setup = physical.length * 3;
    if (maximumResultEntries < setup + 2) {
      assert.equal(reads.length, maximumResultEntries < setup ? 0 : physical.length, "solve and control setup use their original entry admissions");
      assert.deepEqual(terminators, maximumResultEntries < setup ? [] : physicalTerminators);
    } else assert.ok(reads.length >= physical.length, "funded physical rows are all read before the qualified records");
    stopped(result, account, "result-entries", maximumResultEntries);
  }
});

test("the qualified graph retains actual successive unwind carriers and an endless cleanup at exact limits", async () => {
  const finite = await authoredCleanupBody(
    "try { if (flag) throw flag; if (other) throw other; return flag; } finally { if (flag) flag = !flag; }", true, true);
  const nonfinite = await authoredCleanupBody(nonfiniteCleanup, false, false);
  checkQualifiedLimits(finite, product.graphOfMir, "finite graph", {
    successors: [[1, 2], [3], [4, 5], [6], [7], [8], [9, 10], [11], [12, 13], [10], [14], [15, 16], [13], [17], [], [16], [18], [], []],
    qualification: { blocks: [0, 1, 2, 3, 6, 7, 4, 8, 4, 11, 12, 4, 11, 12, 5, 11, 12, 10, 9], entries: [0] },
  }, 272, 246);
  checkQualifiedLimits(nonfinite, product.graphOfMir, "endless graph",
    { successors: [[1], [2], [2]], qualification: { blocks: [0, 1, 3], entries: [0] } }, 55, 55);
});

test("graphOfMir carries native array allocation failure through its actual finally", async () => {
  const { loadFrontFixture } = await import("./fixtures/front/checked-module.mjs");
  const { nativeInt32Input } = await import("./fixtures/native-int32-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const input = await nativeInt32Input(await loadFrontFixture(), `
    export function read(values: Native[], value: Native): Native {
      try { return [...values, value].length; } finally { value = value; }
    }
  `, true, ["read"]);
  const original = input.snapshot.nativeFacts;
  const nativeFacts = { ...original, arrayConstruction: { kind: "exact-length", extentFailure: "abort", rangeCopy: "contiguous" },
    arrayExtents: original.arrayExtents.map(row => row.carrier === "array" ? { ...row, result: "int32" } : row) };
  const published = analyzeHostProgram({ ...input, snapshot: { ...input.snapshot, nativeFacts } });
  assert.equal(published.kind, "ok", JSON.stringify(published.diagnostics));
  const chapter = published.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const body = chapter.bodies.find(row => row.kind === "selected" && row.mir.blocks[0]?.terminator.kind === "array-start").mir;
  const start = body.blocks[0].terminator;
  assert.deepEqual([start.extentFailure.kind, start.allocationFailure.kind], ["abort", "carry"]);
  complete(product.graphOfMir(body, product.createAccount(limits)), { kind: "complete", value: {
    successors: [[1, 2], [3], [4], [5], [6], [], []],
    qualification: { blocks: [0, 1, 2, 3, 3, 5, 4], entries: [0] },
  } }, "only allocation follows the unwind continuation; normal return follows its separate cleanup continuation");
  for (const [maximumResultEntries, expectedReads] of [[4, 0], [5, 1]]) {
    let reads = 0;
    const carried = { ...start.allocationFailure, get target() { reads += 1; return start.allocationFailure.target; } };
    const blocks = [...body.blocks];
    blocks[0] = { ...blocks[0], terminator: { ...start, allocationFailure: carried } };
    const account = product.createAccount({ ...limits, maximumResultEntries });
    const stop = product.graphOfMir({ ...body, blocks }, account);
    complete(stop, { kind: "resource-limit", dimension: "result-entries", maximum: maximumResultEntries }, "carried edge retention");
    assert.equal(stop === product.accountFailure(account), true);
    assert.equal(reads, expectedReads);
  }
});

test("authored cleanup preserves qualified successor order and distinct return and unwind states at exact limits", async () => {
  const finite = await authoredCleanupBody(finiteCleanup, true, true);
  const nonfinite = await authoredCleanupBody(nonfiniteCleanup, false, false);
  const forward = [1, 3, 5, 7, 7, 5, 7, 7, 7];
  const reachable = Array(9).fill(true);
  const expectedBackward = { entry: [7, 3, 5, 7, 3, 5, 5, 7, 7], exit: [7, 3, 5, 7, 1, 5, 1, 7, 7], reachable,
    qualifiedSuccessors: [successorRows([1, 3], [2, 5]), successorRows([3, 3]), successorRows([5, 5]),
      successorRows([7, 3], [8, 3], [7, 5], [8, 5]), , successorRows([3, 5]), ,
      successorRows([8, 3], [8, 5]), successorRows([4, 3], [6, 5])] };
  for (const [direction, expected, work, entries, expectedResumes] of [
    ["forward", { entry: forward, exit: forward, reachable }, 565, 119, [[6, 7], [4, 7]]],
    ["backward", expectedBackward, 540, 160, [[4, 3], [6, 5]]],
  ]) {
    const resumes = [];
    product.solve(finite, 2, qualifiedProblem(direction, (target, state) => resumes.push([target, state])), product.createAccount(limits));
    assert.deepEqual(resumes, expectedResumes);
    checkQualifiedSolveLimits(finite, qualifiedProblem(direction), expected, work, entries);
  }
  const nonfiniteReachable = [true, true, false, true];
  checkQualifiedSolveLimits(nonfinite, qualifiedProblem("forward"), { entry: [1, 1, 0, 1], exit: [1, 1, 0, 1],
    reachable: nonfiniteReachable }, 150, 46);
  checkQualifiedSolveLimits(nonfinite, qualifiedProblem("backward"), { entry: [0, 0, 0, 0], exit: [0, 0, 0, 0],
    reachable: nonfiniteReachable, qualifiedSuccessors: [successorRows([1, 0]), successorRows([3, 0]), , successorRows([3, 0])] },
  116, 59);
});

test("authored qualified projection joins written undefined entry and exit independently", async () => {
  const body = await authoredCleanupBody("try { if (flag) return flag; } finally { flag = !flag; } return flag;", true, false);
  const lattice = { ...qualifiedLattice, join: (left, right) => {
    if (left === qualifiedLattice.overflow || right === qualifiedLattice.overflow) return qualifiedLattice.overflow;
    return left === undefined || right === undefined ? undefined : left | right;
  } };
  for (const field of ["entry", "exit"]) {
    const problem = { direction: "backward", lattice, boundary: 1, statement: (statement, state) => state,
      terminator: (term, successors, boundary) => {
        if (term.kind === "cleanup-resume") return field === "entry" ? undefined : 2;
        if (term.kind === "return" && field === "exit") return undefined;
        return successors.reduce((state, row) => lattice.join(state, row.state), boundary === null ? 0 : boundary);
      } };
    const before = field === "entry" ? undefined : 2;
    const after = field === "entry" ? 1 : undefined;
    checkQualifiedSolveLimits(body, problem, {
      entry: [before, before, before, before, after, after], exit: [before, before, before, after, 1, 1], reachable: Array(6).fill(true),
      qualifiedSuccessors: [successorRows([1, before], [2, before]), successorRows([3, before]), successorRows([3, before]),
        successorRows([4, after], [5, after])],
    }, 280, 97);
  }
});

test("qualified solve opens only its selected default or supplied entry; the full graph keeps both", async () => {
  const { loadFrontFixture } = await import("./fixtures/front/checked-module.mjs");
  const { analysisInput } = await import("./fixtures/front/analysis-input.mjs");
  const { analyzeHostProgram } = await import("../../packages/host/dist/pipeline/index.js");
  const fixture = await loadFrontFixture();
  const input = analysisInput(fixture, "sdk-minimal", `
    function select(flag:boolean=true):boolean { try { return flag; } finally { flag = !flag; } }
    export function omit():boolean { return select(); }
    export function supply(flag:boolean):boolean { return select(flag); }
  `, ["supply", "omit"]);
  const published = analyzeHostProgram(input);
  assert.equal(published.kind, "ok", published.diagnostics[0]?.message);
  const chapter = published.value.modules.find(row => row.module === input.snapshot.entryPoint);
  const { mir: body } = chapter.bodies.find(row => row.kind === "selected" && row.tir.owner.endsWith(";select]"));
  assert.deepEqual(body.entries.map(row => row.provided), [1, 0]);
  const problem = { ...qualifiedProblem("backward"), terminator: (term, successors, boundary) =>
    successors.reduce(sumPaths, boundary ?? 0) };
  const wrapped = (account, maximumWork, opened, targets) => ({
    ...body,
    entries: new Proxy(body.entries.map((row, index) => ({
      ...row,
      get block() { targets.push(index); return row.block; },
    })), {
      get(entries, property) {
        if (property === "0" || property === "1") opened.push([Number(property), maximumWork - product.remainingWork(account)]);
        return Reflect.get(entries, property);
      },
    }),
  });
  const graphAccount = product.createAccount(limits);
  const graphOpened = [], graphTargets = [];
  const full = product.graphOfMir(wrapped(graphAccount, limits.maximumWork, graphOpened, graphTargets), graphAccount);
  assert.equal(full.kind, "complete");
  assert.deepEqual(full.value.qualification.entries.map(index => full.value.qualification.blocks[index]), body.entries.map(row => row.block));
  assert.deepEqual(graphOpened.map(([index]) => index), [0, 1]);
  assert.deepEqual(graphTargets, [0, 1]);

  for (const [selected, maximumWork, maximumResultEntries, entry, qualifiedSuccessors] of [
    [0, 116, 58, [1, 1, 1, 0, 0], [successorRows([1, 1]), successorRows([2, 1])]],
    [1, 187, 76, [1, 1, 1, 1, 1], [successorRows([1, 1]), successorRows([2, 1]), , successorRows([4, 1]), successorRows([0, 1])]],
  ]) {
    const { provided } = body.entries[selected];
    const expected = { entry, exit: entry, reachable: entry.map(Boolean), qualifiedSuccessors };
    const exact = { maximumWork, maximumResultEntries };
    const solve = (actual, account) => product.solve(actual, provided, problem, account);
    const account = product.createAccount(exact);
    const tape = [], targets = [];
    complete(solve(wrapped(account, maximumWork, tape, targets), account), { kind: "complete", value: expected }, `offered count ${provided}`);
    assert.equal(product.remainingWork(account), 0);
    assert.deepEqual(tape.map(([index]) => index), selected === 0 ? [0] : [0, 1]);
    assert.deepEqual(targets, [selected]);
    checkQualifiedLimits(body, solve, `offered count ${provided}`, expected, maximumWork, maximumResultEntries);
    const firstTarget = tape.at(-1)[1];
    const cut = product.createAccount({ ...exact, maximumWork: firstTarget - 1 });
    const cutTape = [], cutTargets = [];
    const stop = solve(wrapped(cut, firstTarget - 1, cutTape, cutTargets), cut);
    assert.equal(stop === product.accountFailure(cut), true);
    assert.deepEqual(cutTape, tape.slice(0, -1));
    assert.deepEqual(cutTargets, []);
  }
});

test("both MIR graph consumers reject a resume crossed with an actual continuation", async () => {
  const body = await authoredCleanupBody("try { if (flag) return flag; } finally { flag = !flag; } return flag;", true, false);
  const entered = body.blocks.find(block => block.terminator.kind === "cleanup-enter").terminator;
  const owner = body.blocks.find(block => block.terminator.kind === "cleanup-resume");
  assert.equal(owner.terminator.entry, entered.entry);
  assert.notEqual(entered.continuation, entered.entry);
  assert.equal(body.blocks[entered.continuation].id, entered.continuation);
  const crossed = { ...body, blocks: body.blocks.map(block => block === owner
    ? { ...block, terminator: { ...block.terminator, entry: entered.continuation } } : block) };
  for (const run of [product.graphOfMir, (input, account) => product.solve(input, 2, qualifiedProblem("forward"), account)]) {
    assert.equal(run(body, product.createAccount(limits)).kind, "complete");
    assert.throws(() => run(crossed, product.createAccount(limits)), {
      name: "TypeError", message: `Invalid cleanup graph at block ${owner.id}: active-entry`,
    });
  }
});

test("qualified transfer charges before reading each real statement slot in either direction", async () => {
  const nonfinite = await authoredCleanupBody(nonfiniteCleanup, false, false);
  for (const [direction, tape, work, entries] of [
    ["forward", [[0, 0, 87], [0, 1, 89], [3, 0, 117], [3, 1, 119], [3, 2, 121], [3, 0, 136], [3, 1, 138], [3, 2, 140]], 150, 46],
    ["backward", [[3, 2, 83], [3, 1, 85], [3, 0, 87], [0, 1, 105], [0, 0, 107]], 116, 59],
  ]) for (const maximumWork of new Set([work, ...tape.flatMap(([, , reached]) => [reached - 1, reached])])) {
    const expected = tape.filter(([, , reached]) => reached <= maximumWork);
    const account = product.createAccount({ maximumWork, maximumResultEntries: entries });
    const observed = [];
    const transferred = [];
    const blocks = nonfinite.blocks.map(block => ({ ...block, statements: block.statements.map(statement => statement) }));
    for (const block of blocks) block.statements.forEach((statement, index) => {
      Object.defineProperty(block.statements, index, { get() {
        const next = expected[observed.length];
        assert.deepEqual([block.id, index, maximumWork - product.remainingWork(account)], next,
          `${direction} at ${maximumWork}: the next unread sibling must stay unread`);
        observed.push(next);
        return statement;
      } });
    });
    const problem = { ...qualifiedProblem(direction), statement: (statement, state, actual, block, position) => {
      assert.equal(actual === account, true);
      assert.equal(statement === nonfinite.blocks[block].statements[position], true);
      transferred.push([block, position, maximumWork - product.remainingWork(account)]);
      return state;
    } };
    const result = product.solve({ ...nonfinite, blocks }, 2, problem, account);
    assert.deepEqual(observed, expected);
    assert.deepEqual(transferred, expected);
    if (maximumWork === work) assert.equal(result.kind, "complete");
    else {
      complete(result, { kind: "resource-limit", dimension: "work", maximum: maximumWork }, direction);
      assert.equal(result === product.accountFailure(account), true);
    }
  }
});

test("solve retains actual block and statement positions when the same native object occurs more than once", () => {
  const marker = { kind: "storage-live", local: identities.localId(0) };
  const body = fixtureBody([{ kind: "goto", target: identities.blockId(1) },
    { kind: "goto", target: identities.blockId(2) }, { kind: "return", value: null }], [[marker, marker], [marker], [marker]]);
  const shared = body.blocks[0].statements[0];
  body.blocks[0].statements[1] = shared;
  body.blocks[1].statements[0] = shared;
  body.blocks[2].statements[0] = shared;
  for (const direction of ["forward", "backward"]) {
    const work = direction === "forward" ? 75 : 70;
    const entries = 9;
    const statements = [];
    const terminators = [];
    const account = product.createAccount({ maximumWork: work, maximumResultEntries: entries });
    const original = scalarProblem(direction);
    const problem = { ...original,
      statement: (statement, state, borrowed, block, position) => {
        assert.equal(borrowed === account && statement === shared, true);
        assert.equal(statement === body.blocks[block].statements[position], true);
        statements.push([block, position]);
        return state;
      },
      terminator: direction === "forward"
        ? (terminator, state, borrowed, block) => {
          assert.equal(borrowed === account && terminator === body.blocks[block].terminator, true);
          terminators.push(block);
          return original.terminator(terminator, state, borrowed, block);
        }
        : (terminator, successors, boundary, borrowed, block) => {
          assert.equal(borrowed === account && terminator === body.blocks[block].terminator, true);
          terminators.push(block);
          return original.terminator(terminator, successors, boundary, borrowed, block);
        },
    };
    const expected = { kind: "complete", value: { entry: [1, 1, 1], exit: [1, 1, 1], reachable: [true, true, true] } };
    complete(product.solve(body, 0, problem, account), expected, `${direction}: original work/result units are unchanged`);
    complete(statements, direction === "forward" ? [[0, 0], [0, 1], [1, 0], [2, 0]]
      : [[2, 0], [1, 0], [0, 1], [0, 0]], `${direction}: occurrence is not inferred from object or source identity`);
    complete(terminators, direction === "forward" ? [0, 1, 2] : [2, 1, 0], `${direction}: actual terminator blocks`);
    for (const dimension of ["maximumWork", "maximumResultEntries"]) for (let maximum = 0; maximum < (dimension === "maximumWork" ? work : entries); maximum += 1) {
      const bounded = product.createAccount({ maximumWork: work, maximumResultEntries: entries, [dimension]: maximum });
      const result = product.solve(body, 0, original, bounded);
      complete(result, { kind: "resource-limit", dimension: dimension === "maximumWork" ? "work" : "result-entries", maximum },
        `${direction}/${dimension}/${maximum}: every lower allowance refuses before later transfer`);
      assert.equal(product.accountFailure(bounded), result);
      assert.equal(product.solve(null, 0, null, bounded), result);
    }
  }
});

test("content equality stabilizes cycles, duplicate returned edges join, and missing contributions are bottom", () => {
  const self = fixtureBody([{ kind: "goto", target: identities.blockId(0) }], [[]]);
  const lattice = finiteLattice();
  let calls = 0;
  const problem = { direction: "forward", lattice, boundary: [1], statement: (unusedStatement, state) => state,
    terminator: (terminator, state) => { calls += 1; return [{ target: terminator.target, state: [...state] }]; } };
  complete(product.solve(self, 0, problem, product.createAccount(limits)), { kind: "complete", value: {
    entry: [[1]], exit: [[1]], reachable: [true],
  } }, "equal content in newly allocated states stabilizes");
  assert.equal(calls, 2, "one changed edge and one equal edge, not allocation-based requeue");
  const duplicate = { ...problem, terminator: terminator => [
    { target: terminator.target, state: [1] }, { target: terminator.target, state: [2] }] };
  complete(product.solve(self, 0, duplicate, product.createAccount(limits)), { kind: "complete", value: {
    entry: [[1, 2]], exit: [[1, 2]], reachable: [true],
  } }, "one declared edge joins all returned contributions rather than overwriting the first");
  complete(product.solve(chainBody(2), 0, { ...scalarProblem("forward"), terminator: () => [] }, product.createAccount(limits)),
    { kind: "complete", value: { entry: [1, 0], exit: [1, 0], reachable: [true, true] } },
    "structural reachability does not invent an omitted edge contribution");
  const reverse = { ...scalarProblem("backward"), boundary: -1 };
  complete(product.solve(self, 0, reverse, product.createAccount(limits)), { kind: "complete", value: {
    entry: [0], exit: [0], reachable: [true],
  } }, "an infinite reachable loop has no exit and never uses even an overflow boundary");
});

test("solve exactly admits hand-derived work/result boundaries in both directions and refuses every smaller allowance", () => {
  for (const direction of ["forward", "backward"]) for (const length of [1, 2, 3]) {
    const body = chainBody(length);
    const problem = scalarProblem(direction);
    const heap = Array.from({ length }, (_, index) => Math.ceil(Math.log2(index + 1))).reduce((sum, count) => sum + count, 0);
    const work = direction === "forward" ? 20 * length - 5 + 4 * heap : 17 * length - 1 + 4 * heap;
    const entries = length * 3;
    const expected = { kind: "complete", value: { entry: Array(length).fill(1), exit: Array(length).fill(1),
      reachable: Array(length).fill(true) } };
    complete(product.solve(body, 0, problem, product.createAccount({ maximumWork: work, maximumResultEntries: entries })), expected,
      `${direction} chain${length} exact literal event accounting`);
    complete(product.solve(body, 0, problem, product.createAccount({ maximumWork: work + 1, maximumResultEntries: entries + 1 })), expected,
      `${direction} chain${length} one allowance above both requirements`);
    for (let maximumWork = 0; maximumWork < work; maximumWork += 1) {
      complete(product.solve(body, 0, problem, product.createAccount({ maximumWork, maximumResultEntries: entries })),
        { kind: "resource-limit", dimension: "work", maximum: maximumWork }, `${direction} work ${maximumWork}`);
    }
    for (let maximumResultEntries = 0; maximumResultEntries < entries; maximumResultEntries += 1) {
      complete(product.solve(body, 0, problem, product.createAccount({ maximumWork: work, maximumResultEntries })),
        { kind: "resource-limit", dimension: "result-entries", maximum: maximumResultEntries },
        `${direction} result entries ${maximumResultEntries}`);
    }
  }
});

test("every supplied overflow site produces the closed state refusal, never completed bottom", () => {
  const single = chainBody(1);
  const chain = chainBody(2);
  const self = fixtureBody([{ kind: "goto", target: identities.blockId(0) }], [[]]);
  const statement = fixtureBody([{ kind: "return", value: null }], [[{ kind: "storage-live", local: identities.localId(0) }]]);
  const forward = scalarProblem("forward");
  const backward = scalarProblem("backward");
  const cases = [
    ["bottom", single, { ...forward, lattice: { ...forward.lattice, bottom: -1 } }],
    ["forward boundary", single, { ...forward, boundary: -1 }],
    ["backward exit boundary", single, { ...backward, boundary: -1 }],
    ["forward boundary join", single, { ...forward, lattice: { ...forward.lattice, join: () => -1 } }],
    ["backward exit join", single, { ...backward, lattice: { ...backward.lattice, join: () => -1 } }],
    ["forward statement", statement, { ...forward, statement: () => -1 }],
    ["backward statement", statement, { ...backward, statement: () => -1 }],
    ["forward returned edge", chain, { ...forward, terminator: terminator => [{ target: terminator.target, state: -1 }] }],
    ["backward terminator", single, { ...backward, terminator: () => -1 }],
    ["forward incoming join", chain, { ...forward,
      lattice: { ...forward.lattice, join: (left, right) => right === 2 ? -1 : Math.max(left, right) },
      terminator: terminator => [{ target: terminator.target, state: 2 }] }],
    ["backward successor join", chain, { ...backward,
      lattice: { ...backward.lattice, join: (left, right) => right === 2 ? -1 : Math.max(left, right) },
      terminator: () => 2 }],
    ["duplicate returned-edge join", self, { direction: "forward", lattice: finiteLattice(1), boundary: [],
      statement: (unusedStatement, state) => state,
      terminator: terminator => [{ target: terminator.target, state: [1] }, { target: terminator.target, state: [2] }] }],
  ];
  for (const [name, body, problem] of cases) complete(product.solve(body, 0, problem, product.createAccount(limits)),
    { kind: "resource-limit", dimension: "state", maximum: 1 }, name);
  for (const direction of ["forward", "backward"]) {
    const lattice = finiteLattice(0);
    const problem = { ...scalarProblem(direction), lattice, boundary: [],
      terminator: direction === "forward" ? () => [] : (unusedTerminator, unusedSuccessors, boundaryState) => boundaryState };
    complete(product.solve(single, 0, problem, product.createAccount(limits)), { kind: "complete", value: {
      entry: [[]], exit: [[]], reachable: [true],
    } }, `${direction} state cardinality exactly0`);
    complete(product.solve(single, 0, { ...problem, boundary: [7], lattice: {
      ...lattice, isOverflow: state => state === null || state.length > 0 } }, product.createAccount(limits)),
    { kind: "resource-limit", dimension: "state", maximum: 0 }, `${direction} state cardinality past0`);
  }
  const one = finiteLattice(1);
  complete(product.solve(self, 0, { direction: "forward", lattice: one, boundary: [7],
    statement: (unusedStatement, state) => state,
    terminator: (terminator, state) => [{ target: terminator.target, state: [...state] }] }, product.createAccount(limits)),
  { kind: "complete", value: { entry: [[7]], exit: [[7]], reachable: [true] } }, "actual cardinality exactly1");
});

test("generic undefined/null states are values, empty bodies invoke no callbacks, and callback errors are not swallowed", () => {
  const body = chainBody(2);
  for (const bottom of [undefined, null]) {
    const overflow = Symbol("overflow");
    const problem = { direction: "forward", lattice: { bottom, overflow, stateBound: 0,
      join: (unusedLeft, right) => right, equals: Object.is, isOverflow: state => state === overflow },
    boundary: bottom, statement: (unusedStatement, state) => state,
    terminator: (terminator, state) => terminator.kind === "goto" ? [{ target: terminator.target, state }] : [] };
    complete(product.solve(body, 0, problem, product.createAccount(limits)), { kind: "complete", value: {
      entry: [bottom, bottom], exit: [bottom, bottom], reachable: [true, true],
    } }, "a stored undefined contribution is distinguished from an absent contribution");
  }
  for (const direction of ["forward", "backward"]) {
    const unexpected = () => { throw new Error("empty callback must not run"); };
    const problem = { direction, boundary: -1, statement: unexpected, terminator: unexpected,
      lattice: { bottom: -1, overflow: -1, stateBound: 0, join: unexpected, equals: unexpected, isOverflow: unexpected } };
    // A body without blocks has no entry: there is no execution to solve, and no block stands in for one.
    assert.throws(() => product.solve(fixtureBody([], []), 0, problem, product.createAccount({ maximumWork: 0, maximumResultEntries: 0 })),
      error => error instanceof Error && error.message.includes("the body offers no entry for the supplied count"), `${direction} empty domain`);
    const failure = new Error(`${direction} caller callback failed`);
    assert.throws(() => product.solve(chainBody(1), 0, { ...scalarProblem(direction), terminator: () => { throw failure; } }, product.createAccount(limits)),
      error => error === failure);
  }
  for (const field of ["maximumWork", "maximumResultEntries", "stateBound"]) {
    for (const value of [-1, 0.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      const problem = scalarProblem("forward");
      const budget = { ...limits };
      if (field === "stateBound") problem.lattice.stateBound = value;
      else budget[field] = value;
      assert.throws(() => product.solve(body, 0, problem, product.createAccount(budget)),
        { name: "TypeError", message: `${field} must be a nonnegative safe integer` });
    }
  }
  assert.throws(() => product.solve(body, 0, { ...scalarProblem("forward"),
    terminator: () => [{ target: identities.blockId(0), state: 1 }] }, product.createAccount(limits)),
  { name: "TypeError", message: "forward terminator target 0 is not an outgoing edge" });
  assert.throws(() => product.solve(body, 0, { ...scalarProblem("forward"), terminator: () => new Array(1) }, product.createAccount(limits)),
    { name: "TypeError", message: "terminator edge 0 is missing" });
});

test("a genuine sparse MIR statement row is a caller defect in both directions, beside a complete one-statement control", () => {
  const terminators = [{ kind: "return", value: null }];
  const sparse = fixtureBody(terminators, [[]]);
  sparse.blocks[0].statements = new Array(1);
  const present = fixtureBody(terminators, [[{ kind: "storage-live", local: identities.localId(0) }]]);
  for (const direction of ["forward", "backward"]) {
    assert.throws(() => product.solve(sparse, 0, scalarProblem(direction), product.createAccount(limits)),
      { name: "TypeError", message: "statement 0 is missing" });
    complete(product.solve(present, 0, scalarProblem(direction), product.createAccount(limits)), { kind: "complete", value: {
      entry: [1], exit: [1], reachable: [true],
    } }, `${direction} retains a complete genuine statement input`);
  }
});

test("one header reuses its complete reverse closure across both tail orders and exact hand-derived limits", () => {
  const expected = { kind: "complete", value: [{ header: 0, backEdges: [3, 4], members: [0, 1, 2, 3, 4] }] };
  for (const tails of [[3, 4], [4, 3]]) {
    const graph = { successors: [[1], [2], tails, [0], [0]] };
    complete(product.naturalLoops(graph, 0, product.createAccount({ maximumWork: 136, maximumResultEntries: 8 })), expected,
      "m2/k2: dom57 + tree24 + scan11 + shared closure10 =102; entries1+2+5=8");
    complete(product.naturalLoops(graph, 0, product.createAccount({ maximumWork: 137, maximumResultEntries: 9 })), expected,
      "one allowance above both requirements");
    for (let maximumWork = 0; maximumWork < 136; maximumWork += 1) complete(
      product.naturalLoops(graph, 0, product.createAccount({ maximumWork, maximumResultEntries: 8 })),
      { kind: "resource-limit", dimension: "work", maximum: maximumWork }, `same-header work${maximumWork}`);
    for (let maximumResultEntries = 0; maximumResultEntries < 8; maximumResultEntries += 1) complete(
      product.naturalLoops(graph, 0, product.createAccount({ maximumWork: 136, maximumResultEntries })),
      { kind: "resource-limit", dimension: "result-entries", maximum: maximumResultEntries },
      `same-header entries${maximumResultEntries}`);
  }
  const chainLength = 1000;
  const tailCount = 1000;
  const vertices = Array.from({ length: chainLength + tailCount + 1 }, (unusedValue, index) => index);
  const tails = Array.from({ length: tailCount }, (unusedValue, index) => chainLength + index + 1);
  const graph = { successors: vertices.map(index => index < chainLength ? [index + 1]
    : index === chainLength ? tails : [0]) };
  complete(product.naturalLoops(graph, 0, product.createAccount({ maximumWork: 84_026, maximumResultEntries: 3002 })),
    { kind: "complete", value: [{ header: 0, backEdges: tails, members: vertices }] },
    "21m+25k+10=46010 work and m+2k+2=3002 entries, not k repeated chain walks");
});

test("actual finite and scalar example lattices satisfy full join laws including absorbing overflow", () => {
  const families = [
    { lattice: finiteLattice(2), domain: [[], [1], [2], [1, 2], null], expected: [
      [[], [1], [2], [1, 2], null], [[1], [1], [1, 2], [1, 2], null],
      [[2], [1, 2], [2], [1, 2], null], [[1, 2], [1, 2], [1, 2], [1, 2], null], [null, null, null, null, null],
    ] },
    { lattice: finiteLattice(1), domain: [[], [1], [2], null], expected: [
      [[], [1], [2], null], [[1], [1], null, null], [[2], null, [2], null], [null, null, null, null],
    ] },
    { lattice: scalarProblem("forward").lattice, domain: [0, 1, -1], expected: [[0, 1, -1], [1, 1, -1], [-1, -1, -1]] },
  ];
  for (const { lattice, domain, expected } of families) {
    complete(domain.map(left => domain.map(right => lattice.join(left, right))), expected, "complete independently authored join table");
    complete(domain.map(state => lattice.isOverflow(state)), domain.map((unusedState, index) => index === domain.length - 1),
      "only the explicit top is overflow");
    for (const left of domain) {
      complete(lattice.join(left, left), left, "idempotence");
      complete(lattice.join(lattice.bottom, left), left, "left bottom identity");
      complete(lattice.join(left, lattice.bottom), left, "right bottom identity");
      complete(lattice.join(left, lattice.overflow), lattice.overflow, "right absorbing overflow");
      complete(lattice.join(lattice.overflow, left), lattice.overflow, "left absorbing overflow");
      for (const right of domain) {
        complete(lattice.join(left, right), lattice.join(right, left), "commutativity");
        for (const third of domain) complete(lattice.join(lattice.join(left, right), third),
          lattice.join(left, lattice.join(right, third)), "associativity over the complete finite domain");
      }
    }
  }
});

test("actual forward/backward example statement and edge transfers are monotone on complete finite domains", () => {
  const lattice = finiteLattice();
  const domain = [[]];
  for (const member of [1, 2, 3, 7]) domain.push(...domain.map(state => [...state, member]));
  domain.push(null);
  const below = (left, right) => left === null ? right === null : right === null || left.every(value => right.includes(value));
  const live = { ...site(), kind: "storage-live", local: identities.localId(0) };
  const dead = { ...site(), kind: "storage-dead", local: identities.localId(0) };
  const assign = { ...site(), kind: "assign", step: null, place: identities.placeId(0),
    value: { kind: "use", operand: { kind: "constant", constant: identities.constId(0) } } };
  const goto = { ...site(), kind: "goto", target: identities.blockId(1) };
  const branch = { ...site(), kind: "switch", operand: { kind: "constant", constant: identities.constId(0) },
    targets: [{ constant: identities.constId(1), target: identities.blockId(1) }], otherwise: identities.blockId(2) };
  const returned = { ...site(), kind: "return", value: null };
  const forwardStatement = unionStatement(lattice, 3);
  const backwardStatement = unionStatement(lattice, 1);
  const forwardEdges = unionForwardTerminator(lattice);
  const backwardEdges = unionBackwardTerminator(lattice);
  complete(domain.slice(0, 4).map(state => forwardStatement(live, state)), [[3], [1, 3], [2, 3], [1, 2, 3]],
    "actual forward live transfer has complete independent examples");
  complete(domain.slice(0, 4).map(state => backwardStatement(dead, state)), [[], [], [2], [2]],
    "actual backward dead transfer has complete independent examples");
  for (const left of domain) for (const right of domain) if (below(left, right)) {
    for (const statement of [assign, live, dead]) {
      assert.equal(below(forwardStatement(statement, left), forwardStatement(statement, right)), true, "forward statement monotonicity");
      assert.equal(below(backwardStatement(statement, left), backwardStatement(statement, right)), true, "backward statement monotonicity");
    }
    for (const terminator of [goto, branch, returned]) {
      const lesser = forwardEdges(terminator, left);
      const greater = forwardEdges(terminator, right);
      complete(lesser.map(edge => edge.target), greater.map(edge => edge.target), "same actual edge domain");
      assert.equal(lesser.every((edge, index) => below(edge.state, greater[index].state)), true, "per-edge forward monotonicity");
    }
    for (const boundaryState of [null, [7]]) assert.equal(below(
      backwardEdges(goto, [{ target: identities.blockId(1), state: left }], boundaryState),
      backwardEdges(goto, [{ target: identities.blockId(1), state: right }], boundaryState)), true,
    "actual backward successor join is monotone with either explicit seed disposition");
  }
  for (const direction of ["forward", "backward"]) {
    const problem = scalarProblem(direction);
    const scalarBelow = (left, right) => left === -1 ? right === -1 : right === -1 || left <= right;
    for (const left of [0, 1, -1]) for (const right of [0, 1, -1]) if (scalarBelow(left, right)) {
      assert.equal(scalarBelow(problem.statement(live, left), problem.statement(live, right)), true, "scalar statement monotonicity");
      if (direction === "forward") assert.equal(scalarBelow(problem.terminator(goto, left)[0].state,
        problem.terminator(goto, right)[0].state), true, "scalar forward edge monotonicity");
      else assert.equal(scalarBelow(problem.terminator(goto, [{ target: identities.blockId(1), state: left }], null),
        problem.terminator(goto, [{ target: identities.blockId(1), state: right }], null)), true, "scalar backward successor monotonicity");
    }
  }
});

test("cycle-specific limit events cover actual repeated transfer and predecessor scheduling", () => {
  const self = fixtureBody([{ kind: "goto", target: identities.blockId(0) }], [[]]);
  const mutual = fixtureBody([{ kind: "goto", target: identities.blockId(1) },
    { kind: "goto", target: identities.blockId(0) }], [[], []]);
  const backward = { ...scalarProblem("backward"), boundary: -1 };
  const generating = fixtureBody([{ kind: "goto", target: identities.blockId(0) }],
    [[{ kind: "storage-live", local: identities.localId(0) }]]);
  const cases = [
    { body: self, problem: scalarProblem("forward"), work: 35, entry: [1], exit: [1] },
    { body: mutual, problem: scalarProblem("forward"), work: 59, entry: [1, 1], exit: [1, 1] },
    { body: self, problem: backward, work: 18, entry: [0], exit: [0] },
    { body: generating, problem: { ...backward, statement: () => 1 }, work: 31, entry: [1], exit: [1] },
  ];
  for (const entry of cases) {
    complete(product.solve(entry.body, 0, entry.problem, product.createAccount({ maximumWork: entry.work, maximumResultEntries: 3 * entry.entry.length })),
      { kind: "complete", value: { entry: entry.entry, exit: entry.exit, reachable: entry.entry.map(() => true) } },
      `cycle ${entry.problem.direction} exact work${entry.work}`);
    for (let maximumWork = 0; maximumWork < entry.work; maximumWork += 1) complete(
      product.solve(entry.body, 0, entry.problem, product.createAccount({ maximumWork, maximumResultEntries: 3 * entry.entry.length })),
      { kind: "resource-limit", dimension: "work", maximum: maximumWork }, `cycle work ${maximumWork}`);
  }
});

test("priority requeue handles several queued ranks, bottom-edge removal and unreachable backward predecessors", () => {
  const branching = fixtureBody([
    { kind: "switch", operand: { kind: "constant", constant: identities.constId(0) },
      targets: [{ constant: identities.constId(1), target: identities.blockId(1) }], otherwise: identities.blockId(2) },
    { kind: "goto", target: identities.blockId(3) }, { kind: "goto", target: identities.blockId(0) },
    { kind: "goto", target: identities.blockId(4) }, { kind: "goto", target: identities.blockId(5) },
    { kind: "goto", target: identities.blockId(6) }, { kind: "goto", target: identities.blockId(1) },
  ], Array.from({ length: 7 }, () => []));
  const problem = { ...scalarProblem("forward"), terminator: (terminator, state) => terminator.kind === "switch"
    ? [{ target: identities.blockId(1), state }, { target: identities.blockId(2), state }]
    : [{ target: terminator.target, state }] };
  complete(product.solve(branching, 0, problem, product.createAccount(limits)), { kind: "complete", value: {
    entry: [1, 1, 1, 1, 1, 1, 1], exit: [1, 1, 1, 1, 1, 1, 1], reachable: [true, true, true, true, true, true, true],
  } }, "rank heap requeues an earlier rank while preserving all pending ranks");
  const lattice = finiteLattice();
  const changing = fixtureBody([{ kind: "switch", operand: { kind: "constant", constant: identities.constId(0) },
    targets: [{ constant: identities.constId(1), target: identities.blockId(0) }], otherwise: identities.blockId(1) },
  { kind: "goto", target: identities.blockId(0) }], [[], [{ kind: "storage-live", local: identities.localId(0) }]]);
  complete(product.solve(changing, 0, { direction: "forward", lattice, boundary: [],
    statement: () => [1], terminator: (terminator, state) => terminator.kind === "goto"
      ? [{ target: terminator.target, state }]
      : [...(state.length === 0 ? [{ target: identities.blockId(0), state: [] }] : []),
        { target: identities.blockId(1), state }] }, product.createAccount(limits)), { kind: "complete", value: {
    entry: [[1], [1]], exit: [[1], [1]], reachable: [true, true],
  } }, "removing a previous bottom edge is still bottom, not a stale retained contribution");
  const unreachable = fixtureBody([{ kind: "goto", target: identities.blockId(1) }, { kind: "return", value: null },
    { kind: "goto", target: identities.blockId(1) }], [[], [], []]);
  complete(product.solve(unreachable, 0, scalarProblem("backward"), product.createAccount(limits)), { kind: "complete", value: {
    entry: [1, 1, 0], exit: [1, 1, 0], reachable: [true, true, false],
  } }, "a changed entry never schedules an unreachable incoming predecessor");
});

test("work exhaustion bounds nonconverging caller transfers and never publishes a partial solution", () => {
  const self = fixtureBody([{ kind: "goto", target: identities.blockId(0) }], [[]]);
  const problem = { ...scalarProblem("forward"), lattice: { ...scalarProblem("forward").lattice,
    stateBound: Number.MAX_SAFE_INTEGER, join: (left, right) => Math.max(left, right) },
    terminator: (terminator, state) => [{ target: terminator.target, state: state + 1 }] };
  for (const maximumWork of [0, 1, 20, 100, 1000]) complete(product.solve(self, 0, problem, product.createAccount({ maximumWork, maximumResultEntries: 3 })), { kind: "resource-limit", dimension: "work", maximum: maximumWork },
  `unbounded-height caller lattice still obeys exact work${maximumWork}`);
});

test("both solver directions retain complete hundred-thousand-block solutions without recursion", () => {
  const length = 100_000;
  const body = fixtureBody(Array.from({ length }, (unusedValue, index) => index + 1 < length
    ? { kind: "goto", target: identities.blockId(index + 1) } : { kind: "return", value: null }),
  Array.from({ length }, () => []));
  const expected = { kind: "complete", value: { entry: Array(length).fill(1), exit: Array(length).fill(1),
    reachable: Array(length).fill(true) } };
  const heap = Array.from({ length }, (_, index) => Math.ceil(Math.log2(index + 1))).reduce((sum, count) => sum + count, 0);
  for (const direction of ["forward", "backward"]) complete(product.solve(body, 0, scalarProblem(direction), product.createAccount({ maximumWork: (direction === "forward" ? 20 * length - 5 : 17 * length - 1) + 4 * heap, maximumResultEntries: 300_000 })), expected, `${direction} complete deep solution`);
});

test("DataflowAccount has the exact existing opaque-owner shape and rejects forged public/mutable/nonstatic handles", () => {
  const contract = "packages/host/src/dataflow/contract.ts";
  const implementation = "packages/host/src/dataflow/graph.ts";
  const body = "export class Account { private readonly rows: number[] = []; private constructor() {} static create(): Account { return new Account(); } }";
  const inspect = text => {
    const files = new Map([[contract, 'import type { Account } from "./graph.js";\nexport type DataflowAccount = Account;'], [implementation, text]]);
    const source = parseSources(files);
    return sourceFindings(source, files, hostCatalogue, readImportGraph(source, files), quarantineRoots);
  };
  assert.deepEqual(inspect(body), []);
  for (const forged of [body.replace("private constructor", "public constructor"),
    body.replace("private readonly rows", "public readonly rows"), body.replace("private readonly rows", "private rows"),
    body.replace("static create", "create")]) {
    assert.equal(inspect(forged).some(finding => finding.code === "class" && finding.path === implementation), true);
  }
});

test("one opaque invocation retains setup charges, original limit snapshots, first refusal and unchanged result/state bounds", async () => {
  const internal = await import("../../packages/host/dist/dataflow/account.js");
  const selected = { maximumWork: 17, maximumResultEntries: 3 };
  const account = product.createAccount(selected);
  selected.maximumWork = 1000;
  assert.equal(product.chargeWork(account, 2), null);
  assert.equal(product.solve(chainBody(1), 0, scalarProblem("forward"), account).kind, "complete");
  const stop = product.chargeWork(account, 1);
  assert.deepEqual(stop, { kind: "resource-limit", dimension: "work", maximum: 17 });
  assert.equal(product.accountFailure(account), stop);
  assert.equal(product.chargeWork(account, NaN), stop, "nothing is inspected after the first stop");
  const under = product.createAccount({ maximumWork: 16, maximumResultEntries: 3 });
  assert.equal(product.chargeWork(under, 2), null);
  assert.deepEqual(product.solve(chainBody(1), 0, scalarProblem("forward"), under),
    { kind: "resource-limit", dimension: "work", maximum: 16 });
  for (const units of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
    assert.throws(() => product.chargeWork(product.createAccount(limits), units), /work units/);
  const entries = product.createAccount({ maximumWork: 100, maximumResultEntries: 0 });
  const entryStop = product.predecessors({ successors: [[]] }, entries);
  assert.deepEqual(entryStop, { kind: "resource-limit", dimension: "result-entries", maximum: 0 });
  assert.equal(product.chargeWork(entries, 0), entryStop);
  assert.equal(internal.takeEntries(entries, 1), entryStop);
  assert.equal(internal.stopState(entries, 4), entryStop);
  assert.equal(product.chargeResultEntries(entries, NaN), entryStop);
  for (const units of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
    assert.throws(() => product.chargeResultEntries(product.createAccount(limits), units), /result entries/);
});

test("remaining work reads the same original invocation without charging or reviving its first stop", () => {
  for (const maximumWork of [0, 1, 7, Number.MAX_SAFE_INTEGER]) {
    const account = product.createAccount({ maximumWork, maximumResultEntries: 0 });
    assert.equal(product.remainingWork(account), maximumWork);
    assert.equal(product.remainingWork(account), maximumWork);
    assert.equal(product.chargeWork(account, maximumWork), null);
    assert.equal(product.remainingWork(account), 0);
    assert.equal(product.accountFailure(account), null);
    const stop = product.chargeWork(account, 1);
    assert.equal(product.remainingWork(account), 0);
    assert.equal(product.accountFailure(account), stop);
    assert.equal(product.chargeWork(account, 0), stop);
  }
  const account = product.createAccount({ maximumWork: 7, maximumResultEntries: 0 });
  assert.equal(product.chargeWork(account, 3), null);
  assert.equal(product.remainingWork(account), 4);
  const entryStop = product.chargeResultEntries(account, 1);
  assert.equal(product.remainingWork(account), 0);
  assert.equal(product.accountFailure(account), entryStop);
  const refused = product.createAccount(limits);
  const cause = { kind: "refused", diagnostics: [] };
  assert.equal(product.refuseAccount(refused, cause), cause);
  assert.equal(product.remainingWork(refused), 0);
  assert.equal(product.accountFailure(refused), cause);
});

test("negative zero is not an admitted invocation count or charge", () => {
  for (const field of ["maximumWork", "maximumResultEntries"])
    assert.throws(() => product.createAccount({ ...limits, [field]: -0 }), TypeError);
  for (const operation of [product.chargeWork, product.chargeResultEntries])
    assert.throws(() => operation(product.createAccount(limits), -0), TypeError);
});

test("the actual same account propagates original callback diagnostics before every state/check/transfer/handoff continuation", async () => {
  const diag = await import("../../packages/host/dist/diag/index.js");
  const makeRefusal = () => ({ kind: "refused", diagnostics: [{
    code: { kind: "host", name: diag.hostDiagnosticCode("TSONIC_COMPILER_RESOURCE_LIMIT"), rendered: "TSONIC_COMPILER_RESOURCE_LIMIT" },
    severity: "error", site: { kind: "none" }, source: "analyses/body", evidence: [],
    message: "The constructed callback refused its actual projection bound.", arguments: [], related: [], fix: null,
  }] });
  const body = fixtureBody([{ kind: "goto", target: identities.blockId(1) }, { kind: "return", value: null }],
    [[{ kind: "storage-live", local: identities.localId(0) }], []]);
  for (const direction of ["forward", "backward"]) for (const phase of ["join", "equals", "isOverflow", "statement", "terminator"]) {
    const account = product.createAccount(limits);
    const refusal = makeRefusal();
    const original = scalarProblem(direction);
    let reached = false;
    const wrap = (name, operation) => (...args) => {
      assert.equal(product.accountFailure(account), null, `${direction}/${phase}: no callback after stop`);
      const accountPosition = name === "isOverflow" ? 1 : name === "terminator" && direction === "backward" ? 3 : 2;
      assert.equal(args[accountPosition], account, `${name} receives the original account`);
      if (name !== phase) return operation(...args);
      reached = true;
      assert.equal(product.refuseAccount(account, refusal), refusal);
      if (name === "isOverflow") return true;
      if (name === "equals") return false;
      if (name === "terminator") return direction === "forward" ? [] : original.boundary;
      return name === "join" ? args[0] : args[1];
    };
    const problem = { ...original, lattice: { ...original.lattice,
      join: wrap("join", original.lattice.join), equals: wrap("equals", original.lattice.equals),
      isOverflow: wrap("isOverflow", original.lattice.isOverflow) },
    statement: wrap("statement", original.statement), terminator: wrap("terminator", original.terminator) };
    assert.equal(product.solve(body, 0, problem, account), refusal);
    assert.equal(reached, true);
    assert.equal(product.accountFailure(account), refusal);
    assert.equal(product.accountFailure(account).diagnostics[0], refusal.diagnostics[0]);
    assert.equal(product.chargeWork(account, limits.maximumWork), refusal);
    assert.equal(product.refuseAccount(account, makeRefusal()), refusal);
    for (const operation of [() => product.graphOfMir(null, account), () => product.solve(null, 0, null, account),
      () => product.predecessors(null, account), () => product.orderGraph(null, null, account),
      () => product.dominators(null, 0, account), () => product.naturalLoops(null, 0, account),
      () => product.stronglyConnectedComponents(null, account)]) assert.equal(operation(), refusal);
  }
  const exhausted = product.createAccount({ maximumWork: 0, maximumResultEntries: 0 });
  const originalStop = product.chargeWork(exhausted, 1);
  assert.equal(product.refuseAccount(exhausted, makeRefusal()), originalStop, "an existing work refusal wins unchanged");
});

test("a callback's actual charged work stops every later callback and preserves the original work stop", () => {
  const body = fixtureBody([{ kind: "goto", target: identities.blockId(1) }, { kind: "return", value: null }],
    [[{ kind: "storage-live", local: identities.localId(0) }], []]);
  for (const direction of ["forward", "backward"]) for (const phase of ["join", "equals", "isOverflow", "statement", "terminator"]) {
    const account = product.createAccount(limits);
    const original = scalarProblem(direction);
    let stop = null;
    const wrap = (name, operation) => (...args) => {
      assert.equal(product.accountFailure(account), null, `${direction}/${phase}: no callback after a charged child fails`);
      if (name !== phase) return operation(...args);
      stop = product.chargeWork(account, limits.maximumWork);
      assert.deepEqual(stop, { kind: "resource-limit", dimension: "work", maximum: limits.maximumWork });
      if (name === "equals" || name === "isOverflow") return true;
      if (name === "terminator") return direction === "forward" ? null : original.boundary;
      return name === "join" ? args[0] : args[1];
    };
    const problem = { ...original, lattice: { ...original.lattice, join: wrap("join", original.lattice.join),
      equals: wrap("equals", original.lattice.equals), isOverflow: wrap("isOverflow", original.lattice.isOverflow) },
      statement: wrap("statement", original.statement), terminator: wrap("terminator", original.terminator) };
    assert.equal(product.solve(body, 0, problem, account), stop);
    assert.equal(stop !== null, true, `${direction}/${phase} reached`);
  }
});

test("graph projection charges every row and edge before output growth and respects a stopped invocation before input reads", () => {
  const body = fixtureBody([{ kind: "goto", target: identities.blockId(1) }, { kind: "return", value: null }], [[], []]);
  for (const dimension of ["maximumWork", "maximumResultEntries"]) {
    for (let maximum = 0; maximum < 3; maximum += 1) {
      const account = product.createAccount({ ...limits, [dimension]: maximum });
      const stop = product.graphOfMir(body, account);
      assert.deepEqual(stop, { kind: "resource-limit", dimension: dimension === "maximumWork" ? "work" : "result-entries", maximum });
      assert.equal(product.graphOfMir(null, account), stop);
    }
    complete(product.graphOfMir(body, product.createAccount({ ...limits, [dimension]: 3 })),
      { kind: "complete", value: { successors: [[1], []] } }, `${dimension}: exact graph projection`);
  }
});

test("owned row order stays stable and returns the exact first comparison stop", () => {
  const rows = [3, 3, 0, 1].map((key, index) => ({ key, index }));
  const limits = { maximumWork: 100, maximumResultEntries: 2 + 2 * rows.length };
  const sorted = product.orderRows(rows, (left, right) => left.key - right.key, product.createAccount(limits));
  assert.equal(sorted.kind, "complete");
  assert.equal(sorted.value.every((row, index) => row === rows[[2, 3, 0, 1][index]]), true);
  const cheap = product.createAccount({ ...limits, maximumResultEntries: limits.maximumResultEntries - 1 });
  assert.equal(product.orderRows(rows, () => assert.fail("The sort must reserve before comparing."), cheap), product.accountFailure(cheap));
  const account = product.createAccount({ ...limits, maximumWork: 8 });
  let reads = 0;
  const stopped = product.orderRows(rows, () => {
    reads += 1;
    return product.chargeWork(account, 1) ?? 0;
  }, account);
  assert.equal(stopped, product.accountFailure(account));
  assert.equal(stopped.dimension, "work");
  assert.equal(reads, 1);
});

test("exact account-owned public inventory and complete nine-source owner compile in fresh strict isolation", async () => {
  complete(Object.keys(product).sort(), ["dominators", "graphOfMir", "naturalLoops", "orderGraph", "orderRows", "predecessors", "solve",
    "stronglyConnectedComponents", "createAccount", "chargeWork", "chargeResultEntries", "accountFailure", "remainingWork", "refuseAccount"].sort(), "no legacy public path or unreceived runtime port");
  const deps = isolationDeps(tooling, quarantineRoots);
  const module = hostCatalogue.find(module => module.name === "dataflow");
  const allowed = new Set(module.imports);
  for (const name of module.imports) for (const dependency of hostCatalogue.find(owner => owner.name === name).imports) allowed.add(dependency);
  const inputs = new Map();
  for (const owner of hostCatalogue) {
    if (owner !== module && !allowed.has(owner.name)) continue;
    for (const path of deps.enumerate(resolve(repository, owner.directory))) {
      if (path.endsWith(".ts")) inputs.set(relative(repository, path), readFileSync(path, "utf8"));
    }
  }
  const graph = await deps.graph(inputs);
  const required = new Set([...sourceFiles, ...interfaceSources]);
  for (const path of required) for (const edge of graph) if (edge.source === path && edge.target !== null) required.add(edge.target);
  const declarationSources = [...required].filter(path => !sourceFiles.includes(path));
  const report = await compileIsolated(deps, module, { root: repository, sourceFiles,
    interfaceSources, declarationSources, outputDirectory: ".temp/dataflow-isolation" });
  writeFileSync(resolve(repository, ".temp/dataflow-isolation-report.json"), `${JSON.stringify(report, null, 2)}\n`);
  assert.equal(report.status, "passed", JSON.stringify(report.findings).slice(0, 4000));
  complete(report.sourceInventory.map(entry => relative(repository, entry.path)).sort(), [...sourceFiles, ...declarationSources].sort(),
    "nine owner files plus the exact native dependency-production closure");
  complete(report.provenance.map(entry => relative(repository, entry.source)).sort(), [...interfaceSources,
    "packages/host/src/ir-hir/binding-data.ts", "packages/host/src/ir-hir/capture-data.ts",
    "packages/host/src/ir-types/arena.ts", "packages/host/src/ir-types/data.ts", "packages/host/src/ir-types/native-facts-data.ts",
    "packages/host/src/ir-types/work.ts"].sort(),
    "public contracts retain their actual opaque and data declaration dependencies");
  assert.equal(report.loadedInventory.length > 21, true, "actual language declaration closure is nonempty");
  assert.equal(report.loadedInventory.every(path => report.expectedInventory.includes(path)), true);
});

test("actual emitted public declarations preserve generic ports, readonly results, brands and closed outcomes", () => {
  const deps = isolationDeps(tooling, quarantineRoots);
  const parent = resolve(repository, ".temp/dataflow-consumers");
  mkdirSync(parent, { recursive: true });
  const stage = mkdtempSync(resolve(parent, "case-"));
  writeFileSync(resolve(stage, "package.json"), '{"type":"module","private":true}\n');
  const declarationFiles = [...sourceFiles, ...interfaceSources,
    "packages/host/src/ir-hir/binding-data.ts", "packages/host/src/ir-hir/capture-data.ts",
    "packages/host/src/ir-types/arena.ts", "packages/host/src/ir-types/data.ts", "packages/host/src/ir-types/native-facts-data.ts",
    "packages/host/src/ir-types/work.ts"].map(path => path.replace("/src/", "/dist/")
    .replace(/\.ts$/u, ".d.ts"));
  const staged = [];
  for (const file of declarationFiles) {
    const local = file.replace("packages/host/dist/", "");
    const destination = resolve(stage, local);
    mkdirSync(resolve(destination, ".."), { recursive: true });
    copyFileSync(resolve(repository, file), destination);
    staged.push(destination);
  }
  const positive = `import * as Dataflow from "./dataflow/index.js";
import type * as Port from "./dataflow/contract.js";
import type { MirBody } from "./ir-mir/contract.js";
import type { BlockId } from "./ids/contract.js";
const ports: readonly [Port.Solve, Port.GraphOfMir, Port.Predecessors, Port.OrderGraph, Port.Dominators,
  Port.NaturalLoops, Port.StronglyConnectedComponents] = [Dataflow.solve, Dataflow.graphOfMir, Dataflow.predecessors,
  Dataflow.orderGraph, Dataflow.dominators, Dataflow.naturalLoops, Dataflow.stronglyConnectedComponents];
const reserve: Port.ChargeResultEntries = Dataflow.chargeResultEntries;
export function consume(body: MirBody, graph: Port.DirectedGraph, budget: Port.DataflowLimits): readonly boolean[] {
  const account = Dataflow.createAccount(budget);
  const readRemaining: Port.RemainingWork = Dataflow.remainingWork;
  const remaining: number = readRemaining(account);
  void remaining;
  const reservation: Port.DataflowStop | null = reserve(account, 0);
  void reservation;
  const lattice: Port.Lattice<number> = { bottom: 0, overflow: -1, stateBound: 1,
    join: (left, right) => left === -1 || right === -1 ? -1 : Math.max(left, right),
    equals: Object.is, isOverflow: state => state === -1 };
  const forward: Port.ForwardProblem<number> = { direction: "forward", lattice, boundary: 1,
    statement: (statement, state, borrowed, block, position) => {
      const actual: BlockId = block; const ordinal: number = position;
      void actual; void ordinal; void borrowed;
      return statement.kind === "storage-live" ? 1 : state;
    },
    terminator: (terminator, state, borrowed, block) => {
      const actual: BlockId = block; void actual; void borrowed;
      return terminator.kind === "goto" ? [{ target: terminator.target, state }] : [];
    } };
  const backward: Port.BackwardProblem<number> = { direction: "backward", lattice, boundary: 1,
    statement: (statement, state, borrowed, block, position) => {
      const actual: BlockId = block; const ordinal: number = position;
      void actual; void ordinal; void borrowed;
      return statement.kind === "storage-dead" ? 0 : state;
    },
    terminator: (terminator, successors, boundaryState, borrowed, block) => {
      const actual: BlockId = block; void actual; void borrowed;
      return terminator.kind === "return" && boundaryState !== null ? boundaryState
        : successors.reduce((state, successor) => lattice.join(state, successor.state, account), 0);
    } };
  const directions: readonly Port.Problem<number>[] = [forward, backward];
  for (const problem of directions) {
    const result: Port.DataflowResult<Port.FlowSolution<number>> = Dataflow.solve(body, 0, problem, account);
    if (result.kind === "complete") return result.value.reachable;
    if (result.kind === "refused") { void result.diagnostics[0]; return []; }
    const dimension: "work" | "result-entries" | "state" = result.dimension;
    const maximum: number = result.maximum;
    void dimension; void maximum;
  }
  const projected = Dataflow.graphOfMir(body, account);
  void projected; void ports; void Dataflow.predecessors(graph, account); void Dataflow.orderGraph(graph, [0], account);
  void Dataflow.dominators(graph, 0, account); void Dataflow.naturalLoops(graph, 0, account);
  void Dataflow.stronglyConnectedComponents(graph, account);
  return [];
}
`;
  const programs = [{ file: "positive.mts", text: positive }];
  const negatives = [
    { file: "forged-account.mts", type: "DataflowAccount", body: "  const forged: DataflowAccount = {};\n  void forged; void value;", code: 2741, column: 9 },
    { file: "readonly-entry.mts", type: "FlowSolution<number>", body: "  value.entry[0] = 1;", code: 2542, column: 3 },
    { file: "readonly-exit.mts", type: "FlowSolution<number>", body: "  value.exit = [];", code: 2540, column: 9 },
    { file: "readonly-graph.mts", type: "DirectedGraph", body: "  value.successors.push([]);", code: 2339, column: 20 },
    { file: "removed-vertex-payload.mts", type: "DirectedGraph", body: "  value.vertices;", code: 2339, column: 9 },
    { file: "closed-result.mts", type: "DataflowResult<number>", body: "  value.partial;", code: 2339, column: 9 },
    { file: "closed-direction.mts", type: "Problem<number>",
      body: "  const wrong: Problem<number> = { ...value, direction: \"sideways\" };\n  void wrong;", code: 2322, column: 46 },
  ];
  for (const entry of negatives) programs.push({ file: entry.file, text:
    `import type { ${entry.type.replace(/<.*$/u, "")} } from "./dataflow/contract.js";\nexport function reject(value: ${entry.type}): void {\n${entry.body}\n}\n` });
  programs.push({ file: "edge-brand.mts", text:
    'import type { BlockState } from "./dataflow/contract.js";\nexport const wrong: BlockState<number> = { target: 0, state: 1 };\n' });
  const removedGeneric = 'export type Removed = DirectedGraph<number>;';
  programs.push({ file: "removed-generic-graph.mts", text:
    `import type { DirectedGraph } from "./dataflow/contract.js";\n${removedGeneric}\n` });
  programs.push({ file: "backward-boundary.mts", text:
    'import type { BackwardProblem, DataflowAccount } from "./dataflow/contract.js";\nimport type { MirTerminator } from "./ir-mir/contract.js";\nimport type { BlockId } from "./ids/contract.js";\nexport function reject(problem: BackwardProblem<number>, terminator: MirTerminator, account: DataflowAccount, block: BlockId): number {\n  return problem.terminator(terminator, [], "seed", account, block);\n}\n' });
  const removedPositions = [
    { file: "removed-statement-position.mts", type: "ForwardProblem", operation: "statement", input: "MirStatement", arguments: "statement, 0, account" },
    { file: "removed-forward-position.mts", type: "ForwardProblem", operation: "terminator", input: "MirTerminator", arguments: "statement, 0, account" },
    { file: "removed-backward-position.mts", type: "BackwardProblem", operation: "terminator", input: "MirTerminator", arguments: "statement, [], null, account" },
  ];
  for (const entry of removedPositions) programs.push({ file: entry.file, text:
    `import type { ${entry.type}, DataflowAccount } from "./dataflow/contract.js";\nimport type { ${entry.input} } from "./ir-mir/contract.js";\nexport function reject(problem: ${entry.type}<number>, statement: ${entry.input}, account: DataflowAccount) {\n  return problem.${entry.operation}(${entry.arguments});\n}\n` });
  const oldLimits = "export function reject(graph: DirectedGraph, limits: DataflowLimits) { return predecessors(graph, limits); }";
  programs.push({ file: "removed-limits-path.mts", text:
    'import type { DirectedGraph, DataflowLimits } from "./dataflow/contract.js";\nimport { predecessors } from "./dataflow/index.js";\n' + oldLimits + "\n" });
  const expected = [...negatives.map(entry => ({ file: entry.file, line: 3, column: entry.column, code: entry.code })),
    { file: "removed-generic-graph.mts", line: 2, column: removedGeneric.indexOf("DirectedGraph") + 1, code: 2315 },
    { file: "edge-brand.mts", line: 2, column: 44, code: 2322 },
    { file: "backward-boundary.mts", line: 5, column: 45, code: 2345 },
    ...removedPositions.map(entry => ({ file: entry.file, line: 4, column: 18, code: 2554 })),
    { file: "removed-limits-path.mts", line: 3, column: oldLimits.lastIndexOf("limits") + 1, code: 2741 }];
  const files = programs.map(program => { const file = resolve(stage, program.file); writeFileSync(file, program.text); return file; });
  const config = resolve(stage, "tsconfig.json");
  writeFileSync(config, JSON.stringify({ compilerOptions: { strict: true, noUncheckedIndexedAccess: true,
    exactOptionalPropertyTypes: true, noUnusedLocals: true, noUnusedParameters: true, noImplicitReturns: true,
    noFallthroughCasesInSwitch: true, noEmit: true, skipLibCheck: false, target: "es2022", lib: ["es2022"],
    module: "nodenext", moduleResolution: "nodenext", types: [] }, files }));
  const result = spawnSync(process.execPath, [deps.compiler, "--project", config, "--listFiles", "--pretty", "false"], {
    cwd: stage, encoding: "utf8", timeout: 90_000, maxBuffer: 4_194_304,
  });
  assert.equal(result.error === undefined && result.signal === null, true, "the real strict declaration consumer terminated");
  const output = `${result.stdout}${result.stderr}`;
  writeFileSync(resolve(stage, "diagnostics.log"), output);
  const actual = [...output.matchAll(/^(.+)\((\d+),(\d+)\): error TS(\d+):/gmu)].map(match => ({
    file: basename(match[1]), line: Number(match[2]), column: Number(match[3]), code: Number(match[4]),
  }));
  const order = rows => rows.sort((left, right) => left.file < right.file ? -1 : left.file > right.file ? 1
    : left.line - right.line || left.column - right.column);
  complete(order(actual), order(expected), output.slice(0, 4000));
  assert.equal(result.status, 1, "the complete compiler outcome is its diagnostic refusal, not an unrelated nonzero exit");
  complete(output.split(/\r?\n/u).filter(line => /\berror TS\d+:/u.test(line) &&
    !/^.+\(\d+,\d+\): error TS\d+:/u.test(line)), [], "no extra unlocated compiler failure is ignored");
  const loaded = result.stdout.split(/\r?\n/u).filter(path => path.startsWith("/"));
  const allowed = new Set([...files, ...staged, ...deps.platform.language]);
  assert.equal(loaded.length > files.length, true);
  assert.equal(loaded.every(path => allowed.has(realpathSync(path))), true, "no stale, undeclared private or foreign input loaded");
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
    [...runtimeFiles, resolve(repository, "packages/host/src/dataflow/contract.ts")], raw);
    const directory = resolve(repository, ".temp/dataflow-coverage");
    mkdirSync(directory, { recursive: true });
    writeFileSync(resolve(directory, "raw-v8.json"), `${JSON.stringify(raw)}\n`);
    writeFileSync(resolve(directory, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
    writeFileSync(resolve(directory, "source-inputs.json"), `${JSON.stringify(sourceFiles.map(path => ({ path,
      hash: createHash("sha256").update(readFileSync(resolve(repository, path))).digest("hex") })), null, 2)}\n`);
    assert.equal(result.length, 8, "all eight real runtime owners have nonempty source-identified V8 evidence");
    assert.equal(report.status, "passed", JSON.stringify(report.findings).slice(0, 6000));
    assert.equal(report.files.filter(file => file.status === "not-applicable").length, 1, "the type-only contract is N/A");
    for (const file of report.files.filter(file => file.status === "covered")) {
      assert.equal(file.lines, 100, basename(file.path));
      assert.equal(file.branches, 100, basename(file.path));
      assert.equal(file.functions, 100, basename(file.path));
    }
  } finally {
    session.disconnect();
  }
});
