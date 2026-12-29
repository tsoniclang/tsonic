import { Transform } from "./stream";
import { NativeOptions } from "./zlib/options";
import { compress, compressSync, createTransform } from "./zlib/native";
import { crc32 as updateCrc } from "common:compression/checksum";

export class ZlibOptions {
    level: int32 | null;
    strategy: string | null;
    windowBits: int32 | null;
    memLevel: int32 | null;
    chunkSize: uint32 | null;
    finishFlush: int32 | null;
    flush: int32 | null;
    dictionary: uint8[] | null;
    maxOutputLength: int64 | null;

    constructor() {
        this.level = null;
        this.strategy = null;
        this.windowBits = null;
        this.memLevel = null;
        this.chunkSize = null;
        this.finishFlush = null;
        this.flush = null;
        this.dictionary = null;
        this.maxOutputLength = null;
    }
}

export class BrotliOptions {
    quality: int32 | null;
    windowBits: int32 | null;
    mode: string | null;
    chunkSize: uint32 | null;
    maxOutputLength: int64 | null;

    constructor() {
        this.quality = null;
        this.windowBits = null;
        this.mode = null;
        this.chunkSize = null;
        this.maxOutputLength = null;
    }
}

export class ZstdOptions {
    level: int32 | null;
    chunkSize: uint32 | null;
    maxOutputLength: int64 | null;

    constructor() {
        this.level = null;
        this.chunkSize = null;
        this.maxOutputLength = null;
    }
}

export function gzipSync(data: Slice<uint8>): uint8[] {
    return gzipSync(data, new ZlibOptions());
}

export function gzipSync(data: Slice<uint8>, options: ZlibOptions): uint8[] {
    return syncZlib("gzip", data, options);
}

export function gunzipSync(data: Slice<uint8>): uint8[] {
    return gunzipSync(data, new ZlibOptions());
}

export function gunzipSync(data: Slice<uint8>, options: ZlibOptions): uint8[] {
    return syncZlib("gunzip", data, options);
}

export function deflateSync(data: Slice<uint8>): uint8[] {
    return deflateSync(data, new ZlibOptions());
}

export function deflateSync(data: Slice<uint8>, options: ZlibOptions): uint8[] {
    return syncZlib("deflate", data, options);
}

export function inflateSync(data: Slice<uint8>): uint8[] {
    return inflateSync(data, new ZlibOptions());
}

export function inflateSync(data: Slice<uint8>, options: ZlibOptions): uint8[] {
    return syncZlib("inflate", data, options);
}

export function deflateRawSync(data: Slice<uint8>): uint8[] {
    return deflateRawSync(data, new ZlibOptions());
}

export function deflateRawSync(data: Slice<uint8>, options: ZlibOptions): uint8[] {
    return syncZlib("deflateRaw", data, options);
}

export function inflateRawSync(data: Slice<uint8>): uint8[] {
    return inflateRawSync(data, new ZlibOptions());
}

export function inflateRawSync(data: Slice<uint8>, options: ZlibOptions): uint8[] {
    return syncZlib("inflateRaw", data, options);
}

export function unzipSync(data: Slice<uint8>): uint8[] {
    return unzipSync(data, new ZlibOptions());
}

export function unzipSync(data: Slice<uint8>, options: ZlibOptions): uint8[] {
    return syncZlib("unzip", data, options);
}

export function brotliCompressSync(data: Slice<uint8>): uint8[] {
    return brotliCompressSync(data, new BrotliOptions());
}

export function brotliCompressSync(data: Slice<uint8>, options: BrotliOptions): uint8[] {
    return syncBrotli("brotliCompress", data, options);
}

export function brotliDecompressSync(data: Slice<uint8>): uint8[] {
    return brotliDecompressSync(data, new BrotliOptions());
}

export function brotliDecompressSync(data: Slice<uint8>, options: BrotliOptions): uint8[] {
    return syncBrotli("brotliDecompress", data, options);
}

export function zstdCompressSync(data: Slice<uint8>): uint8[] {
    return zstdCompressSync(data, new ZstdOptions());
}

