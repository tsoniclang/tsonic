// The build entry is separate from the pure runtime entry.
export interface Contract {
    source: string;
    text: string;
    revision: string;
    operations: readonly unknown[];
}
export interface Sources {
    spec: {
        packageInstance: string;
        sources: string[];
        roots: string[];
        modules: Contract[];
    };
    files: { path: string; bytes: Uint8Array; external: Contract | undefined }[];
}
export interface Inputs {
    instance?: string;
    target?: string;
    bootstrap?: string;
    contracts?: Contract[];
    extend?(
        add: (path: string, bytes: Uint8Array, external?: Contract) => void,
        map: (specifier: string, path: string) => void,
    ): void | Promise<void>;
}
interface Format {
    source: string;
    text: string;
}
export function portable(): Promise<{
    spec: { packageInstance: string; sources: string[]; roots: string[]; modules: Format[] };
    files: { path: string; bytes: Uint8Array }[];
}>;
export function formats(seed?: boolean): Format;
export function selfBuildSources(encoding: "utf8" | "utf16"): Promise<Map<string, string>>;
export function targetSources(
    root: string | URL,
    add: (path: string, bytes: Uint8Array, external: Format | null) => void,
    map: (specifier: string, path: string) => void,
): Promise<void>;
export function targetInputs(root: string | URL, seed?: boolean): Required<Pick<Inputs, "extend" | "contracts">>;
export function frontend(read?: (path: string) => Promise<Uint8Array>): Promise<Sources>;
export function compile(directory: string, temp: string, options?: Inputs): Promise<readonly CompilerEntry[]>;
export interface CompilerEntry {
    name: string;
    module: string;
    parameters: string[];
    result: string;
}
export function compilerEntries(rows: unknown, locations?: boolean): readonly CompilerEntry[];
export function importPlatform(directory: string): Promise<Record<string, (...args: never[]) => unknown>>;
export function state(api: object, project: object, rows: readonly (readonly unknown[])[]): void;
export function build(
    options?: Inputs & {
        types?: URL;
        roots?: string[];
        assemble?(directory: string): Promise<void>;
    },
): Promise<void>;
export function verify(roots: string[]): Promise<void>;
export function compileClient(
    client: string,
    options?: { contracts?: Contract[]; roots?: string[] },
): Promise<Record<string, (...args: never[]) => unknown>>;
export function loadCompiler(
    directory: string,
    field?: "entries" | "exports",
): Promise<Record<string, (...args: never[]) => unknown>>;
