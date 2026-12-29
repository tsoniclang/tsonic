import {
    BrotliOptions,
    ZlibOptions,
    ZstdOptions,
    brotliCompress,
    brotliCompressSync,
    brotliDecompress,
    brotliDecompressSync,
    crc32,
    createBrotliCompress,
    createBrotliDecompress,
    createDeflate,
    createDeflateRaw,
    createGunzip,
    createGzip,
    createInflate,
    createInflateRaw,
    createUnzip,
    createZstdCompress,
    createZstdDecompress,
    deflate,
    deflateRaw,
    deflateRawSync,
    deflateSync,
    gunzip,
    gunzipSync,
    gzip,
    gzipSync,
    inflate,
    inflateRaw,
    inflateRawSync,
    inflateSync,
    unzip,
    unzipSync,
    zstdCompress,
    zstdCompressSync,
    zstdDecompress,
    zstdDecompressSync,
} from "node:zlib";

export function main(): void {
    const data: uint8[] = [65, 66, 67];
    const packed = gzipSync(data.slice(0));
    const unpacked = gunzipSync(packed.slice(0));
    if (unpacked.len() !== 3 || unpacked[0] !== 65 || unpacked[2] !== 67) {
        throw new Error("gzip");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkBrotliOptionsFields(subject: BrotliOptions): void {
    observe(subject.quality);
    observe(subject.windowBits);
    observe(subject.mode);
    observe(subject.chunkSize);
    observe(subject.maxOutputLength);
}

function checkBrotliOptionsConstruction(): void {
    new BrotliOptions();
}

function checkZlibOptionsFields(subject: ZlibOptions): void {
    observe(subject.level);
    observe(subject.strategy);
    observe(subject.windowBits);
    observe(subject.memLevel);
    observe(subject.chunkSize);
    observe(subject.finishFlush);
    observe(subject.flush);
    observe(subject.dictionary);
    observe(subject.maxOutputLength);
}

function checkZlibOptionsConstruction(): void {
    new ZlibOptions();
}

function checkZstdOptionsFields(subject: ZstdOptions): void {
    observe(subject.level);
    observe(subject.chunkSize);
    observe(subject.maxOutputLength);
}

function checkZstdOptionsConstruction(): void {
    new ZstdOptions();
}
function checkBrotliCompress(data: owned<uint8[]>): void {
    brotliCompress(move(data));
}
function checkBrotliCompressSync(data: Slice<uint8>): void {
    brotliCompressSync(data);
}
function checkBrotliDecompress(data: owned<uint8[]>): void {
    brotliDecompress(move(data));
}
function checkBrotliDecompressSync(data: Slice<uint8>): void {
    brotliDecompressSync(data);
}
function checkCrc32(data: Slice<uint8>): void {
    crc32(data);
}
function checkCreateBrotliCompress(): void {
    createBrotliCompress();
}
function checkCreateBrotliDecompress(): void {
    createBrotliDecompress();
}
function checkCreateDeflate(): void {
    createDeflate();
}
function checkCreateDeflateRaw(): void {
    createDeflateRaw();
}
function checkCreateGunzip(): void {
    createGunzip();
}
function checkCreateGzip(): void {
    createGzip();
}
function checkCreateInflate(): void {
    createInflate();
}
function checkCreateInflateRaw(): void {
    createInflateRaw();
}
function checkCreateUnzip(): void {
    createUnzip();
}
function checkCreateZstdCompress(): void {
    createZstdCompress();
}
function checkCreateZstdDecompress(): void {
    createZstdDecompress();
}
function checkDeflate(data: owned<uint8[]>): void {
    deflate(move(data));
}
function checkDeflateRaw(data: owned<uint8[]>): void {
    deflateRaw(move(data));
}
function checkDeflateRawSync(data: Slice<uint8>): void {
    deflateRawSync(data);
}
function checkDeflateSync(data: Slice<uint8>): void {
    deflateSync(data);
}
function checkGunzip(data: owned<uint8[]>): void {
    gunzip(move(data));
}
function checkGunzipSync(data: Slice<uint8>): void {
    gunzipSync(data);
}
function checkGzip(data: owned<uint8[]>): void {
    gzip(move(data));
}
function checkGzipSync(data: Slice<uint8>): void {
    gzipSync(data);
}
function checkInflate(data: owned<uint8[]>): void {
    inflate(move(data));
}
function checkInflateRaw(data: owned<uint8[]>): void {
    inflateRaw(move(data));
}
function checkInflateRawSync(data: Slice<uint8>): void {
    inflateRawSync(data);
}
function checkInflateSync(data: Slice<uint8>): void {
    inflateSync(data);
}
function checkUnzip(data: owned<uint8[]>): void {
    unzip(move(data));
}
function checkUnzipSync(data: Slice<uint8>): void {
    unzipSync(data);
}
function checkZstdCompress(data: owned<uint8[]>): void {
    zstdCompress(move(data));
}
function checkZstdCompressSync(data: Slice<uint8>): void {
    zstdCompressSync(data);
}
function checkZstdDecompress(data: owned<uint8[]>): void {
    zstdDecompress(move(data));
}
function checkZstdDecompressSync(data: Slice<uint8>): void {
    zstdDecompressSync(data);
}