export function zstdCompressSync(data: Slice<uint8>, options: ZstdOptions): uint8[] {
    return syncZstd("zstdCompress", data, options);
}

export function zstdDecompressSync(data: Slice<uint8>): uint8[] {
    return zstdDecompressSync(data, new ZstdOptions());
}

export function zstdDecompressSync(data: Slice<uint8>, options: ZstdOptions): uint8[] {
    return syncZstd("zstdDecompress", data, options);
}

export function gzip(data: owned<uint8[]>): Task<uint8[]> {
    return gzip(move(data), new ZlibOptions());
}

export function gzip(data: owned<uint8[]>, options: ZlibOptions): Task<uint8[]> {
    return taskZlib("gzip", move(data), options);
}

export function gunzip(data: owned<uint8[]>): Task<uint8[]> {
    return gunzip(move(data), new ZlibOptions());
}

export function gunzip(data: owned<uint8[]>, options: ZlibOptions): Task<uint8[]> {
    return taskZlib("gunzip", move(data), options);
}

export function deflate(data: owned<uint8[]>): Task<uint8[]> {
    return deflate(move(data), new ZlibOptions());
}

export function deflate(data: owned<uint8[]>, options: ZlibOptions): Task<uint8[]> {
    return taskZlib("deflate", move(data), options);
}

export function inflate(data: owned<uint8[]>): Task<uint8[]> {
    return inflate(move(data), new ZlibOptions());
}

export function inflate(data: owned<uint8[]>, options: ZlibOptions): Task<uint8[]> {
    return taskZlib("inflate", move(data), options);
}

export function deflateRaw(data: owned<uint8[]>): Task<uint8[]> {
    return deflateRaw(move(data), new ZlibOptions());
}

export function deflateRaw(data: owned<uint8[]>, options: ZlibOptions): Task<uint8[]> {
    return taskZlib("deflateRaw", move(data), options);
}

export function inflateRaw(data: owned<uint8[]>): Task<uint8[]> {
    return inflateRaw(move(data), new ZlibOptions());
}

export function inflateRaw(data: owned<uint8[]>, options: ZlibOptions): Task<uint8[]> {
    return taskZlib("inflateRaw", move(data), options);
}

export function unzip(data: owned<uint8[]>): Task<uint8[]> {
    return unzip(move(data), new ZlibOptions());
}

export function unzip(data: owned<uint8[]>, options: ZlibOptions): Task<uint8[]> {
    return taskZlib("unzip", move(data), options);
}

export function brotliCompress(data: owned<uint8[]>): Task<uint8[]> {
    return brotliCompress(move(data), new BrotliOptions());
}

export function brotliCompress(data: owned<uint8[]>, options: BrotliOptions): Task<uint8[]> {
    return taskBrotli("brotliCompress", move(data), options);
}

export function brotliDecompress(data: owned<uint8[]>): Task<uint8[]> {
    return brotliDecompress(move(data), new BrotliOptions());
}

export function brotliDecompress(data: owned<uint8[]>, options: BrotliOptions): Task<uint8[]> {
    return taskBrotli("brotliDecompress", move(data), options);
}

export function zstdCompress(data: owned<uint8[]>): Task<uint8[]> {
    return zstdCompress(move(data), new ZstdOptions());
}

export function zstdCompress(data: owned<uint8[]>, options: ZstdOptions): Task<uint8[]> {
    return taskZstd("zstdCompress", move(data), options);
}

export function zstdDecompress(data: owned<uint8[]>): Task<uint8[]> {
    return zstdDecompress(move(data), new ZstdOptions());
}

export function zstdDecompress(data: owned<uint8[]>, options: ZstdOptions): Task<uint8[]> {
    return taskZstd("zstdDecompress", move(data), options);
}

export function createGzip(options: ZlibOptions): Transform {
    return streamZlib("gzip", options);
}

export function createGzip(): Transform {
    return createGzip(new ZlibOptions());
}

export function createGunzip(options: ZlibOptions): Transform {
    return streamZlib("gunzip", options);
}

