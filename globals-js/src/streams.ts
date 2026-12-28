// Owns the byte-oriented web stream globals and their thin native bridge.
import { AbortSignal } from "./abort";
import { EventSubscription } from "./subscriptions/handle";
import type { NativeAbortSignal } from "./abort/handles";
import {
    NativeReadableStream,
    StreamLifetime,
    NativeReadableStreamDefaultController,
    NativeReadableStreamDefaultReader,
    NativeWritableStreamDefaultController,
    NativeWritableStreamDefaultWriter,
    NativeTransformStreamDefaultController
} from "./streams/handles";

import {
    StreamStrategy, PipeToOptions, ReadableStreamSource, ReadableStreamReadResult,
    WritableStreamSink, TransformStreamTransformer
} from "./streams/model";

export {
    StreamStrategy, PipeToOptions, ReadableStreamSource, ReadableStreamReadResult,
    WritableStreamSink, TransformStreamTransformer
} from "./streams/model";

declare class NativeWritableStream implements ImplicitlyCopyable {}
declare class NativeTransformStream implements ImplicitlyCopyable {}
declare class NativePipeAbort implements ImplicitlyCopyable {}

type NativeReadResult = { done: boolean, value: uint8[] | null };
type ReadStart = (controller: NativeReadableStreamDefaultController) => Task<void>;
type ReadCancel = (reason: string) => Task<void>;
type WriteFn = (chunk: owned<uint8[]>, controller: NativeWritableStreamDefaultController) => Task<void>;
type CloseFn = () => Task<void>;
type AbortFn = (reason: string) => Task<void>;
type ReadablePublicStart = (controller: ReadableStreamDefaultController) => Task<void>;
type ReadablePublicCancel = (reason: string) => Task<void>;
type SinkPublicWrite = (chunk: owned<uint8[]>, controller: WritableStreamDefaultController) => Task<void>;
type TransformPublicStart = (controller: TransformStreamDefaultController) => Task<void>;
type TransformPublicTransform = (chunk: owned<uint8[]>, controller: TransformStreamDefaultController) => Task<void>;
type TransformPublicFlush = (controller: TransformStreamDefaultController) => Task<void>;
type TransformStart = (controller: NativeTransformStreamDefaultController) => Task<void>;
type TransformTransform = (chunk: owned<uint8[]>, controller: NativeTransformStreamDefaultController) => Task<void>;
type TransformFlush = (controller: NativeTransformStreamDefaultController) => Task<void>;

