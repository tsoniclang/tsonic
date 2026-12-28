import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
import { ByteQueue } from "common:streams/bytes";
import type { NativeWritableStreamDefaultController } from "./write";
import { Monitor, Waiters } from "./wait";
import { ReadableStreamReadResult } from "./model";

export interface StreamLifetime {
    finish(): void;
}

export class Driver {
    readonly task: Task<void> | null;
    constructor(task: owned<Task<void> | null>) {
        this.task = move(task);
    }
}

export class ReadState {
    readonly capacity: int64;
    readonly changed: Waiters;
    queue: ByteQueue;
    waiting: uint32;
    ending: boolean;
    error: string | null;
    cancelled: string | null;
    running: boolean;
    cancelError: string | null;
    lock: uint64;
    next: uint64;
    revision: uint64;

    constructor(capacity: int64, changed: Waiters) {
        this.capacity = capacity;
        this.changed = copy(changed);
        this.queue = new ByteQueue();
        this.waiting = 0;
        this.ending = false;
        this.error = null;
        this.cancelled = null;
        this.running = false;
        this.cancelError = null;
        this.lock = 0;
        this.next = 1;
        this.revision = 0;
    }

    wants(): boolean {
        return !this.ending && this.queue.wants(this.capacity, this.waiting);
    }

    notify(this: mut<ReadState>): void {
        this.revision += 1;
        this.changed.wake();
    }

    close(this: mut<ReadState>): void {
        if (this.ending) return;
        this.ending = true;
        this.notify();
    }

    fail(this: mut<ReadState>, message: string): void {
        if (this.ending) return;
        this.error = message;
        this.queue.clear();
        this.close();
    }

    cancel(this: mut<ReadState>, reason: string): void {
        if (this.ending && this.queue.isEmpty()) return;
        if (!this.ending) this.cancelled = reason;
        this.queue.clear();
        this.ending = true;
        this.notify();
    }
}

export class NativeReadableStreamDefaultController implements Copyable {
    readonly state: Shared<Mutex<ReadState>>;

    constructor(capacity: int64) {
        this.state = new Shared<Mutex<ReadState>>(new Mutex<ReadState>(new ReadState(capacity, new Waiters())));
    }

    constructor(capacity: int64, changed: Waiters) {
        this.state = new Shared<Mutex<ReadState>>(new Mutex<ReadState>(new ReadState(capacity, changed)));
    }
}

export class ReadableStreamDefaultController implements Copyable {
    private readonly handle: NativeReadableStreamDefaultController;
    constructor(handle: NativeReadableStreamDefaultController) { this.handle = copy(handle); }

    enqueue(chunk: owned<uint8[]>): void {
        using guard = this.handle.state.value.lock();
        if (guard.value.ending) throw new Error("ERR_INVALID_STATE: stream has ended");
        guard.value.queue.push(move(chunk));
        guard.value.notify();
    }

    close(): void {
        using guard = this.handle.state.value.lock();
        if (guard.value.ending) throw new Error("ERR_INVALID_STATE: stream has ended");
        guard.value.close();
    }

    error(message: string): void {
        using guard = this.handle.state.value.lock();
        guard.value.fail(message);
    }

    desiredSize(): int64 | null {
        using guard = this.handle.state.value.lock();
        if (guard.value.error !== null) return null;
        if (guard.value.ending && guard.value.queue.isEmpty()) return 0;
        return guard.value.queue.spare(guard.value.capacity);
    }
}

export class NativeReadableStream implements Copyable {
    readonly controller: NativeReadableStreamDefaultController;
    readonly driver: Shared<Driver>;
    readonly input: NativeWritableStreamDefaultController | null;

    constructor(controller: NativeReadableStreamDefaultController, work: owned<Task<void> | null>) {
        this.controller = copy(controller);
        this.driver = new Shared<Driver>(new Driver(move(work)));
        this.input = null;
    }

    constructor(controller: NativeReadableStreamDefaultController, driver: Shared<Driver>, input: NativeWritableStreamDefaultController | null) {
        this.controller = copy(controller);
        this.driver = copy(driver);
        this.input = copy(input);
    }

