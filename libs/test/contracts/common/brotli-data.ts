import { lut0, lut1, lut2 } from "./compression/brotli/contexts";
import { dictionary } from "./compression/brotli/data";
import { crc32 } from "./compression/checksum";

export function run(): void {
    const bytes = dictionary();
    if (bytes.len() !== 122784 || crc32(bytes, 0) !== 0x5136cb04) {
        throw new Error("Brotli dictionary");
    }
    if (crc32(lut0(), 0) !== 0x8e91efb7) {
        throw new Error("Brotli UTF8 primary");
    }
    if (crc32(lut1(), 0) !== 0xd01a32f4) {
        throw new Error("Brotli UTF8 secondary");
    }
    if (crc32(lut2(), 0) !== 0x0dd7a0d6) {
        throw new Error("Brotli signed context");
    }
}
