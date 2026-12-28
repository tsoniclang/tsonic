# Host modules

## node:util

    export class FormatOptions { constructor(); colors: boolean | null; depth: int32 | null; showHidden: boolean | null; compact: boolean | null; breakLength: int32 | null; maxArrayLength: int32 | null; maxStringLength: int32 | null; sorted: boolean | null; getters: boolean | null; numericSeparator: boolean | null }
    export class ParseArgsOption implements ImplicitlyCopyable { constructor(type: string); type: string; short: string | null; multiple: boolean | null; default: string | null }
    export class ParseArgsOptionsConfig { constructor(options: Map<string, ParseArgsOption>); readonly options: Map<string, ParseArgsOption>; allowPositionals: boolean | null; strict: boolean | null }
    export class ParseArgsResult { constructor(values: owned<Map<string, string[]>>, positionals: owned<string[]>); readonly values: Map<string, string[]>; readonly positionals: string[]; get(name: string): string | null; getAll(name: string): string[] }
    export class TextEncodeIntoResult { constructor(read: uint32, written: uint32); readonly read: uint32; readonly written: uint32 }
    export class TextEncoder { constructor(); readonly encoding: string; encode(text: string): uint8[]; encodeInto(text: string, destination: mut<Slice<uint8>>): TextEncodeIntoResult }
    export class TextDecoder { constructor(label: string | null, fatal: boolean | null, ignoreBOM: boolean | null); readonly encoding: string; readonly fatal: boolean; readonly ignoreBOM: boolean; decode(this: mut<TextDecoder>): string; decode(this: mut<TextDecoder>, data: Slice<uint8>): string; decode(this: mut<TextDecoder>, data: Slice<uint8>, stream: boolean): string }
    export function format(template: string, ...parts: Slice<string>): string;
    export function formatWithOptions(options: FormatOptions, template: string, ...parts: Slice<string>): string;
    export function inspect(value: string): string;
    export function inspect(value: string, options: FormatOptions): string;
    export function inspect(value: Slice<uint8>): string;
    export function inspect(value: Slice<uint8>, options: FormatOptions): string;
    export function inspect(value: Slice<float64>): string;
    export function inspect(value: Slice<float64>, options: FormatOptions): string;
    export function isDeepStrictEqual(actual: string, expected: string): boolean;
    export function isDeepStrictEqual(actual: Slice<uint8>, expected: Slice<uint8>): boolean;
    export function stripVTControlCharacters(text: string): string;
    export function toUSVString(text: string): string;
    export function styleText(format: string, text: string): string;
    export function styleText(formats: Slice<string>, text: string): string;
    export function parseEnv(content: string): Map<string, string>;
    export function parseArgs(config: ParseArgsOptionsConfig, args: Slice<string>): ParseArgsResult;

## node:worker_threads

    export class ResourceLimits { constructor(); maxOldGenerationSizeMb: uint32 | null; maxYoungGenerationSizeMb: uint32 | null; codeRangeSizeMb: uint32 | null; stackSizeMb: uint32 | null }
    export class WorkerOptions { constructor(); execArgv: string[] | null; env: Map<string, string> | null; argv: string[] | null; resourceLimits: ResourceLimits | null; stdin: boolean | null; stdout: boolean | null; stderr: boolean | null; workerData: string | uint8[] | null; name: string | null }
    export class Worker { constructor(filename: string); constructor(filename: string, options: WorkerOptions); postMessage(data: string | uint8[]): void; postMessage(data: string | uint8[], port: MessagePort): void; terminate(): Task<int32>; ref(): void; unref(): void; threadId(): int32; resourceLimits(): ResourceLimits; threadName(): string | null; readonly stdin: Writable | null; readonly stdout: Readable; readonly stderr: Readable; onMessage(listener: owned<(message: owned<string | uint8[]>, ports: owned<MessagePort[]>) => void>): origins<EventSubscription, listener>; onMessageError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener>; onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener>; onExit(listener: owned<(code: int32) => void>): origins<EventSubscription, listener>; onOnline(listener: owned<() => void>): origins<EventSubscription, listener> }
    export class MessagePort { constructor(handle: owned<MessagePortHandle>); postMessage(worker: WorkerHandle, data: string | uint8[]): void; postMessage(data: string | uint8[]): void; postMessage(data: string | uint8[], port: MessagePort): void; close(): void; isClosed(): boolean; start(): void; onMessage(listener: owned<(message: owned<string | uint8[]>, ports: owned<MessagePort[]>) => void>): origins<EventSubscription, listener>; onMessageError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener>; onClose(listener: owned<() => void>): origins<EventSubscription, listener> }
    export class MessageChannel { constructor(); readonly port1: MessagePort; readonly port2: MessagePort }
    export class BroadcastChannel { constructor(name: string); name(): string; postMessage(data: string | uint8[]): void; close(): void; isClosed(): boolean; onMessage(listener: owned<(message: owned<string | uint8[]>) => void>): origins<EventSubscription, listener>; onMessageError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener> }
    export function isMainThread(): boolean;
    export function threadId(): int32;
    export function parentPort(): MessagePort | null;
    export function workerData(): string | uint8[] | null;

