import type { Result, UnitRequest } from "../diag/contract.js";
import type { HostProgram, InstantiationLimits } from "../ir-program/contract.js";
import type { AnalysisLimits } from "../ir-facts/contract.js";
import type { QueryLimits } from "../query/contract.js";
import type { ImportPreparation, PreparedSource, ProjectSnapshot, ProjectSourceInputs, SelectedTarget, SourcePreparationInput } from "../snapshot/contract.js";
import type { CheckerExtensions, NavigationCaptureLimits, PreparationDeps, SourcePreparationReceipt } from "../front/contract.js";
import type { InferenceLimits } from "../infer/contract.js";
import type { EvaluatorLimits } from "../evaluate/contract.js";
import type { DataflowLimits } from "../dataflow/contract.js";
import type { SummaryLimits } from "../summaries/contract.js";
import type { MetadataLimits } from "../metadata/contract.js";
import type { LowerMirLimits } from "../lower-mir/contract.js";
import type { ModuleId, PackageId } from "../ids/contract.js";
import type { SelectedNativeFacts } from "../ir-types/contract.js";
import type { SourceExternalEntry, SourceProviderContributions } from "../snapshot/contract.js";

export type { CheckerExtensions } from "../front/contract.js";

export interface CompilerLimits {
  readonly query: QueryLimits;
  readonly navigationCapture: NavigationCaptureLimits;
  readonly inference: InferenceLimits;
  readonly evaluation: EvaluatorLimits;
  readonly dataflow: DataflowLimits;
  readonly analyses: AnalysisLimits;
  readonly summaries: SummaryLimits;
  readonly metadata: MetadataLimits;
  readonly instantiation: InstantiationLimits;
  readonly lowering: LowerMirLimits;
}

export type PreparedImportSource = PreparedSource<SourcePreparationReceipt>;
export type PreparedAnalysisSnapshot = ProjectSnapshot<PreparedImportSource>;
export type PrepareImports = (deps: PreparationDeps, input: SourcePreparationInput) => Result<PreparedImportSource>;
export type ImportPreparationOf = (receipt: SourcePreparationReceipt) => ImportPreparation;

export interface HostAnalysisInputs {
  readonly snapshot: PreparedAnalysisSnapshot;
  readonly extensions: CheckerExtensions;
  readonly limits: CompilerLimits;
}

export type HostAnalysisResult = Result<HostProgram>;
export type AnalyzeHostProgram = (inputs: HostAnalysisInputs) => HostAnalysisResult;
export interface SelectedHostRequest {
  readonly selection: SelectedTarget;
  readonly limits: CompilerLimits;
}

export interface CapturedTargetProject {
  readonly input: SourcePreparationInput;
  readonly entryPoint: ModuleId;
  readonly externalEntries: readonly SourceExternalEntry[];
}

export interface TargetDeclarationFile {
  readonly fileName: string;
  readonly text: string;
}

export interface TargetSourceContributions {
  readonly declarations: readonly TargetDeclarationFile[];
  readonly contributions: SourceProviderContributions;
  readonly nativeFacts: SelectedNativeFacts;
  readonly extensions: CheckerExtensions;
}

export type SelectedHostSource =
  | { readonly kind: "prepared"; readonly snapshot: ProjectSourceInputs<PreparedImportSource>; readonly extensions: CheckerExtensions }
  | { readonly kind: "captured"; readonly project: () => CapturedTargetProject; readonly owner: PackageId;
      readonly supplied: TargetSourceContributions };

export type WithSelectedHost = <Value>(request: SelectedHostRequest,
  selectionUnit: () => UnitRequest,
  use: (selection: SelectedTarget, analyze: (source: SelectedHostSource) => HostAnalysisResult) => Result<Value>,
) => Result<Value>;