export function createGunzip(): Transform {
    return createGunzip(new ZlibOptions());
}

export function createDeflate(options: ZlibOptions): Transform {
    return streamZlib("deflate", options);
}

export function createDeflate(): Transform {
    return createDeflate(new ZlibOptions());
}

export function createInflate(options: ZlibOptions): Transform {
    return streamZlib("inflate", options);
}

export function createInflate(): Transform {
    return createInflate(new ZlibOptions());
}

export function createDeflateRaw(options: ZlibOptions): Transform {
    return streamZlib("deflateRaw", options);
}

export function createDeflateRaw(): Transform {
    return createDeflateRaw(new ZlibOptions());
}

export function createInflateRaw(options: ZlibOptions): Transform {
    return streamZlib("inflateRaw", options);
}

export function createInflateRaw(): Transform {
    return createInflateRaw(new ZlibOptions());
}

export function createUnzip(options: ZlibOptions): Transform {
    return streamZlib("unzip", options);
}

export function createUnzip(): Transform {
    return createUnzip(new ZlibOptions());
}

export function createBrotliCompress(options: BrotliOptions): Transform {
    return streamBrotli("brotliCompress", options);
}

export function createBrotliCompress(): Transform {
    return createBrotliCompress(new BrotliOptions());
}

export function createBrotliDecompress(options: BrotliOptions): Transform {
    return streamBrotli("brotliDecompress", options);
}

export function createBrotliDecompress(): Transform {
    return createBrotliDecompress(new BrotliOptions());
}

export function createZstdCompress(options: ZstdOptions): Transform {
    return streamZstd("zstdCompress", options);
}

export function createZstdCompress(): Transform {
    return createZstdCompress(new ZstdOptions());
}

export function createZstdDecompress(options: ZstdOptions): Transform {
    return streamZstd("zstdDecompress", options);
}

export function createZstdDecompress(): Transform {
    return createZstdDecompress(new ZstdOptions());
}

export function crc32(data: Slice<uint8>): uint32 {
    return updateCrc(data, 0);
}

export function crc32(data: Slice<uint8>, value: uint32): uint32 {
    return updateCrc(data, value);
}

function copyDictionary(source: uint8[] | null): uint8[] {
    if (source === null) {
        return [];
    }
    return [...source];
}

function strategyCode(value: string | null): int32 | null {
    if (value === null) {
        return null;
    }
    if (value === "default") {
        return 0;
    }
    if (value === "filtered") {
        return 1;
    }
    if (value === "huffmanOnly") {
        return 2;
    }
    if (value === "rle") {
        return 3;
    }
    if (value === "fixed") {
        return 4;
    }
    throw new Error("ERR_INVALID_ARG_VALUE: The strategy must be default, filtered, huffmanOnly, rle or fixed");
}

function brotliModeCode(value: string | null): int32 | null {
    if (value === null) {
        return null;
    }
    if (value === "generic") {
        return 0;
    }
    if (value === "text") {
        return 1;
    }
    if (value === "font") {
        return 2;
    }
    throw new Error("ERR_INVALID_ARG_VALUE: The mode must be generic, text or font");
}

function checkChunkSize(value: uint32 | null): void {
    if (value !== null && value < 64) {
        throw new Error("ERR_OUT_OF_RANGE: The chunk size must be at least 64");
    }
}

function checkMaxOutputLength(value: int64 | null): void {
    if (value === null) {
        return;
    }
    if (value < 0) {
        throw new Error("ERR_OUT_OF_RANGE: The max output length cannot be negative");
    }
}

function nativeZlibOptions(options: ZlibOptions): NativeOptions {
    if (options.level !== null && (options.level < -1 || options.level > 9)) {
        throw new Error("ERR_OUT_OF_RANGE: The compression level must be between -1 and 9");
    }
    const strategy: int32 | null = strategyCode(options.strategy);
    checkChunkSize(options.chunkSize);
    checkMaxOutputLength(options.maxOutputLength);
    return {
        level: options.level,
        strategy: strategy,
        windowBits: options.windowBits,
        memLevel: options.memLevel,
        quality: null,
        mode: null,
        chunkSize: options.chunkSize,
        finishFlush: options.finishFlush,
        flush: options.flush,
        maxOutputLength: options.maxOutputLength,
    };
}