## node:url

    export class QueryEntry implements Copyable { constructor(name: string, value: string); readonly name: string; readonly value: string }
    export class URLSearchParams implements Copyable { constructor(); constructor(handle: owned<URLSearchParamsHandle>); constructor(init: string | null); append(name: string, value: string): void; delete(name: string): void; delete(name: string, value: string): void; get(name: string): string | null; getAll(name: string): string[]; has(name: string): boolean; has(name: string, value: string): boolean; set(name: string, value: string): void; sort(): void; size(): uint32; toString(): string; keys(): string[]; values(): string[]; entries(): QueryEntry[] }
    export class URL implements Address, Copyable { constructor(input: string); constructor(handle: owned<URLHandle>); static canParse(input: string): boolean; static canParse(input: string, base: string): boolean; static parse(input: string): URL | null; static parse(input: string, base: string): URL | null; constructor(input: string, base: string | null); origin(): string; searchParams(): URLSearchParams; href(): string; setHref(value: string): void; protocol(): string; setProtocol(value: string): void; username(): string; setUsername(value: string): void; password(): string; setPassword(value: string): void; host(): string; setHost(value: string): void; hostname(): string; setHostname(value: string): void; port(): string; setPort(value: string): void; pathname(): string; setPathname(value: string): void; search(): string; setSearch(value: string): void; hash(): string; setHash(value: string): void; toString(): string; toJSON(): string }
    export class LegacyUrl { constructor(protocol: string | null, slashes: boolean | null, auth: string | null, host: string | null, port: string | null, hostname: string | null, hash: string | null, search: string | null, query: URLSearchParams | null, pathname: string | null, path: string | null, href: string | null); readonly protocol: string | null; readonly slashes: boolean | null; readonly auth: string | null; readonly host: string | null; readonly port: string | null; readonly hostname: string | null; readonly hash: string | null; readonly search: string | null; readonly query: URLSearchParams | null; readonly pathname: string | null; readonly path: string | null; readonly href: string | null }
    export class HttpUrlOptions { constructor(protocol: string, hostname: string, port: string, path: string, auth: string | null); readonly protocol: string; readonly hostname: string; readonly port: string; readonly path: string; readonly auth: string | null }
    export function domainToASCII(domain: string): string;
    export function domainToUnicode(domain: string): string;
    export function parse(input: string): LegacyUrl;
    export function parse(input: string, parseQueryString: boolean): LegacyUrl;
    export function format(url: LegacyUrl): string;
    export function resolve(from: string, to: string): string;
    export function fileURLToPath(url: string): string;
    export function fileURLToPath(url: URL): string;
    export function pathToFileURL(path: string): URL;
    export function urlToHttpOptions(url: URL): HttpUrlOptions;

