import { sync, task, Options, NativeCodec } from "platform:zlib/native";
import { Transform } from "../stream";
import { NativeOptions } from "./options";
import { transform } from "./stream";

export { step, crc32Native, NativeCodec } from "platform:zlib/native";

function configure(method: string, source: NativeOptions): Options {
    let result = new Options(method, source.chunkSize, source.maxOutputLength);
    result.tune(source.level, source.strategy, source.windowBits, source.memLevel);
    result.framing(source.quality, source.mode, source.finishFlush, source.flush);
    return move(result);
}

export function compressSync(
    method: string, data: Slice<uint8>, options: NativeOptions, supplied: boolean, dictionary: Slice<uint8>
): uint8[] {
    return sync(configure(method, options), data, supplied, dictionary);
}

export function compress(
    method: string, data: owned<uint8[]>, options: NativeOptions, supplied: boolean, dictionary: owned<uint8[]>
): Task<uint8[]> {
    return task(configure(method, options), move(data), supplied, move(dictionary));
}

export function createTransform(
    method: string, options: owned<NativeOptions>, supplied: boolean, dictionary: owned<uint8[]>
): Transform {
    return transform(new NativeCodec(configure(method, options), supplied, move(dictionary)));
}
