export type MojoOptions = Handle<"MojoOptions"> & { test: boolean };

export type TargetCode = "MOJO_EXPORT" | "MOJO_LINK" | "MOJO_ATTRIBUTE";

export interface ExternalSite {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly start: number;
    readonly name: string;
    readonly declaringClass: string | null;
    readonly constructs: boolean;
    readonly method: boolean;
    readonly intrinsic: boolean;
    readonly fails: boolean;
    readonly inputs: readonly ExternalInput[];
    readonly result: ExternalInput;
}
// `imm`, `mut` or `var`, and the type as Mojo writes it. An empty type has no form there.
export interface ExternalInput {
    readonly convention: string;
    readonly type: string;
    readonly callback: boolean;
    readonly listOfCallbacks: boolean;
    readonly projected: boolean;
}
export interface ExternalType {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly start: number;
    readonly name: string;
    readonly parameters: number;
    readonly identity: boolean;
    readonly receiver: string;
    readonly fields: readonly { readonly name: string; readonly type: string; readonly start: number }[];
}
export interface MojoFile {
    readonly path: string;
    readonly text: string;
}
export interface MojoExport {
    readonly name: string;
    readonly module: string;
    readonly symbol: string;
    readonly fails: boolean;
    readonly waits: boolean;
}
export interface MojoType {
    readonly module: string;
    readonly name: string;
    readonly kind: string;
    readonly origin: string | null;
    readonly extended: boolean;
    readonly parts: readonly string[];
    readonly aliases: readonly string[];
}
export interface MojoManifest {
    readonly start: boolean;
    readonly files: readonly string[];
    readonly exports: readonly MojoExport[];
    readonly types: readonly MojoType[];
}
export interface MojoProject {
    readonly files: readonly MojoFile[];
    readonly manifest: MojoManifest;
}
export interface MojoDiagnostic {
    readonly code: TargetCode;
    readonly message: string;
    readonly site: { readonly instance: string; readonly source: string; readonly start: number } | null;
}
export type MojoEmission =
    | { readonly project: MojoProject; readonly diagnostic: null }
    | { readonly project: null; readonly diagnostic: MojoDiagnostic };

export function createOptions(): MojoOptions;
export function selectName(options: MojoOptions, root: number, name: string): void;
export function selectEntry(options: MojoOptions, entry: number): void;
export function externals(program: Program): readonly ExternalSite[];
export function externalClasses(program: Program): readonly ExternalType[];
export function linkFunction(options: MojoOptions, id: string, module: string, owner: string, name: string): void;
export function linkValue(options: MojoOptions, conversion: "" | "Int" | "UInt" | "StringSpan"): void;
export function linkCallback(options: MojoOptions, input: number, module: string, trait: string): void;
export function linkNeeds(options: MojoOptions, raises: boolean): void;
export function linkTrait(options: MojoOptions, id: string, trait: string): void;
export function linkBound(options: MojoOptions, id: string, position: number, trait: string): void;
export function linkExplicit(options: MojoOptions, site: number, ordinal: number): void;
export function linkParameter(
    options: MojoOptions,
    site: number,
    input: number,
    path: readonly number[],
    trait: string,
): void;
export function linkClass(options: MojoOptions, id: string, module: string, name: string): void;
export function emitMojo(assembly: Assembly, options: MojoOptions): MojoEmission;
