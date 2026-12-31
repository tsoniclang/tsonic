export type CSharpOptions = Handle<"CSharpOptions"> & {
    identity: string;
    digest: ((text: string) => string) | null;
    nativeSources: boolean;
    test: boolean;
    internalOnly: boolean;
    sourceRoot: string;
};

export interface ExternalType {
    readonly id: string;
    readonly instance: string;
    readonly source: string;
    readonly name: string;
}

export interface ExternalSite extends ExternalType {
    readonly constructs: boolean;
    readonly declaringClass: string | null;
}

export interface CSharpFile {
    readonly path: string;
    readonly text: string;
}

export interface CSharpRoot {
    readonly instance: string;
    readonly module: string;
}

export interface CSharpExport extends CSharpRoot {
    readonly name: string;
    readonly method: string;
    readonly owner: string;
    readonly executor: string;
    readonly waits: boolean;
    readonly fails: boolean;
}

export interface CSharpType {
    readonly qualified: string;
    readonly name: string;
    readonly category: string;
    readonly code: string;
    readonly collided: boolean;
    readonly source: string | null;
    readonly instance: string;
    readonly start: number;
    readonly parts: readonly string[];
    readonly aliases: readonly { readonly root: CSharpRoot; readonly name: string }[];
}

export interface CSharpSite {
    readonly instance: string;
    readonly source: string;
    readonly start: number;
    readonly end: number;
}

export interface CSharpProject {
    readonly bindings: readonly { readonly key: Handle<"ExternalKey">; readonly supplier: number | null; readonly site: CSharpSite }[];
    readonly adapters: readonly Handle<"Adapter">[];
    readonly types: readonly CSharpType[];
    readonly exports: readonly CSharpExport[];
    readonly files: readonly CSharpFile[];
    readonly runtime: readonly string[];
}

export interface CSharpRefusal {
    readonly code: string;
    readonly message: string;
    readonly site: CSharpSite | null;
    readonly related: CSharpSite | null;
}

export type CSharpEmission =
    | { readonly project: CSharpProject; readonly diagnostic: null }
    | { readonly project: null; readonly diagnostic: CSharpRefusal };

export function createOptions(): CSharpOptions;
export function selectEntry(options: CSharpOptions, entry: number): void;
export function selectNamed(options: CSharpOptions, root: number, name: string): void;
export function externals(program: Program): readonly ExternalSite[];
export function externalTypes(program: Program): readonly ExternalType[];
export function supplySourceClass(options: CSharpOptions, key: string, name: string): void;
export function supplySerialSource(program: Program, options: CSharpOptions, key: string, owner: string, member: string): void;
export function emitCSharp(assembly: Assembly, options: CSharpOptions): CSharpEmission;