declare function nativeReadableStreamEmpty(): NativeReadableStream;
declare function nativeReadableStreamCreate(
    start: owned<ReadStart | null>, pull: owned<ReadStart | null>, cancel: owned<ReadCancel | null>
): NativeReadableStream;
declare function nativeReadableStreamCreateWithStrategy(
    start: owned<ReadStart | null>, pull: owned<ReadStart | null>, cancel: owned<ReadCancel | null>, highWaterMark: int64
): NativeReadableStream;
declare function nativeReadableStreamFromSequence(source: owned<AsyncSequence<uint8[]>>): NativeReadableStream;
declare function nativeReadableStreamFromBytes(data: owned<uint8[]>): NativeReadableStream;
declare function nativeReadableStreamValues(stream: NativeReadableStream): AsyncSequence<uint8[]>;
declare function nativeReadableStreamGetReader(stream: NativeReadableStream): NativeReadableStreamDefaultReader;
declare function nativeReadableStreamLocked(stream: NativeReadableStream): boolean;
declare function nativeReadableStreamCancel(stream: NativeReadableStream, reason: string): Task<void>;
declare function nativeReadableStreamTee(stream: NativeReadableStream): NativeReadableStream[];
declare function nativeReadableControllerEnqueue(controller: NativeReadableStreamDefaultController, chunk: owned<uint8[]>): void;
declare function nativeReadableControllerClose(controller: NativeReadableStreamDefaultController): void;
declare function nativeReadableControllerError(controller: NativeReadableStreamDefaultController, message: string): void;
declare function nativeReadableControllerDesiredSize(controller: NativeReadableStreamDefaultController): int64 | null;
declare function nativeReaderRead(reader: NativeReadableStreamDefaultReader): Task<NativeReadResult>;
declare function nativeReaderCancel(reader: NativeReadableStreamDefaultReader, reason: string): Task<void>;
declare function nativeReaderReleaseLock(reader: NativeReadableStreamDefaultReader): void;
declare function nativeReaderClosed(reader: NativeReadableStreamDefaultReader): Task<void>;
declare function nativeWritableStreamEmpty(): NativeWritableStream;
declare function nativeWritableStreamCreate(
    write: owned<WriteFn | null>, close: owned<CloseFn | null>, abort: owned<AbortFn | null>
): NativeWritableStream;
declare function nativeWritableStreamCreateWithStrategy(
    write: owned<WriteFn | null>, close: owned<CloseFn | null>, abort: owned<AbortFn | null>, highWaterMark: int64
): NativeWritableStream;
declare function nativeWritableStreamGetWriter(stream: NativeWritableStream): NativeWritableStreamDefaultWriter;
declare function nativeWritableStreamLocked(stream: NativeWritableStream): boolean;
declare function nativeWritableStreamAbort(stream: NativeWritableStream, reason: string): Task<void>;
declare function nativeWritableStreamClose(stream: NativeWritableStream): Task<void>;
declare function nativeWritableControllerError(controller: NativeWritableStreamDefaultController, message: string): void;
declare function nativeWritableControllerSignal(controller: NativeWritableStreamDefaultController): NativeAbortSignal;
declare function nativeWriterWrite(writer: NativeWritableStreamDefaultWriter, chunk: owned<uint8[]>): Task<void>;
declare function nativeWriterClose(writer: NativeWritableStreamDefaultWriter): Task<void>;
declare function nativeWriterAbort(writer: NativeWritableStreamDefaultWriter, reason: string): Task<void>;
declare function nativeWriterReleaseLock(writer: NativeWritableStreamDefaultWriter): void;
declare function nativeWriterClosed(writer: NativeWritableStreamDefaultWriter): Task<void>;
declare function nativeWriterReady(writer: NativeWritableStreamDefaultWriter): Task<void>;
declare function nativeWriterDesiredSize(writer: NativeWritableStreamDefaultWriter): int64 | null;
declare function nativeTransformStreamCreate(
    start: owned<TransformStart | null>, transform: owned<TransformTransform | null>, flush: owned<TransformFlush | null>
): NativeTransformStream;
declare function nativeTransformStreamCreateWithStrategies(
    start: owned<TransformStart | null>, transform: owned<TransformTransform | null>, flush: owned<TransformFlush | null>,
    writableHighWaterMark: int64, readableHighWaterMark: int64
): NativeTransformStream;
declare function nativeTransformReadable(stream: NativeTransformStream): NativeReadableStream;
declare function nativeTransformWritable(stream: NativeTransformStream): NativeWritableStream;
declare function nativePipeThrough(source: NativeReadableStream, transform: NativeTransformStream): void;
declare function nativeTransformControllerEnqueue(controller: NativeTransformStreamDefaultController, chunk: owned<uint8[]>): void;
declare function nativeTransformControllerTerminate(controller: NativeTransformStreamDefaultController): void;
declare function nativeTransformControllerError(controller: NativeTransformStreamDefaultController, message: string): void;
declare function nativeTransformControllerDesiredSize(controller: NativeTransformStreamDefaultController): int64 | null;
declare function nativeCompressionStreamCreate(format: string): NativeTransformStream;
declare function nativeDecompressionStreamCreate(format: string): NativeTransformStream;
declare function nativeCreatePipeAbort(): NativePipeAbort;
declare function nativePipeAbortAbort(handle: NativePipeAbort, reason: string): void;
type PipeFlags = {
    preventClose: boolean, preventAbort: boolean, preventCancel: boolean
};

declare function nativePipeTo(
    source: NativeReadableStream, destination: NativeWritableStream,
    flags: PipeFlags, abortHandle: NativePipeAbort
): Task<void>;

