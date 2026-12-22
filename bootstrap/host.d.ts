// Handles belong to one compiler instance. All positions are zero-based.
declare const handle: unique symbol;
type Handle<Name extends string> = { readonly [handle]: Name };
export type ModuleKey = Handle<"ModuleKey">;
export type ModuleMapping = Handle<"ModuleMapping">;
export type ExternalParameter = Handle<"ExternalParameter">;
export type ExternalOperation = Handle<"ExternalOperation">;
export type ExternalModule = Handle<"ExternalModule">;
export type SourceInput = Handle<"SourceInput">;
export type SourceProject = Handle<"SourceProject">;
export type ProjectLimits = Handle<"ProjectLimits">;
export type Outcome = Handle<"Outcome">;
export type CheckedProgram = Handle<"CheckedProgram">;
export type ChargeSite = Handle<"ChargeSite">;

export type ExternalWrite = "None" | "Contents" | "Replace";
export type ExternalCallback = "Never" | "DuringCall" | "Retained";
export type ExternalCondition = "None" | "ExcludeSignedMinimum" | "Residual";
export type ExternalFailure = "Never" | "MayFail";
export type ExternalAffinity = "Independent" | "CallingThread";
export type OutcomeKind = "Accepted" | "Rejected" | "Limited" | "Invalid";

export function checkSource(project: SourceProject): Outcome;
export function moduleKey(instance: string, path: string): ModuleKey;
export function mapModule(instance: string, specifier: string, destination: ModuleKey): ModuleMapping;
export function parameter(normal: ExternalWrite, failure: ExternalWrite, retained: boolean,
    callback: ExternalCallback, condition: ExternalCondition, obligation: string | null): ExternalParameter;
export function operation(start: number, parameters: readonly ExternalParameter[], failure: ExternalFailure,
    affinity: ExternalAffinity, reentrant: boolean, obligation: string | null): ExternalOperation;
export function contract(key: ModuleKey, revision: string, text: string,
    operations: readonly ExternalOperation[]): ExternalModule;
export function source(key: ModuleKey, path: string, bytes: Uint8Array,
    external: ExternalModule | null): SourceInput;
export function library(roots: readonly ModuleKey[], inputs: readonly SourceInput[],
    mappings: readonly ModuleMapping[], limits: ProjectLimits, prelude: boolean): SourceProject;
export function projectLimits(modules: number, bytes: number, nodes: number, diagnostics: number, depth: number,
    work: number, instances: number, steps: number, frames: number, allocated: number): ProjectLimits;
export function outcomeKind(result: Outcome): OutcomeKind;
export function moduleCount(result: Outcome): number;
export function declarationCount(result: Outcome): number;
export function entryCount(result: Outcome): number;
export function inputIssue(result: Outcome): string;
export function inputField(result: Outcome): string;
export function inputPath(result: Outcome): string | null;
export function inputPackage(result: Outcome): string | null;
export function inputModule(result: Outcome): string | null;
export function limitDimension(result: Outcome): string;
export function diagnosticCount(result: Outcome): number;
export function diagnosticCode(result: Outcome, index: number): string;
export function diagnosticPath(result: Outcome, index: number): string;
export function diagnosticLine(result: Outcome, index: number): number;
export function diagnosticColumn(result: Outcome, index: number): number;
export function application(root: ModuleKey, inputs: readonly SourceInput[],
    mappings: readonly ModuleMapping[], limits: ProjectLimits, prelude: boolean): SourceProject;
export function projectSource(key: ModuleKey, logical: string, path: string, bytes: Uint8Array,
    external: ExternalModule | null): SourceInput;
export function entryName(result: Outcome, index: number): string;
export function entryResult(result: Outcome, index: number): string;
export function limitUsed(result: Outcome): number;
export function limitRequested(result: Outcome): bigint;
export function limitCeiling(result: Outcome): number;
export function limitOperation(result: Outcome): string;
export function diagnosticStart(result: Outcome, index: number): number;
export function diagnosticEnd(result: Outcome, index: number): number;
export function diagnosticSpelling(result: Outcome, index: number): string | null;
export function diagnosticProduction(result: Outcome, index: number): string | null;
export function diagnosticExpected(result: Outcome, index: number): string | number | null;
export function diagnosticActual(result: Outcome, index: number): string | number | null;
export function relatedCount(result: Outcome, index: number): number;
export function relatedPath(result: Outcome, index: number, related: number): string;
export function relatedStart(result: Outcome, index: number, related: number): number;
export function relatedEnd(result: Outcome, index: number, related: number): number;
export function checkedProgram(result: Outcome): CheckedProgram;
export function moduleName(result: Outcome, index: number): string;
export function relatedLine(result: Outcome, index: number, related: number): number;
export function relatedColumn(result: Outcome, index: number, related: number): number;
export function limitKind(result: Outcome): string;
export function limitSite(result: Outcome): ChargeSite;
export function requestSite(site: ChargeSite): ChargeSite | null;
export function siteModule(site: ChargeSite): string | null;
export function siteStart(site: ChargeSite): number | null;
export function entryLinked(result: Outcome, index: number): boolean;
