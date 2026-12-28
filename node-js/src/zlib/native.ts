import { Transform } from "../stream";
import { NativeStream, transformFromNative } from "../stream/platform";
import { NativeOptions } from "./options";

export declare function compress(
    method: string,
    data: owned<uint8[]>,
    options: NativeOptions,
    hasDictionary: boolean,
    dictionary: owned<uint8[]>
): Task<uint8[]>;
export declare function compressSync(
    method: string,
    data: Slice<uint8>,
    options: NativeOptions,
    hasDictionary: boolean,
    dictionary: Slice<uint8>
): uint8[];
declare function createStream(
    method: string,
    options: NativeOptions,
    hasDictionary: boolean,
    dictionary: owned<uint8[]>
): NativeStream;
export declare function crc32Native(data: Slice<uint8>, value: uint32): uint32;

export function createTransform(
    method: string,
    options: owned<NativeOptions>,
    hasDictionary: boolean,
    dictionary: owned<uint8[]>
): Transform {
    return transformFromNative(createStream(method, move(options), hasDictionary, move(dictionary)));
}
