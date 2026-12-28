# Scope

These are the implemented declarations. [The design](HLD.md) links the module contracts and explains exclusions.

[Network modules](scope/net.md) include DNS, TCP, UDP, TLS and HTTP.

## node:path

    export class ParsedPath { constructor(root: string, dir: string, base: string, ext: string, name: string); readonly root: string; readonly dir: string; readonly base: string; readonly ext: string; readonly name: string }
    export function basename(path: string): string;
    export function basename(path: string, suffix: string): string;
    export function delimiter(): string;
    export function dirname(path: string): string;
    export function extname(path: string): string;
    export function format(path: ParsedPath): string;
    export function isAbsolute(path: string): boolean;
    export function join(...parts: Slice<string>): string;
    export function matchesGlob(path: string, pattern: string): boolean;
    export function normalize(path: string): string;
    export function parse(path: string): ParsedPath;
    export function relative(from: string, to: string): string;
    export function resolve(...parts: Slice<string>): string;
    export function sep(): string;
    export function toNamespacedPath(path: string): string;

## node:path/posix

    export class ParsedPath { constructor(root: string, dir: string, base: string, ext: string, name: string); readonly root: string; readonly dir: string; readonly base: string; readonly ext: string; readonly name: string }
    export function basename(path: string): string;
    export function basename(path: string, suffix: string): string;
    export function delimiter(): string;
    export function dirname(path: string): string;
    export function extname(path: string): string;
    export function format(path: ParsedPath): string;
    export function isAbsolute(path: string): boolean;
    export function join(...parts: Slice<string>): string;
    export function matchesGlob(path: string, pattern: string): boolean;
    export function normalize(path: string): string;
    export function parse(path: string): ParsedPath;
    export function relative(from: string, to: string): string;
    export function resolve(...parts: Slice<string>): string;
    export function sep(): string;
    export function toNamespacedPath(path: string): string;

## node:path/win32

    export class ParsedPath { constructor(root: string, dir: string, base: string, ext: string, name: string); readonly root: string; readonly dir: string; readonly base: string; readonly ext: string; readonly name: string }
    export function basename(path: string): string;
    export function basename(path: string, suffix: string): string;
    export function delimiter(): string;
    export function dirname(path: string): string;
    export function extname(path: string): string;
    export function format(path: ParsedPath): string;
    export function isAbsolute(path: string): boolean;
    export function join(...parts: Slice<string>): string;
    export function matchesGlob(path: string, pattern: string): boolean;
    export function normalize(path: string): string;
    export function parse(path: string): ParsedPath;
    export function relative(from: string, to: string): string;
    export function resolve(...parts: Slice<string>): string;
    export function sep(): string;
    export function toNamespacedPath(path: string): string;

## node:os

    export class CpuInfo { constructor(model: string, speedMhz: uint32, timesUserMs: float64, timesNiceMs: float64, timesSysMs: float64, timesIdleMs: float64, timesIrqMs: float64); readonly model: string; readonly speedMhz: uint32; readonly timesUserMs: float64; readonly timesNiceMs: float64; readonly timesSysMs: float64; readonly timesIdleMs: float64; readonly timesIrqMs: float64 }
    export class NetworkAddress { constructor(address: string, netmask: string, family: string, mac: string, internal: boolean, scopeId: uint32 | null); readonly address: string; readonly netmask: string; readonly family: string; readonly mac: string; readonly internal: boolean; readonly scopeId: uint32 | null }
    export class NetworkInterface { constructor(name: string, addresses: owned<NetworkAddress[]>); readonly name: string; readonly addresses: NetworkAddress[] }
    export class UserInfo { constructor(username: string, uid: int32, gid: int32, shell: string | null, homedir: string); readonly username: string; readonly uid: int32; readonly gid: int32; readonly shell: string | null; readonly homedir: string }
    export class OsConstants { constructor(signals: owned<Map<string, int32>>, errno: owned<Map<string, int32>>, priority: owned<Map<string, int32>>); readonly signals: Map<string, int32>; readonly errno: Map<string, int32>; readonly priority: Map<string, int32> }
    export function EOL(): string;
    export function arch(): string;
    export function availableParallelism(): uint32;
    export function cpus(): CpuInfo[];
    export function devNull(): string;
    export function endianness(): string;
    export function freemem(): int64;
    export function getPriority(): int32;
    export function getPriority(pid: int32): int32;
    export function setPriority(priority: int32): void;
    export function setPriority(pid: int32, priority: int32): void;
    export function homedir(): string;
    export function hostname(): string;
    export function loadavg(): float64[];
    export function machine(): string;
    export function networkInterfaces(): NetworkInterface[];
    export function platform(): string;
    export function release(): string;
    export function tmpdir(): string;
    export function totalmem(): int64;
    export function type(): string;
    export function uptime(): float64;
    export function userInfo(): UserInfo;
    export function version(): string;
    export function constants(): OsConstants;

