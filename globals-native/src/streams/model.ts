import { Copyable, ImplicitlyCopyable } from "lang:capabilities";
import type { AbortSignal } from "../abort";
import type {
    ReadableStreamDefaultController,
    TransformStreamDefaultController,
    WritableStreamDefaultController
} from "../streams";

export class StreamStrategy implements ImplicitlyCopyable {
    readonly highWaterMark: int64;
    constructor(highWaterMark: int64) {
        if (highWaterMark < 0) throw new Error("ERR_INVALID_ARG_VALUE: highWaterMark must be non-negative");
        this.highWaterMark = highWaterMark;
    }
}

export class PipeToOptions implements Copyable {
    preventClose: boolean | null;
    preventAbort: boolean | null;
    preventCancel: boolean | null;
    signal: AbortSignal | null;
    constructor() {
        this.preventClose = null;
        this.preventAbort = null;
        this.preventCancel = null;
        this.signal = null;
    }
}

export class ReadableStreamSource {
    start: ((controller: ReadableStreamDefaultController) => Task<void>) | null;
    pull: ((controller: ReadableStreamDefaultController) => Task<void>) | null;
    cancel: ((reason: string) => Task<void>) | null;
    constructor() {
        this.start = null;
        this.pull = null;
        this.cancel = null;
    }
}

export class ReadableStreamReadResult {
    readonly done: boolean;
    readonly value: uint8[] | null;
    constructor(done: boolean, value: owned<uint8[] | null>) {
        this.done = done;
        this.value = move(value);
    }
}

export class WritableStreamSink {
    write: ((chunk: owned<uint8[]>, controller: WritableStreamDefaultController) => Task<void>) | null;
    close: (() => Task<void>) | null;
    abort: ((reason: string) => Task<void>) | null;
    constructor() {
        this.write = null;
        this.close = null;
        this.abort = null;
    }
}

export class TransformStreamTransformer {
    start: ((controller: TransformStreamDefaultController) => Task<void>) | null;
    transform: ((chunk: owned<uint8[]>, controller: TransformStreamDefaultController) => Task<void>) | null;
    flush: ((controller: TransformStreamDefaultController) => Task<void>) | null;
    constructor() {
        this.start = null;
        this.transform = null;
        this.flush = null;
    }
}
