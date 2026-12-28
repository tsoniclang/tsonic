import type { NativeStream } from "../stream/native-host.js";

export interface HostNativeOptions {
    level: number | null;
    strategy: number | null;
    windowBits: number | null;
    memLevel: number | null;
    quality: number | null;
    mode: number | null;
    chunkSize: number | null;
    finishFlush: number | null;
    flush: number | null;
    maxOutputLength: string | null;
}

export declare function compress(method: string, data: Uint8Array, options: HostNativeOptions, hasDictionary: boolean, dictionary: Uint8Array): Promise<Uint8Array>;
export declare function compressSync(method: string, data: Uint8Array, options: HostNativeOptions, hasDictionary: boolean, dictionary: Uint8Array): Uint8Array;
export declare function createStream(method: string, options: HostNativeOptions, hasDictionary: boolean, dictionary: Uint8Array): NativeStream;
export declare function crc32Native(data: Uint8Array, value: number): number;
