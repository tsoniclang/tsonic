import { fromBytes, startsWith } from "common:text";
import { Codec } from "./compression/codec";
import { defaults } from "./compression/options";

function decode(method: string, bytes: Slice<uint8>): uint8[] {
    let codec = new Codec(method, defaults(), null, true, false);
    let result: uint8[] = [];
    for (let i: uint32 = 0; i <= bytes.len(); i += 1) {
        if (i === bytes.len()) {
            codec.put([], true);
        } else {
            codec.put([bytes[i]], false);
        }
        while (true) {
            const block = codec.next();
            if (block === null) {
                break;
            }
            for (const byte of block) {
                result.push(byte);
            }
        }
    }
    return move(result);
}

function fail(method: string, data: Slice<uint8>, prefix: string): void {
    try {
        decode(method, data);
    } catch (error) {
        if (error.message.startsWith(prefix)) {
            return;
        }
        throw move(error);
    }
    throw new Error("accepted bad data");
}

function sample(level: int32): void {
    let options = defaults();
    options.level = level;
    options.chunkSize = 64;
    let input: uint8[] = [];
    input.resize(65536, 65);
    input.push(66);
    let writer = new Codec("gzip", options, null, false, false);
    const bytes = writer.collect(move(input));
    let reader = new Codec("unzip", options, null, true, false);
    const data = reader.collect(move(bytes));
    if (data.len() !== 65537 || data[65536] !== 66) {
        throw new Error("wrong size or tail");
    }
    for (let i: uint32 = 0; i < 65536; i += 1) {
        if (data[i] !== 65) {
            throw new Error("wrong run");
        }
    }
}

export function run(): void {
    // Dynamic codes for A and EOB only. The code-length alphabet uses 18, 0 and 1.
    const dynamic: uint8[] = [5, 192, 129, 8, 0, 0, 0, 0, 32, 182, 253, 165, 78];
    const fixed: uint8[] = [115, 4, 0];
    const stored: uint8[] = [1, 1, 0, 254, 255, 65];
    const wrapped: uint8[] = [120, 1, ...stored, 0, 66, 0, 66];
    const gzip: uint8[] = [31, 139, 8, 0, 0, 0, 0, 0, 0, 255, ...fixed, 139, 158, 217, 211, 1, 0, 0, 0];
    const pair: uint8[] = [...gzip, ...gzip];
    if (fromBytes(decode("inflateRaw", dynamic)) !== "A") {
        throw new Error("dynamic");
    }
    if (fromBytes(decode("inflateRaw", fixed)) !== "A") {
        throw new Error("fixed");
    }
    if (fromBytes(decode("inflate", wrapped)) !== "A") {
        throw new Error("wrapped");
    }
    if (fromBytes(decode("gunzip", pair)) !== "AA") {
        throw new Error("gzip members");
    }
    fail("inflateRaw", [7], "Z_DATA_ERROR");
    fail("inflateRaw", [1, 1, 0, 0, 0], "Z_DATA_ERROR");
    fail("inflate", [120, 1, 3, 0, 0, 0, 0, 0], "Z_DATA_ERROR");
    fail("gunzip", gzip.slice(0, gzip.len() - 1), "Z_BUF_ERROR");
    sample(0);
    sample(6);
}
