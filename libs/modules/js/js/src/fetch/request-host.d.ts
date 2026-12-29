import type { ByteCursor, NativeReadableStream } from "../streams/host.js";
import type { NativeFormData, NativeRequest } from "./host.js";

export interface HostRequestOptions {
    method: string | null;
    headerPairs: HostHeaders | null;
    redirect: string | null;
    mode: string | null;
    credentials: string | null;
    cache: string | null;
    integrity: string | null;
    keepalive: boolean | null;
    referrer: string | null;
    referrerPolicy: string | null;
    duplex: string | null;
    priority: string | null;
}

export interface HostHeaderRecord {
    name: string;
    value: string;
}

export interface ReceivedHeader {
    name: string;
    value: string;
}

export interface HostRequestBody {
    text: string | null;
    form: NativeFormData | null;
}

export interface HostRequestDetails {
    url: string;
    method: string;
    redirect: string;
    mode: string;
    credentials: string;
    cache: string;
    integrity: string;
    keepalive: boolean;
    destination: string;
    referrer: string;
    referrerPolicy: string;
}

export declare function nativeRequestCreate(
    base: NativeRequest | null,
    url: string,
    options: HostRequestOptions,
    body: HostRequestBody,
    bytes?: Uint8Array,
): NativeRequest;
export declare function nativeRequestDetails(request: NativeRequest): HostRequestDetails;
export declare function nativeRequestHeaderPairs(request: NativeRequest): ReceivedHeader[];
export declare function nativeRequestUsed(request: NativeRequest): boolean;
export declare function nativeRequestHasBody(request: NativeRequest): boolean;
export declare function nativeRequestClone(request: NativeRequest): NativeRequest;
export declare function nativeRequestReplaceHeaders(request: NativeRequest, pairs: HostHeaderRecord[]): void;
export declare function nativeRequestReadAll(request: NativeRequest): Promise<Uint8Array>;

export declare class HostHeaders {
    constructor(entries: HostHeaderRecord[]);
    private readonly entries: HostHeaderRecord[];
}

export declare function nativeRequestCreateStream(
    base: NativeRequest | null,
    url: string,
    options: HostRequestOptions,
    stream: NativeReadableStream,
    blobType: string,
): NativeRequest;
export declare function nativeRequestTakeSequence(request: NativeRequest): ByteCursor;