## node:perf_hooks

    export class PerformanceEntry implements Copyable { constructor(name: string, entryType: string, startTime: float64, duration: float64, detail: string | null); readonly name: string; readonly entryType: string; readonly startTime: float64; readonly duration: float64; readonly detail: string | null }
    export class MarkOptions { constructor(); detail: string | null }
    export class MeasureOptions { constructor(); startMark: string | null; endMark: string | null; start: float64 | null; end: float64 | null; duration: float64 | null; detail: string | null }
    export class PerformanceObserverOptions { constructor(entryTypes: string[]); entryTypes: string[]; buffered: boolean | null }
    export class PerformanceObserverEntryList { constructor(entries: owned<PerformanceEntry[]>); getEntries(): PerformanceEntry[]; getEntriesByType(entryType: string): PerformanceEntry[]; getEntriesByName(name: string, entryType: string | null): PerformanceEntry[] }
    export class PerformanceObserver { constructor(callback: owned<(list: PerformanceObserverEntryList) => void>); observe(options: PerformanceObserverOptions): void; disconnect(): void; takeRecords(): PerformanceEntry[] }
    export class EventLoopUtilization { constructor(utilization: float64, active: float64, idle: float64); readonly utilization: float64; readonly active: float64; readonly idle: float64 }
    export class Performance { constructor(handle: owned<PerformanceHandle>); now(): float64; timeOrigin(): float64; mark(name: string): PerformanceEntry; mark(name: string, options: MarkOptions): PerformanceEntry; measure(name: string): PerformanceEntry; measure(name: string, options: MeasureOptions): PerformanceEntry; clearMarks(name: string | null): void; clearMeasures(name: string | null): void; getEntries(): PerformanceEntry[]; getEntriesByName(name: string, type: string | null): PerformanceEntry[]; getEntriesByType(type: string): PerformanceEntry[]; eventLoopUtilization(): EventLoopUtilization; eventLoopUtilization(previous: EventLoopUtilization): EventLoopUtilization }
    export class IntervalHistogram { constructor(handle: owned<HistogramHandle>); enable(): boolean; disable(): boolean; reset(): void; min(): float64; max(): float64; mean(): float64; stddev(): float64; percentile(percentile: float64): float64 }
    export function performance(): Performance;
    export function monitorEventLoopDelay(): IntervalHistogram;
    export function monitorEventLoopDelay(resolution: uint32): IntervalHistogram;
    export function eventLoopUtilization(): EventLoopUtilization;
    export function eventLoopUtilization(previous: EventLoopUtilization): EventLoopUtilization;

## node:child_process

    export class ExecFileOptions { constructor(); cwd: string | null; env: Map<string, string> | null; timeout: uint32 | null; maxBuffer: uint32 | null; killSignal: string | null; shell: boolean | string | null; windowsHide: boolean | null; windowsVerbatimArguments: boolean | null }
    export class SpawnOptions { constructor(); cwd: string | null; env: Map<string, string> | null; stdin: string | null; stdout: string | null; stderr: string | null; detached: boolean | null; shell: boolean | string | null; windowsHide: boolean | null; windowsVerbatimArguments: boolean | null; timeout: uint32 | null; killSignal: string | null }
    export class ExecFileSyncOptions { constructor(); cwd: string | null; env: Map<string, string> | null; timeout: uint32 | null; maxBuffer: uint32 | null; killSignal: string | null; shell: boolean | string | null; windowsHide: boolean | null; windowsVerbatimArguments: boolean | null }
    export class SpawnSyncOptions { constructor(); cwd: string | null; env: Map<string, string> | null; input: uint8[] | null; stdin: string | null; stdout: string | null; stderr: string | null; timeout: uint32 | null; maxBuffer: uint32 | null; killSignal: string | null; shell: boolean | string | null; detached: boolean | null; windowsHide: boolean | null; windowsVerbatimArguments: boolean | null }
    export class ExecResult { constructor(stdout: string, stderr: string, exitCode: int32 | null, signal: string | null); readonly stdout: string; readonly stderr: string; readonly exitCode: int32 | null; readonly signal: string | null }
    export class ExecFileBytesResult { constructor(stdout: owned<uint8[]>, stderr: owned<uint8[]>, exitCode: int32 | null, signal: string | null); readonly stdout: uint8[]; readonly stderr: uint8[]; readonly exitCode: int32 | null; readonly signal: string | null }
    export class SpawnSyncResult { constructor(pid: int32 | null, status: int32 | null, signal: string | null, stdout: owned<uint8[]>, stderr: owned<uint8[]>, errorCode: string | null); readonly pid: int32 | null; readonly status: int32 | null; readonly signal: string | null; readonly stdout: uint8[]; readonly stderr: uint8[]; readonly errorCode: string | null }
    export class ChildExit { constructor(exitCode: int32 | null, signal: string | null); readonly exitCode: int32 | null; readonly signal: string | null }
    export class ChildProcess { constructor(handle: owned<ChildProcessHandle>); readonly stdin: Writable | null; readonly stdout: Readable | null; readonly stderr: Readable | null; readonly pid: int32 | null; killed(): boolean; exitCode(): int32 | null; signalCode(): string | null; wait(): Task<ChildExit>; kill(signal: string): boolean; ref(): void; unref(): void; onExit(listener: owned<(code: int32 | null, signal: string | null) => void>): origins<EventSubscription, listener>; onClose(listener: owned<(code: int32 | null, signal: string | null) => void>): origins<EventSubscription, listener>; onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener>; onSpawn(listener: owned<() => void>): origins<EventSubscription, listener> }
    export function execFile(file: string): Task<ExecResult>;
    export function execFile(file: string, options: ExecFileOptions): Task<ExecResult>;
    export function execFile(file: string, args: owned<string[]>): Task<ExecResult>;
    export function execFile(file: string, args: owned<string[]>, options: ExecFileOptions): Task<ExecResult>;
    export function execFileBytes(file: string): Task<ExecFileBytesResult>;
    export function execFileBytes(file: string, options: ExecFileOptions): Task<ExecFileBytesResult>;
    export function execFileBytes(file: string, args: owned<string[]>): Task<ExecFileBytesResult>;
    export function execFileBytes(file: string, args: owned<string[]>, options: ExecFileOptions): Task<ExecFileBytesResult>;
    export function execFileSync(file: string): ExecResult;
    export function execFileSync(file: string, options: ExecFileSyncOptions): ExecResult;
    export function execFileSync(file: string, args: Slice<string>): ExecResult;
    export function execFileSync(file: string, args: Slice<string>, options: ExecFileSyncOptions): ExecResult;
    export function execFileSyncBytes(file: string): ExecFileBytesResult;
    export function execFileSyncBytes(file: string, options: ExecFileSyncOptions): ExecFileBytesResult;
    export function execFileSyncBytes(file: string, args: Slice<string>): ExecFileBytesResult;
    export function execFileSyncBytes(file: string, args: Slice<string>, options: ExecFileSyncOptions): ExecFileBytesResult;
    export function exec(command: string): Task<ExecResult>;
    export function exec(command: string, options: ExecFileOptions): Task<ExecResult>;
    export function execSync(command: string): ExecResult;
    export function execSync(command: string, options: ExecFileSyncOptions): ExecResult;
    export function spawn(file: string): ChildProcess;
    export function spawn(file: string, options: SpawnOptions): ChildProcess;
    export function spawn(file: string, args: Slice<string>): ChildProcess;
    export function spawn(file: string, args: Slice<string>, options: SpawnOptions): ChildProcess;
    export function spawnSync(file: string): SpawnSyncResult;
    export function spawnSync(file: string, options: SpawnSyncOptions): SpawnSyncResult;
    export function spawnSync(file: string, args: Slice<string>): SpawnSyncResult;
    export function spawnSync(file: string, args: Slice<string>, options: SpawnSyncOptions): SpawnSyncResult;

