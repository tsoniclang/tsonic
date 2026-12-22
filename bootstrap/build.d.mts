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
        prelude: false;
        sources: string[];
        roots: string[];
        modules: Contract[];
    };
    files: { path:string; bytes:Uint8Array; external:Contract | undefined }[];
}
export interface Inputs {
    instance?: string;
    bridges?: string[];
    target?: string;
    bootstrap?: string;
    contracts?: Contract[];
    extend?(
        add: (path:string, bytes:Uint8Array, external?:Contract) => void,
        map: (specifier:string, path:string) => void
    ): void | Promise<void>;
}
export function frontend(read?: (path:string) => Promise<Uint8Array>): Promise<Sources>;
export function compile(directory:string, temp:string, options?: Inputs): Promise<readonly {
    name:string; module:string; parameters:string[]; result:string;
}[]>;
export function build(options?: Inputs & {
    types?: URL;
    roots?: string[];
    assemble?(directory:string): Promise<void>;
}): Promise<void>;
export function verify(roots:string[]): Promise<void>;
export function compileClient(client:string, options?: { contracts?: Contract[], roots?: string[] }): Promise<Record<string, (...args:never[]) => unknown>>;
export function loadCompiler(directory:string): Promise<Record<string, (...args:never[]) => unknown>>;

type Checker = typeof import("@tsonic/host");
type Outcome = import("@tsonic/host").Outcome;
export function check(api: Checker, input: Sources, options?: Inputs & { standalone?:boolean }): Promise<{
    result:Outcome;
    target:number|null;
    hostRoot:number;
    bridges:number[];
}>;
export function describe(api: Checker, result: Outcome): string;