export class ReadableStreamDefaultController implements Copyable {
    private readonly handle: NativeReadableStreamDefaultController;
    constructor(handle: NativeReadableStreamDefaultController) { this.handle = handle; }
    enqueue(chunk: owned<uint8[]>): void { nativeReadableControllerEnqueue(this.handle, move(chunk)); }
    close(): void { nativeReadableControllerClose(this.handle); }
    error(message: string): void { nativeReadableControllerError(this.handle, message); }
    desiredSize(): int64 | null { return nativeReadableControllerDesiredSize(this.handle); }
}

async function readFromReader(handle: NativeReadableStreamDefaultReader, lease: owned<Shared<StreamLifetime> | null>): Task<ReadableStreamReadResult> {
    const result = await nativeReaderRead(handle);
    const { done, value } = move(result);
    return new ReadableStreamReadResult(done, move(value));
}

export class ReadableStreamDefaultReader implements Copyable {
    private readonly lease: Shared<StreamLifetime> | null;
    private readonly handle: NativeReadableStreamDefaultReader;
    constructor(handle: NativeReadableStreamDefaultReader, lease: owned<Shared<StreamLifetime> | null>) {
        this.handle = handle;
        this.lease = move(lease);
    }
    read(): Task<ReadableStreamReadResult> { return readFromReader(this.handle, copy(this.lease)); }
    cancel(reason: string): Task<void> { return nativeReaderCancel(this.handle, reason); }
    releaseLock(): void { nativeReaderReleaseLock(this.handle); }
    closed(): Task<void> { return whileLive(nativeReaderClosed(this.handle), copy(this.lease)); }
}

function wrapReadableStart(callback: owned<ReadablePublicStart>): ReadStart {
    const user = move(callback);
    return move((handle: NativeReadableStreamDefaultController): Task<void> => {
        const controller = new ReadableStreamDefaultController(handle);
        return user(controller);
    });
}
function wrapReadableCancel(callback: owned<ReadablePublicCancel>): ReadCancel {
    const user = move(callback);
    return move((reason: string): Task<void> => { return user(reason); });
}
function createReadableStream(
    source: owned<ReadableStreamSource>, useStrategy: boolean, highWaterMark: int64
): NativeReadableStream {
    let pure = move(source);
    let nativeStart: ReadStart | null = null;
    let nativePull: ReadStart | null = null;
    let nativeCancel: ReadCancel | null = null;
    let start = replace(pure.start, null);
    if (start !== null) nativeStart = wrapReadableStart(move(start));
    let pull = replace(pure.pull, null);
    if (pull !== null) nativePull = wrapReadableStart(move(pull));
    let cancel = replace(pure.cancel, null);
    if (cancel !== null) nativeCancel = wrapReadableCancel(move(cancel));
    if (useStrategy) {
        return nativeReadableStreamCreateWithStrategy(
            move(nativeStart), move(nativePull), move(nativeCancel), highWaterMark
        );
    }
    return nativeReadableStreamCreate(move(nativeStart), move(nativePull), move(nativeCancel));
}

function forwardAbort(signal: AbortSignal, controller: NativePipeAbort): boolean {
    const reason = signal.reason();
    if (reason === null) return false;
    nativePipeAbortAbort(controller, reason);
    return true;
}

async function pipeToTask(
    source: NativeReadableStream, destination: NativeWritableStream,
    flags: PipeFlags, signal: AbortSignal | null
): Task<void> {
    let subscription: EventSubscription | null = null;
    const controller = nativeCreatePipeAbort();
    if (signal !== null && !forwardAbort(signal, controller)) {
        const listen = controller;
        const current = copy(signal);
        let mutableSignal = copy(signal);
        subscription = mutableSignal.onAbort(move((): void => {
            forwardAbort(current, listen);
        }));
    }
    let completed = false;
    try {
        await nativePipeTo(source, destination, flags, controller);
        completed = true;
    } finally {
        if (subscription !== null) subscription.close();
        if (!completed) nativePipeAbortAbort(controller, "");
    }
}

