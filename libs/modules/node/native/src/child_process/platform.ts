import { Atomic } from "common:atomic";
import { Mutex } from "common:mutex";
import { Rc, Weak } from "common:rc";
import { EventSubscription } from "../events";
import { Listeners, emitError, uncaught } from "../events/transport";
import { Readable } from "../stream/readable";
import { Writable } from "../stream/writable";
import type { NativeStream } from "../stream/native";
import { readableFromNative, writableFromNative } from "../stream/platform";
import { Waiters } from "../streams/wait";
import { setImmediate } from "../timers/promises";
import { ChildExit } from "./native";
import { ChildProcessHandle, exitCodeOf, exitSignalOf, signalNumber, reap } from "./bindings";
import { NativeChild, referenceChild, childPipe, endUnread, killed, processId, problem, sendSignal } from "./system";

type StatusHandler = (code: int32 | null, signal: string | null) => void;

class Output {
    readonly pipe: NativeStream | null;
    readonly stream: Readable | null;

    constructor(pipe: NativeStream | null) {
        this.pipe = pipe.clone();
        this.stream = pipe === null ? null : readableFromNative(pipe);
    }

    endIfIdle(): void {
        if (this.pipe !== null && this.stream !== null && !this.stream.isDisturbed()) {
            endUnread(this.pipe);
        }
    }

    async drained(): Task<void> {
        if (this.stream === null || !this.stream.isDisturbed() || this.stream.isClosed()) {
            return;
        }
        try {
            await this.stream.finished();
        } catch {}
    }
}

class Pipes {
    readonly output: Output;
    readonly errors: Output;

    constructor(child: NativeChild) {
        this.output = new Output(childPipe(child, 1));
        this.errors = new Output(childPipe(child, 2));
    }
}

class Completion {
    readonly child: NativeChild;
    readonly done: Atomic<boolean>;
    readonly failure: Mutex<string | null>;
    readonly wait: Waiters;
    readonly spawn: Listeners<() => void>;
    readonly exit: Listeners<StatusHandler>;
    readonly close: Listeners<StatusHandler>;
    readonly errors: Listeners<(error: Error) => void>;

    constructor(child: NativeChild) {
        this.child = child.clone();
        this.done = new Atomic<boolean>(false);
        this.failure = new Mutex<string | null>(null);
        this.wait = new Waiters();
        this.spawn = new Listeners<() => void>();
        this.exit = new Listeners<StatusHandler>();
        this.close = new Listeners<StatusHandler>();
        this.errors = new Listeners<(error: Error) => void>();
    }

    failed(message: string): void {
        let guard = this.failure.lock();
        guard.value = message;
    }

    check(): void {
        let guard = this.failure.lock();
        const message = guard.value;
        if (message !== null) {
            throw new Error(message);
        }
    }

    notify(list: Listeners<StatusHandler>): void {
        const code = exitCodeOf(this.child);
        const signal = exitSignalOf(this.child);
        for (const entry of list.snapshot()) {
            if (entry.value.id.load() === 0) {
                continue;
            }
            try {
                entry.value.handler(code, signal);
            } catch (failure) {
                uncaught(move(failure));
            }
        }
    }
}

async function monitor(owner: owned<Rc<Completion>>, pipes: owned<Weak<Pipes>>, timeout: uint32): Task<void> {
    const child = owner.value.child.clone();
    try {
        await setImmediate();
        const error = problem(child);
        if (error !== null) {
            throw new Error(error + ": Child process failed");
        }
        for (const entry of owner.value.spawn.snapshot()) {
            if (entry.value.id.load() === 0) {
                continue;
            }
            try {
                entry.value.handler();
            } catch (failure) {
                uncaught(move(failure));
            }
        }
        await reap(move(child), timeout);
        owner.value.notify(owner.value.exit);
    } catch (error) {
        owner.value.failed(error.message);
        emitError(owner.value.errors, move(error));
    } finally {
        owner.value.done.store(true);
        owner.value.wait.wake();
    }
    const active = pipes.upgrade();
    if (active !== null) {
        active.value.output.endIfIdle();
        active.value.errors.endIfIdle();
        await active.value.output.drained();
        await active.value.errors.drained();
    }
    owner.value.notify(owner.value.close);
}

export class ChildProcess {
    private readonly state: Rc<Completion>;
    private readonly pipes: Rc<Pipes>;
    readonly stdin: Writable | null;
    readonly stdout: Readable | null;
    readonly stderr: Readable | null;
    readonly pid: int32 | null;

    constructor(handle: owned<ChildProcessHandle>) {
        const child = handle.child.clone();
        const input = childPipe(child, 0);
        this.stdin = input === null ? null : writableFromNative(input);
        this.pid = processId(child);
        const pipes = new Rc<Pipes>(new Pipes(child));
        this.stdout = pipes.value.output.stream.clone();
        this.stderr = pipes.value.errors.stream.clone();
        const state = new Rc<Completion>(new Completion(child));
        monitor(state.clone(), pipes.downgrade(), handle.timeout);
        this.pipes = move(pipes);
        this.state = move(state);
    }

    killed(): boolean {
        return killed(this.state.value.child);
    }

    exitCode(): int32 | null {
        return exitCodeOf(this.state.value.child);
    }

    signalCode(): string | null {
        return exitSignalOf(this.state.value.child);
    }

    kill(signal: string): boolean {
        return sendSignal(this.state.value.child, signalNumber(signal));
    }

    ref(): void {
        referenceChild(this.state.value.child, true);
    }

    unref(): void {
        referenceChild(this.state.value.child, false);
    }

    async wait(): Task<ChildExit> {
        const state = this.state.clone();
        if (!state.value.done.load()) {
            await state.value.wait.next();
        }
        state.value.check();
        return new ChildExit(exitCodeOf(state.value.child), exitSignalOf(state.value.child));
    }

    onExit(listener: owned<(code: int32 | null, signal: string | null) => void>): origins<EventSubscription, listener> {
        return this.state.value.exit.add(move(listener));
    }

    onClose(
        listener: owned<(code: int32 | null, signal: string | null) => void>,
    ): origins<EventSubscription, listener> {
        return this.state.value.close.add(move(listener));
    }

    onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener> {
        return this.state.value.errors.add(move(listener));
    }

    onSpawn(listener: owned<() => void>): origins<EventSubscription, listener> {
        return this.state.value.spawn.add(move(listener));
    }
}
