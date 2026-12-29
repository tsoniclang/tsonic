import { startsWith } from "common:text";
import {
    gzip, gunzip, gzipSync, gunzipSync, deflateSync, inflateSync, deflateRawSync, inflateRawSync,
    brotliCompressSync, brotliDecompressSync, zstdCompressSync, zstdDecompressSync, ZlibOptions
} from "node:zlib";
import { stdout } from "node:process";

function check(data: owned<uint8[]>): void {
    if (data.len() !== 4 || data[0] !== 0 || data[1] !== 127 || data[2] !== 128 || data[3] !== 255) {
        throw new Error("round trip");
    }
}

export async function main(): Task<void> {
    const data: uint8[] = [0, 127, 128, 255];
    let opts = new ZlibOptions();
    opts.level = 6;
    check(gunzipSync(gzipSync(data, opts)));
    check(inflateSync(deflateSync(data)));
    check(inflateRawSync(deflateRawSync(data)));
    check(brotliDecompressSync(brotliCompressSync(data)));
    check(zstdDecompressSync(zstdCompressSync(data)));
    const compressed = await gzip(move(data), opts);
    check(await gunzip(move(compressed)));
    stdout().write("round trips\n");
    opts.level = 10;
    try {
        const empty: uint8[] = [];
        const ignored = await gzip(move(empty), opts);
    } catch (error) {
        if (!error.message.startsWith("ERR_OUT_OF_RANGE")) throw move(error);
        stdout().write("range\n");
    }
}
