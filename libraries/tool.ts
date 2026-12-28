// Command version and declared Cargo fields. A nonempty first element describes a read or parse failure.
export declare function version(): string;
// The version response of a required inspection tool, empty if it cannot run.
export declare function targetTriple(folder: string): string;
export declare function toolVersion(folder: string, name: string): string;
export declare function manifest(folder: string): string[];
export declare function roots(folder: string): string[];

export declare function documentation(folder: string, alias: string): string[];
export declare function dependency(folder: string, packageFolder: string): string[];
export declare function application(folder: string, modules: string[]): string[];
// Diagnostic and the first gated module that requires a missing feature.
export declare function feature(folder: string, alias: string, modules: string[]): string[];
