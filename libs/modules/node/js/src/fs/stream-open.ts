import { HostStreamConfig, readStream as jsReadStream, writeStream as jsWriteStream } from "./stream-open-host.js";
import { NativeStream } from "../stream/platform";
import { StreamOptions, WriteStreamOptions } from "./options";
import { validateMode, validatePosition } from "./from-node";

type StreamConfig = {
    flags: string;
    start: int64 | null;
    end: int64 | null;
    mode: uint32 | null;
    highWaterMark: uint32 | null;
    autoClose: boolean | null;
};

function readStream(path: string, options: StreamConfig): NativeStream {
    return jsReadStream(path, sendStreamConfig(options));
}
function writeStream(path: string, options: StreamConfig): NativeStream {
    return jsWriteStream(path, sendStreamConfig(options));
}

export function openReadStream(path: string, flags: string, options: StreamOptions): NativeStream {
    validatePosition(options.start);
    validatePosition(options.end);
    return readStream(path, {
        flags: flags,
        start: options.start,
        end: options.end,
        mode: null,
        highWaterMark: options.highWaterMark,
        autoClose: options.autoClose,
    });
}

export function openWriteStream(path: string, flags: string, options: WriteStreamOptions): NativeStream {
    validatePosition(options.start);
    const mode = options.mode;
    if (mode !== null) {
        validateMode(mode);
    }
    return writeStream(path, {
        flags: flags,
        start: options.start,
        end: null,
        mode: mode,
        highWaterMark: options.highWaterMark,
        autoClose: options.autoClose,
    });
}

function sendInt64OrNull(item: int64 | null): string | null {
    if (item === null) {
        return null;
    }
    return `${item}`;
}

function sendUint32OrNull(item: uint32 | null): float64 | null {
    if (item === null) {
        return null;
    }
    return float64(item);
}

function sendStreamConfig(item: StreamConfig): HostStreamConfig {
    return new HostStreamConfig(
        item.flags,
        sendInt64OrNull(item.start),
        sendInt64OrNull(item.end),
        sendUint32OrNull(item.mode),
        sendUint32OrNull(item.highWaterMark),
        item.autoClose,
    );
}
