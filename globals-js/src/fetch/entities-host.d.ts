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

export declare function nativeHeadersEmpty(): NativeHeaders;
export declare function nativeHeadersFromPairs(pairs: HostHeaderRecord[]): NativeHeaders;
export declare function nativeHeadersClone(headers: NativeHeaders): NativeHeaders;
export declare function nativeHeadersAppend(headers: NativeHeaders, name: string, value: string): void;
export declare function nativeHeadersSet(headers: NativeHeaders, name: string, value: string): void;
export declare function nativeHeadersDelete(headers: NativeHeaders, name: string): void;
export declare function nativeHeadersGet(headers: NativeHeaders, name: string): string | null;
export declare function nativeHeadersHas(headers: NativeHeaders, name: string): boolean;
export declare function nativeHeadersGetSetCookie(headers: NativeHeaders): string[];
export declare function nativeHeadersEntries(headers: NativeHeaders): ReceivedHeader[];
export declare function nativeBlobCreateBytes(data: Uint8Array, mediaType: string): NativeBlob;
export declare function nativeBlobSize(blob: NativeBlob): string;
export declare function nativeBlobType(blob: NativeBlob): string;
export declare function nativeBlobStream(blob: NativeBlob): NativeReadableStream;
export declare function nativeBlobReadBytes(blob: NativeBlob): Uint8Array;
export declare function nativeBlobSlice(blob: NativeBlob, start: string, end: string, mediaType: string): NativeBlob;
