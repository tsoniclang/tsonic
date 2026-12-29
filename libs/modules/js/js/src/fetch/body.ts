import { drop } from "lang:classes";
import { AsyncSequence } from "lang:sequences";
import {
    nativeFetchGuardCancel,
    nativeFetchGuardCreate,
    nativeFetchGuardFinish,
    nativeRequestGuard,
    nativeResponseGuard,
} from "./body-host.js";
// Owns the cancellation guard holders and guarded body sequence for fetch.
import type { StreamLifetime } from "../streams/handles";
import { reportError } from "../subscriptions/report";
import type { AbortSignal } from "../abort";
import type { EventSubscription } from "../subscriptions/handle";
import { abortMessage } from "./validation";
import type { NativeFetchGuard, NativeRequest, NativeResponse } from "./handles";

export function createFetchGuard(): NativeFetchGuard {
    return nativeFetchGuardCreate();
}

export function createRequestGuard(request: NativeRequest): NativeFetchGuard {
    return nativeRequestGuard(request);
}

export function createResponseGuard(response: NativeResponse): NativeFetchGuard {
    return nativeResponseGuard(response);
}

function cancelGuard(guard: NativeFetchGuard, message: string): void {
    nativeFetchGuardCancel(guard, message);
}

function finishGuard(guard: NativeFetchGuard): void {
    nativeFetchGuardFinish(guard);
}

function detach(subscription: EventSubscription | null): void {
    if (subscription === null) {
        return;
    }
    try {
        let token = subscription.clone();
        token.close();
    } catch (error) {
        reportError(move(error));
    }
}

// Moves from the request task to its response, then to the reader.
export class BodyHold implements StreamLifetime {
    private readonly handle: NativeFetchGuard;
    readonly signal: AbortSignal | null;
    private subscription: EventSubscription | null;

    constructor(handle: NativeFetchGuard, signal: AbortSignal | null) {
        this.handle = handle;
        this.signal = signal.clone();
        this.subscription = null;
        if (signal !== null) {
            if (signal.aborted()) {
                // A listener installed before fetch can clone during abort delivery.
                cancelGuard(handle, abortMessage(signal));
            } else {
                let source = signal.clone();
                const watched = signal.clone();
                const target = handle;
                this.subscription = source.onAbort(
                    move((): void => {
                        cancelGuard(target, abortMessage(watched));
                    }),
                );
            }
        }
    }

    reading(): ReadCancel {
        if (this.subscription === null) {
            return new ReadCancel(this.handle, null);
        }
        return new ReadCancel(this.handle, this.subscription.clone());
    }

    finish(): void {
        detach(this.subscription);
        finishGuard(this.handle);
    }

    @drop
    release(this: mut<BodyHold>): void {
        detach(this.subscription);
        try {
            cancelGuard(this.handle, "");
        } catch (error) {
            reportError(move(error));
        }
    }
}

export class ReadCancel {
    private readonly handle: NativeFetchGuard;
    private completed: boolean;
    private subscription: EventSubscription | null;

    constructor(handle: NativeFetchGuard, subscription: owned<EventSubscription | null>) {
        this.subscription = move(subscription);
        this.handle = handle;
        this.completed = false;
    }

    complete(this: mut<ReadCancel>): void {
        this.completed = true;
    }

    finish(this: mut<ReadCancel>): void {
        this.completed = true;
        finishGuard(this.handle);
        if (this.subscription !== null) {
            this.subscription.close();
        }
    }

    @drop
    release(this: mut<ReadCancel>): void {
        if (this.completed) {
            return;
        }
        try {
            cancelGuard(this.handle, "");
        } catch (error) {
            reportError(move(error));
        }
        detach(this.subscription);
    }
}

export async function* guardedSequence(
    source: owned<AsyncSequence<uint8[]>>,
    hold: owned<StreamLifetime>,
): AsyncSequence<uint8[]> {
    let completed = false;
    try {
        for await (const chunk of move(source)) {
            yield move(chunk);
        }
        completed = true;
    } finally {
        if (completed) {
            hold.finish();
        }
    }
}
