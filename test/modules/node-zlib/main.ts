import { gzipSync, gunzipSync } from "node:zlib";

export function main(): void {
    const data: uint8[] = [65, 66, 67];
    const packed = gzipSync(data.slice(0));
    const unpacked = gunzipSync(packed.slice(0));
    if (unpacked.count !== 3 || unpacked[0] !== 65 || unpacked[2] !== 67) throw new Error("gzip");
}
