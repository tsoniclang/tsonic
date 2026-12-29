import type { ByteCursor, NativeReadableStream } from "../streams/host.js";
import type { NativeFormData, NativeResponse } from "./host.js";

export interface HostHeaderRecord {
    name: string;
    value: string;
}

export interface ReceivedHeader {
    name: string;
    value: string;
}

export interface HostResponseDetails {
    status: number;
    statusText: string;
    ok: boolean;
    url: string;
    redirected: boolean;
    type: string;
}

export interface HostChunkResult {
    done: boolean;
    value: Uint8Array | null;
}

export declare function nativeResponseCreate(
    bodyText: string | null,
    bodyForm: NativeFormData | null,
    status: number,
    statusText: string,
    headerPairs?: HostHeaderRecord[],
): NativeResponse;
export declare function nativeResponseCreateBytes(
    body: Uint8Array,
    status: number,
    statusText: string,
    headerPairs?: HostHeaderRecord[],
): NativeResponse;
export declare function nativeResponseRedirect(url: string, status: number): NativeResponse;
export declare function nativeResponseError(): NativeResponse;
export declare function nativeResponseDetails(response: NativeResponse): HostResponseDetails;
export declare function nativeResponseHeaderPairs(response: NativeResponse): ReceivedHeader[];
export declare function nativeResponseUsed(response: NativeResponse): boolean;
export declare function nativeResponseHasBody(response: NativeResponse): boolean;
export declare function nativeResponseClone(response: NativeResponse): NativeResponse;
export declare function nativeResponseReadAll(response: NativeResponse): Promise<Uint8Array>;
export declare function nativeResponseReadChunk(response: NativeResponse): Promise<HostChunkResult>;
export declare function nativeResponseCancel(response: NativeResponse): void;

export declare function nativeResponseCreateStream(
    stream: NativeReadableStream,
    blobType: string,
    status: number,
    statusText: string,
    headerPairs?: HostHeaderRecord[],
): NativeResponse;
export declare function nativeResponseTakeSequence(response: NativeResponse): ByteCursor;
