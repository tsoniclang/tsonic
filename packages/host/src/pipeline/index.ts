import { createAccount } from "../dataflow/index.js";
import type { DataflowAccount } from "../dataflow/contract.js";
import { hostDiagnosticCode } from "../diag/index.js";
import type { Result } from "../diag/contract.js";
import type { ProjectSnapshot } from "../snapshot/contract.js";
import { verifySnapshot } from "../snapshot/index.js";
import type { AnalyzeHostProgram, HostAnalysisInputs, HostAnalysisResult, ImportPreparationOf, PrepareImports, WithSelectedHost } from "./contract.js";
import { extensionReferencesOf, importPreparationOf as readPreparation, prepareSourceImports } from "../front/index.js";
import { captureSourceBarrier } from "./source-barrier.js";
import { typeSourceBarrier } from "./typed-barrier.js";
import { analyzeTypedSource } from "./analysis-barrier.js";
import { publishHostProgram } from "./publication.js";
import { analysisStop } from "./analysis-stop.js";
import { selectionCapture } from "./capture-selection.js";

export const prepareImports: PrepareImports = prepareSourceImports;
export const importPreparationOf: ImportPreparationOf = readPreparation;
export { createCheckerExtensions } from "../front/index.js";

function snapshotRefusal(snapshot: ProjectSnapshot, extensions: HostAnalysisInputs["extensions"]): Result<never> | null {
  const invalid = verifySnapshot(snapshot, extensionReferencesOf(extensions))[0];
  if (invalid !== undefined) {
    const code = hostDiagnosticCode("TSONIC_PROJECT_SNAPSHOT_INVALID");
    return { kind: "refused", diagnostics: [{ code: { kind: "host", name: code, rendered: code }, severity: "error",
      source: "snapshot", site: invalid.site.kind === "file" ? invalid.site : { kind: "none" },
      message: `Invalid project snapshot: ${invalid.rule}.`, arguments: invalid.detail,
      evidence: [], related: [], fix: null }] };
  }
  return null;
}

function analyzeCapturedHost(inputs: HostAnalysisInputs, account: DataflowAccount): HostAnalysisResult {
  const source = captureSourceBarrier(inputs);
  if (source.kind === "refused") return source;
  const typed = typeSourceBarrier(inputs, source.value, account);
  if (typed.kind === "refused") return typed;
  if (typed.kind === "diagnosed") return analyzeTypedSource(inputs, typed.value, account);
  const analyzed = analyzeTypedSource(inputs, typed.value, account);
  if (analyzed.kind === "refused") return analyzed;
  return publishHostProgram(inputs, typed.value, analyzed.value, account);
}

export const withSelectedHost: WithSelectedHost = (request, selectionUnit, use) => {
  const { limits } = request;
  const account = createAccount(limits.dataflow);
  const capture = selectionCapture(account);
  const target = capture.target(request);
  if (target.kind === "refused") return target;
  if (target.kind === "resource-limit") return analysisStop(target, selectionUnit());
  return use(target.value, inputs => {
    if (inputs.kind === "prepared") {
      const { snapshot } = inputs;
      const captured = capture.finish(target.value, snapshot, contributions => contributions.externalEntries);
      if (captured.kind === "refused") return captured;
      if (captured.kind === "resource-limit") return analysisStop(captured, { query: "AnalyzeHostProgram", key: snapshot.source.input.packages.fingerprint });
      const extensions = inputs.extensions;
      const prepared = { source: snapshot.source, entryPoint: snapshot.entryPoint, ...captured.value };
      return snapshotRefusal(prepared, extensions) ?? analyzeCapturedHost({ snapshot: prepared, extensions, limits }, account);
    }
    const unit = { query: "AnalyzeHostProgram", key: inputs.owner };
    let project: ReturnType<typeof inputs.project> | undefined;
    const captured = capture.finish(target.value, inputs.supplied, () => (project ??= inputs.project()).externalEntries);
    if (captured.kind === "refused") return captured;
    if (captured.kind === "resource-limit") return analysisStop(captured, unit);
    const readyProject = project ??= inputs.project();
    const mounted = capture.mount(readyProject, inputs.owner, () => inputs.supplied.declarations);
    if (mounted.kind !== "complete") return analysisStop(mounted, unit);
    const extensions = inputs.supplied.extensions;
    const snapshot = { source: { input: mounted.value.input }, entryPoint: mounted.value.entryPoint, ...captured.value };
    const invalid = snapshotRefusal(snapshot, extensions);
    if (invalid !== null) return invalid;
    const prepared = prepareImports({ navigationCapture: limits.navigationCapture }, mounted.value.input);
    if (prepared.kind === "refused") return prepared;
    return analyzeCapturedHost({ snapshot: { ...snapshot, source: prepared.value }, extensions, limits }, account);
  });
};

export const analyzeHostProgram: AnalyzeHostProgram = request => {
  let snapshot: HostAnalysisInputs["snapshot"] | undefined;
  const source = () => snapshot ??= request.snapshot;
  return withSelectedHost({
    get selection() { return source().selection; },
    limits: request.limits,
  }, () => ({ query: "AnalyzeHostProgram", key: "target-selection" }), (_, analyze) => analyze({
    kind: "prepared", snapshot: source(),
    get extensions() { return request.extensions; },
  }));
};
