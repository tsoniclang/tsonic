import { replace } from "common:ownership";
import { Rc } from "common:rc";
import { Clone } from "lang:capabilities";
import { AsyncSequence } from "lang:sequences";
import { sourceStream, valuesOf } from "./streams/sequence";
import { int64From } from "common:numbers/exact";
import {
    HostNativeReadResult_Object,
    HostPipeFlags,
    NativePipeAbort,
    NativeTransformStream,
    NativeWritableStream,
    nativeCompressionStreamCreate,
    nativeCreatePipeAbort,
    nativeDecompressionStreamCreate,
    nativePipeAbortAbort,
    nativePipeTo as jsNativePipeTo,
    nativeReadableControllerClose,
    nativeReadableControllerDesiredSize as jsNativeReadableControllerDesiredSize,
    nativeReadableControllerError,
    nativeReadableStreamCreate,
    nativeReadableStreamCreateWithStrategy as jsNativeReadableStreamCreateWithStrategy,
    nativeReadableStreamEmpty,
    nativeReadableStreamFromBytes,
    nativeReadableStreamValues,
    nativeReadableStreamTee,
    nativeReaderRead as jsNativeReaderRead,
    nativeTransformControllerDesiredSize as jsNativeTransformControllerDesiredSize,
    nativeTransformControllerError,
    nativeTransformControllerTerminate,
    nativeTransformStreamCreate,
    nativeTransformStreamCreateWithStrategies as jsNativeTransformStreamCreateWithStrategies,
    nativeWritableControllerError,
    nativeWritableStreamCreate,
    nativeWritableStreamCreateWithStrategy as jsNativeWritableStreamCreateWithStrategy,
    nativeWritableStreamEmpty,
    nativeWriterDesiredSize as jsNativeWriterDesiredSize,
} from "./streams/host.js";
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
    NativeTransformStreamDefaultController,
} from "./streams/handles";

import {
    StreamStrategy,
    PipeToOptions,
    ReadableStreamSource,
    ReadableStreamReadResult,
    WritableStreamSink,
    TransformStreamTransformer,
} from "./streams/model";

export {
    StreamStrategy,
    PipeToOptions,
    ReadableStreamSource,
    ReadableStreamReadResult,
    WritableStreamSink,
    TransformStreamTransformer,
} from "./streams/model";

type NativeReadResult = { done: boolean; value: uint8[] | null };
type ReadStart = (controller: NativeReadableStreamDefaultController) => Task<void>;
type ReadCancel = (reason: string) => Task<void>;
type WriteFn = (chunk: uint8[], controller: NativeWritableStreamDefaultController) => Task<void>;
type CloseFn = () => Task<void>;
type AbortFn = (reason: string) => Task<void>;
type ReadablePublicStart = (controller: ReadableStreamDefaultController) => Task<void>;
type ReadablePublicCancel = (reason: string) => Task<void>;
type SinkPublicWrite = (chunk: owned<uint8[]>, controller: WritableStreamDefaultController) => Task<void>;
type TransformPublicStart = (controller: TransformStreamDefaultController) => Task<void>;
type TransformPublicTransform = (chunk: owned<uint8[]>, controller: TransformStreamDefaultController) => Task<void>;
type TransformPublicFlush = (controller: TransformStreamDefaultController) => Task<void>;
type TransformStart = (controller: NativeTransformStreamDefaultController) => Task<void>;
type TransformTransform = (chunk: uint8[], controller: NativeTransformStreamDefaultController) => Task<void>;
type TransformFlush = (controller: NativeTransformStreamDefaultController) => Task<void>;

function nativeReadableStreamCreateWithStrategy(
    start: owned<ReadStart | null>,
    pull: owned<ReadStart | null>,
    cancel: owned<ReadCancel | null>,
    highWaterMark: int64,
): NativeReadableStream {
    return jsNativeReadableStreamCreateWithStrategy(move(start), move(pull), move(cancel), `${highWaterMark}`);
}

function nativeReadableControllerDesiredSize(controller: NativeReadableStreamDefaultController): int64 | null {
    return readInt64OrNull(jsNativeReadableControllerDesiredSize(controller));
}
async function nativeReaderRead(reader: NativeReadableStreamDefaultReader): Task<NativeReadResult> {
    const result = await jsNativeReaderRead(reader);
    return readNativeReadResult(result);
}

