export { hostDiagnosticCode } from "../diag/index.js";
export { decodeModuleId } from "../ids/index.js";
export type { Result } from "../diag/contract.js";
export { bindingVectorKey, fixedFormalCount, instanceKey, visitNativeSum, nativeStringUnionBaseOf, optionalValueDomainOf } from "../ir-types/index.js";
export { analyzeHostProgram, createCheckerExtensions, importPreparationOf, prepareImports } from "../pipeline/index.js";
export { compilePreparedTarget } from "./handoff.js";
export { loadPackagePlugin, loadPackageSourceModule } from "../plugins/index.js";
export type { PackagePluginInstance, PackageSourceModule, PluginLoadRequest } from "../plugins/contract.js";
export type { CapturedTargetProject, CompilerLimits, HostAnalysisInputs, HostAnalysisResult, PreparedAnalysisSnapshot,
  TargetSourceContributions } from "../pipeline/contract.js";
export type { HostProgram, MirOperand } from "../ir-program/contract.js";
export type { NativeNominalHoldingOf, NativeResultLocationOf, SelectedTarget, SourcePreparationInput, TargetOptions } from "../snapshot/contract.js";
export type { CompilePreparedTarget, PreparedTargetPack, PreparedTargetRequest, PreparedTargetSession, TargetArtifacts,
  TargetHandoff } from "./contract.js";