async function whileLive(task: owned<Task<void>>, lease: owned<Shared<StreamLifetime> | null>): Task<void> {
    await move(task);
}

async function* valuesWhileLive(
    source: owned<AsyncSequence<uint8[]>>, lease: owned<Shared<StreamLifetime>>
): AsyncSequence<uint8[]> {
    for await (const chunk of move(source)) yield move(chunk);
}

export class ReadableStream implements Copyable {
    private readonly lease: Shared<StreamLifetime> | null;
    private readonly handle: NativeReadableStream;
    constructor() { this.handle = nativeReadableStreamEmpty(); this.lease = null; }
    constructor(source: owned<ReadableStreamSource>) {
        this.lease = null;
        this.handle = createReadableStream(move(source), false, 0);
    }
    constructor(source: owned<ReadableStreamSource>, strategy: StreamStrategy) {
        this.lease = null;
        this.handle = createReadableStream(move(source), true, strategy.highWaterMark);
    }
    constructor(handle: NativeReadableStream) { this.handle = handle; this.lease = null; }
    constructor(source: owned<AsyncSequence<uint8[]>>, lifetime: owned<StreamLifetime>) {
        this.handle = nativeReadableStreamFromSequence(move(source));
        this.lease = new Shared<StreamLifetime>(move(lifetime));
    }
    constructor(handle: NativeReadableStream, lease: owned<Shared<StreamLifetime> | null>) {
        this.handle = handle;
        this.lease = move(lease);
    }
    static from(source: owned<AsyncSequence<uint8[]>>): ReadableStream {
        return new ReadableStream(nativeReadableStreamFromSequence(move(source)));
    }
    static from(data: owned<uint8[]>): ReadableStream {
        return new ReadableStream(nativeReadableStreamFromBytes(move(data)));
    }
    values(): AsyncSequence<uint8[]> {
        if (this.locked()) throw new Error("ERR_STREAM_LOCKED: ReadableStream is locked");
        const source = nativeReadableStreamValues(this.handle);
        if (this.lease === null) return move(source);
        return valuesWhileLive(move(source), copy(this.lease));
    }
    getReader(): ReadableStreamDefaultReader {
        if (this.locked()) throw new Error("ERR_STREAM_LOCKED: ReadableStream is locked");
        return new ReadableStreamDefaultReader(nativeReadableStreamGetReader(this.handle), copy(this.lease));
    }
    locked(): boolean { return nativeReadableStreamLocked(this.handle); }
    cancel(reason: string): Task<void> { return nativeReadableStreamCancel(this.handle, reason); }
    pipeTo(destination: WritableStream): Task<void> {
        return this.pipeTo(destination, new PipeToOptions());
    }
    pipeTo(destination: WritableStream, options: PipeToOptions): Task<void> {
        const task = destination.pipeFrom(this.handle, options);
        if (this.lease === null) return move(task);
        return whileLive(move(task), copy(this.lease));
    }
    pipeThrough(transform: TransformStream): ReadableStream {
        return transform.pipeFrom(this.handle, copy(this.lease));
    }
    tee(): ReadableStream[] {
        const handles = nativeReadableStreamTee(this.handle);
        let result: ReadableStream[] = [];
        for (const handle of handles) result.add(new ReadableStream(copy(handle), copy(this.lease)));
        return move(result);
    }
}

export class WritableStreamDefaultController implements Copyable {
    private readonly handle: NativeWritableStreamDefaultController;
    constructor(handle: NativeWritableStreamDefaultController) { this.handle = handle; }
    error(message: string): void { nativeWritableControllerError(this.handle, message); }
    signal(): AbortSignal { return new AbortSignal(nativeWritableControllerSignal(this.handle)); }
}

