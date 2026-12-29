import { startsWith } from "common:text";
import {
    brotliCompress,
    brotliDecompress,
    BrotliOptions,
    crc32,
    deflate,
    deflateRaw,
    gunzip,
    gzip,
    inflate,
    inflateRaw,
    unzip,
    ZlibOptions,
    zstdCompress,
    zstdDecompress,
    ZstdOptions
} from "node:zlib";
import { stdout } from "node:process";

function check(data: owned<uint8[]>, label: string): void {
    if (data.len() !== 4 || data[0] !== 0 || data[1] !== 127 || data[2] !== 128 || data[3] !== 255) {
        throw new Error(label);
    }
}

function checkCrc32(): void {
    const data: uint8[] = [0, 127, 128, 255];
    const seeded: uint32 = 3562446890;
    if (crc32(data) !== 1751680951 || crc32(data, 123) !== seeded) throw new Error("seeded checksum");
    const empty: uint8[] = [];
    if (crc32(empty, 0) !== 0) {
        throw new Error("crc32");
    }
}

async function checkBrotli(): Task<void> {
    const options = new BrotliOptions();
    const data1: uint8[] = [0, 127, 128, 255];
    const compressed1 = await brotliCompress(move(data1));
    check(await brotliDecompress(move(compressed1)), "brotli default");
    const data2: uint8[] = [0, 127, 128, 255];
    const compressed2 = await brotliCompress(move(data2), options);
    check(await brotliDecompress(move(compressed2), options), "brotli options");
}

async function checkZstd(): Task<void> {
    const options = new ZstdOptions();
    const data1: uint8[] = [0, 127, 128, 255];
    const compressed1 = await zstdCompress(move(data1));
    check(await zstdDecompress(move(compressed1)), "zstd default");
    const data2: uint8[] = [0, 127, 128, 255];
    const compressed2 = await zstdCompress(move(data2), options);
    check(await zstdDecompress(move(compressed2), options), "zstd options");
}

async function checkZlib(): Task<void> {
    const options = new ZlibOptions();
    const data1: uint8[] = [0, 127, 128, 255];
    const compressed1 = await gzip(move(data1));
    check(await gunzip(move(compressed1), options), "gzip options");
    const data2: uint8[] = [0, 127, 128, 255];
    const compressed2 = await gzip(move(data2));
    check(await unzip(move(compressed2)), "unzip default");
    const data3: uint8[] = [0, 127, 128, 255];
    const compressed3 = await gzip(move(data3));
    check(await unzip(move(compressed3), options), "unzip options");
    const data4: uint8[] = [0, 127, 128, 255];
    const compressed4 = await deflate(move(data4));
    check(await inflate(move(compressed4)), "inflate default");
    const data5: uint8[] = [0, 127, 128, 255];
    const compressed5 = await deflate(move(data5));
    check(await inflate(move(compressed5), options), "inflate options");
    const data6: uint8[] = [0, 127, 128, 255];
    const compressed6 = await deflateRaw(move(data6));
    check(await inflateRaw(move(compressed6)), "deflateRaw default");
    const data7: uint8[] = [0, 127, 128, 255];
    const compressed7 = await deflateRaw(move(data7), options);
    check(await inflateRaw(move(compressed7), options), "deflateRaw options");
}

export async function main(): Task<void> {
    const bytes: uint8[] = [1, 2, 3, 4];
    const bad = gunzip(move(bytes));
    try {
        await move(bad);
        throw new Error("malformed gzip");
    } catch (error) {
        if (!error.message.startsWith("Z_DATA_ERROR:")) throw move(error);
    }
    checkCrc32();
    await checkBrotli();
    await checkZstd();
    await checkZlib();
    stdout().write("taskpack ok\n");
}