function nativeBrotliOptions(options: BrotliOptions): NativeOptions {
    if (options.quality !== null && (options.quality < 0 || options.quality > 11)) {
        throw new Error("ERR_OUT_OF_RANGE: The Brotli quality must be between 0 and 11");
    }
    const mode: int32 | null = brotliModeCode(options.mode);
    checkChunkSize(options.chunkSize);
    checkMaxOutputLength(options.maxOutputLength);
    return {
        level: null,
        strategy: null,
        windowBits: options.windowBits,
        memLevel: null,
        quality: options.quality,
        mode: mode,
        chunkSize: options.chunkSize,
        finishFlush: null,
        flush: null,
        maxOutputLength: options.maxOutputLength,
    };
}

function nativeZstdOptions(options: ZstdOptions): NativeOptions {
    if (options.level !== null && (options.level < -131072 || options.level > 22)) {
        throw new Error("ERR_OUT_OF_RANGE: The zstd level must be between -131072 and 22");
    }
    checkChunkSize(options.chunkSize);
    checkMaxOutputLength(options.maxOutputLength);
    return {
        level: options.level,
        strategy: null,
        windowBits: null,
        memLevel: null,
        quality: null,
        mode: null,
        chunkSize: options.chunkSize,
        finishFlush: null,
        flush: null,
        maxOutputLength: options.maxOutputLength,
    };
}

function syncZlib(method: string, data: Slice<uint8>, options: ZlibOptions): uint8[] {
    const native: NativeOptions = nativeZlibOptions(options);
    if (options.dictionary === null) {
        let empty: uint8[] = [];
        return compressSync(method, data, move(native), false, empty);
    }
    return compressSync(method, data, move(native), true, options.dictionary);
}

function syncBrotli(method: string, data: Slice<uint8>, options: BrotliOptions): uint8[] {
    const native: NativeOptions = nativeBrotliOptions(options);
    let empty: uint8[] = [];
    return compressSync(method, data, move(native), false, empty);
}

function syncZstd(method: string, data: Slice<uint8>, options: ZstdOptions): uint8[] {
    const native: NativeOptions = nativeZstdOptions(options);
    let empty: uint8[] = [];
    return compressSync(method, data, move(native), false, empty);
}

async function taskZlib(method: string, data: owned<uint8[]>, options: ZlibOptions): Task<uint8[]> {
    const native = nativeZlibOptions(options);
    const dictionary = copyDictionary(options.dictionary);
    const result = await compress(method, move(data), move(native), options.dictionary !== null, move(dictionary));
    return move(result);
}

function streamZlib(method: string, options: ZlibOptions): Transform {
    const native: NativeOptions = nativeZlibOptions(options);
    const hasDictionary: boolean = options.dictionary !== null;
    const dictionary: uint8[] = copyDictionary(options.dictionary);
    return createTransform(method, move(native), hasDictionary, move(dictionary));
}

async function taskBrotli(method: string, data: owned<uint8[]>, options: BrotliOptions): Task<uint8[]> {
    const native = nativeBrotliOptions(options);
    let empty: uint8[] = [];
    const result = await compress(method, move(data), move(native), false, move(empty));
    return move(result);
}

function streamBrotli(method: string, options: BrotliOptions): Transform {
    const native: NativeOptions = nativeBrotliOptions(options);
    let empty: uint8[] = [];
    return createTransform(method, move(native), false, move(empty));
}

async function taskZstd(method: string, data: owned<uint8[]>, options: ZstdOptions): Task<uint8[]> {
    const native = nativeZstdOptions(options);
    let empty: uint8[] = [];
    const result = await compress(method, move(data), move(native), false, move(empty));
    return move(result);
}

function streamZstd(method: string, options: ZstdOptions): Transform {
    const native: NativeOptions = nativeZstdOptions(options);
    let empty: uint8[] = [];
    return createTransform(method, move(native), false, move(empty));
}
