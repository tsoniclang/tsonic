import { Clone } from "lang:capabilities";
import { pipe } from "./pipe";
import type { NativeReadableStream, NativeReadableStreamDefaultController } from "./read";
import { PipeToOptions, StreamStrategy, WritableStreamSink } from "./model";
import {
    NativeWritableStream,
    NativeWritableStreamDefaultController,
    NativeWritableStreamDefaultWriter,
    WritableStreamDefaultController,
    WritableStreamDefaultWriter,
    endWrite,
} from "./write";

export interface Sink {
    start(): Task<void>;
    write(chunk: owned<uint8[]>, controller: WritableStreamDefaultController): Task<void>;
    close(): Task<void>;
    abort(reason: string): Task<void>;
    fail(reason: string): void;
}

export async function done(): Task<void> {}

class Destination implements Sink {
    readonly sink: WritableStreamSink;

    constructor(sink: owned<WritableStreamSink>) {
        this.sink = move(sink);
    }

    start(): Task<void> {
        return done();
    }
    write(chunk: owned<uint8[]>, controller: WritableStreamDefaultController): Task<void> {
        if (this.sink.write !== null) {
            return this.sink.write(move(chunk), controller);
        }
        return done();
    }
    close(): Task<void> {
        if (this.sink.close !== null) {
            return this.sink.close();
        }
        return done();
    }
    abort(reason: string): Task<void> {
        if (this.sink.abort !== null) {
            return this.sink.abort(reason);
        }
        return done();
    }
    fail(reason: string): void {}
}

async function take(handle: owned<NativeWritableStreamDefaultController>): Task<uint8[] | null> {
    while (true) {
        let wait: Task<void>;
        {
            let guard = handle.state.value.lock();
            if (guard.value.error !== null) {
                return null;
            }
            if (!guard.value.queue.isEmpty()) {
                guard.value.writing = true;
                return guard.value.queue.take();
            }
            if (guard.value.closing) {
                return null;
            }
            wait = guard.value.changed.next();
        }
        await move(wait);
    }
}

function accepted(handle: NativeWritableStreamDefaultController): void {
    let guard = handle.state.value.lock();
    guard.value.writing = false;
    guard.value.accepted += 1;
    guard.value.changed.wake();
}

function finish(handle: NativeWritableStreamDefaultController): void {
    let guard = handle.state.value.lock();
    guard.value.writing = false;
    guard.value.finished = true;
    guard.value.changed.wake();
}

function failure(handle: NativeWritableStreamDefaultController, reason: string, aborting: boolean): void {
    let guard = handle.state.value.lock();
    if (aborting) {
        guard.value.abortError = reason;
    }
    guard.value.fail(reason);
}

async function run(handle: owned<NativeWritableStreamDefaultController>, sink: owned<Sink>): Task<void> {
    let aborting = false;
    try {
        const controller = new WritableStreamDefaultController(handle);
        await sink.start();
        while (true) {
            const chunk = await take(handle.clone());
            if (chunk === null) {
                break;
            }
            await sink.write(move(chunk), controller);
            accepted(handle);
        }
        let error: string | null;
        {
            let guard = handle.state.value.lock();
            error = guard.value.error;
            aborting = guard.value.abortReason !== null;
        }
        if (error === null) {
            await sink.close();
        } else if (aborting) {
            await sink.abort(error);
        } else {
            sink.fail(error);
        }
    } catch (error) {
        failure(handle, error.message, aborting);
        sink.fail(error.message);
    } finally {
        finish(handle);
    }
}

export function serve(
    handle: NativeWritableStreamDefaultController,
    sink: owned<Sink>,
    output: NativeReadableStreamDefaultController | null,
): NativeWritableStream {
    const work = run(handle.clone(), move(sink));
    return new NativeWritableStream(handle, move(work), output);
}

function writable(sink: owned<WritableStreamSink>, capacity: int64): NativeWritableStream {
    return serve(new NativeWritableStreamDefaultController(capacity), new Destination(move(sink)), null);
}

export class WritableStream implements Clone {
    private readonly handle: NativeWritableStream;
    constructor() {
        this.handle = writable(new WritableStreamSink(), 1);
    }
    constructor(handle: NativeWritableStream) {
        this.handle = handle.clone();
    }
    constructor(sink: owned<WritableStreamSink>) {
        this.handle = writable(move(sink), 1);
    }
    constructor(sink: owned<WritableStreamSink>, strategy: StreamStrategy) {
        this.handle = writable(move(sink), strategy.highWaterMark);
    }

    getWriter(): WritableStreamDefaultWriter {
        return new WritableStreamDefaultWriter(new NativeWritableStreamDefaultWriter(this.handle));
    }
    locked(): boolean {
        return this.handle.locked();
    }
    abort(reason: string): Task<void> {
        return endWrite(this.handle.clone(), 0, reason);
    }
    close(): Task<void> {
        return endWrite(this.handle.clone(), 0, null);
    }

    pipeFrom(source: NativeReadableStream, options: PipeToOptions): Task<void> {
        return pipe(source, this.handle, options);
    }
}
