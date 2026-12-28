import { BrotliOptions, ZlibOptions, ZstdOptions, brotliCompressSync, brotliDecompressSync, deflateRawSync, deflateSync, inflateRawSync, unzipSync, zstdCompressSync, zstdDecompressSync } from "node:zlib";
import { stdout } from "node:process";

function check(data: Slice<uint8>, message: string): void {
    if (data.count !== 4 || data[0] !== 0 || data[1] !== 127 || data[2] !== 128 || data[3] !== 255) {
        throw new Error(message);
    }
}

function checkCompressed(data: Slice<uint8>, message: string): void {
    if (data.count === 0) {
        throw new Error(message);
    }
}

function checkDefaults(): void {
    const zlib: ZlibOptions = new ZlibOptions();
    if (zlib.level !== null || zlib.strategy !== null || zlib.windowBits !== null || zlib.memLevel !== null || zlib.chunkSize !== null || zlib.finishFlush !== null || zlib.flush !== null || zlib.dictionary !== null || zlib.maxOutputLength !== null) {
        throw new Error("zlib defaults");
    }
    const brotli: BrotliOptions = new BrotliOptions();
    if (brotli.quality !== null || brotli.windowBits !== null || brotli.mode !== null || brotli.chunkSize !== null || brotli.maxOutputLength !== null) {
        throw new Error("brotli defaults");
    }
    const zstd: ZstdOptions = new ZstdOptions();
    if (zstd.level !== null || zstd.chunkSize !== null || zstd.maxOutputLength !== null) {
        throw new Error("zstd defaults");
    }
}

function zlibOptions(): ZlibOptions {
    let options: ZlibOptions = new ZlibOptions();
    options.strategy = "default";
    options.windowBits = 15;
    options.memLevel = 8;
    options.chunkSize = 1024;
    options.finishFlush = 4;
    options.flush = 0;
    options.maxOutputLength = 1024;
    return move(options);
}

function brotliOptions(): BrotliOptions {
    let options: BrotliOptions = new BrotliOptions();
    options.quality = 5;
    options.windowBits = 22;
    options.mode = "generic";
    options.chunkSize = 1024;
    options.maxOutputLength = 1024;
    return move(options);
}

function zstdOptions(): ZstdOptions {
    let options: ZstdOptions = new ZstdOptions();
    options.level = 3;
    options.chunkSize = 1024;
    options.maxOutputLength = 1024;
    return move(options);
}

function checkZlib(data: Slice<uint8>): void {
    const options: ZlibOptions = zlibOptions();
    const rawDefault: uint8[] = deflateRawSync(data);
    checkCompressed(rawDefault, "raw default empty");
    check(inflateRawSync(rawDefault), "raw default");
    const rawOptions: uint8[] = deflateRawSync(data, options);
    checkCompressed(rawOptions, "raw options empty");
    check(inflateRawSync(rawOptions, options), "raw options");
    const deflateDefault: uint8[] = deflateSync(data);
    checkCompressed(deflateDefault, "deflate default empty");
    check(unzipSync(deflateDefault), "deflate default");
    const deflateOptions: uint8[] = deflateSync(data, options);
    checkCompressed(deflateOptions, "deflate options empty");
    check(unzipSync(deflateOptions, options), "deflate options");
}

function checkBrotli(data: Slice<uint8>): void {
    const options: BrotliOptions = brotliOptions();
    const brotliDefault: uint8[] = brotliCompressSync(data);
    checkCompressed(brotliDefault, "brotli default empty");
    check(brotliDecompressSync(brotliDefault), "brotli default");
    const brotliOptionsData: uint8[] = brotliCompressSync(data, options);
    checkCompressed(brotliOptionsData, "brotli options empty");
    let decoder = new BrotliOptions();
    decoder.maxOutputLength = 1024;
    check(brotliDecompressSync(brotliOptionsData, decoder), "brotli options");
}

function checkZstd(data: Slice<uint8>): void {
    const options: ZstdOptions = zstdOptions();
    const zstdDefault: uint8[] = zstdCompressSync(data);
    checkCompressed(zstdDefault, "zstd default empty");
    check(zstdDecompressSync(zstdDefault), "zstd default");
    const zstdOptionsData: uint8[] = zstdCompressSync(data, options);
    checkCompressed(zstdOptionsData, "zstd options empty");
    let decoder = new ZstdOptions();
    decoder.maxOutputLength = 1024;
    check(zstdDecompressSync(zstdOptionsData, decoder), "zstd options");
}

export function main(): void {
    checkDefaults();
    const data: uint8[] = [0, 127, 128, 255];
    checkZlib(data);
    checkBrotli(data);
    checkZstd(data);
    stdout().write("syncpack ok\n");
}