## node:console

    export class ConsoleOptions { constructor(); stdout: Writable | null; stderr: Writable | null; ignoreErrors: boolean | null; colorMode: string | null }
    export class Console { constructor(options: ConsoleOptions | null); constructor(state: ConsoleState); log(message: string, ...parts: Slice<string>): Task<void>; info(message: string, ...parts: Slice<string>): Task<void>; warn(message: string, ...parts: Slice<string>): Task<void>; error(message: string, ...parts: Slice<string>): Task<void>; debug(message: string, ...parts: Slice<string>): Task<void>; trace(message: string, ...parts: Slice<string>): Task<void>; dir(message: string): Task<void>; assert(condition: boolean, message: string, ...parts: Slice<string>): Task<void>; count(label: string): Task<void>; countReset(label: string): void; group(label: string, ...parts: Slice<string>): Task<void>; groupEnd(): Task<void>; time(label: string): void; timeLog(label: string, ...parts: Slice<string>): Task<void>; timeEnd(label: string): Task<void>; clear(): Task<void> }
    export function log(message: string, ...parts: Slice<string>): Task<void>;
    export function info(message: string, ...parts: Slice<string>): Task<void>;
    export function warn(message: string, ...parts: Slice<string>): Task<void>;
    export function error(message: string, ...parts: Slice<string>): Task<void>;
    export function debug(message: string, ...parts: Slice<string>): Task<void>;
    export function trace(message: string, ...parts: Slice<string>): Task<void>;
    export function dir(message: string): Task<void>;
    export function assert(condition: boolean, message: string, ...parts: Slice<string>): Task<void>;
    export function count(label: string): Task<void>;
    export function countReset(label: string): void;
    export function group(label: string, ...parts: Slice<string>): Task<void>;
    export function groupEnd(): Task<void>;
    export function time(label: string): void;
    export function timeLog(label: string, ...parts: Slice<string>): Task<void>;
    export function timeEnd(label: string): Task<void>;
    export function clear(): Task<void>;
