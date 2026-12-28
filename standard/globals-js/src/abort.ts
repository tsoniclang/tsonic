// Owns AbortController, AbortSignal and their native platform bridge declarations.
import { reportError } from "./subscriptions/report";
import { EventSubscription, closedSubscriptionHandle, SubscriptionHandle } from "./subscriptions/handle";
import type {
    NativeAbortController,
    NativeAbortListener,
    NativeAbortSignal
} from "./abort/handles";

declare function nativeCreateAbortController(): NativeAbortController;
declare function nativeAbortControllerSignal(controller: NativeAbortController): NativeAbortSignal;
declare function nativeAbortControllerAbort(controller: NativeAbortController, reason: string): void;
declare function nativeAbortSignalAbort(reason: string): NativeAbortSignal;
declare function nativeAbortSignalTimeout(milliseconds: uint32): NativeAbortSignal;
declare function nativeAbortSignalAny(signals: NativeAbortSignal[]): NativeAbortSignal;
declare function nativeAbortSignalAborted(signal: NativeAbortSignal): boolean;
declare function nativeAbortSignalReason(signal: NativeAbortSignal): string | null;
declare function nativeAbortSignalOnAbort(
    signal: NativeAbortSignal,
    listener: owned<() => void>
): NativeAbortListener;
declare function nativeAbortListenerRemove(listener: NativeAbortListener): void;

export class AbortController implements Copyable {
    private readonly handle: NativeAbortController;
    readonly signal: AbortSignal;

    constructor() {
        const controller = nativeCreateAbortController();
        const signalHandle = nativeAbortControllerSignal(controller);
        this.handle = controller;
        this.signal = new AbortSignal(signalHandle);
    }

    abort(this: mut<AbortController>): void {
        nativeAbortControllerAbort(this.handle, "");
    }

    abort(this: mut<AbortController>, reason: string): void {
        nativeAbortControllerAbort(this.handle, reason);
    }
}

export class AbortSignal implements Copyable {
    private readonly handle: NativeAbortSignal;

    constructor(handle: NativeAbortSignal) {
        this.handle = handle;
    }

    static abort(): AbortSignal {
        return new AbortSignal(nativeAbortSignalAbort(""));
    }

    static abort(reason: string): AbortSignal {
        return new AbortSignal(nativeAbortSignalAbort(reason));
    }

    static timeout(milliseconds: uint32): AbortSignal {
        return new AbortSignal(nativeAbortSignalTimeout(milliseconds));
    }

    static any(signals: Slice<AbortSignal>): AbortSignal {
        let handles: NativeAbortSignal[] = [];
        for (const signal of signals) {
            handles.add(signal.handle);
        }
        return new AbortSignal(nativeAbortSignalAny(handles));
    }

    aborted(): boolean {
        return nativeAbortSignalAborted(this.handle);
    }

    reason(): string | null {
        return nativeAbortSignalReason(this.handle);
    }

    throwIfAborted(): void {
        if (!this.aborted()) return;
        const text = this.reason();
        if (text === null || text === "") {
            throw new Error("AbortError");
        }
        throw new Error("AbortError: " + text);
    }

    onAbort(
        this: mut<AbortSignal>,
        listener: owned<() => void>
    ): EventSubscription {
        if (this.aborted()) {
            const closed = closedSubscriptionHandle();
            return new EventSubscription(closed);
        }
        const closed = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
        const fired = copy(closed);
        const callback = move(listener);
        const token = nativeAbortSignalOnAbort(this.handle, move((): void => {
            fired.value.store(true);
            try {
                callback();
            } catch (error) {
                reportError(move(error));
            }
        }));
        const cleanup = move((): void => {
            nativeAbortListenerRemove(token);
        });
        const handle = new SubscriptionHandle(move(cleanup), closed);
        return new EventSubscription(handle);
    }
}
