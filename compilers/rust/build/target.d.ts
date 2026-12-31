export type RustOptions = Handle<"RustOptions"> & { test: boolean; modulePrefix: string; styleNames: boolean };

export type TargetCode = "RUST_ATTRIBUTE" | "RUST_LINK" | "RUST_EXPORT" | "RUST_UNSUPPORTED";
export interface RustVariant { readonly owner: string; readonly name: string; readonly payload: string }
export interface Authored { readonly line: number; readonly word: string; readonly declaration: boolean; readonly write: boolean }
export interface RustFile { readonly authored: readonly Authored[]; readonly variants: readonly RustVariant[]; readonly path: string; readonly text: string; readonly statics: readonly string[] }
export interface RustExport {
    readonly name: string;
    readonly module: string;
    readonly symbol: string;
    readonly types: readonly string[];
    readonly fails: boolean;
    readonly waits: boolean;
    readonly task: boolean;
}
export interface RustPublicType {
    readonly name: string;
    readonly category: string;
    readonly origin: string;
    readonly parts: readonly string[];
    readonly aliases: readonly string[];
    readonly nativeOwner: boolean;
    readonly extended: boolean;
}
export interface RustManifest {
    readonly types: readonly RustPublicType[];
    readonly start: boolean;
    readonly files: readonly string[];
    readonly exports: readonly RustExport[];
}
export interface RustProject {
    readonly files: readonly RustFile[];
    readonly manifest: RustManifest;
}
export interface RustDiagnostic {
    readonly code: TargetCode;
    readonly message: string;
    readonly site: { readonly instance: string; readonly source: string; readonly start: number } | null;
}
export type RustEmission =
    | { readonly project: RustProject; readonly diagnostic: null }
    | { readonly project: null; readonly diagnostic: RustDiagnostic };

export function createOptions(): RustOptions;
export function selectNamedEntry(options: RustOptions, root: number, name: string): void;
export function selectEntry(options: RustOptions, entry: number): void;
export function emitRust(assembly: Assembly, options: RustOptions): RustEmission;

export interface ExternalInput {
    readonly convention: "value" | "&" | "&mut";
    readonly type: string;
    readonly callback: boolean;
    readonly listOfCallbacks: boolean;
    readonly callbackResult: string | null;
}
export interface ExternalSite {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly start: number;
    readonly name: string;
    readonly method: boolean;
    readonly fails: boolean;
    readonly inputs: readonly ExternalInput[];
    readonly result: ExternalInput;
}
export interface ExternalType {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly start: number;
    readonly name: string;
    readonly parameters: number;
    readonly identity: boolean;
}
export function externals(program: Program): readonly ExternalSite[];
export function externalClasses(program: Program): readonly ExternalType[];
export function linkClass(options: RustOptions, id: string, path: string): void;
export function linkFunction(options: RustOptions, id: string, path: string): void;
export function linkApplication(options: RustOptions, program: Program, site: number, path: string): void;
export function linkValue(options: RustOptions, conversion: string): void;
export function linkCallback(options: RustOptions, input: number, bound: "Fn" | "FnMut" | "FnOnce"): void;
export function linkNeeds(options: RustOptions, error: string, completion: string | null, close: string | null, safety: string): void;

export function linkMarker(options: RustOptions, id: string, path: string, derive: boolean): void;
export function linkField(options: RustOptions, id: string, source: string, native: string, storage: string): void;
export function linkTrait(options: RustOptions, id: string, trait: string): void;
export function linkCloneOn(options: RustOptions, id: string, position: number): void;
export function linkBound(options: RustOptions, id: string, position: number, trait: string): void;
export function linkActual(options: RustOptions, site: number, position: number, trait: string): void;
export function linkParameter(options: RustOptions, site: number, input: number, path: readonly number[], trait: string): void;
