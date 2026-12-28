import type { NativeBlob, NativeHeaders } from "./host.js";
import type { NativeReadableStream } from "../streams/host.js";

export interface HostHeaderRecord {
    name: string;
    value: string;
}

export interface ReceivedHeader {
    name: string;
    value: string;
}

export declare function nativeHeadersFromPairs(pairs: HostHeaderRecord[]): NativeHeaders;
export declare function nativeHeadersEntries(headers: NativeHeaders): ReceivedHeader[];
export declare function nativeBlobCreateBytes(data: Uint8Array, mediaType: string): NativeBlob;
export declare function nativeBlobSize(blob: NativeBlob): string;
export declare function nativeBlobStream(blob: NativeBlob): NativeReadableStream;
export declare function nativeBlobReadBytes(blob: NativeBlob): Uint8Array;
export declare function nativeBlobSlice(blob: NativeBlob, start: string, end: string, mediaType: string): NativeBlob;