## node:assert

    export function assert(value: boolean): void;
    export function assert(value: boolean, message: string | null): void;
    export function ok(value: boolean): void;
    export function ok(value: boolean, message: string | null): void;
    export function equal(actual: int32, expected: int32): void;
    export function equal(actual: int32, expected: int32, message: string | null): void;
    export function equal(actual: string, expected: string): void;
    export function equal(actual: string, expected: string, message: string | null): void;
    export function equal(actual: Slice<uint8>, expected: Slice<uint8>): void;
    export function equal(actual: Slice<uint8>, expected: Slice<uint8>, message: string | null): void;
    export function notEqual(actual: string, expected: string): void;
    export function notEqual(actual: string, expected: string, message: string | null): void;
    export function strictEqual(actual: Slice<uint8>, expected: Slice<uint8>): void;
    export function strictEqual(actual: Slice<uint8>, expected: Slice<uint8>, message: string | null): void;
    export function strictEqual(actual: string, expected: string): void;
    export function strictEqual(actual: string, expected: string, message: string | null): void;
    export function strictEqual(actual: int32, expected: int32): void;
    export function strictEqual(actual: int32, expected: int32, message: string | null): void;
    export function notStrictEqual(actual: string, expected: string): void;
    export function notStrictEqual(actual: string, expected: string, message: string | null): void;
    export function deepStrictEqual(actual: string, expected: string): void;
    export function deepStrictEqual(actual: string, expected: string, message: string | null): void;
    export function deepStrictEqual(actual: Slice<uint8>, expected: Slice<uint8>): void;
    export function deepStrictEqual(actual: Slice<uint8>, expected: Slice<uint8>, message: string | null): void;
    export function notDeepStrictEqual(actual: string, expected: string): void;
    export function notDeepStrictEqual(actual: string, expected: string, message: string | null): void;
    export function match(actual: string, pattern: string): void;
    export function match(actual: string, pattern: string, message: string | null): void;
    export function doesNotMatch(actual: string, pattern: string): void;
    export function doesNotMatch(actual: string, pattern: string, message: string | null): void;
    export function throws(callback: () => void): void;
    export function throws(callback: () => void, message: string | null): void;
    export function throwsCode(callback: () => void, code: string): void;
    export function throwsCode(callback: () => void, code: string, message: string | null): void;
    export function doesNotThrow(callback: () => void): void;
    export function doesNotThrow(callback: () => void, message: string | null): void;
    export function rejects(callback: owned<() => Task<void>>): Task<void>;
    export function rejects(callback: owned<() => Task<void>>, message: string | null): Task<void>;
    export function rejectsCode(callback: owned<() => Task<void>>, code: string): Task<void>;
    export function rejectsCode(callback: owned<() => Task<void>>, code: string, message: string | null): Task<void>;
    export function doesNotReject(callback: owned<() => Task<void>>): Task<void>;
    export function doesNotReject(callback: owned<() => Task<void>>, message: string | null): Task<void>;
    export function fail(): never;
    export function fail(message: string | null): never;
    export function ifError(error: string | null): void;

