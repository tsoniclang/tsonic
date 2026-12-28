import type { NativeStream } from "../stream/native-host.js";

export interface HostStreamConfig {
    flags: string;
    start: string | null;
    end: string | null;
    mode: number | null;
    highWaterMark: number | null;
    autoClose: boolean | null;
}

export declare function readStream(path: string, options: HostStreamConfig): NativeStream;
export declare function writeStream(path: string, options: HostStreamConfig): NativeStream;
