import type { URLSearchParams as NodeURLSearchParams } from "../../node-types/url.js";

export interface HostQueryRecord {
    name: string;
    value: string;
}

export interface ReceivedQuery {
    name: string;
    value: string;
}

export interface HostLegacyParseRecord {
    protocol: string | null;
    slashes: boolean | null;
    auth: string | null;
    host: string | null;
    port: string | null;
    hostname: string | null;
    hash: string | null;
    search: string | null;
    query: ReceivedQuery[];
    pathname: string | null;
    path: string | null;
    href: string | null;
}

export interface HostFormatFields {
    protocol: string | null;
    slashes: boolean | null;
    auth: string | null;
    host: string | null;
    port: string | null;
    hostname: string | null;
    hash: string | null;
    search: string | null;
    pathname: string | null;
    path: string | null;
    href: string | null;
}

export declare function decodeAuthComponentNative(text: string): string;
export declare function fileURLToPathNative(url: string): string;
export declare function paramsEntriesNative(params: NodeURLSearchParams): ReceivedQuery[];
export declare function paramsToStringNative(params: NodeURLSearchParams): string;
export declare function parseLegacyNative(input: string, parseQueryString: boolean): HostLegacyParseRecord;
export declare function formatLegacyNative(url: HostFormatFields, entries: HostQueryRecord[]): string;
