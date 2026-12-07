import assert from "node:assert/strict";
import { navigationCapture } from "./checked-module.mjs";

export function checkFormalFieldRequirements(program, direct, forwarded) {
  const needs = program.index.summaries.flatMap(row => row.initialization.points.filter(point => point.kind === "field-need"));
  for (const need of needs) {
    assert.deepEqual(need.subject, { kind: "parameter", index: 0 });
    assert.equal(need.witness.via.length, need.place === null ? 1 : 0);
  }
  assert.equal(needs.filter(need => need.place !== null).length, direct);
  assert.equal(needs.filter(need => need.place === null).length, forwarded);
}

export async function measureHostAnalysis(input) {
  const { createAccount } = await import("../../../../packages/host/dist/dataflow/index.js");
  const { InvocationAccount } = await import("../../../../packages/host/dist/dataflow/account.js");
  const { captureSourceBarrier } = await import("../../../../packages/host/dist/pipeline/source-barrier.js");
  const { typeSourceBarrier } = await import("../../../../packages/host/dist/pipeline/typed-barrier.js");
  const { analyzeTypedSource } = await import("../../../../packages/host/dist/pipeline/analysis-barrier.js");
  const { publishHostProgram } = await import("../../../../packages/host/dist/pipeline/publication.js");
  const source = captureSourceBarrier(input);
  assert.equal(source.kind, "ok");
  const account = createAccount(input.limits.dataflow);
  const typed = typeSourceBarrier(input, source.value, account);
  assert.equal(typed.kind, "ok");
  const analyzed = analyzeTypedSource(input, typed.value, account);
  assert.equal(analyzed.kind, "ok");
  assert.equal(publishHostProgram(input, typed.value, analyzed.value, account).kind, "ok");
  const { work, entries } = InvocationAccount.stateOf(account);
  return { work, entries };
}

export function analysisInput(fixture, library, source = "export function add(a: number, b: number): number { return a + b; }\n", entries = []) {
  const captured = fixture.projectSnapshot({
    sourceFiles: { "main.ts": source },
    libraries: library === "es2024" ? fixture.bundled()
      : library === "es5" ? fixture.sdk.getBundledLibraryClosure(["lib.es5.d.ts"])
      : [{ name: "lib.es5.d.ts", text: fixture.sdk.barebonesLibContent }],
  });
  const snapshot = entries.length === 0 ? captured : { ...captured, contributions: { ...captured.contributions,
    externalEntries: entries.map(name => ({ module: captured.entryPoint, name })),
  } };
  const extensions = fixture.front.createCheckerExtensions([]);
  assert.deepEqual(fixture.snapshots.verifySnapshot(snapshot, fixture.front.extensionReferencesOf(extensions)), []);
  const typeExpansion = { maximumDepth: 128, maximumVisits: 100000, maximumUnionMembers: 1024, maximumIntersectionMembers: 1024 };
  return {
    snapshot, extensions,
    limits: {
      navigationCapture,
      query: { maximumRecords: 1000000 },
      inference: { maximumVariablesPerGroup: 10000, maximumAtomicContributionsPerGroup: 10000 },
      evaluation: { maximumSteps: 100000, maximumIntermediateBits: 4096, maximumResultBits: 4096, maximumArithmeticWork: 100000 },
      dataflow: { maximumWork: 1000000, maximumResultEntries: 1000000 },
      analyses: { maximumProjectionDepth: 64, maximumOriginAlternatives: 64, maximumConditionAlternatives: 64,
        maximumRelationalRecordsPerBody: 100000, maximumRelationalReferencesPerBody: 100000 },
      summaries: { maximumIterationsPerComponent: 100, maximumComponentSize: 10000 },
      metadata: { maximumWork: 100000, maximumGeometryBits: 4096 },
      instantiation: { maximumWork: 1000000, maximumCreatedRecords: 1000000, maximumBindingVectorsPerArtifact: 1000, typeExpansion },
      lowering: { maximumRecords: 1000000 }, mirVerification: { maximumWork: 1000000 },
    },
  };
}

export function sdkMinimalComputedNameWork(program) {
  const names = program.modules.flatMap(({ tree }) => tree.kind !== "checked-root" ? [] :
    tree.root.statements.nodes.flatMap(statement => statement.kind !== "InterfaceDeclaration" ? [] :
      statement.members.nodes.flatMap(member => member.kind === "PropertySignature" && member.name.kind === "ComputedPropertyName"
        ? [member.name.expression] : [])));
  assert.deepEqual(names.map(expression => expression.kind === "PropertyAccessExpression" && expression.expression.kind === "Identifier"
    ? [expression.expression.text, expression.name.text] : [expression.kind]), [["Symbol", "toStringTag"]]);
  return names.length;
}

export function callableEndWork(program, checkedBodyCount) {
  const ready = program.modules.flatMap(module => module.bodies.map(row => row.tir));
  const reached = ready.filter(body => body.reachesEnd === true);
  for (const body of reached) assert.deepEqual(program.index.types.terms[body.completion], { kind: "intrinsic", intrinsic: "void" });
  const projection = checkedBodyCount + ready.length;
  const oneVerification = 2 * ready.length + reached.length;
  return projection + 2 * oneVerification;
}
