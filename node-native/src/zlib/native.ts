import { Transform } from "../stream";
import { NativeOptions } from "./options";
import { transform } from "./stream";

declare class Options {
    constructor(method: string, chunk: uint32 | null, maximum: int64 | null);
    tune(this: mut<Options>, level: int32 | null, strategy: int32 | null, window: int32 | null, memory: int32 | null): void;
    framing(this: mut<Options>, quality: int32 | null, mode: int32 | null, finish: int32 | null, flush: int32 | null): void;
}

export declare class NativeCodec {
    constructor(options: Options, supplied: boolean, dictionary: owned<uint8[]>);
    take(this: mut<NativeCodec>): uint8[] | null;
}

declare function sync(options: Options, data: Slice<uint8>, supplied: boolean, dictionary: Slice<uint8>): uint8[];
declare function task(options: owned<Options>, data: owned<uint8[]>, supplied: boolean, dictionary: owned<uint8[]>): Task<uint8[]>;
export declare function step(state: owned<NativeCodec>, data: owned<uint8[] | null>, final: boolean): Task<NativeCodec>;
export declare function crc32Native(data: Slice<uint8>, value: uint32): uint32;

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
