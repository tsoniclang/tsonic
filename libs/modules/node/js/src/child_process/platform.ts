import type { ChildProcess as NodeChildProcess } from "child_process";
import { EventSubscription } from "../events";
import type { Readable } from "../stream/readable";
import type { Writable } from "../stream/writable";
import { readableFromNative, writableFromNative } from "../stream/platform";
import { toInt32Value } from "../process/native";
import { validateSignal } from "../process/events";
import { ChildExit } from "./native";
import {
    ChildProcessHandle,
    ChildCompletion,
    waitChild,
    killChild,
    onChildSpawn,
    onChildExit,
    onChildClose,
    onChildError,
} from "./bindings";

export class ChildProcess {
    private readonly handle: NodeChildProcess;
    private readonly completion: ChildCompletion;
    readonly stdin: Writable | null;
    readonly stdout: Readable | null;
    readonly stderr: Readable | null;
    readonly pid: int32 | null;

    constructor(handle: owned<ChildProcessHandle>) {
        const { child, completion, stdin, stdout, stderr, pid } = move(handle);
        this.handle = move(child);
        this.completion = move(completion);
        this.stdin = stdin === null ? null : writableFromNative(stdin);
        this.stdout = stdout === null ? null : readableFromNative(stdout);
        this.stderr = stderr === null ? null : readableFromNative(stderr);
        this.pid = pid;
    }

    killed(): boolean {
        return this.handle.killed();
    }

    exitCode(): int32 | null {
        const value = this.handle.exitCode();
        if (value === null) {
            return null;
        }
        return toInt32Value(value, "ERR_OUT_OF_RANGE: The exit code must fit in int32");
    }

    signalCode(): string | null {
        return this.handle.signalCode();
    }

    kill(signal: string): boolean {
        validateSignal(signal, true);
        return killChild(this.handle, signal);
    }

    ref(): void {
        this.handle.ref();
    }

    unref(): void {
        this.handle.unref();
    }

    async wait(): Task<ChildExit> {
        const outcome = await waitChild(this.completion);
        const { exitCode, signal } = move(outcome);
        return new ChildExit(exitCode, signal);
    }

    onExit(listener: owned<(code: int32 | null, signal: string | null) => void>): origins<EventSubscription, listener> {
        const remove = onChildExit(this.handle, move(listener));
        return new EventSubscription(move(remove));
    }

    onClose(
        listener: owned<(code: int32 | null, signal: string | null) => void>,
    ): origins<EventSubscription, listener> {
        const remove = onChildClose(this.handle, move(listener));
        return new EventSubscription(move(remove));
    }

    onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener> {
        const remove = onChildError(this.handle, move(listener));
        return new EventSubscription(move(remove));
    }

    onSpawn(listener: owned<() => void>): origins<EventSubscription, listener> {
        const remove = onChildSpawn(this.handle, move(listener));
        return new EventSubscription(move(remove));
    }
}