export class WritableStreamDefaultWriter implements Copyable {
    private readonly handle: NativeWritableStreamDefaultWriter;
    constructor(handle: NativeWritableStreamDefaultWriter) { this.handle = handle; }
    write(chunk: owned<uint8[]>): Task<void> { return nativeWriterWrite(this.handle, move(chunk)); }
    close(): Task<void> { return nativeWriterClose(this.handle); }
    abort(reason: string): Task<void> { return nativeWriterAbort(this.handle, reason); }
    releaseLock(): void { nativeWriterReleaseLock(this.handle); }
    closed(): Task<void> { return nativeWriterClosed(this.handle); }
    ready(): Task<void> { return nativeWriterReady(this.handle); }
    desiredSize(): int64 | null { return nativeWriterDesiredSize(this.handle); }
}

function wrapSinkWrite(callback: owned<SinkPublicWrite>): WriteFn {
    const user = move(callback);
    return move((chunk: owned<uint8[]>, handle: NativeWritableStreamDefaultController): Task<void> => {
        const controller = new WritableStreamDefaultController(handle);
        return user(move(chunk), controller);
    });
}
function wrapSinkClose(callback: owned<CloseFn>): CloseFn {
    const user = move(callback);
    return move((): Task<void> => { return user(); });
}
function wrapSinkAbort(callback: owned<AbortFn>): AbortFn {
    const user = move(callback);
    return move((reason: string): Task<void> => { return user(reason); });
}
function createWritableStream(
    sink: owned<WritableStreamSink>, useStrategy: boolean, highWaterMark: int64
): NativeWritableStream {
    let pure = move(sink);
    let nativeWrite: WriteFn | null = null;
    let nativeClose: CloseFn | null = null;
    let nativeAbort: AbortFn | null = null;
    let write = replace(pure.write, null);
    if (write !== null) nativeWrite = wrapSinkWrite(move(write));
    let close = replace(pure.close, null);
    if (close !== null) nativeClose = wrapSinkClose(move(close));
    let abort = replace(pure.abort, null);
    if (abort !== null) nativeAbort = wrapSinkAbort(move(abort));
    if (useStrategy) {
        return nativeWritableStreamCreateWithStrategy(
            move(nativeWrite), move(nativeClose), move(nativeAbort), highWaterMark
        );
    }
    return nativeWritableStreamCreate(move(nativeWrite), move(nativeClose), move(nativeAbort));
}

export class WritableStream implements Copyable {
    private readonly handle: NativeWritableStream;
    constructor() { this.handle = nativeWritableStreamEmpty(); }
    constructor(handle: NativeWritableStream) { this.handle = handle; }
    pipeFrom(source: NativeReadableStream, options: PipeToOptions): Task<void> {
        return pipeToTask(source, this.handle, {
            preventClose: options.preventClose ?? false,
            preventAbort: options.preventAbort ?? false,
            preventCancel: options.preventCancel ?? false
        }, options.signal);
    }
    constructor(sink: owned<WritableStreamSink>) {
        this.handle = createWritableStream(move(sink), false, 0);
    }
    constructor(sink: owned<WritableStreamSink>, strategy: StreamStrategy) {
        this.handle = createWritableStream(move(sink), true, strategy.highWaterMark);
    }
    getWriter(): WritableStreamDefaultWriter {
        if (this.locked()) throw new Error("ERR_STREAM_LOCKED: WritableStream is locked");
        return new WritableStreamDefaultWriter(nativeWritableStreamGetWriter(this.handle));
    }
    locked(): boolean { return nativeWritableStreamLocked(this.handle); }
    abort(reason: string): Task<void> { return nativeWritableStreamAbort(this.handle, reason); }
    close(): Task<void> { return nativeWritableStreamClose(this.handle); }
}

export class TransformStreamDefaultController implements Copyable {
    private readonly handle: NativeTransformStreamDefaultController;
    constructor(handle: NativeTransformStreamDefaultController) { this.handle = handle; }
    enqueue(chunk: owned<uint8[]>): void { nativeTransformControllerEnqueue(this.handle, move(chunk)); }
    terminate(): void { nativeTransformControllerTerminate(this.handle); }
    error(message: string): void { nativeTransformControllerError(this.handle, message); }
    desiredSize(): int64 | null { return nativeTransformControllerDesiredSize(this.handle); }
}

