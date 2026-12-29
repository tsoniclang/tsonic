import { startsWith } from "common:text";
import {
    createDeflate,
    createDeflateRaw,
    createGunzip,
    createGzip,
    createInflate,
    createInflateRaw,
    ZlibOptions
} from "node:zlib";
import { Transform } from "node:stream";
import { stdout } from "node:process";

function expectChunkRange(kind: string, options: ZlibOptions): void {
    let created: Transform | null = null;
    let rejected: boolean = false;
    try {
        if (kind === "deflate") created = createDeflate(options);
        else if (kind === "deflateRaw") created = createDeflateRaw(options);
        else if (kind === "gunzip") created = createGunzip(options);
        else if (kind === "gzip") created = createGzip(options);
        else if (kind === "inflate") created = createInflate(options);
        else if (kind === "inflateRaw") created = createInflateRaw(options);
        else throw new Error("unknown factory");
    } catch (error) {
        rejected = true;
        if (error.message !== "ERR_OUT_OF_RANGE: The chunk size must be at least 64") {
            throw new Error("wrong range error");
        }
    }
    if (created !== null) throw new Error("chunkSize 1 accepted");
    if (!rejected) throw new Error("chunkSize 1 not rejected");
}

export function main(): void {
    let options: ZlibOptions = new ZlibOptions();
    options.chunkSize = 1;
    expectChunkRange("deflate", options);
    expectChunkRange("deflateRaw", options);
    expectChunkRange("gunzip", options);
    expectChunkRange("gzip", options);
    expectChunkRange("inflate", options);
    expectChunkRange("inflateRaw", options);

    options.chunkSize = 256;
    options.windowBits = 1;
    try {
        const invalid = createGzip(options);
        invalid.close();
        throw new Error("invalid windowBits");
    } catch (error) {
        if (!error.message.startsWith("ERR_OUT_OF_RANGE:")) throw move(error);
    }
    stdout().write("zlib chunk-size ok\n");
}
