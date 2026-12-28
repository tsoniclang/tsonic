import { NativeStream } from "../stream/platform";
import { StreamOptions, WriteStreamOptions } from "./options";
import { validateMode, validatePosition } from "./from-node";

type StreamConfig = {
    flags: string, start: int64 | null, end: int64 | null, mode: uint32 | null,
    highWaterMark: uint32 | null, autoClose: boolean | null
};

declare function readStream(path: string, options: StreamConfig): NativeStream;
declare function writeStream(path: string, options: StreamConfig): NativeStream;

export function openReadStream(path: string, flags: string, options: StreamOptions): NativeStream {
    validatePosition(options.start);
    validatePosition(options.end);
    return readStream(path, {
        flags: flags, start: options.start, end: options.end, mode: null,
        highWaterMark: options.highWaterMark, autoClose: options.autoClose
    });
}

export function openWriteStream(path: string, flags: string, options: WriteStreamOptions): NativeStream {
    validatePosition(options.start);
    const mode = options.mode;
    if (mode !== null) validateMode(mode);
    return writeStream(path, {
        flags: flags, start: options.start, end: null, mode: mode,
        highWaterMark: options.highWaterMark, autoClose: options.autoClose
    });
}
