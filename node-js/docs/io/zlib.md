# node:zlib

## node:zlib

```ts
export class ZlibOptions {
    constructor();
    level: int32 | null;
    strategy: string | null;
    windowBits: int32 | null;
    memLevel: int32 | null;
    chunkSize: uint32 | null;
    finishFlush: int32 | null;
    flush: int32 | null;
    dictionary: uint8[] | null;
    maxOutputLength: int64 | null;
}

export class BrotliOptions {
    constructor();
    quality: int32 | null;
    windowBits: int32 | null;
    mode: string | null;
    chunkSize: uint32 | null;
    maxOutputLength: int64 | null;
}

export class ZstdOptions {
    constructor();
    level: int32 | null;
    chunkSize: uint32 | null;
    maxOutputLength: int64 | null;
}

export function gzipSync(data: Slice<uint8>, options: ZlibOptions): uint8[];
export function gzipSync(data: Slice<uint8>): uint8[];
export function gunzipSync(data: Slice<uint8>, options: ZlibOptions): uint8[];
export function gunzipSync(data: Slice<uint8>): uint8[];
export function deflateSync(data: Slice<uint8>, options: ZlibOptions): uint8[];
export function deflateSync(data: Slice<uint8>): uint8[];
export function inflateSync(data: Slice<uint8>, options: ZlibOptions): uint8[];
export function inflateSync(data: Slice<uint8>): uint8[];
export function deflateRawSync(data: Slice<uint8>, options: ZlibOptions): uint8[];
export function deflateRawSync(data: Slice<uint8>): uint8[];
export function inflateRawSync(data: Slice<uint8>, options: ZlibOptions): uint8[];
export function inflateRawSync(data: Slice<uint8>): uint8[];
export function unzipSync(data: Slice<uint8>, options: ZlibOptions): uint8[];
export function unzipSync(data: Slice<uint8>): uint8[];
export function brotliCompressSync(data: Slice<uint8>, options: BrotliOptions): uint8[];
export function brotliCompressSync(data: Slice<uint8>): uint8[];
export function brotliDecompressSync(data: Slice<uint8>, options: BrotliOptions): uint8[];
export function brotliDecompressSync(data: Slice<uint8>): uint8[];
export function zstdCompressSync(data: Slice<uint8>, options: ZstdOptions): uint8[];
export function zstdCompressSync(data: Slice<uint8>): uint8[];
export function zstdDecompressSync(data: Slice<uint8>, options: ZstdOptions): uint8[];
export function zstdDecompressSync(data: Slice<uint8>): uint8[];

export function gzip(data: owned<uint8[]>, options: ZlibOptions): Task<uint8[]>;
export function gzip(data: owned<uint8[]>): Task<uint8[]>;
export function gunzip(data: owned<uint8[]>, options: ZlibOptions): Task<uint8[]>;
export function gunzip(data: owned<uint8[]>): Task<uint8[]>;
export function deflate(data: owned<uint8[]>, options: ZlibOptions): Task<uint8[]>;
export function deflate(data: owned<uint8[]>): Task<uint8[]>;
export function inflate(data: owned<uint8[]>, options: ZlibOptions): Task<uint8[]>;
export function inflate(data: owned<uint8[]>): Task<uint8[]>;
export function deflateRaw(data: owned<uint8[]>, options: ZlibOptions): Task<uint8[]>;
export function deflateRaw(data: owned<uint8[]>): Task<uint8[]>;
export function inflateRaw(data: owned<uint8[]>, options: ZlibOptions): Task<uint8[]>;
export function inflateRaw(data: owned<uint8[]>): Task<uint8[]>;
export function unzip(data: owned<uint8[]>, options: ZlibOptions): Task<uint8[]>;
export function unzip(data: owned<uint8[]>): Task<uint8[]>;
export function brotliCompress(data: owned<uint8[]>, options: BrotliOptions): Task<uint8[]>;
export function brotliCompress(data: owned<uint8[]>): Task<uint8[]>;
export function brotliDecompress(data: owned<uint8[]>, options: BrotliOptions): Task<uint8[]>;
export function brotliDecompress(data: owned<uint8[]>): Task<uint8[]>;
export function zstdCompress(data: owned<uint8[]>, options: ZstdOptions): Task<uint8[]>;
export function zstdCompress(data: owned<uint8[]>): Task<uint8[]>;
export function zstdDecompress(data: owned<uint8[]>, options: ZstdOptions): Task<uint8[]>;
export function zstdDecompress(data: owned<uint8[]>): Task<uint8[]>;

export function createGzip(options: ZlibOptions): Transform;
export function createGzip(): Transform;
export function createGunzip(options: ZlibOptions): Transform;
export function createGunzip(): Transform;
export function createDeflate(options: ZlibOptions): Transform;
export function createDeflate(): Transform;
export function createInflate(options: ZlibOptions): Transform;
export function createInflate(): Transform;
export function createDeflateRaw(options: ZlibOptions): Transform;
export function createDeflateRaw(): Transform;
export function createInflateRaw(options: ZlibOptions): Transform;
export function createInflateRaw(): Transform;
export function createUnzip(options: ZlibOptions): Transform;
export function createUnzip(): Transform;
export function createBrotliCompress(options: BrotliOptions): Transform;
export function createBrotliCompress(): Transform;
export function createBrotliDecompress(options: BrotliOptions): Transform;
export function createBrotliDecompress(): Transform;
export function createZstdCompress(options: ZstdOptions): Transform;
export function createZstdCompress(): Transform;
export function createZstdDecompress(options: ZstdOptions): Transform;
export function createZstdDecompress(): Transform;
export function crc32(data: Slice<uint8>): uint32;
export function crc32(data: Slice<uint8>, value: uint32): uint32;
```