function nativeWritableStreamCreateWithStrategy(
    write: owned<WriteFn | null>,
    close: owned<CloseFn | null>,
    abort: owned<AbortFn | null>,
    highWaterMark: int64,
): NativeWritableStream {
    return jsNativeWritableStreamCreateWithStrategy(move(write), move(close), move(abort), `${highWaterMark}`);
}

function nativeWriterDesiredSize(writer: NativeWritableStreamDefaultWriter): int64 | null {
    return readInt64OrNull(jsNativeWriterDesiredSize(writer));
}

function nativeTransformStreamCreateWithStrategies(
    start: owned<TransformStart | null>,
    transform: owned<TransformTransform | null>,
    flush: owned<TransformFlush | null>,
    writableHighWaterMark: int64,
    readableHighWaterMark: int64,
): NativeTransformStream {
    return jsNativeTransformStreamCreateWithStrategies(
        move(start),
        move(transform),
        move(flush),
        `${writableHighWaterMark}`,
        `${readableHighWaterMark}`,
    );
}

function nativeTransformControllerDesiredSize(controller: NativeTransformStreamDefaultController): int64 | null {
    return readInt64OrNull(jsNativeTransformControllerDesiredSize(controller));
}

type PipeFlags = {
    preventClose: boolean;
    preventAbort: boolean;
    preventCancel: boolean;
};

function nativePipeTo(
    source: NativeReadableStream,
    destination: NativeWritableStream,
    flags: PipeFlags,
    abortHandle: NativePipeAbort,
): Task<void> {
    return jsNativePipeTo(source, destination, sendPipeFlags(flags), abortHandle);
}

export class ReadableStreamDefaultController implements Clone {
    private readonly handle: NativeReadableStreamDefaultController;
    constructor(handle: NativeReadableStreamDefaultController) {
        this.handle = handle;
    }
    enqueue(chunk: owned<uint8[]>): void {
        this.handle.enqueue(chunk);
    }
    close(): void {
        nativeReadableControllerClose(this.handle);
    }
    error(message: string): void {
        nativeReadableControllerError(this.handle, message);
    }
    desiredSize(): int64 | null {
        return nativeReadableControllerDesiredSize(this.handle);
    }
}

async function readFromReader(
    handle: NativeReadableStreamDefaultReader,
    lease: owned<Rc<StreamLifetime> | null>,
): Task<ReadableStreamReadResult> {
    const result = await nativeReaderRead(handle);
    const { done, value } = move(result);
    return new ReadableStreamReadResult(done, move(value));
}

export class ReadableStreamDefaultReader implements Clone {
    private readonly lease: Rc<StreamLifetime> | null;
    private readonly handle: NativeReadableStreamDefaultReader;
    constructor(handle: NativeReadableStreamDefaultReader, lease: owned<Rc<StreamLifetime> | null>) {
        this.handle = handle;
        this.lease = move(lease);
    }
    read(): Task<ReadableStreamReadResult> {
        return readFromReader(this.handle, this.lease.clone());
    }
    cancel(reason: string): Task<void> {
        return this.handle.cancel(reason);
    }
    releaseLock(): void {
        this.handle.releaseLock();
    }
    closed(): Task<void> {
        return whileLive(this.handle.closed(), this.lease.clone());
    }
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
    return move((reason: string): Task<void> => {
        return user(reason);
    });
}
function createReadableStream(
    source: owned<ReadableStreamSource>,
    useStrategy: boolean,
    highWaterMark: int64,
): NativeReadableStream {
    let pure = move(source);
    let nativeStart: ReadStart | null = null;
    let nativePull: ReadStart | null = null;
    let nativeCancel: ReadCancel | null = null;
    let start = replace(pure.start, null);
    if (start !== null) {
        nativeStart = wrapReadableStart(move(start));
    }
    let pull = replace(pure.pull, null);
    if (pull !== null) {
        nativePull = wrapReadableStart(move(pull));
    }
    let cancel = replace(pure.cancel, null);
    if (cancel !== null) {
        nativeCancel = wrapReadableCancel(move(cancel));
    }
    if (useStrategy) {
        return nativeReadableStreamCreateWithStrategy(
            move(nativeStart),
            move(nativePull),
            move(nativeCancel),
            highWaterMark,
        );
    }
    return nativeReadableStreamCreate(move(nativeStart), move(nativePull), move(nativeCancel));
}