## node:assert/strict

    export function assert(value: boolean): void;
    export function assert(value: boolean, message: string | null): void;
    export function ok(value: boolean): void;
    export function ok(value: boolean, message: string | null): void;
    export function equal(actual: int32, expected: int32): void;
    export function equal(actual: int32, expected: int32, message: string | null): void;
    export function equal(actual: string, expected: string): void;
    export function equal(actual: string, expected: string, message: string | null): void;
    export function equal(actual: Slice<uint8>, expected: Slice<uint8>): void;
    export function equal(actual: Slice<uint8>, expected: Slice<uint8>, message: string | null): void;
    export function notEqual(actual: string, expected: string): void;
    export function notEqual(actual: string, expected: string, message: string | null): void;
    export function strictEqual(actual: Slice<uint8>, expected: Slice<uint8>): void;
    export function strictEqual(actual: Slice<uint8>, expected: Slice<uint8>, message: string | null): void;
    export function strictEqual(actual: string, expected: string): void;
    export function strictEqual(actual: string, expected: string, message: string | null): void;
    export function strictEqual(actual: int32, expected: int32): void;
    export function strictEqual(actual: int32, expected: int32, message: string | null): void;
    export function notStrictEqual(actual: string, expected: string): void;
    export function notStrictEqual(actual: string, expected: string, message: string | null): void;
    export function deepStrictEqual(actual: string, expected: string): void;
    export function deepStrictEqual(actual: string, expected: string, message: string | null): void;
    export function deepStrictEqual(actual: Slice<uint8>, expected: Slice<uint8>): void;
    export function deepStrictEqual(actual: Slice<uint8>, expected: Slice<uint8>, message: string | null): void;
    export function notDeepStrictEqual(actual: string, expected: string): void;
    export function notDeepStrictEqual(actual: string, expected: string, message: string | null): void;
    export function deepEqual(actual: string, expected: string): void;
    export function deepEqual(actual: string, expected: string, message: string | null): void;
    export function deepEqual(actual: Slice<uint8>, expected: Slice<uint8>): void;
    export function deepEqual(actual: Slice<uint8>, expected: Slice<uint8>, message: string | null): void;
    export function notDeepEqual(actual: string, expected: string): void;
    export function notDeepEqual(actual: string, expected: string, message: string | null): void;
    export function match(actual: string, pattern: string): void;
    export function match(actual: string, pattern: string, message: string | null): void;
    export function doesNotMatch(actual: string, pattern: string): void;
    export function doesNotMatch(actual: string, pattern: string, message: string | null): void;
    export function throws(callback: () => void): void;
    export function throws(callback: () => void, message: string | null): void;
    export function throwsCode(callback: () => void, code: string): void;
    export function throwsCode(callback: () => void, code: string, message: string | null): void;
    export function doesNotThrow(callback: () => void): void;
    export function doesNotThrow(callback: () => void, message: string | null): void;
    export function rejects(callback: owned<() => Task<void>>): Task<void>;
    export function rejects(callback: owned<() => Task<void>>, message: string | null): Task<void>;
    export function rejectsCode(callback: owned<() => Task<void>>, code: string): Task<void>;
    export function rejectsCode(callback: owned<() => Task<void>>, code: string, message: string | null): Task<void>;
    export function doesNotReject(callback: owned<() => Task<void>>): Task<void>;
    export function doesNotReject(callback: owned<() => Task<void>>, message: string | null): Task<void>;
    export function fail(): never;
    export function fail(message: string | null): never;
    export function ifError(error: string | null): void;

## node:querystring

    export class QueryEntry implements Copyable { constructor(name: string, value: string); readonly name: string; readonly value: string }
    export class QueryString { constructor(entries: Slice<QueryEntry>); get(name: string): string | null; getAll(name: string): string[]; has(name: string): boolean; names(): string[]; entries(): QueryEntry[]; size(): uint32; toString(): string }
    export class ParseOptions { constructor(); maxKeys: uint32 | null; decodeURIComponent: boolean | null }
    export class StringifyOptions { constructor(); encodeURIComponent: boolean | null }
    export function parse(text: string): QueryString;
    export function parse(text: string, options: ParseOptions): QueryString;
    export function stringify(query: QueryString): string;
    export function stringify(query: QueryString, options: StringifyOptions): string;
    export function escape(text: string): string;
    export function unescape(text: string): string;

