import { contains } from "common:text";
import { getDefaultHighWaterMark } from "../stream";
import { StreamOptions, WriteStreamOptions } from "./options";
import { fileRequest, fileRange, NativeStream } from "../stream/native";
import { validatePosition } from "./from-native";

function check(path: string, start: int64 | null): void {
    validatePosition(start);
    if (path.contains("\x00")) {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid file stream path");
    }
}

export function openReadStream(path: string, flags: string, options: StreamOptions): NativeStream {
    validatePosition(options.end);
    check(path, options.start);
    const stream = fileRequest(path.clone(), flags.clone(), 438, options.autoClose ?? true);
    fileRange(stream, options.start, options.end, options.highWaterMark ?? getDefaultHighWaterMark(false));
    return move(stream);
}

export function openWriteStream(path: string, flags: string, options: WriteStreamOptions): NativeStream {
    check(path, options.start);
    const stream = fileRequest(path.clone(), flags.clone(), options.mode ?? 438, options.autoClose ?? true);
    fileRange(stream, options.start, null, options.highWaterMark ?? getDefaultHighWaterMark(false));
    return move(stream);
}
