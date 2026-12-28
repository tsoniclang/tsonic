import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
import {
    Driver, NativeReadableStream, NativeReadableStreamDefaultController, NativeReadableStreamDefaultReader,
    ReadState, StreamLifetime, cancelRead, take
} from "./read";
import { ReadableStream } from "./readable";
import { Monitor, Waiters } from "./wait";

class Branch implements Copyable {
    readonly weak: Weak<Mutex<ReadState>>;

    constructor(controller: NativeReadableStreamDefaultController) {
        this.weak = controller.state.weak();
        using guard = controller.state.value.lock();
        guard.value.running = true;
    }

    open(): boolean {
        const state = this.weak.upgrade();
        if (state === null) return false;
        using guard = state.value.lock();
        return !guard.value.ending;
    }

    wants(): boolean {
        const state = this.weak.upgrade();
        if (state === null) return false;
        using guard = state.value.lock();
        return guard.value.wants();
    }

    enqueue(chunk: owned<uint8[]>): void {
        const state = this.weak.upgrade();
        if (state === null) return;
        using guard = state.value.lock();
        if (guard.value.ending) return;
        guard.value.queue.push(move(chunk));
        guard.value.notify();
    }

    close(error: string | null): void {
        const state = this.weak.upgrade();
        if (state === null) return;
        using guard = state.value.lock();
        if (error === null) guard.value.close();
        else if (guard.value.cancelled !== null) guard.value.cancelError = error;
        else guard.value.fail(error);
        guard.value.running = false;
        guard.value.notify();
    }
}

class Pair implements Monitor, Copyable {
    readonly left: Branch;
    readonly right: Branch;
    readonly wake: Waiters;

    constructor(left: NativeReadableStreamDefaultController, right: NativeReadableStreamDefaultController, wake: Waiters) {
        this.left = new Branch(left);
        this.right = new Branch(right);
        this.wake = copy(wake);
    }

    ended(): boolean { return !this.left.open() && !this.right.open(); }
    check(): void { if (this.ended()) throw new Error("Both branches ended"); }
    changed(): Waiters { return copy(this.wake); }
    wants(): boolean { return this.left.wants() || this.right.wants(); }

    send(chunk: owned<uint8[]>): void {
        if (this.left.open()) {
            if (this.right.open()) this.right.enqueue([...chunk]);
            this.left.enqueue(move(chunk));
        } else this.right.enqueue(move(chunk));
    }
}

async function split(
    reader: owned<NativeReadableStreamDefaultReader>, pair: owned<Pair>, lease: owned<Shared<StreamLifetime> | null>
): Task<void> {
    let failure: string | null = null;
    try {
        while (!pair.ended()) {
            if (!pair.wants()) {
                await pair.wake.next();
                continue;
            }
            const item = await take(copy(reader), null, copy(pair));
            if (item.done) return;
            const { done, value } = move(item);
            if (value !== null) pair.send(move(value));
        }
        await cancelRead(copy(reader.source), reader.id, "Both branches ended");
    } catch (error) {
        if (pair.ended()) {
            try { await cancelRead(copy(reader.source), reader.id, error.message); }
            catch (problem) { failure = problem.message; }
        } else failure = error.message;
    } finally {
        reader.release();
        pair.left.close(failure);
        pair.right.close(failure);
    }
}

export function branches(source: NativeReadableStream, lease: owned<Shared<StreamLifetime> | null>): ReadableStream[] {
    const reader = new NativeReadableStreamDefaultReader(source);
    const wake = new Waiters();
    const left = new NativeReadableStreamDefaultController(1, wake);
    const right = new NativeReadableStreamDefaultController(1, wake);
    const pair = new Pair(left, right, wake);
    const task = split(move(reader), move(pair), copy(lease));
    const driver = new Shared<Driver>(new Driver(move(task)));
    const one = new NativeReadableStream(left, driver, null);
    const two = new NativeReadableStream(right, driver, null);
    return [new ReadableStream(one, copy(lease)), new ReadableStream(two, move(lease))];
}
