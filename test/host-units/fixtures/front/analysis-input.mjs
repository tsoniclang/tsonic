import assert from "node:assert/strict";
import { navigationCapture } from "./checked-module.mjs";

export function checkFormalFieldRequirements(summaries, direct, forwarded) {
  const needs = summaries.flatMap(row => row.initialization.points.filter(point => point.kind === "field-need"));
  for (const need of needs) {
    assert.deepEqual(need.subject, { kind: "parameter", index: 0 });
    assert.equal(need.witness.via.length, need.place === null ? 1 : 0);
  }
  assert.equal(needs.filter(need => need.place !== null).length, direct);
  assert.equal(needs.filter(need => need.place === null).length, forwarded);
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
  return { snapshot, extensions, limits: analysisLimits() };
}

export function analysisLimits() {
  const typeExpansion = { maximumDepth: 128, maximumVisits: 100000, maximumUnionMembers: 1024, maximumIntersectionMembers: 1024 };
  return {
    navigationCapture,
    query: { maximumRecords: 1000000 },
    inference: { maximumVariablesPerGroup: 10000, maximumAtomicContributionsPerGroup: 10000 },
    evaluation: { maximumSteps: 100000, maximumIntermediateBits: 4096, maximumResultBits: 4096, maximumArithmeticWork: 100000 },
    dataflow: { maximumWork: 1000000, maximumResultEntries: 1000000 },
    analyses: { maximumProjectionDepth: 64, maximumOriginAlternatives: 64, maximumConditionAlternatives: 64,
      maximumRelationalRecordsPerBody: 100000, maximumRelationalReferencesPerBody: 100000 },
    summaries: { maximumIterationsPerComponent: 100, maximumComponentSize: 10000 },
    metadata: { maximumWork: 100000, maximumGeometryBits: 4096 },
    instantiation: { maximumWork: 1000000, maximumCreatedRecords: 1000000, typeExpansion },
    lowering: { maximumRecords: 1000000 },
  };
}