## node:string_decoder

    export class StringDecoder { constructor(); constructor(encoding: string); write(this: mut<StringDecoder>, data: Slice<uint8>): string; end(this: mut<StringDecoder>): string; end(this: mut<StringDecoder>, data: Slice<uint8>): string }

## node:events

    export class EventSubscription { constructor(remove: owned<() => void>); close(): void; isClosed(): boolean }
    export class EventEmitter<T extends Copyable> { constructor(); on(event: string, listener: owned<(value: T) => void>): origins<EventSubscription, listener>; addListener(event: string, listener: owned<(value: T) => void>): origins<EventSubscription, listener>; once(event: string, listener: owned<(value: T) => void>): origins<EventSubscription, listener>; prependListener(event: string, listener: owned<(value: T) => void>): origins<EventSubscription, listener>; prependOnceListener(event: string, listener: owned<(value: T) => void>): origins<EventSubscription, listener>; onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener>; emit(event: string, value: T): boolean; emitError(error: Error): boolean; removeAllListeners(): void; removeAllListeners(event: string | null): void; listenerCount(event: string): uint32; eventNames(): string[]; getMaxListeners(): uint32; setMaxListeners(count: uint32): void }
    export function once<T extends Copyable>(emitter: EventEmitter<T>, event: string): Task<T>;
    export function on<T extends Copyable>(emitter: EventEmitter<T>, event: string): AsyncSequence<T>;
    export function listenerCount<T extends Copyable>(emitter: EventEmitter<T>, event: string): uint32;
    export function eventNames<T extends Copyable>(emitter: EventEmitter<T>): string[];
    export function getMaxListeners<T extends Copyable>(emitter: EventEmitter<T>): uint32;
    export function setMaxListeners<T extends Copyable>(emitter: EventEmitter<T>, count: uint32): void;
    export function defaultMaxListeners(): uint32;

## node:stream

    export interface ReadableSource { read(): Task<uint8[] | null>; close(): void }
    export interface WritableSink { write(data: owned<uint8[]>): Task<void>; end(): Task<void>; close(): void }
    export interface StreamCompletion { finished(): Task<void> }
    export interface StreamStage { read(): Task<uint8[] | null>; write(data: owned<uint8[]>): Task<void>; end(): Task<void>; close(): void }
    export class Readable implements ReadableSource, StreamCompletion, Copyable { constructor(source: owned<AsyncSequence<uint8[]>>); constructor(source: owned<ReadableSource>); isDisturbed(): boolean; static from(source: owned<AsyncSequence<uint8[]>>): Readable; static from(source: owned<Sequence<uint8[]>>): Readable; static from(data: owned<uint8[]>): Readable; static from(text: string): Readable; read(): Task<uint8[] | null>; values(): AsyncSequence<uint8[]>; pipe(destination: owned<WritableSink>): Task<void>; finished(): Task<void>; close(): void; isClosed(): boolean }
    export class Writable implements WritableSink, StreamCompletion, Copyable { constructor(sink: owned<WritableSink>); write(data: owned<uint8[]>): Task<void>; write(data: string): Task<void>; end(): Task<void>; finished(): Task<void>; close(): void; writableEnded(): boolean; isClosed(): boolean }
    export class Duplex implements ReadableSource, WritableSink, StreamStage, StreamCompletion, Copyable { constructor(reader: owned<ReadableSource>, writer: owned<WritableSink>); constructor(reader: owned<ReadableSource>, writer: owned<WritableSink>, completion: Completion); read(): Task<uint8[] | null>; values(): AsyncSequence<uint8[]>; write(data: owned<uint8[]>): Task<void>; write(data: string): Task<void>; end(): Task<void>; finished(): Task<void>; close(): void; isClosed(): boolean }
    export class Transform implements ReadableSource, WritableSink, StreamStage, StreamCompletion, Copyable { constructor(duplex: owned<Duplex>); constructor(transform: owned<(chunk: owned<uint8[]>) => Task<uint8[]>>); constructor(transform: owned<(chunk: owned<uint8[]>) => Task<uint8[]>>, flush: owned<() => Task<uint8[]>>); read(): Task<uint8[] | null>; values(): AsyncSequence<uint8[]>; write(data: owned<uint8[]>): Task<void>; write(data: string): Task<void>; end(): Task<void>; finished(): Task<void>; close(): void; isClosed(): boolean }
    export class PassThrough implements ReadableSource, WritableSink, StreamStage, StreamCompletion, Copyable { constructor(); read(): Task<uint8[] | null>; values(): AsyncSequence<uint8[]>; write(data: owned<uint8[]>): Task<void>; write(data: string): Task<void>; end(): Task<void>; finished(): Task<void>; close(): void; isClosed(): boolean }
    export function pipeline(source: owned<ReadableSource>, destination: owned<WritableSink>): Task<void>;
    export function pipeline(source: owned<ReadableSource>, stage: owned<StreamStage>, destination: owned<WritableSink>): Task<void>;
    export function pipeline(source: owned<ReadableSource>, stages: owned<StreamStage[]>, destination: owned<WritableSink>): Task<void>;
    export function finished(stream: owned<StreamCompletion>): Task<void>;
    export function compose(first: owned<StreamStage>, ...others: owned<StreamStage[]>): Duplex;
    export function getDefaultHighWaterMark(objectMode: boolean): uint32;
    export function setDefaultHighWaterMark(objectMode: boolean, value: uint32): void;
    export function isDisturbed(stream: Readable): boolean;

