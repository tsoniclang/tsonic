import { Mutex } from "common:mutex";
import { Rc, Weak } from "common:rc";
import { Clone } from "lang:capabilities";

import {
    Driver,
    NativeReadableStream,
    NativeReadableStreamDefaultController,
    NativeReadableStreamDefaultReader,
    ReadState,
    StreamLifetime,
    cancelRead,
    take,
} from "./read";
import { ReadableStream } from "./readable";
import { Monitor, Waiters } from "./wait";

class Branch implements Clone {
    readonly weak: Weak<Mutex<ReadState>>;

    constructor(controller: NativeReadableStreamDefaultController) {
        this.weak = controller.state.downgrade();
        let guard = controller.state.value.lock();
        guard.value.running = true;
    }

    open(): boolean {
        const state = this.weak.upgrade();
        if (state === null) {
            return false;
        }
        let guard = state.value.lock();
        return !guard.value.ending;
    }

    wants(): boolean {
        const state = this.weak.upgrade();
        if (state === null) {
            return false;
        }
        let guard = state.value.lock();
        return guard.value.wants();
    }

    enqueue(chunk: owned<uint8[]>): void {
        const state = this.weak.upgrade();
        if (state === null) {
            return;
        }
        let guard = state.value.lock();
        if (guard.value.ending) {
            return;
        }
        guard.value.queue.push(move(chunk));
        guard.value.notify();
    }

    close(error: string | null): void {
        const state = this.weak.upgrade();
        if (state === null) {
            return;
        }
        let guard = state.value.lock();
        if (error === null) {
            guard.value.close();
        } else if (guard.value.cancelled !== null) {
            guard.value.cancelError = error;
        } else {
            guard.value.fail(error);
        }
        guard.value.running = false;
        guard.value.notify();
    }
}

class Pair implements Monitor, Clone {
    readonly left: Branch;
    readonly right: Branch;
    readonly wake: Waiters;

    constructor(
        left: NativeReadableStreamDefaultController,
        right: NativeReadableStreamDefaultController,
        wake: Waiters,
    ) {
        this.left = new Branch(left);
        this.right = new Branch(right);
        this.wake = wake.clone();
    }

    ended(): boolean {
        return !this.left.open() && !this.right.open();
    }
    check(): void {
        if (this.ended()) {
            throw new Error("Both branches ended");
        }
    }
    changed(): Waiters {
        return this.wake.clone();
    }
    wants(): boolean {
        return this.left.wants() || this.right.wants();
    }

    send(chunk: owned<uint8[]>): void {
        if (this.left.open()) {
            if (this.right.open()) {
                this.right.enqueue([...chunk]);
            }
            this.left.enqueue(move(chunk));
        } else {
            this.right.enqueue(move(chunk));
        }
    }
}

async function split(
    reader: owned<NativeReadableStreamDefaultReader>,
    pair: owned<Pair>,
    lease: owned<Rc<StreamLifetime> | null>,
): Task<void> {
    let failure: string | null = null;
    try {
        while (!pair.ended()) {
            if (!pair.wants()) {
                await pair.wake.next();
                continue;
            }
            const item = await take(reader.clone(), null, pair.clone());
            if (item.done) {
                return;
            }
            const { done, value } = move(item);
            if (value !== null) {
                pair.send(move(value));
            }
        }
        await cancelRead(reader.source.clone(), reader.id, "Both branches ended");
    } catch (error) {
        if (pair.ended()) {
            try {
                await cancelRead(reader.source.clone(), reader.id, error.message);
            } catch (problem) {
                failure = problem.message;
            }
        } else {
            failure = error.message;
        }
    } finally {
        reader.release();
        pair.left.close(failure);
        pair.right.close(failure);
    }
}

export function branches(source: NativeReadableStream, lease: owned<Rc<StreamLifetime> | null>): ReadableStream[] {
    const reader = new NativeReadableStreamDefaultReader(source);
    const wake = new Waiters();
    const left = new NativeReadableStreamDefaultController(1, wake);
    const right = new NativeReadableStreamDefaultController(1, wake);
    const pair = new Pair(left, right, wake);
    const task = split(move(reader), move(pair), lease.clone());
    const driver = new Rc<Driver>(new Driver(move(task)));
    const one = new NativeReadableStream(left, driver, null);
    const two = new NativeReadableStream(right, driver, null);
    return [new ReadableStream(one, lease.clone()), new ReadableStream(two, move(lease))];
}
