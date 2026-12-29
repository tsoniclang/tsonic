import { startsWith } from "common:text";
import { stdout } from "node:process";
import {
    BrotliOptions,
    ZlibOptions,
    ZstdOptions,
    brotliCompressSync,
    brotliDecompressSync,
    deflateSync,
    unzipSync,
    zstdCompressSync
} from "node:zlib";

function checkRoundtrip(data: Slice<uint8>, label: string): void {
    if (data.len() !== 3) throw new Error(label);
    if (data[0] !== 1 || data[1] !== 2 || data[2] !== 3) throw new Error(label);
}

function checkZlibStrategy(strategy: string): void {
    const input: uint8[] = [1, 2, 3];
    let options = new ZlibOptions();
    options.strategy = strategy;
    const compressed: uint8[] = deflateSync(input, options);
    const restored: uint8[] = unzipSync(compressed);
    checkRoundtrip(restored, "zlib strategy " + strategy);
}

function checkBrotliMode(mode: string): void {
    const input: uint8[] = [1, 2, 3];
    let options = new BrotliOptions();
    options.mode = mode;
    const compressed: uint8[] = brotliCompressSync(input, options);
    const restored: uint8[] = brotliDecompressSync(compressed);
    checkRoundtrip(restored, "brotli mode " + mode);
}

function expectDeflateRejects(options: ZlibOptions, prefix: string): void {
    const input: uint8[] = [1, 2, 3];
    try { deflateSync(input, options); }
    catch (error) {
        if (error.message.startsWith(prefix + ":")) return;
        throw move(error);
    }
    throw new Error("accepted " + prefix);
}

function expectBrotliRejects(options: BrotliOptions, prefix: string): void {
    const input: uint8[] = [1, 2, 3];
    try { brotliCompressSync(input, options); }
    catch (error) {
        if (error.message.startsWith(prefix + ":")) return;
        throw move(error);
    }
    throw new Error("accepted " + prefix);
}

function expectZstdRejects(options: ZstdOptions, prefix: string): void {
    const input: uint8[] = [1, 2, 3];
    try { zstdCompressSync(input, options); }
    catch (error) {
        if (error.message.startsWith(prefix + ":")) return;
        throw move(error);
    }
    throw new Error("accepted " + prefix);
}

export function main(): void {
    checkZlibStrategy("filtered");
    checkZlibStrategy("huffmanOnly");
    checkZlibStrategy("rle");
    checkZlibStrategy("fixed");
    checkBrotliMode("text");
    checkBrotliMode("font");

    let badStrategy = new ZlibOptions();
    badStrategy.strategy = "invalid";
    expectDeflateRejects(badStrategy, "ERR_INVALID_ARG_VALUE");

    let badMode = new BrotliOptions();
    badMode.mode = "invalid";
    expectBrotliRejects(badMode, "ERR_INVALID_ARG_VALUE");

    let badMaxOutput = new ZlibOptions();
    badMaxOutput.maxOutputLength = -1;
    expectDeflateRejects(badMaxOutput, "ERR_OUT_OF_RANGE");

    let badQuality = new BrotliOptions();
    badQuality.quality = 12;
    expectBrotliRejects(badQuality, "ERR_OUT_OF_RANGE");

    let badLevel = new ZstdOptions();
    badLevel.level = 23;
    expectZstdRejects(badLevel, "ERR_OUT_OF_RANGE");

    stdout().write("modes ok\n");
}