## node:stream/promises

    export function pipeline(source: owned<ReadableSource>, destination: owned<WritableSink>): Task<void>;
    export function pipeline(source: owned<ReadableSource>, stage: owned<StreamStage>, destination: owned<WritableSink>): Task<void>;
    export function pipeline(source: owned<ReadableSource>, stages: owned<StreamStage[]>, destination: owned<WritableSink>): Task<void>;
    export function finished(stream: owned<StreamCompletion>): Task<void>;

## node:stream/consumers

    export function bytes(source: owned<ReadableSource>): Task<uint8[]>;
    export function text(source: owned<ReadableSource>): Task<string>;
    export function text(source: owned<ReadableSource>, encoding: string): Task<string>;

## node:zlib

    export class ZlibOptions { constructor(); level: int32 | null; strategy: string | null; windowBits: int32 | null; memLevel: int32 | null; chunkSize: uint32 | null; finishFlush: int32 | null; flush: int32 | null; dictionary: uint8[] | null; maxOutputLength: int64 | null }
    export class BrotliOptions { constructor(); quality: int32 | null; windowBits: int32 | null; mode: string | null; chunkSize: uint32 | null; maxOutputLength: int64 | null }
    export class ZstdOptions { constructor(); level: int32 | null; chunkSize: uint32 | null; maxOutputLength: int64 | null }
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

## node:buffer

    export class Buffer { static alloc(size: uint32, fill: uint8): uint8[]; static alloc(size: uint32): uint8[]; static from(text: string, encoding: string): uint8[]; static from(text: string): uint8[]; static from(data: Slice<uint8>): uint8[]; static byteLength(text: string, encoding: string): uint32; static byteLength(text: string): uint32; static concat(chunks: Slice<uint8[]>): uint8[]; static compare(a: Slice<uint8>, b: Slice<uint8>): int32; static equals(a: Slice<uint8>, b: Slice<uint8>): boolean }
    export function isAscii(data: Slice<uint8>): boolean;
    export function isUtf8(data: Slice<uint8>): boolean;
    export function transcode(source: Slice<uint8>, from: string, to: string): uint8[];
    export function maxLength(): uint64;
    export function stringMaxLength(): uint32;