function wrapTransformStart(callback: owned<TransformPublicStart>): TransformStart {
    const user = move(callback);
    return move((handle: NativeTransformStreamDefaultController): Task<void> => {
        const controller = new TransformStreamDefaultController(handle);
        return user(controller);
    });
}
function wrapTransformTransform(callback: owned<TransformPublicTransform>): TransformTransform {
    const user = move(callback);
    return move((chunk: owned<uint8[]>, handle: NativeTransformStreamDefaultController): Task<void> => {
        const controller = new TransformStreamDefaultController(handle);
        return user(move(chunk), controller);
    });
}
function wrapTransformFlush(callback: owned<TransformPublicFlush>): TransformFlush {
    const user = move(callback);
    return move((handle: NativeTransformStreamDefaultController): Task<void> => {
        const controller = new TransformStreamDefaultController(handle);
        return user(controller);
    });
}
function createTransformStream(
    transformer: owned<TransformStreamTransformer>, useStrategies: boolean,
    writableHighWaterMark: int64, readableHighWaterMark: int64
): NativeTransformStream {
    let pure = move(transformer);
    let nativeStart: TransformStart | null = null;
    let nativeTransform: TransformTransform | null = null;
    let nativeFlush: TransformFlush | null = null;
    let start = replace(pure.start, null);
    if (start !== null) nativeStart = wrapTransformStart(move(start));
    let transform = replace(pure.transform, null);
    if (transform !== null) nativeTransform = wrapTransformTransform(move(transform));
    let flush = replace(pure.flush, null);
    if (flush !== null) nativeFlush = wrapTransformFlush(move(flush));
    if (useStrategies) {
        return nativeTransformStreamCreateWithStrategies(
            move(nativeStart), move(nativeTransform), move(nativeFlush),
            writableHighWaterMark, readableHighWaterMark
        );
    }
    return nativeTransformStreamCreate(move(nativeStart), move(nativeTransform), move(nativeFlush));
}

export class TransformStream implements Copyable {
    private readonly handle: NativeTransformStream;
    constructor() {
        this.handle = nativeTransformStreamCreate(null, null, null);
    }
    constructor(transformer: owned<TransformStreamTransformer>) {
        this.handle = createTransformStream(move(transformer), false, 0, 0);
    }
    constructor(
        transformer: owned<TransformStreamTransformer>,
        writableStrategy: StreamStrategy, readableStrategy: StreamStrategy
    ) {
        this.handle = createTransformStream(
            move(transformer), true, writableStrategy.highWaterMark, readableStrategy.highWaterMark
        );
    }
    pipeFrom(source: NativeReadableStream, lease: owned<Shared<StreamLifetime> | null>): ReadableStream {
        nativePipeThrough(source, this.handle);
        return new ReadableStream(nativeTransformReadable(this.handle), move(lease));
    }
    readable(): ReadableStream { return new ReadableStream(nativeTransformReadable(this.handle)); }
    writable(): WritableStream { return new WritableStream(nativeTransformWritable(this.handle)); }
}

function checkCompressionFormat(format: string): void {
    if (format !== "gzip" && format !== "deflate" && format !== "deflate-raw") {
        throw new Error("ERR_INVALID_ARG_VALUE: Unsupported compression format: " + format);
    }
}

export class CompressionStream implements Copyable {
    private readonly handle: NativeTransformStream;
    constructor(format: string) {
        checkCompressionFormat(format);
        this.handle = nativeCompressionStreamCreate(format);
    }
    readable(): ReadableStream { return new ReadableStream(nativeTransformReadable(this.handle)); }
    writable(): WritableStream { return new WritableStream(nativeTransformWritable(this.handle)); }
}

export class DecompressionStream implements Copyable {
    private readonly handle: NativeTransformStream;
    constructor(format: string) {
        checkCompressionFormat(format);
        this.handle = nativeDecompressionStreamCreate(format);
    }
    readable(): ReadableStream { return new ReadableStream(nativeTransformReadable(this.handle)); }
    writable(): WritableStream { return new WritableStream(nativeTransformWritable(this.handle)); }
}
