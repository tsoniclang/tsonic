export type JavaScriptChoices = Handle<"JavaScriptChoices">;
export type JavaScriptRequest = Handle<"JavaScriptRequest">;
export interface SelectionIssue {
    readonly position: number | null;
    readonly reason: string;
    readonly site: Refusal["site"];
    readonly related: Refusal["site"];
}
export type JavaScriptOptions = Handle<"JavaScriptOptions"> & { test: boolean };

export type TargetProfile = "Node" | "NodeWorker";
export type TargetPassing = "Direct" | "Location";
export type TargetCode =
    "JS_ATTR" | "JS_ASYNC01" | "JS_ASYNC02" | "JS_EXPORT" | "JS_PROVIDER" | "JS_LIMIT" | "JS_INTERNAL";
export type LinkForm = "native" | "native new" | "function" | "new" | "read" | "write" | "make";
export type LinkAccess = "named" | "member" | "object";
export type LinkConversion =
    | "same"
    | "text"
    | "error"
    | "bytes"
    | "data"
    | "null"
    | "undefined"
    | "list"
    | "task"
    | "promise"
    | "function"
    | "rest"
    | "spread"
    | "unknown"
    | "union";

export interface ExternalSite {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly start: number;
    readonly name: string;
    readonly declaringClass: string | null;
    readonly constructs: boolean;
    readonly method: boolean;
    readonly plain: boolean;
    readonly locations: boolean;
    readonly arity: number;
    readonly runtime: string | null;
    readonly foreign: boolean;
}
// The paths in source-index order, or null for a file without a source map.
export interface JavaScriptFile {
    readonly path: string;
    readonly text: string;
    readonly sources: readonly string[] | null;
    readonly mappings: string;
}
export interface TakeBack {
    readonly entry: number;
    readonly parameter: number;
    readonly path: readonly string[];
}
export interface JavaScriptExport {
    readonly module: string;
    readonly types: string | null;
    readonly name: string;
    readonly parameters: readonly TargetPassing[];
    readonly result: TargetPassing;
    readonly takeBack: readonly TakeBack[];
}
export interface JavaScriptBinding {
    readonly id: string;
    readonly name: string;
    readonly specifier: string;
}
export interface JavaScriptProject {
    readonly declarations: readonly JavaScriptFile[];
    readonly files: readonly JavaScriptFile[];
    readonly runtime: readonly string[];
    readonly profile: TargetProfile;
    readonly launcher: string | null;
    readonly exports: readonly JavaScriptExport[];
    readonly bindings: readonly JavaScriptBinding[];
}
export interface Refusal {
    readonly code: TargetCode;
    readonly message: string;
    readonly site: { readonly instance: string; readonly source: string; readonly start: number; readonly end: number } | null;
    readonly related: Refusal["site"];
}
// A mistake in this repository. The diagnostic says what was written.
export interface InternalError {
    readonly diagnostic: Refusal;
    readonly cause: Error;
}
export type JavaScriptEmission =
    | { readonly project: JavaScriptProject; readonly diagnostic: null; readonly internal: null }
    | { readonly project: null; readonly diagnostic: Refusal; readonly internal: InternalError | null };

export function javaScriptSlots(): NativeSlots;
export function createOptions(worker: boolean): JavaScriptOptions;
export function createChoices(): JavaScriptChoices;
export function selectName(choices: JavaScriptChoices, root: number, name: string): void;
export function selectEntry(choices: JavaScriptChoices, entry: number): void;
export type JavaScriptPreparation =
    | { readonly request: JavaScriptRequest; readonly issue: null }
    | { readonly request: null; readonly issue: SelectionIssue };
export function prepareJavaScript(assembly: Assembly, choices: JavaScriptChoices): JavaScriptPreparation;
export function externals(request: JavaScriptRequest): readonly ExternalSite[];
export type LibraryExport = Handle<"LibraryExport">;
export function libraryExport(specifier: string, access: LinkAccess, name: string): LibraryExport;
export function linkFunction(options: JavaScriptOptions, id: string, form: LinkForm, target: LibraryExport): void;
export function linkStatic(options: JavaScriptOptions, name: string): void;
export function linkValue(options: JavaScriptOptions, name: LinkConversion, parts: number): void;
export function linkObject(options: JavaScriptOptions, id: string): void;
export function linkField(options: JavaScriptOptions, name: string, optional: boolean): void;
export function linkText(options: JavaScriptOptions, name: string, value: string): void;
export function linkTruth(options: JavaScriptOptions, name: string, value: boolean): void;
export function linkNothing(options: JavaScriptOptions, name: string): void;
export function linkNumber(options: JavaScriptOptions, name: string, value: number): void;
export function emitJavaScript(request: JavaScriptRequest, options: JavaScriptOptions): JavaScriptEmission;