## node:process

    export class WriteStream implements WritableSink, StreamCompletion { constructor(error: boolean); write(text: string): void; write(data: owned<uint8[]>): Task<void>; end(): Task<void>; close(): void; isClosed(): boolean; destroyed(): boolean; writableEnded(): boolean; isTTY(): boolean; columns(): uint32 | null; rows(): uint32 | null; getWindowSize(): WindowSize; getColorDepth(): uint32; hasColors(count: uint32): boolean; hasColors(): boolean; clearLine(direction: int32): boolean; clearScreenDown(): boolean; cursorTo(x: int32, y: int32): boolean; cursorTo(x: int32): boolean; moveCursor(dx: int32, dy: int32): boolean; writable(): Writable; onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener>; onDrain(listener: owned<() => void>): origins<EventSubscription, listener>; onResize(listener: owned<() => void>): origins<EventSubscription, listener>; finished(): Task<void> }
    export class ReadStream implements ReadableSource, StreamCompletion { constructor(handle: owned<ReadStreamHandle>); read(): Task<uint8[] | null>; readText(): Task<string | null>; close(): void; isClosed(): boolean; destroyed(): boolean; isTTY(): boolean; isRaw(): boolean; setRawMode(enabled: boolean): void; readable(): Readable; onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener>; values(): AsyncSequence<uint8[]>; finished(): Task<void> }
    export class WarningOptions { constructor(); type: string | null; code: string | null; detail: string | null }
    export class ResourceUsage { constructor(userCPUTime: int64, systemCPUTime: int64, maxRSS: int64, sharedMemorySize: int64, unsharedDataSize: int64, unsharedStackSize: int64, minorPageFault: int64, majorPageFault: int64, swappedOut: int64, fsRead: int64, fsWrite: int64, ipcSent: int64, ipcReceived: int64, signalsCount: int64, voluntaryContextSwitches: int64, involuntaryContextSwitches: int64); readonly userCPUTime: int64; readonly systemCPUTime: int64; readonly maxRSS: int64; readonly sharedMemorySize: int64; readonly unsharedDataSize: int64; readonly unsharedStackSize: int64; readonly minorPageFault: int64; readonly majorPageFault: int64; readonly swappedOut: int64; readonly fsRead: int64; readonly fsWrite: int64; readonly ipcSent: int64; readonly ipcReceived: int64; readonly signalsCount: int64; readonly voluntaryContextSwitches: int64; readonly involuntaryContextSwitches: int64 }
    export class MemoryUsage { constructor(rss: int64, heapTotal: int64, heapUsed: int64, external: int64, arrayBuffers: int64); readonly rss: int64; readonly heapTotal: int64; readonly heapUsed: int64; readonly external: int64; readonly arrayBuffers: int64 }
    export class CpuUsage { constructor(user: int64, system: int64); readonly user: int64; readonly system: int64 }
    export class ProcessEnv { constructor(handle: owned<ProcessEnvHandle>); get(name: string): string | null; has(name: string): boolean; set(name: string, value: string): void; unset(name: string): void; names(): string[] }
    export function argv(): string[];
    export function execArgv(): string[];
    export function execPath(): string;
    export function cwd(): string;
    export function chdir(directory: string): void;
    export function env(name: string): string | null;
    export function environment(): ProcessEnv;
    export function exit(code: int32): never;
    export function exitCode(): int32 | null;
    export function setExitCode(code: int32 | null): void;
    export function pid(): int32;
    export function ppid(): int32;
    export function platform(): string;
    export function arch(): string;
    export function version(): string;
    export function versions(): Map<string, string>;
    export function release(): string;
    export function title(): string;
    export function setTitle(title: string): void;
    export function uptime(): float64;
    export function hrtime(): int64;
    export function memoryUsage(): MemoryUsage;
    export function cpuUsage(): CpuUsage;
    export function cpuUsage(previous: CpuUsage): CpuUsage;
    export function threadCpuUsage(): CpuUsage;
    export function threadCpuUsage(previous: CpuUsage): CpuUsage;
    export function resourceUsage(): ResourceUsage;
    export function availableMemory(): int64;
    export function constrainedMemory(): int64;
    export function stdout(): WriteStream;
    export function stderr(): WriteStream;
    export function stdin(): ReadStream;
    export function emitWarning(warning: string): void;
    export function emitWarning(warning: string, type: string): void;
    export function emitWarning(warning: string, type: string, code: string): void;
    export function emitWarning(warning: string, options: WarningOptions): void;
    export function emitWarning(warning: Error): void;
    export function emitWarning(warning: Error, options: WarningOptions): void;
    export function onWarning(listener: owned<(warning: Error, type: string, code: string | null, detail: string | null) => void>): origins<EventSubscription, listener>;
    export function abort(): never;
    export function getuid(): uint32;
    export function geteuid(): uint32;
    export function getgid(): uint32;
    export function getegid(): uint32;
    export function getgroups(): uint32[];
    export function setuid(id: uint32): void;
    export function setuid(user: string): void;
    export function seteuid(id: uint32): void;
    export function seteuid(user: string): void;
    export function setgid(id: uint32): void;
    export function setgid(group: string): void;
    export function setegid(id: uint32): void;
    export function setegid(group: string): void;
    export function setgroups(groups: uint32[]): void;
    export function setgroups(groups: string[]): void;
    export function initgroups(user: string, extraGroup: uint32): void;
    export function initgroups(user: string, extraGroup: string): void;
    export function initgroups(user: uint32, extraGroup: uint32): void;
    export function initgroups(user: uint32, extraGroup: string): void;
    export function kill(pid: int32, signal: string): boolean;
    export function onExit(listener: owned<(code: int32) => void>): origins<EventSubscription, listener>;
    export function onBeforeExit(listener: owned<(code: int32) => void>): origins<EventSubscription, listener>;
    export function onUncaughtException(listener: owned<(message: string, code: string) => void>): origins<EventSubscription, listener>;
    export function onUnhandledRejection(listener: owned<(message: string) => void>): origins<EventSubscription, listener>;
    export function onSignal(signal: string, listener: owned<() => void>): origins<EventSubscription, listener>;
    export function umask(): uint32;
    export function umask(mask: uint32): uint32;

