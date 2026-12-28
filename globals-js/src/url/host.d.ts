export interface HostParameter {
    name: string;
    value: string;
}

export declare class NativeURL {
    readonly searchParams: NativeURLSearchParams;
    readonly origin: string;
    href: string;
    toJSON(): string;
    toString(): string;
    protocol: string;
    username: string;
    password: string;
    host: string;
    hostname: string;
    port: string;
    pathname: string;
    search: string;
    hash: string;
    constructor(input: string, base?: string);
    static canParse(input: string, base?: string): boolean;
    private readonly identity: never;
}
export declare class NativeURLSearchParams {
    append(name: string, value: string): void;
    delete(name: string): void;
    get(name: string): string | null;
    getAll(name: string): string[];
    has(name: string): boolean;
    set(name: string, value: string): void;
    sort(): void;
    readonly size: number;
    toString(): string;
    constructor(text?: string);
    private readonly identity: never;
}
export declare function nativeSearchParamsEntries(params: NativeURLSearchParams): HostParameter[];
export declare function nativeSearchParamsKeys(params: NativeURLSearchParams): string[];
export declare function nativeSearchParamsValues(params: NativeURLSearchParams): string[];
