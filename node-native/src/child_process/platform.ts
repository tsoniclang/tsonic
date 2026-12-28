import { Mutex, Atomic } from "lang:threads";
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
        this.pipe = copy(pipe);
        this.stream = pipe === null ? null : readableFromNative(pipe);
    }

    endIfIdle(): void {
        if (this.pipe !== null && this.stream !== null && !this.stream.isDisturbed()) endUnread(this.pipe);
    }

    async drained(): Task<void> {
        if (this.stream === null || !this.stream.isDisturbed() || this.stream.isClosed()) return;
        try { await this.stream.finished(); }
        catch { }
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
        this.child = copy(child);
        this.done = new Atomic<boolean>(false);
        this.failure = new Mutex<string | null>(null);
        this.wait = new Waiters();
        this.spawn = new Listeners<() => void>();
        this.exit = new Listeners<StatusHandler>();
        this.close = new Listeners<StatusHandler>();
        this.errors = new Listeners<(error: Error) => void>();
    }

    failed(message: string): void {
        using guard = this.failure.lock();
        guard.value = message;
    }

    check(): void {
        using guard = this.failure.lock();
        const message = guard.value;
        if (message !== null) throw new Error(message);
    }

    notify(list: Listeners<StatusHandler>): void {
        const code = exitCodeOf(this.child);
        const signal = exitSignalOf(this.child);
        for (const entry of list.snapshot()) {
            if (entry.value.id.load() === 0) continue;
            try { entry.value.handler(code, signal); }
            catch (failure) { uncaught(move(failure)); }
        }
    }
}

async function monitor(
    owner: owned<Shared<Completion>>, pipes: owned<Weak<Pipes>>, timeout: uint32
): Task<void> {
    const child = copy(owner.value.child);
    try {
        await setImmediate();
        const error = problem(child);
        if (error !== null) throw new Error(error + ": Child process failed");
        for (const entry of owner.value.spawn.snapshot()) {
            if (entry.value.id.load() === 0) continue;
            try { entry.value.handler(); }
            catch (failure) { uncaught(move(failure)); }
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
    private readonly state: Shared<Completion>;
    private readonly pipes: Shared<Pipes>;
    readonly stdin: Writable | null;
    readonly stdout: Readable | null;
    readonly stderr: Readable | null;
    readonly pid: int32 | null;

    constructor(handle: owned<ChildProcessHandle>) {
        const child = copy(handle.child);
        const input = childPipe(child, 0);
        this.stdin = input === null ? null : writableFromNative(input);
        this.pid = processId(child);
        const pipes = new Shared<Pipes>(new Pipes(child));
        this.stdout = copy(pipes.value.output.stream);
        this.stderr = copy(pipes.value.errors.stream);
        const state = new Shared<Completion>(new Completion(child));
        monitor(copy(state), pipes.weak(), handle.timeout);
        this.pipes = move(pipes);
        this.state = move(state);
    }

    killed(): boolean { return killed(this.state.value.child); }

    exitCode(): int32 | null { return exitCodeOf(this.state.value.child); }

    signalCode(): string | null { return exitSignalOf(this.state.value.child); }

    kill(signal: string): boolean { return sendSignal(this.state.value.child, signalNumber(signal)); }

    ref(): void { referenceChild(this.state.value.child, true); }

    unref(): void { referenceChild(this.state.value.child, false); }

    async wait(): Task<ChildExit> {
        const state = copy(this.state);
        if (!state.value.done.load()) await state.value.wait.next();
        state.value.check();
        return new ChildExit(exitCodeOf(state.value.child), exitSignalOf(state.value.child));
    }

    onExit(
        listener: owned<(code: int32 | null, signal: string | null) => void>
    ): origins<EventSubscription, listener> {
        return this.state.value.exit.add(move(listener));
    }

    onClose(
        listener: owned<(code: int32 | null, signal: string | null) => void>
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
