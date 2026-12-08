import { createAccount } from "../dataflow/index.js";
import type { DataflowAccount } from "../dataflow/contract.js";
import { hostDiagnosticCode } from "../diag/index.js";
import { verifySnapshot } from "../snapshot/index.js";
import type { AnalyzeHostProgram, HostAnalysisInputs, HostAnalysisResult, ImportPreparationOf, PrepareImports, WithAnalyzedHost } from "./contract.js";
import { extensionReferencesOf, importPreparationOf as readPreparation, prepareSourceImports } from "../front/index.js";
import { captureSourceBarrier } from "./source-barrier.js";
import { typeSourceBarrier } from "./typed-barrier.js";
import { analyzeTypedSource } from "./analysis-barrier.js";
import { publishHostProgram } from "./publication.js";
import { analysisStop } from "./analysis-stop.js";
import { captureSelection } from "./capture-selection.js";

export const prepareImports: PrepareImports = prepareSourceImports;
export const importPreparationOf: ImportPreparationOf = readPreparation;
export { createCheckerExtensions } from "../front/index.js";

function analyzeCapturedHost(inputs: HostAnalysisInputs, account: DataflowAccount): HostAnalysisResult {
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
  const typed = typeSourceBarrier(inputs, source.value, account);
  if (typed.kind === "refused") return typed;
  if (typed.kind === "diagnosed") return analyzeTypedSource(inputs, typed.value, account);
  const analyzed = analyzeTypedSource(inputs, typed.value, account);
  if (analyzed.kind === "refused") return analyzed;
  return publishHostProgram(inputs, typed.value, analyzed.value, account);
}

export const analyzeHostProgram: AnalyzeHostProgram = request => withAnalyzedHost(request, source => source);

export const withAnalyzedHost: WithAnalyzedHost = (request, complete) => {
  const { snapshot: supplied, extensions, limits } = request;
  const account = createAccount(limits.dataflow);
  const { source, entryPoint } = supplied;
  const captured = captureSelection(account, supplied);
  if (captured.kind !== "complete") {
    return analysisStop(captured, { query: "AnalyzeHostProgram", key: source.input.packages.fingerprint });
  }
  const snapshot = { source, entryPoint, ...captured.value };
  const result = analyzeCapturedHost({ snapshot, extensions, limits }, account);
  return result.kind === "refused" ? result : complete(result, snapshot.selection.target.options);
};
