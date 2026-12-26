export type RustOptions = Handle<"RustOptions">;

export type TargetCode = "RUST_EXPORT" | "RUST_UNSUPPORTED";
export interface RustFile { readonly path: string; readonly text: string }
export interface RustExport {
    readonly name: string;
    readonly module: string;
    readonly symbol: string;
    readonly fails: boolean;
    readonly waits: boolean;
}
export interface RustManifest {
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
export function selectEntry(options: RustOptions, entry: number): void;
export function emitRust(program: Program, options: RustOptions): RustEmission;
