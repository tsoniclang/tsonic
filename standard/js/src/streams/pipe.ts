import type { AbortSignal } from "../abort";
import type { EventSubscription } from "../subscriptions/handle";
import { PipeToOptions } from "./model";
import { NativeReadableStream, NativeReadableStreamDefaultReader, StreamLifetime, cancelRead, take } from "./read";
import { Monitor, Waiters } from "./wait";
import { NativeWritableStream, NativeWritableStreamDefaultWriter, WritableStreamDefaultWriter, status } from "./write";

class Changes implements Monitor {
    readonly source: NativeReadableStream;
    readonly target: NativeWritableStream;
    readonly signal: AbortSignal | null;
    readonly reading: boolean;

    constructor(source: NativeReadableStream, target: NativeWritableStream, signal: AbortSignal | null, reading: boolean) {
        this.source = copy(source);
        this.target = copy(target);
        this.signal = copy(signal);
        this.reading = reading;
    }

    check(): void {
        if (this.signal !== null) this.signal.throwIfAborted();
        let error: string | null;
        if (this.reading) {
            using guard = this.target.controller.state.value.lock();
            error = guard.value.error;
        } else {
            using guard = this.source.controller.state.value.lock();
            error = guard.value.error;
        }
        if (error !== null) throw new Error(error);
    }

    changed(): Waiters {
        if (this.reading) {
            using guard = this.target.controller.state.value.lock();
            return copy(guard.value.changed);
        }
        using guard = this.source.controller.state.value.lock();
        return copy(guard.value.changed);
    }
}

class Pipe {
    readonly reader: NativeReadableStreamDefaultReader;
    readonly port: NativeWritableStreamDefaultWriter;
    readonly writer: WritableStreamDefaultWriter;
    readonly options: PipeToOptions;

    constructor(source: NativeReadableStream, target: NativeWritableStream, options: PipeToOptions) {
        if (target.locked()) throw new Error("ERR_STREAM_LOCKED: WritableStream is locked");
        this.reader = new NativeReadableStreamDefaultReader(source);
        this.port = new NativeWritableStreamDefaultWriter(target);
        this.writer = new WritableStreamDefaultWriter(this.port);
        this.options = copy(options);
    }

    monitor(reading: boolean): Changes {
        return new Changes(this.reader.source, this.port.target, this.options.signal, reading);
    }

    listen(): EventSubscription | null {
        let signal = copy(this.options.signal);
        if (signal === null) return null;
        signal.throwIfAborted();
        const reads = this.monitor(false).changed();
        const writes = this.monitor(true).changed();
        return signal.onAbort(move((): void => {
            reads.wake();
            writes.wake();
        }));
    }

    sourceFailed(): boolean {
        using guard = this.reader.source.controller.state.value.lock();
        return guard.value.error !== null;
    }

    targetFailed(): boolean {
        using guard = this.port.target.controller.state.value.lock();
        return guard.value.error !== null;
    }
}

async function transfer(pipe: owned<Pipe>): Task<void> {
    let listener: EventSubscription | null = null;
    try {
        listener = pipe.listen();
        while (true) {
            await status(copy(pipe.port), true, pipe.monitor(false));
            const result = await take(copy(pipe.reader), null, pipe.monitor(true));
            if (result.done) break;
            const { done, value } = move(result);
            if (value !== null) await pipe.writer.write(move(value));
        }
        if (!(pipe.options.preventClose ?? false)) await pipe.writer.close();
    } catch (error) {
        const abort = !pipe.targetFailed() && !(pipe.options.preventAbort ?? false);
        const cancel = !pipe.sourceFailed() && !(pipe.options.preventCancel ?? false);
        let pending: Task<void> | null = null;
        if (abort) pending = pipe.writer.abort(error.message);
        if (cancel) await cancelRead(copy(pipe.reader.source), pipe.reader.id, error.message);
        if (pending !== null) await move(pending);
        throw move(error);
    } finally {
        if (listener !== null) listener.close();
        pipe.reader.release();
        pipe.writer.releaseLock();
    }
}

export function pipe(source: NativeReadableStream, target: NativeWritableStream, options: PipeToOptions): Task<void> {
    return transfer(new Pipe(source, target, options));
}

export async function retain(work: owned<Task<void>>, lease: owned<Shared<StreamLifetime> | null>): Task<void> {
    await move(work);
}

export class Piping implements StreamLifetime {
    readonly task: Task<void>;
    constructor(task: owned<Task<void>>) { this.task = move(task); }
    finish(): void {}
}