## node:timers

    export class Timeout { constructor(handle: owned<TimeoutHandle>); close(): void; refresh(): void; ref(): void; unref(): void; hasRef(): boolean; isClosed(): boolean }
    export class Immediate { constructor(handle: owned<ImmediateHandle>); close(): void; ref(): void; unref(): void; hasRef(): boolean; isClosed(): boolean }
    export function setTimeout(callback: owned<() => void>, milliseconds: uint32): Timeout;
    export function setInterval(callback: owned<() => void>, milliseconds: uint32): Timeout;
    export function setImmediate(callback: owned<() => void>): Immediate;
    export function clearTimeout(timeout: Timeout): void;
    export function clearInterval(timeout: Timeout): void;
    export function clearImmediate(immediate: Immediate): void;

## node:timers/promises

    export class TimerOptions { constructor(); ref: boolean | null }
    export function setTimeout(milliseconds: uint32): Task<void>;
    export function setTimeout(milliseconds: uint32, options: TimerOptions): Task<void>;
    export function setImmediate(options: TimerOptions): Task<void>;
    export function setImmediate(): Task<void>;
    export function setInterval(milliseconds: uint32): AsyncSequence<uint32>;
    export function setInterval(milliseconds: uint32, options: TimerOptions): AsyncSequence<uint32>;
    export function schedulerWait(milliseconds: uint32): Task<void>;

## Differences from Node that are not in the table of the design

| Function | Difference | Reason |
| --- | --- | --- |
| `hash` | bytes can be a slice, and the result is always hex | the program that needs it, and one result |

## Boundary of the portable library

The [excluded Node modules](HLD.md#excluded-node-modules) and the reasons for
their exclusion are part of the common design. A platform-specific program
can use its platform directly, including a native file for a prefix-only name.

Underscore-prefixed internals are private to Node. This package has no
third-party package discovery, package installation or compatibility layer.
