import { startsWith, toBytes } from "common:text";
import { crc32 } from "./compression/checksum";
import { coding, defaults, Delivery } from "./compression/options";

export function run(): void {
    const vector = "123456789".toBytes();
    for (let at: uint32 = 0; at <= vector.len(); at += 1) {
        const first = crc32(vector.slice(0, at), 0);
        if (crc32(vector.slice(at), first) !== 0xcbf43926) {
            throw new Error("CRC32 split");
        }
    }
    let options = defaults();
    if (coding("inflate", options).windowBits !== 0) {
        throw new Error("detect size");
    }
    options.windowBits = 8;
    if (coding("deflateRaw", options).windowBits !== 9) {
        throw new Error("raw size");
    }
    options.maxOutputLength = 4294967296;
    const delivery = new Delivery(options);
    if (delivery.maximum !== 4294967295 || delivery.chunk !== 16384) {
        throw new Error("chunk and cap");
    }
    try {
        coding("gzip", options);
    } catch (error) {
        if (!error.message.startsWith("ERR_OUT_OF_RANGE")) {
            throw move(error);
        }
        return;
    }
    throw new Error("gzip size");
}
