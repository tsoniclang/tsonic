// Owns the cancellation guard holders and guarded body sequence for fetch.
import type { StreamLifetime } from "../streams/handles";
import { reportError } from "../subscriptions/report";
import type { AbortSignal } from "../abort";
import type { EventSubscription } from "../subscriptions/handle";
import { abortMessage } from "./validation";
import type {
    NativeFetchGuard,
    NativeRequest,
    NativeResponse
} from "./handles";

declare function nativeFetchGuardCreate(): NativeFetchGuard;
declare function nativeRequestGuard(request: NativeRequest): NativeFetchGuard;
declare function nativeResponseGuard(response: NativeResponse): NativeFetchGuard;
declare function nativeFetchGuardCancel(guard: NativeFetchGuard, message: string): void;
declare function nativeFetchGuardFinish(guard: NativeFetchGuard): void;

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
    if (subscription === null) return;
    let token = copy(subscription);
    try { token.close(); } catch (error) { reportError(move(error)); }
}

// Moves from the request task to its response, then to the reader.
export class BodyHold implements StreamLifetime {
    private readonly handle: NativeFetchGuard;
    readonly signal: AbortSignal | null;
    private subscription: EventSubscription | null;

    constructor(handle: NativeFetchGuard, signal: AbortSignal | null) {
        this.handle = handle;
        this.signal = copy(signal);
        this.subscription = null;
        if (signal !== null) {
            if (signal.aborted()) {
                // A listener installed before fetch can clone during abort delivery.
                cancelGuard(handle, abortMessage(signal));
            } else {
                let source = copy(signal);
                const watched = copy(signal);
                const target = handle;
                this.subscription = source.onAbort(move((): void => {
                    cancelGuard(target, abortMessage(watched));
                }));
            }
        }
    }

    reading(): ReadCancel {
        if (this.subscription === null) return new ReadCancel(this.handle, null);
        return new ReadCancel(this.handle, copy(this.subscription));
    }

    finish(): void {
        detach(this.subscription);
        finishGuard(this.handle);
    }

    @drop
    release(this: mut<BodyHold>): void {
        detach(this.subscription);
        cancelGuard(this.handle, "");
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
        if (this.subscription !== null) this.subscription.close();
    }

    @drop
    release(this: mut<ReadCancel>): void {
        if (this.completed) return;
        cancelGuard(this.handle, "");
        detach(this.subscription);
    }
}

export async function* guardedSequence(
    source: owned<AsyncSequence<uint8[]>>,
    hold: owned<StreamLifetime>
): AsyncSequence<uint8[]> {
    let completed = false;
    try {
        for await (const chunk of move(source)) {
            yield move(chunk);
        }
        completed = true;
    } finally {
        if (completed) hold.finish();
    }
}