function forwardAbort(signal: AbortSignal, controller: NativePipeAbort): boolean {
    const reason = signal.reason();
    if (reason === null) {
        return false;
    }
    nativePipeAbortAbort(controller, reason);
    return true;
}

async function pipeToTask(
    source: NativeReadableStream,
    destination: NativeWritableStream,
    flags: PipeFlags,
    signal: AbortSignal | null,
): Task<void> {
    let subscription: EventSubscription | null = null;
    const controller = nativeCreatePipeAbort();
    if (signal !== null && !forwardAbort(signal, controller)) {
        const listen = controller;
        const current = signal.clone();
        let mutableSignal = signal.clone();
        subscription = mutableSignal.onAbort(
            move((): void => {
                forwardAbort(current, listen);
            }),
        );
    }
    let completed = false;
    try {
        await nativePipeTo(source, destination, flags, controller);
        completed = true;
    } finally {
        if (subscription !== null) {
            subscription.close();
        }
        if (!completed) {
            nativePipeAbortAbort(controller, "");
        }
    }
}

async function whileLive(task: owned<Task<void>>, lease: owned<Rc<StreamLifetime> | null>): Task<void> {
    await move(task);
}

async function* valuesWhileLive(
    source: owned<AsyncSequence<uint8[]>>,
    lease: owned<Rc<StreamLifetime>>,
): AsyncSequence<uint8[]> {
    for await (const chunk of move(source)) {
        yield move(chunk);
    }
}

export class ReadableStream implements Clone {
    private readonly lease: Rc<StreamLifetime> | null;
    private readonly handle: NativeReadableStream;
    constructor() {
        this.handle = nativeReadableStreamEmpty();
        this.lease = null;
    }
    constructor(source: owned<ReadableStreamSource>) {
        this.lease = null;
        this.handle = createReadableStream(move(source), false, 0);
    }
    constructor(source: owned<ReadableStreamSource>, strategy: StreamStrategy) {
        this.lease = null;
        this.handle = createReadableStream(move(source), true, strategy.highWaterMark);
    }
    constructor(handle: NativeReadableStream) {
        this.handle = handle;
        this.lease = null;
    }
    constructor(source: owned<AsyncSequence<uint8[]>>, lifetime: owned<StreamLifetime>) {
        this.handle = sourceStream(move(source));
        this.lease = new Rc<StreamLifetime>(move(lifetime));
    }
    constructor(handle: NativeReadableStream, lease: owned<Rc<StreamLifetime> | null>) {
        this.handle = handle;
        this.lease = move(lease);
    }
    static from(source: owned<AsyncSequence<uint8[]>>): ReadableStream {
        return new ReadableStream(sourceStream(move(source)));
    }
    static from(data: owned<uint8[]>): ReadableStream {
        return new ReadableStream(nativeReadableStreamFromBytes(move(data)));
    }
    values(): AsyncSequence<uint8[]> {
        if (this.locked()) {
            throw new Error("ERR_STREAM_LOCKED: ReadableStream is locked");
        }
        const source = valuesOf(nativeReadableStreamValues(this.handle));
        if (this.lease === null) {
            return move(source);
        }
        return valuesWhileLive(move(source), this.lease.clone());
    }
    getReader(): ReadableStreamDefaultReader {
        if (this.locked()) {
            throw new Error("ERR_STREAM_LOCKED: ReadableStream is locked");
        }
        return new ReadableStreamDefaultReader(this.handle.getReader(), this.lease.clone());
    }
    locked(): boolean {
        return this.handle.locked();
    }
    cancel(reason: string): Task<void> {
        return this.handle.cancel(reason);
    }
    pipeTo(destination: WritableStream): Task<void> {
        return this.pipeTo(destination, new PipeToOptions());
    }
    pipeTo(destination: WritableStream, options: PipeToOptions): Task<void> {
        const task = destination.pipeFrom(this.handle, options);
        if (this.lease === null) {
            return move(task);
        }
        return whileLive(move(task), this.lease.clone());
    }
    pipeThrough(transform: TransformStream): ReadableStream {
        return transform.pipeFrom(this.handle, this.lease.clone());
    }
    tee(): ReadableStream[] {
        const handles = nativeReadableStreamTee(this.handle);
        let result: ReadableStream[] = [];
        for (const handle of handles) {
            result.push(new ReadableStream(handle.clone(), this.lease.clone()));
        }
        return move(result);
    }
}

