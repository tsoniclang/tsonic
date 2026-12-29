import type { NativeAbortSignal } from "../abort/host.js";

export interface HostNativeReadResult {
    done: boolean;
    value: Uint8Array | null;
}

export interface HostPipeFlags {
    preventClose: boolean;
    preventAbort: boolean;
    preventCancel: boolean;
}

export declare class NativeWritableStream {
    readonly locked: boolean;
    getWriter(): NativeWritableStreamDefaultWriter;
    abort(reason: string): Promise<void>;
    close(): Promise<void>;
    private constructor();
    private readonly identity: never;
}
export declare class NativeTransformStream {
    readonly readable: NativeReadableStream;
    readonly writable: NativeWritableStream;
    private constructor();
    private readonly identity: never;
}
export declare class NativePipeAbort {
    private constructor();
    private readonly identity: never;
}
export declare class NativeReadableStreamDefaultController {
    enqueue(chunk: Uint8Array): void;
    private constructor();
    private readonly identity: never;
}
export declare class NativeReadableStreamDefaultReader {
    cancel(reason: string): Promise<void>;
    releaseLock(): void;
    readonly closed: Promise<void>;
    private constructor();
    private readonly identity: never;
}
export declare class NativeWritableStreamDefaultController {
    readonly signal: NativeAbortSignal;
    private constructor();
    private readonly identity: never;
}
export declare class NativeWritableStreamDefaultWriter {
    write(chunk: Uint8Array): Promise<void>;
    close(): Promise<void>;
    abort(reason: string): Promise<void>;
    releaseLock(): void;
    readonly closed: Promise<void>;
    readonly ready: Promise<void>;
    private constructor();
    private readonly identity: never;
}
export declare class NativeTransformStreamDefaultController {
    enqueue(chunk: Uint8Array): void;
    private constructor();
    private readonly identity: never;
}
export declare class NativeReadableStream {
    readonly locked: boolean;
    getReader(): NativeReadableStreamDefaultReader;
    cancel(reason: string): Promise<void>;
    pipeThrough(transform: NativeTransformStream): NativeReadableStream;
    private constructor();
    private readonly identity: never;
}
export declare function nativeReadableStreamEmpty(): NativeReadableStream;
export declare function nativeReadableStreamCreate(
    start: ((controller: NativeReadableStreamDefaultController) => Promise<void>) | null,
    pull: ((controller: NativeReadableStreamDefaultController) => Promise<void>) | null,
    cancel: ((reason: string) => Promise<void>) | null,
): NativeReadableStream;
export declare function nativeReadableStreamCreateWithStrategy(
    start: ((controller: NativeReadableStreamDefaultController) => Promise<void>) | null,
    pull: ((controller: NativeReadableStreamDefaultController) => Promise<void>) | null,
    cancel: ((reason: string) => Promise<void>) | null,
    highWaterMark: string,
): NativeReadableStream;
export declare function nativeReadableStreamFromBytes(data: Uint8Array): NativeReadableStream;
export declare function nativeReadableStreamTee(stream: NativeReadableStream): NativeReadableStream[];
export declare function nativeReadableControllerClose(controller: NativeReadableStreamDefaultController): void;
export declare function nativeReadableControllerError(
    controller: NativeReadableStreamDefaultController,
    message: string,
): void;
export declare function nativeReadableControllerDesiredSize(
    controller: NativeReadableStreamDefaultController,
): string | null;
export declare function nativeReaderRead(reader: NativeReadableStreamDefaultReader): Promise<HostNativeReadResult>;
export declare function nativeWritableStreamEmpty(): NativeWritableStream;
export declare function nativeWritableStreamCreate(
    write: ((chunk: Uint8Array, controller: NativeWritableStreamDefaultController) => Promise<void>) | null,
    close: (() => Promise<void>) | null,
    abort: ((reason: string) => Promise<void>) | null,
): NativeWritableStream;
export declare function nativeWritableStreamCreateWithStrategy(
    write: ((chunk: Uint8Array, controller: NativeWritableStreamDefaultController) => Promise<void>) | null,
    close: (() => Promise<void>) | null,
    abort: ((reason: string) => Promise<void>) | null,
    highWaterMark: string,
): NativeWritableStream;
export declare function nativeWritableControllerError(
    controller: NativeWritableStreamDefaultController,
    message: string,
): void;
export declare function nativeWriterDesiredSize(writer: NativeWritableStreamDefaultWriter): string | null;
export declare function nativeTransformStreamCreate(
    start: ((controller: NativeTransformStreamDefaultController) => Promise<void>) | null,
    transform: ((chunk: Uint8Array, controller: NativeTransformStreamDefaultController) => Promise<void>) | null,
    flush: ((controller: NativeTransformStreamDefaultController) => Promise<void>) | null,
): NativeTransformStream;
export declare function nativeTransformStreamCreateWithStrategies(
    start: ((controller: NativeTransformStreamDefaultController) => Promise<void>) | null,
    transform: ((chunk: Uint8Array, controller: NativeTransformStreamDefaultController) => Promise<void>) | null,
    flush: ((controller: NativeTransformStreamDefaultController) => Promise<void>) | null,
    writableHighWaterMark: string,
    readableHighWaterMark: string,
): NativeTransformStream;
export declare function nativeTransformControllerTerminate(controller: NativeTransformStreamDefaultController): void;
export declare function nativeTransformControllerError(
    controller: NativeTransformStreamDefaultController,
    message: string,
): void;
export declare function nativeTransformControllerDesiredSize(
    controller: NativeTransformStreamDefaultController,
): string | null;
export declare function nativeCompressionStreamCreate(format: string): NativeTransformStream;
export declare function nativeDecompressionStreamCreate(format: string): NativeTransformStream;
export declare function nativeCreatePipeAbort(): NativePipeAbort;
export declare function nativePipeAbortAbort(handle: NativePipeAbort, reason: string): void;
export declare function nativePipeTo(
    source: NativeReadableStream,
    destination: NativeWritableStream,
    flags: HostPipeFlags,
    abortHandle: NativePipeAbort,
): Promise<void>;

export declare class ByteCursor {
    private constructor();
    next(): Promise<Uint8Array | null>;
    close(): void;
}
export declare function nativeReadableStreamValues(stream: NativeReadableStream): ByteCursor;
export declare function nativeReadableStreamFromSequence(next: () => Promise<Uint8Array | null>): NativeReadableStream;
