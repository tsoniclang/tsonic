import { createAccount } from "../dataflow/index.js";
import { hostDiagnosticCode } from "../diag/index.js";
import { verifySnapshot } from "../snapshot/index.js";
import type { AnalyzeHostProgram, HostAnalysisInputs, HostAnalysisResult, ImportPreparationOf, PrepareImports, WithAnalyzedHost } from "./contract.js";
import { extensionReferencesOf, importPreparationOf as readPreparation, prepareSourceImports } from "../front/index.js";
import { captureSourceBarrier } from "./source-barrier.js";
import { typeSourceBarrier } from "./typed-barrier.js";
import { analyzeTypedSource } from "./analysis-barrier.js";
import { publishHostProgram } from "./publication.js";

export const prepareImports: PrepareImports = prepareSourceImports;
export const importPreparationOf: ImportPreparationOf = readPreparation;
export { createCheckerExtensions } from "../front/index.js";

function capturedInputs(request: HostAnalysisInputs): HostAnalysisInputs {
  const { snapshot: supplied, extensions, limits } = request;
  const { source: prepared, entryPoint, selection, contributions, nativeFacts } = supplied;
  const snapshot = { source: prepared, entryPoint, ...structuredClone({ selection, contributions, nativeFacts }) };
  return { snapshot, extensions, limits };
}

function analyzeCapturedHost(inputs: HostAnalysisInputs): HostAnalysisResult {
  const { snapshot, extensions } = inputs;
  const invalid = verifySnapshot(snapshot, extensionReferencesOf(extensions))[0];
  if (invalid !== undefined) {
    const code = hostDiagnosticCode("TSONIC_PROJECT_SNAPSHOT_INVALID");
    return { kind: "refused", diagnostics: [{ code: { kind: "host", name: code, rendered: code }, severity: "error",
      source: "snapshot", site: invalid.site.kind === "file" ? invalid.site : { kind: "none" },
      message: `Invalid project snapshot: ${invalid.rule}.`, arguments: invalid.detail,
      evidence: [], related: [], fix: null }] };
  }
  const source = captureSourceBarrier(inputs);
  if (source.kind === "refused") return source;
  const account = createAccount(inputs.limits.dataflow);
  const typed = typeSourceBarrier(inputs, source.value, account);
  if (typed.kind === "refused") return typed;
  if (typed.kind === "diagnosed") return analyzeTypedSource(inputs, typed.value, account);
  const analyzed = analyzeTypedSource(inputs, typed.value, account);
  if (analyzed.kind === "refused") return analyzed;
  return publishHostProgram(inputs, typed.value, analyzed.value, account);
}

export const analyzeHostProgram: AnalyzeHostProgram = request => analyzeCapturedHost(capturedInputs(request));

export const withAnalyzedHost: WithAnalyzedHost = (request, complete) => {
  const inputs = capturedInputs(request);
  const result = analyzeCapturedHost(inputs);
  return result.kind === "refused" ? result : complete(result, inputs.snapshot.selection.target.options);
};