export class WritableStreamDefaultController implements Clone {
    private readonly handle: NativeWritableStreamDefaultController;
    constructor(handle: NativeWritableStreamDefaultController) {
        this.handle = handle;
    }
    error(message: string): void {
        nativeWritableControllerError(this.handle, message);
    }
    signal(): AbortSignal {
        return new AbortSignal(this.handle.signal());
    }
}

export class WritableStreamDefaultWriter implements Clone {
    private readonly handle: NativeWritableStreamDefaultWriter;
    constructor(handle: NativeWritableStreamDefaultWriter) {
        this.handle = handle;
    }
    write(chunk: owned<uint8[]>): Task<void> {
        return this.handle.write(move(chunk));
    }
    close(): Task<void> {
        return this.handle.close();
    }
    abort(reason: string): Task<void> {
        return this.handle.abort(reason);
    }
    releaseLock(): void {
        this.handle.releaseLock();
    }
    closed(): Task<void> {
        return this.handle.closed();
    }
    ready(): Task<void> {
        return this.handle.ready();
    }
    desiredSize(): int64 | null {
        return nativeWriterDesiredSize(this.handle);
    }
}

function wrapSinkWrite(callback: owned<SinkPublicWrite>): WriteFn {
    const user = move(callback);
    return move((chunk: uint8[], handle: NativeWritableStreamDefaultController): Task<void> => {
        const controller = new WritableStreamDefaultController(handle);
        return user([...chunk], controller);
    });
}
function wrapSinkClose(callback: owned<CloseFn>): CloseFn {
    const user = move(callback);
    return move((): Task<void> => {
        return user();
    });
}
function wrapSinkAbort(callback: owned<AbortFn>): AbortFn {
    const user = move(callback);
    return move((reason: string): Task<void> => {
        return user(reason);
    });
}
function createWritableStream(
    sink: owned<WritableStreamSink>,
    useStrategy: boolean,
    highWaterMark: int64,
): NativeWritableStream {
    let pure = move(sink);
    let nativeWrite: WriteFn | null = null;
    let nativeClose: CloseFn | null = null;
    let nativeAbort: AbortFn | null = null;
    let write = replace(pure.write, null);
    if (write !== null) {
        nativeWrite = wrapSinkWrite(move(write));
    }
    let close = replace(pure.close, null);
    if (close !== null) {
        nativeClose = wrapSinkClose(move(close));
    }
    let abort = replace(pure.abort, null);
    if (abort !== null) {
        nativeAbort = wrapSinkAbort(move(abort));
    }
    if (useStrategy) {
        return nativeWritableStreamCreateWithStrategy(
            move(nativeWrite),
            move(nativeClose),
            move(nativeAbort),
            highWaterMark,
        );
    }
    return nativeWritableStreamCreate(move(nativeWrite), move(nativeClose), move(nativeAbort));
}

export class WritableStream implements Clone {
    private readonly handle: NativeWritableStream;
    constructor() {
        this.handle = nativeWritableStreamEmpty();
    }
    constructor(handle: NativeWritableStream) {
        this.handle = handle;
    }
    pipeFrom(source: NativeReadableStream, options: PipeToOptions): Task<void> {
        return pipeToTask(
            source,
            this.handle,
            {
                preventClose: options.preventClose ?? false,
                preventAbort: options.preventAbort ?? false,
                preventCancel: options.preventCancel ?? false,
            },
            options.signal,
        );
    }
    constructor(sink: owned<WritableStreamSink>) {
        this.handle = createWritableStream(move(sink), false, 0);
    }
    constructor(sink: owned<WritableStreamSink>, strategy: StreamStrategy) {
        this.handle = createWritableStream(move(sink), true, strategy.highWaterMark);
    }
    getWriter(): WritableStreamDefaultWriter {
        if (this.locked()) {
            throw new Error("ERR_STREAM_LOCKED: WritableStream is locked");
        }
        return new WritableStreamDefaultWriter(this.handle.getWriter());
    }
    locked(): boolean {
        return this.handle.locked();
    }
    abort(reason: string): Task<void> {
        return this.handle.abort(reason);
    }
    close(): Task<void> {
        return this.handle.close();
    }
}

