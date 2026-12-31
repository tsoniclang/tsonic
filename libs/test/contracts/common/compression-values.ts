import { Compression, Gzip } from "common:compression";
import { adler32, crc32 } from "common:compression/checksum";
import { Codec } from "common:compression/codec";
import { coding, defaults } from "common:compression/options";
import { toBytes } from "common:text";

export function main(): void {
    const input = "123456789".toBytes();
    if (crc32(input, 0) !== 0xcbf43926 || adler32(input) !== 0x091e01de) {
        throw new Error("checksums");
    }
    const options = defaults();
    if (coding("inflate", options).windowBits !== 0) {
        throw new Error("inflate window");
    }
    const encoder = new Compression(new Gzip(), false, false);
    let packed: uint8[] = [];
    for (const last of [false, true]) {
        encoder.put((last ? "56789" : "1234").toBytes(), last);
        while (true) {
            const chunk = encoder.next();
            if (chunk === null) {
                break;
            }
            for (const byte of chunk) {
                packed.push(byte);
            }
        }
    }
    if (packed.len() < 18 || packed[0] !== 31 || packed[1] !== 139) {
        throw new Error("gzip header");
    }
    let decoder = new Codec("gunzip", options, null, false, true);
    const decoded = decoder.collect(move(packed));
    if (decoded.len() !== input.len()) {
        throw new Error("length");
    }
    for (let i: uint32 = 0; i < input.len(); i += 1) {
        if (decoded[i] !== input[i]) {
            throw new Error("round trip");
        }
    }
}