**Behavior.** Sync functions take a borrowed slice and return a fresh `uint8[]`; async functions take owned input kept until the native callback settles and return `Task<uint8[]>`; no error is thrown at the call. Async functions take options by value for the call and copy any option array (such as `dictionary`) into owned bytes before waiting, so no caller option or slice is borrowed across an await. Streams return the shared `node:stream` `Transform` handle (via the internal stream factory) over one private native zlib stream, with the same `read/write/end/close` contract; `close` destroys the native stream. `createGunzip`/`createInflate`/`createUnzip` fail a pending or later `write`/`end`/`read` task with Node's zlib error code. `ZlibOptions.strategy` is one of `"default"`, `"filtered"`, `"huffmanOnly"`, `"rle"`, `"fixed"`; another string is `ERR_INVALID_ARG_VALUE`. `BrotliOptions.mode` is `"generic"`, `"text"` or `"font"`. `level` is `-1..9` for zlib/deflate or `-131072..22` for zstd. Brotli `quality` is `0..11`; out of range is `ERR_OUT_OF_RANGE`. `dictionary` is copied into owned bytes for the task or borrowed only for the synchronous call. `chunkSize` must be at least 64; `maxOutputLength` bounds the result and overflow fails with `ERR_BUFFER_TOO_LARGE`. `crc32` is the standard IEEE CRC-32; with `value` it continues that checksum.

**Ownership and handles.** No native zlib stream, handle id or platform type crosses the module boundary; the only returned handle is `Transform` from `node:stream`. Sync results are owned by the caller; async inputs belong to the task even if the caller stops awaiting. Streams do not share a native object with another public handle. Every error is in the returned task for async functions and thrown as `Error` for sync functions and stream creation option validation.

**Shared source.** `src/zlib.ts` checks and converts public options into the
numeric record in `src/zlib/options.ts`. Each target supplies
`src/zlib/native.ts` with synchronous calls, tasks, transform creation
and the checksum. The common files do not name a native stream type.

**JavaScript implementation.** The task validates its options and copies an optional dictionary before
its first wait. Stream creation does both during the synchronous call.
Only a synchronous operation may borrow the caller's dictionary. The described
Node routines take Node-specific option objects and return buffers or streams.
The adapter in `src/zlib/native-host.js` builds those objects and transfers the fresh
synchronous or callback result directly to the target's byte view. It selects the matching synchronous, callback or stream routine after
checking the codec name. A callback completes the promise returned by
`compress`. The shared target converts the promise to a task. The private
stream factory wraps the result of `createStream` in a `Transform`.
`crc32Native` takes bytes and an unsigned 32-bit seed. These are the full
domain of Node's synchronous operation, which cannot reject either input.
Compression and decompression use `src/events/transport.mjs` to preserve
coded errors. Check malformed data at await and invalid stream settings.
`src/zlib/native-host.d.ts` declares retention of the owned byte arrays during
asynchronous work. All operations run on the program thread. Importing the
module opens no files and starts no work.

**Omissions.**
- `constants`: the numeric zlib/Brotli/zstd constant table is not exported as a platform object; `ZlibOptions.strategy` and `BrotliOptions.mode` use fixed strings and levels use exact integer ranges.
- `inflateSync` with `info: true`, `params` for Brotli, `finishFlush`/`flush` float values beyond documented int32: these change the result shape or use platform constant objects; `info` returns `{ buffer, engine }` where `engine` is a platform handle and is omitted.
- Callback forms `gzip(data, callback)`, `gunzip(data, callback)` and event-style zlib streams: replaced by `Task<uint8[]>` and the shared `Transform` wrapper; callback overloads would duplicate ownership and error delivery.
- `ZlibBase`, `Gzip`, `Gunzip`, `Deflate`, `Inflate`, `BrotliCompress` subclass types and `zlib.createZstd*` options from newer Node not in `@types/node` 25.9.1: no platform classes in the form; zstd is included only through `ZstdOptions`/functions present in the installed declarations.
- The shared options take a nonnegative int64 output bound. Node applies its own buffer limit after conversion at the JavaScript boundary. Mojo also checks that a complete result will fit in a list.

### Tests

Exercise synchronous and task gzip
round trips, raw deflate, unzip, Brotli, zstd when available and CRC-32.
Check each named strategy and mode with a byte round trip, invalid data, levels, strategy, maximum output length, pipeline
delivery, stream failures in tasks and byte ownership through completion.
`pipeline.ts` closes a gunzip transform after its first output
and checks that the pending write fails with `ERR_STREAM_PREMATURE_CLOSE`.

The synchronous, task and streaming decoders ignore trailing bytes
after a complete Brotli or Zstandard stream. Zstandard continues
across concatenated frames and skips skippable frames.

### Files of zlib

- `contract/cases/zlib/modes.out`, `contract/cases/zlib/modes.ts`
- `contract/cases/zlib/chunk-size.out`, `contract/cases/zlib/chunk-size.ts`
- `contract/cases/zlib/codecs.out`, `contract/cases/zlib/codecs.ts`
- `contract/cases/zlib/dictionary.out`, `contract/cases/zlib/dictionary.ts`
- `contract/cases/zlib/parameters.out`, `contract/cases/zlib/parameters.ts`
- `contract/cases/zlib/pipeline.out`, `contract/cases/zlib/pipeline.ts`
- `contract/cases/zlib/trailing.out`, `contract/cases/zlib/trailing.ts`
- `contract/cases/zlib/tasks.out`, `contract/cases/zlib/tasks.ts`
- `src/zlib.ts`, `src/zlib/options.ts`
- `src/zlib/native.ts`, `src/zlib/native-host.js`, `src/zlib/native-host.d.ts`
