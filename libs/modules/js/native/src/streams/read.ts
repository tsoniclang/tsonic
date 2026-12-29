import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { Clone } from "lang:capabilities";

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
        this.changed = changed.clone();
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
        if (this.ending) {
            return;
        }
        this.ending = true;
        this.notify();
    }

    fail(this: mut<ReadState>, message: string): void {
        if (this.ending) {
            return;
        }
        this.error = message;
        this.queue.clear();
        this.close();
    }

    cancel(this: mut<ReadState>, reason: string): void {
        if (this.ending && this.queue.isEmpty()) {
            return;
        }
        if (!this.ending) {
            this.cancelled = reason;
        }
        this.queue.clear();
        this.ending = true;
        this.notify();
    }
}

export class NativeReadableStreamDefaultController implements Clone {
    readonly state: Rc<Mutex<ReadState>>;

    constructor(capacity: int64) {
        this.state = new Rc<Mutex<ReadState>>(new Mutex<ReadState>(new ReadState(capacity, new Waiters())));
    }

    constructor(capacity: int64, changed: Waiters) {
        this.state = new Rc<Mutex<ReadState>>(new Mutex<ReadState>(new ReadState(capacity, changed)));
    }
}

export class ReadableStreamDefaultController implements Clone {
    private readonly handle: NativeReadableStreamDefaultController;
    constructor(handle: NativeReadableStreamDefaultController) {
        this.handle = handle.clone();
    }

    enqueue(chunk: owned<uint8[]>): void {
        let guard = this.handle.state.value.lock();
        if (guard.value.ending) {
            throw new Error("ERR_INVALID_STATE: stream has ended");
        }
        guard.value.queue.push(move(chunk));
        guard.value.notify();
    }

    close(): void {
        let guard = this.handle.state.value.lock();
        if (guard.value.ending) {
            throw new Error("ERR_INVALID_STATE: stream has ended");
        }
        guard.value.close();
    }

    error(message: string): void {
        let guard = this.handle.state.value.lock();
        guard.value.fail(message);
    }

    desiredSize(): int64 | null {
        let guard = this.handle.state.value.lock();
        if (guard.value.error !== null) {
            return null;
        }
        if (guard.value.ending && guard.value.queue.isEmpty()) {
            return 0;
        }
        return guard.value.queue.spare(guard.value.capacity);
    }
}

export class NativeReadableStream implements Clone {
    readonly controller: NativeReadableStreamDefaultController;
    readonly driver: Rc<Driver>;
    readonly input: NativeWritableStreamDefaultController | null;

    constructor(controller: NativeReadableStreamDefaultController, work: owned<Task<void> | null>) {
        this.controller = controller.clone();
        this.driver = new Rc<Driver>(new Driver(move(work)));
        this.input = null;
    }

    constructor(
        controller: NativeReadableStreamDefaultController,
        driver: Rc<Driver>,
        input: NativeWritableStreamDefaultController | null,
    ) {
        this.controller = controller.clone();
        this.driver = driver.clone();
        this.input = input.clone();
    }

    cancel(id: uint64, reason: string): void {
        {
            let guard = this.controller.state.value.lock();
            if (guard.value.lock !== id) {
                throw new Error("ERR_STREAM_LOCKED: reader is not active");
            }
            const error = guard.value.error;
            if (error !== null) {
                throw new Error(error);
            }
            guard.value.cancel(reason);
        }
        if (this.input !== null) {
            this.input.fail(reason);
        }
    }

    locked(): boolean {
        let guard = this.controller.state.value.lock();
        return guard.value.lock !== 0;
    }
}

export class NativeReadableStreamDefaultReader implements Clone {
    readonly source: NativeReadableStream;
    readonly id: uint64;

    constructor(source: NativeReadableStream) {
        this.source = source.clone();
        let guard = source.controller.state.value.lock();
        if (guard.value.lock !== 0) {
            throw new Error("ERR_STREAM_LOCKED: ReadableStream is locked");
        }
        const id = guard.value.next;
        this.id = id;
        guard.value.lock = id;
        guard.value.next += 1;
    }

    release(): void {
        let guard = this.source.controller.state.value.lock();
        if (guard.value.lock !== this.id) {
            return;
        }
        guard.value.lock = 0;
        guard.value.notify();
    }

    stop(reason: string): void {
        {
            let guard = this.source.controller.state.value.lock();
            if (guard.value.lock !== this.id || guard.value.ending) {
                return;
            }
        }
        this.source.cancel(this.id, reason);
    }
}

export async function take(
    reader: owned<NativeReadableStreamDefaultReader>,
    lease: owned<Rc<StreamLifetime> | null>,
    monitor: owned<Monitor | null>,
): Task<ReadableStreamReadResult> {
    let waiting = false;
    try {
        while (true) {
            if (monitor !== null) {
                monitor.check();
            }
            let next: Task<void>;
            {
                let guard = reader.source.controller.state.value.lock();
                if (guard.value.lock !== reader.id) {
                    throw new Error("ERR_INVALID_STATE: reader released");
                }
                const error = guard.value.error;
                if (error !== null) {
                    throw new Error(error);
                }
                if (!guard.value.queue.isEmpty()) {
                    const chunk = guard.value.queue.take();
                    guard.value.notify();
                    return new ReadableStreamReadResult(false, move(chunk));
                }
                if (guard.value.ending) {
                    return new ReadableStreamReadResult(true, null);
                }
                if (!waiting) {
                    waiting = true;
                    guard.value.waiting += 1;
                    guard.value.notify();
                }
                if (monitor === null) {
                    next = guard.value.changed.next();
                } else {
                    next = guard.value.changed.either(monitor.changed());
                }
            }
            await move(next);
        }
    } finally {
        if (waiting) {
            let guard = reader.source.controller.state.value.lock();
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
            let guard = source.controller.state.value.lock();
            if (!guard.value.running) {
                const failure = guard.value.cancelError;
                if (failure !== null) {
                    throw new Error(failure);
                }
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
            let guard = reader.source.controller.state.value.lock();
            if (guard.value.lock !== reader.id) {
                throw new Error("ERR_INVALID_STATE: reader released");
            }
            const error = guard.value.error;
            if (error !== null) {
                throw new Error(error);
            }
            if (guard.value.ending && guard.value.queue.isEmpty()) {
                return;
            }
            next = guard.value.changed.next();
        }
        await move(next);
    }
}

export class ReadableStreamDefaultReader implements Clone {
    private readonly handle: NativeReadableStreamDefaultReader;
    private readonly lease: Rc<StreamLifetime> | null;

    constructor(handle: NativeReadableStreamDefaultReader, lease: owned<Rc<StreamLifetime> | null>) {
        this.handle = handle.clone();
        this.lease = move(lease);
    }

    read(): Task<ReadableStreamReadResult> {
        return take(this.handle.clone(), this.lease.clone(), null);
    }

    cancel(reason: string): Task<void> {
        return cancelRead(this.handle.source.clone(), this.handle.id, reason);
    }

    releaseLock(): void {
        this.handle.release();
    }
    closed(): Task<void> {
        return ended(this.handle.clone());
    }
}
