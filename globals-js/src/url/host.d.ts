export interface HostParameter {
    name: string;
    value: string;
}

export declare class NativeURL {
    private constructor();
    private readonly identity: never;
}
export declare class NativeURLSearchParams {
    private constructor();
    private readonly identity: never;
}
export declare function nativeCreateURL(input: string): NativeURL;
export declare function nativeCreateURLWithBase(input: string, base: string): NativeURL;
export declare function nativeURLCanParse(input: string): boolean;
export declare function nativeURLCanParseWithBase(input: string, base: string): boolean;
export declare function nativeURLSearchParams(url: NativeURL): NativeURLSearchParams;
export declare function nativeURLHref(url: NativeURL): string;
export declare function nativeURLSetHref(url: NativeURL, value: string): void;
export declare function nativeURLOrigin(url: NativeURL): string;
export declare function nativeURLProtocol(url: NativeURL): string;
export declare function nativeURLSetProtocol(url: NativeURL, value: string): void;
export declare function nativeURLUsername(url: NativeURL): string;
export declare function nativeURLSetUsername(url: NativeURL, value: string): void;
export declare function nativeURLPassword(url: NativeURL): string;
export declare function nativeURLSetPassword(url: NativeURL, value: string): void;
export declare function nativeURLHost(url: NativeURL): string;
export declare function nativeURLSetHost(url: NativeURL, value: string): void;
export declare function nativeURLHostname(url: NativeURL): string;
export declare function nativeURLSetHostname(url: NativeURL, value: string): void;
export declare function nativeURLPort(url: NativeURL): string;
export declare function nativeURLSetPort(url: NativeURL, value: string): void;
export declare function nativeURLPathname(url: NativeURL): string;
export declare function nativeURLSetPathname(url: NativeURL, value: string): void;
export declare function nativeURLSearch(url: NativeURL): string;
export declare function nativeURLSetSearch(url: NativeURL, value: string): void;
export declare function nativeURLHash(url: NativeURL): string;
export declare function nativeURLSetHash(url: NativeURL, value: string): void;
export declare function nativeURLToString(url: NativeURL): string;
export declare function nativeURLToJSON(url: NativeURL): string;
export declare function nativeCreateURLSearchParamsEmpty(): NativeURLSearchParams;
export declare function nativeCreateURLSearchParamsText(text: string): NativeURLSearchParams;
export declare function nativeSearchParamsAppend(params: NativeURLSearchParams, name: string, value: string): void;
export declare function nativeSearchParamsDelete(params: NativeURLSearchParams, name: string): void;
export declare function nativeSearchParamsGet(params: NativeURLSearchParams, name: string): string | null;
export declare function nativeSearchParamsGetAll(params: NativeURLSearchParams, name: string): string[];
export declare function nativeSearchParamsHas(params: NativeURLSearchParams, name: string): boolean;
export declare function nativeSearchParamsSet(params: NativeURLSearchParams, name: string, value: string): void;
export declare function nativeSearchParamsSort(params: NativeURLSearchParams): void;
export declare function nativeSearchParamsSize(params: NativeURLSearchParams): number;
export declare function nativeSearchParamsEntries(params: NativeURLSearchParams): HostParameter[];
export declare function nativeSearchParamsKeys(params: NativeURLSearchParams): string[];
export declare function nativeSearchParamsValues(params: NativeURLSearchParams): string[];
export declare function nativeSearchParamsToString(params: NativeURLSearchParams): string;
