export declare function image(path: string, limit: uint32): uint8[];
export declare function digest(bytes: uint8[]): string;
export declare function evaluated(project: string, framework: string): string[];
export declare function projectImage(evaluation: string): string;
export declare function pack(root: string, version: string, target: string): string[];
export declare function assets(project: string, target: string, evaluation: string): string[];
export declare function publicToken(hex: string): string;
export declare function inspectFields(tools: string, reference: string, assembly: string, paths: string[], rows: string[]): string[];
