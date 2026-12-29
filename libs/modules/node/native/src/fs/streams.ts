import { toLowercase } from "common:text";
import { readableFromNative, writableFromNative } from "../stream/platform";
import type { Readable, Writable } from "../stream";
import { StreamOptions, WriteStreamOptions } from "./options";
import { openReadStream, openWriteStream } from "./stream-open";

function checkEncoding(encoding: string | null): void {
    if (encoding === null) {
        return;
    }
    const name = encoding.toLowercase();
    if (name !== "utf8" && name !== "utf-8") {
        throw new Error("ERR_INVALID_ARG_VALUE: Expected utf8");
    }
}

export function createReadStream(path: string): Readable {
    return createReadStream(path, new StreamOptions());
}

export function createReadStream(path: string, options: StreamOptions): Readable {
    const flags = options.flags ?? "r";
    checkEncoding(options.encoding);
    if ((options.highWaterMark ?? 1) === 0) {
        throw new Error("ERR_OUT_OF_RANGE: A file read needs at least one byte");
    }
    const start = options.start;
    const end = options.end;
    if (start !== null && end !== null && end < start) {
        throw new Error("ERR_OUT_OF_RANGE: end precedes start");
    }
    return readableFromNative(openReadStream(path, flags, options));
}

export function createWriteStream(path: string): Writable {
    return createWriteStream(path, new WriteStreamOptions());
}

export function createWriteStream(path: string, options: WriteStreamOptions): Writable {
    const flags = options.flags ?? "w";
    checkEncoding(options.encoding);
    return writableFromNative(openWriteStream(path, flags, options));
}
