// Projects and programs belong to the compiler that made them. Offsets, lines and columns begin at zero.
declare const handle: unique symbol;
type Handle<Name extends string> = { readonly [handle]: Name };
export type SourceProject = Handle<"SourceProject">;
export type NativeSlots = Handle<"NativeSlots">;
export type SettingsSpan = Handle<"SettingsSpan">;
export type Program = Handle<"Program">;
export type Assembly = Handle<"Assembly"> & { readonly program: Program };

export interface SiteRow {
    readonly instance: string;
    readonly module: string;
    readonly path: string;
    // Null for a place in the settings of a package.
    readonly line: number | null;
    readonly column: number | null;
    readonly start: number;
    readonly end: number;
    // For a place in a text of `code`. The others are the place of the `code`.
    readonly text: TextRow | null;
}

export interface TextRow {
    readonly text: string;
    readonly start: number;
    readonly end: number;
}

// An application of a generic function, with the call that asked for it first.
export interface ApplicationRow {
    readonly name: string;
    readonly site: SiteRow;
}

export interface DiagnosticRow {
    readonly code: string;
    readonly site: SiteRow;
    readonly spelling: string | null;
    readonly production: string | null;
    readonly expected: string | number | null;
    readonly expectedSource: string | null;
    readonly actual: string | number | null;
    readonly actualSource: string | null;
    readonly reason: string | null;
    readonly related: readonly SiteRow[];
    // For a finding in a text of `code`: what leads to the text, the innermost first.
    readonly applications: readonly ApplicationRow[];
}

export interface IssueSiteRow {
    readonly site: SiteRow;
    readonly value: string | null;
}

export interface IssueRow {
    readonly code: string;
    readonly field: string;
    readonly instance: string | null;
    readonly module: string | null;
    readonly path: string | null;
    readonly item: string | null;
    readonly native: string | null;
    readonly site: IssueSiteRow | null;
    readonly related: IssueSiteRow | null;
}

export interface TrailRow {
    readonly instance: string | null;
    readonly module: string | null;
    readonly start: number | null;
    readonly end: number | null;
    readonly text: TextRow | null;
}

export interface LimitRow {
    readonly kind: "budget" | "capacity";
    readonly dimension: string;
    readonly used: number;
    readonly requested: bigint;
    readonly ceiling: number;
    readonly operation: string;
    readonly trail: readonly TrailRow[];
}

export interface ModuleRow {
    readonly instance: string;
    readonly module: string;
    readonly path: string;
}

export interface EntryRow {
    readonly root: number;
    readonly name: string;
}

export type Check =
    | { readonly assembly: Assembly; readonly issue: null; readonly diagnostics: readonly []; readonly limit: null }
    | { readonly assembly: null; readonly issue: IssueRow; readonly diagnostics: readonly []; readonly limit: null }
    | { readonly assembly: null; readonly issue: null; readonly diagnostics: readonly [DiagnosticRow, ...DiagnosticRow[]]; readonly limit: null }
    | { readonly assembly: null; readonly issue: null; readonly diagnostics: readonly []; readonly limit: LimitRow };

export interface WantedRow {
    readonly instance: string;
    readonly specifier: string;
    readonly path: string | null;
    readonly names: readonly string[];
    readonly module: string;
    readonly start: number;
    readonly end: number;
}

export interface Wanted {
    readonly state: "open" | "complete" | "stopped";
    readonly rows: readonly WantedRow[];
}

export function createProject(application: boolean): SourceProject;
export function nativeSlots(project: SourceProject, slots: NativeSlots | null): void;
export function limitSource(project: SourceProject, modules: number, bytes: number, nodes: number, diagnostics: number): void;
export function limitAnalysis(project: SourceProject, depth: number, work: number, instances: number): void;
export function limitEvaluation(project: SourceProject, steps: number, frames: number, bytes: number): void;
export function addModule(project: SourceProject, instance: string, module: string, bytes: Uint8Array): void;
export function addForm(project: SourceProject, instance: string, module: string, bytes: Uint8Array): void;
export function nameModule(project: SourceProject, logical: string, physical: string, diagnostic: string): void;
export function shareModule(project: SourceProject): void;
export function addRoot(project: SourceProject, instance: string, module: string): void;
export function includeModule(project: SourceProject, instance: string, module: string): void;
export function addDriver(project: SourceProject, slot: string, instance: string, module: string, exported: string): void;
export function reservedLibraryReason(name: string): string | null;
export function nativeEnding(project: SourceProject, extension: string): void;
export function mapModule(project: SourceProject, owner: string, specifier: string, instance: string, module: string): void;
export function settingsSpan(start: number, end: number): SettingsSpan;
export function useSlash(project: SourceProject, instance: string, specifier: string, exported: string, path: string, moduleSpan: SettingsSpan, nameSpan: SettingsSpan): void;
export function beginAutoImports(project: SourceProject, instance: string, path: string, start: number, end: number): void;
export function useAmbient(project: SourceProject, instance: string, specifier: string, path: string, start: number, end: number): void;
export function useTarget(project: SourceProject, instance: string, module: string, target: string): void;
export function offerTarget(project: SourceProject, instance: string, text: string, library: boolean, target: string): void;
export function answerUnavailable(project: SourceProject, instance: string, text: string, library: boolean, reason: string): void;
export function wantedModules(project: SourceProject): Wanted;
export function activeModules(project: SourceProject, linux: boolean): Wanted;
export function spelledMembers(project: SourceProject): readonly string[];
export function answerMissing(project: SourceProject, instance: string, path: string): void;
export function answerUnknown(project: SourceProject, instance: string, specifier: string, reason: string): void;
export function answerSeveral(project: SourceProject, instance: string, specifier: string, reason: string): void;
export function describeModule(project: SourceProject, instance: string, module: string, native: string, content: string): void;
export function declareBinding(project: SourceProject, id: string, owner: string | null, name: string, form: string, arity: number): void;
export function declareItem(project: SourceProject, id: string, name: string, native: string, text: string): void;
export function declareType(project: SourceProject, id: string, name: string, native: string, head: string): void;
export function declareMember(project: SourceProject, id: string, native: string, text: string): void;
export function referTo(project: SourceProject, name: string, id: string): void;
export function referSource(project: SourceProject, name: string, instance: string, module: string, exported: string): void;
export function passOn(project: SourceProject, name: string, id: string): void;
export function omitItem(project: SourceProject, id: string, owner: string | null, name: string, count: number | null, reason: string): void;
export function omittedInput(project: SourceProject, id: string, position: number, type: string): void;
export function omittedKind(project: SourceProject, id: string, position: number, name: string): void;
export function stateFact(project: SourceProject, id: string, subject: string, position: number, fact: string, value: string): void;
export function stateWrites(project: SourceProject, id: string, subject: string, position: number, success: string, error: string): void;
export function stateCalls(project: SourceProject, id: string, subject: string, position: number, how: string): void;
export function stateRequires(project: SourceProject, id: string, subject: string, position: number, condition: string, text: string | null): void;
export function stateThread(project: SourceProject, id: string, place: string, position: number): void;
export function stateText(project: SourceProject, id: string, position: number, value: string): void;
export function stateNumber(project: SourceProject, id: string, position: number, value: string): void;
export function stateTruth(project: SourceProject, id: string, position: number, value: boolean): void;
export function checkSource(project: SourceProject): Check;
export function programModules(program: Program): readonly ModuleRow[];
export function programEntries(program: Program): readonly EntryRow[];