export class TransformStreamDefaultController implements Clone {
    private readonly handle: NativeTransformStreamDefaultController;
    constructor(handle: NativeTransformStreamDefaultController) {
        this.handle = handle;
    }
    enqueue(chunk: owned<uint8[]>): void {
        this.handle.enqueue(chunk);
    }
    terminate(): void {
        nativeTransformControllerTerminate(this.handle);
    }
    error(message: string): void {
        nativeTransformControllerError(this.handle, message);
    }
    desiredSize(): int64 | null {
        return nativeTransformControllerDesiredSize(this.handle);
    }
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
    return move((chunk: uint8[], handle: NativeTransformStreamDefaultController): Task<void> => {
        const controller = new TransformStreamDefaultController(handle);
        return user([...chunk], controller);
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
    transformer: owned<TransformStreamTransformer>,
    useStrategies: boolean,
    writableHighWaterMark: int64,
    readableHighWaterMark: int64,
): NativeTransformStream {
    let pure = move(transformer);
    let nativeStart: TransformStart | null = null;
    let nativeTransform: TransformTransform | null = null;
    let nativeFlush: TransformFlush | null = null;
    let start = replace(pure.start, null);
    if (start !== null) {
        nativeStart = wrapTransformStart(move(start));
    }
    let transform = replace(pure.transform, null);
    if (transform !== null) {
        nativeTransform = wrapTransformTransform(move(transform));
    }
    let flush = replace(pure.flush, null);
    if (flush !== null) {
        nativeFlush = wrapTransformFlush(move(flush));
    }
    if (useStrategies) {
        return nativeTransformStreamCreateWithStrategies(
            move(nativeStart),
            move(nativeTransform),
            move(nativeFlush),
            writableHighWaterMark,
            readableHighWaterMark,
        );
    }
    return nativeTransformStreamCreate(move(nativeStart), move(nativeTransform), move(nativeFlush));
}

export class TransformStream implements Clone {
    private readonly handle: NativeTransformStream;
    constructor() {
        this.handle = nativeTransformStreamCreate(null, null, null);
    }
    constructor(transformer: owned<TransformStreamTransformer>) {
        this.handle = createTransformStream(move(transformer), false, 0, 0);
    }
    constructor(
        transformer: owned<TransformStreamTransformer>,
        writableStrategy: StreamStrategy,
        readableStrategy: StreamStrategy,
    ) {
        this.handle = createTransformStream(
            move(transformer),
            true,
            writableStrategy.highWaterMark,
            readableStrategy.highWaterMark,
        );
    }
    pipeFrom(source: NativeReadableStream, lease: owned<Rc<StreamLifetime> | null>): ReadableStream {
        source.pipeThrough(this.handle);
        return new ReadableStream(this.handle.readable(), move(lease));
    }
    readable(): ReadableStream {
        return new ReadableStream(this.handle.readable());
    }
    writable(): WritableStream {
        return new WritableStream(this.handle.writable());
    }
}

function checkCompressionFormat(format: string): void {
    if (format !== "gzip" && format !== "deflate" && format !== "deflate-raw") {
        throw new Error("ERR_INVALID_ARG_VALUE: Unsupported compression format: " + format);
    }
}

export class CompressionStream implements Clone {
    private readonly handle: NativeTransformStream;
    constructor(format: string) {
        checkCompressionFormat(format);
        this.handle = nativeCompressionStreamCreate(format);
    }
    readable(): ReadableStream {
        return new ReadableStream(this.handle.readable());
    }
    writable(): WritableStream {
        return new WritableStream(this.handle.writable());
    }
}

export class DecompressionStream implements Clone {
    private readonly handle: NativeTransformStream;
    constructor(format: string) {
        checkCompressionFormat(format);
        this.handle = nativeDecompressionStreamCreate(format);
    }
    readable(): ReadableStream {
        return new ReadableStream(this.handle.readable());
    }
    writable(): WritableStream {
        return new WritableStream(this.handle.writable());
    }
}

function readInt64OrNull(item: string | null): int64 | null {
    if (item === null) {
        return null;
    }
    return int64From(item);
}

function readNativeReadResult(item: HostNativeReadResult_Object): NativeReadResult {
    return {
        done: item.done(),
        value: item.value(),
    };
}

function sendPipeFlags(item: PipeFlags): HostPipeFlags {
    return new HostPipeFlags(item.preventClose, item.preventAbort, item.preventCancel);
}
