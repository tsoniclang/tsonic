export { hostDiagnosticCode } from "../diag/index.js";
export type { Result } from "../diag/contract.js";
export { bindingVectorKey, fixedFormalCount, instanceKey, optionalValueDomainOf } from "../ir-types/index.js";
export { analyzeHostProgram, createCheckerExtensions, importPreparationOf, prepareImports } from "../pipeline/index.js";
export { compilePreparedTarget } from "./handoff.js";
export type { CompilerLimits, HostAnalysisInputs, HostAnalysisResult, PreparedAnalysisSnapshot } from "../pipeline/contract.js";
export type { HostProgram, MirOperand } from "../ir-program/contract.js";
export type { NativeNominalHoldingOf, NativeResultLocationOf, SelectedTarget, SourcePreparationInput, TargetOptions } from "../snapshot/contract.js";
export type { CompilePreparedTarget, PreparedTargetSession, TargetArtifacts, TargetHandoff } from "./contract.js";
