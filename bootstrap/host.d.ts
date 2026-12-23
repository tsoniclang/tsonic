// Projects and programs belong to the compiler that made them. Offsets, lines and columns begin at zero.
declare const handle: unique symbol;
type Handle<Name extends string> = { readonly [handle]: Name };
export type SourceProject = Handle<"SourceProject">;
export type Program = Handle<"Program">;

export interface SiteRow {
    readonly instance: string;
    readonly module: string;
    readonly path: string;
    readonly line: number;
    readonly column: number;
    readonly start: number;
    readonly end: number;
}

export interface DiagnosticRow {
    readonly code: string;
    readonly site: SiteRow;
    readonly spelling: string | null;
    readonly production: string | null;
    readonly expected: string | number | null;
    readonly actual: string | number | null;
    readonly reason: string | null;
    readonly related: readonly SiteRow[];
}

export interface IssueRow {
    readonly code: string;
    readonly field: string;
    readonly instance: string | null;
    readonly module: string | null;
    readonly path: string | null;
}

export interface TrailRow {
    readonly instance: string | null;
    readonly module: string | null;
    readonly start: number | null;
    readonly end: number | null;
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
    | { readonly program: Program; readonly issue: null; readonly diagnostics: readonly []; readonly limit: null }
    | { readonly program: null; readonly issue: IssueRow; readonly diagnostics: readonly []; readonly limit: null }
    | { readonly program: null; readonly issue: null; readonly diagnostics: readonly [DiagnosticRow, ...DiagnosticRow[]]; readonly limit: null }
    | { readonly program: null; readonly issue: null; readonly diagnostics: readonly []; readonly limit: LimitRow };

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

export function createProject(application: boolean, prelude: boolean): SourceProject;
export function limitSource(project: SourceProject, modules: number, bytes: number, nodes: number, diagnostics: number): void;
export function limitAnalysis(project: SourceProject, depth: number, work: number, instances: number): void;
export function limitEvaluation(project: SourceProject, steps: number, frames: number, bytes: number): void;
export function addModule(project: SourceProject, instance: string, module: string, bytes: Uint8Array): void;
export function nameModule(project: SourceProject, logical: string, diagnostic: string): void;
export function addRoot(project: SourceProject, instance: string, module: string): void;
export function mapModule(project: SourceProject, owner: string, specifier: string, instance: string, module: string): void;
export function addContract(project: SourceProject, instance: string, module: string, revision: string, text: string): void;
export function addOperation(project: SourceProject, start: number, mayFail: boolean, independent: boolean, reentrant: boolean): void;
export function addParameter(project: SourceProject, normal: string, failure: string, retained: boolean, callback: string): void;
export function requireCondition(project: SourceProject, condition: string, obligation: string | null): void;
export function requireObligation(project: SourceProject, obligation: string): void;
export function restrictModule(project: SourceProject, instance: string, module: string): void;
export function wantedModules(project: SourceProject): Wanted;
export function spelledMembers(project: SourceProject): readonly string[];
export function answerMissing(project: SourceProject, instance: string, path: string): void;
export function answerUnknown(project: SourceProject, instance: string, specifier: string, reason: string): void;
export function checkSource(project: SourceProject): Check;
export function programModules(program: Program): readonly ModuleRow[];
export function programEntries(program: Program): readonly EntryRow[];
