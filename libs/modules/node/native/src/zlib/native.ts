import { Codec, task } from "common:compression/codec";
import { Transform } from "../stream";
import { NativeOptions } from "./options";
import { transform } from "./stream";

function create(method: string, options: NativeOptions, supplied: boolean, dictionary: owned<uint8[]>): Codec {
    const members = method === "gunzip" || method === "unzip";
    const preset: uint8[] | null = supplied ? move(dictionary) : null;
    return new Codec(method, options, move(preset), members, false);
}

export function compressSync(
    method: string,
    data: Slice<uint8>,
    options: NativeOptions,
    supplied: boolean,
    dictionary: Slice<uint8>,
): uint8[] {
    let codec = create(method, options, supplied, [...dictionary]);
    return codec.collect([...data]);
}

export function compress(
    method: string,
    data: owned<uint8[]>,
    options: NativeOptions,
    supplied: boolean,
    dictionary: owned<uint8[]>,
): Task<uint8[]> {
    return task(create(method, options, supplied, move(dictionary)), move(data));
}

export function createTransform(
    method: string,
    options: owned<NativeOptions>,
    supplied: boolean,
    dictionary: owned<uint8[]>,
): Transform {
    return transform(create(method, options, supplied, move(dictionary)));
}
