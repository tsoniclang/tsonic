import { crc32 as nodeCrc32 } from "zlib";
import { uint32From } from "common:numbers/exact";
import {
    HostNativeOptions,
    compress as jsCompress,
    compressSync as jsCompressSync,
    createStream as jsCreateStream,
} from "./native-host.js";
import { Transform } from "../stream";
import { NativeStream, transformFromNative } from "../stream/platform";
import { NativeOptions } from "./options";

export function compress(
    method: string,
    data: owned<uint8[]>,
    options: NativeOptions,
    hasDictionary: boolean,
    dictionary: owned<uint8[]>,
): Task<uint8[]> {
    return jsCompress(method, data, sendNativeOptions(options), hasDictionary, dictionary);
}
export function compressSync(
    method: string,
    data: Slice<uint8>,
    options: NativeOptions,
    hasDictionary: boolean,
    dictionary: Slice<uint8>,
): uint8[] {
    return jsCompressSync(method, data, sendNativeOptions(options), hasDictionary, dictionary);
}
function createStream(
    method: string,
    options: NativeOptions,
    hasDictionary: boolean,
    dictionary: owned<uint8[]>,
): NativeStream {
    return jsCreateStream(method, sendNativeOptions(options), hasDictionary, dictionary);
}
export function crc32Native(data: Slice<uint8>, value: uint32): uint32 {
    return uint32From(nodeCrc32(data, float64(value)));
}

export function createTransform(
    method: string,
    options: owned<NativeOptions>,
    hasDictionary: boolean,
    dictionary: owned<uint8[]>,
): Transform {
    return transformFromNative(createStream(method, move(options), hasDictionary, move(dictionary)));
}

function sendInt32OrNull(item: int32 | null): float64 | null {
    if (item === null) {
        return null;
    }
    return float64(item);
}

function sendUint32OrNull(item: uint32 | null): float64 | null {
    if (item === null) {
        return null;
    }
    return float64(item);
}

function sendInt64OrNull(item: int64 | null): string | null {
    if (item === null) {
        return null;
    }
    return `${item}`;
}

function sendNativeOptions(item: NativeOptions): HostNativeOptions {
    return new HostNativeOptions(
        sendInt32OrNull(item.level),
        sendInt32OrNull(item.strategy),
        sendInt32OrNull(item.windowBits),
        sendInt32OrNull(item.memLevel),
        sendInt32OrNull(item.quality),
        sendInt32OrNull(item.mode),
        sendUint32OrNull(item.chunkSize),
        sendInt32OrNull(item.finishFlush),
        sendInt32OrNull(item.flush),
        sendInt64OrNull(item.maxOutputLength),
    );
}