    cancel(id: uint64, reason: string): void {
        {
            using guard = this.controller.state.value.lock();
            if (guard.value.lock !== id) throw new Error("ERR_STREAM_LOCKED: reader is not active");
            const error = guard.value.error;
            if (error !== null) throw new Error(error);
            guard.value.cancel(reason);
        }
        if (this.input !== null) this.input.fail(reason);
    }

    locked(): boolean {
        using guard = this.controller.state.value.lock();
        return guard.value.lock !== 0;
    }
}

export class NativeReadableStreamDefaultReader implements Copyable {
    readonly source: NativeReadableStream;
    readonly id: uint64;

    constructor(source: NativeReadableStream) {
        this.source = copy(source);
        using guard = source.controller.state.value.lock();
        if (guard.value.lock !== 0) throw new Error("ERR_STREAM_LOCKED: ReadableStream is locked");
        this.id = guard.value.next;
        guard.value.lock = guard.value.next;
        guard.value.next += 1;
    }

    release(): void {
        using guard = this.source.controller.state.value.lock();
        if (guard.value.lock !== this.id) return;
        guard.value.lock = 0;
        guard.value.notify();
    }

    stop(reason: string): void {
        {
            using guard = this.source.controller.state.value.lock();
            if (guard.value.lock !== this.id || guard.value.ending) return;
        }
        this.source.cancel(this.id, reason);
    }
}

export async function take(
    reader: owned<NativeReadableStreamDefaultReader>,
    lease: owned<Shared<StreamLifetime> | null>, monitor: owned<Monitor | null>
): Task<ReadableStreamReadResult> {
    let waiting = false;
    try {
        while (true) {
            if (monitor !== null) monitor.check();
            let next: Task<void>;
            {
                using guard = reader.source.controller.state.value.lock();
                if (guard.value.lock !== reader.id) throw new Error("ERR_INVALID_STATE: reader released");
                const error = guard.value.error;
                if (error !== null) throw new Error(error);
                if (!guard.value.queue.isEmpty()) {
                    const chunk = guard.value.queue.take();
                    guard.value.notify();
                    return new ReadableStreamReadResult(false, move(chunk));
                }
                if (guard.value.ending) return new ReadableStreamReadResult(true, null);
                if (!waiting) {
                    waiting = true;
                    guard.value.waiting += 1;
                    guard.value.notify();
                }
                if (monitor === null) next = guard.value.changed.next();
                else next = guard.value.changed.either(monitor.changed());
            }
            await move(next);
        }
    } finally {
        if (waiting) {
            using guard = reader.source.controller.state.value.lock();
            guard.value.waiting -= 1;
            guard.value.notify();
        }
    }
}

export async function cancelRead(source: owned<NativeReadableStream>, id: uint64, reason: string): Task<void> {
    source.cancel(id, reason);
    while (true) {
        let next: Task<void>;
        {
            using guard = source.controller.state.value.lock();
            if (!guard.value.running) {
                const failure = guard.value.cancelError;
                if (failure !== null) throw new Error(failure);
                return;
            }
            next = guard.value.changed.next();
        }
        await move(next);
    }
}

async function ended(reader: owned<NativeReadableStreamDefaultReader>): Task<void> {
    while (true) {
        let next: Task<void>;
        {
            using guard = reader.source.controller.state.value.lock();
            if (guard.value.lock !== reader.id) throw new Error("ERR_INVALID_STATE: reader released");
            const error = guard.value.error;
            if (error !== null) throw new Error(error);
            if (guard.value.ending && guard.value.queue.isEmpty()) return;
            next = guard.value.changed.next();
        }
        await move(next);
    }
}

export class ReadableStreamDefaultReader implements Copyable {
    private readonly handle: NativeReadableStreamDefaultReader;
    private readonly lease: Shared<StreamLifetime> | null;

    constructor(handle: NativeReadableStreamDefaultReader, lease: owned<Shared<StreamLifetime> | null>) {
        this.handle = copy(handle);
        this.lease = move(lease);
    }

    read(): Task<ReadableStreamReadResult> {
        return take(copy(this.handle), copy(this.lease), null);
    }

    cancel(reason: string): Task<void> {
        return cancelRead(copy(this.handle.source), this.handle.id, reason);
    }

    releaseLock(): void { this.handle.release(); }
    closed(): Task<void> { return ended(copy(this.handle)); }
}
