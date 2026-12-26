// Command version and declared Cargo fields. A nonempty first element describes a read or parse failure.
export declare function version(): string;
export declare function manifest(folder: string): string[];
export declare function roots(folder: string): string[];

export declare function documentation(folder: string, alias: string): string[];
export declare function dependency(folder: string, packageFolder: string): string[];
