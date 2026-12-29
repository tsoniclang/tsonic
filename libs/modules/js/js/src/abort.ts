import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { Clone } from "lang:capabilities";

import { nativeAbortListenerRemove, nativeAbortSignalOnAbort, nativeAbortSignalReason } from "./abort/host.js";
// Owns AbortController, AbortSignal and their native platform bridge declarations.
import { reportError } from "./subscriptions/report";
import { EventSubscription, closedSubscriptionHandle, SubscriptionHandle } from "./subscriptions/handle";
import { NativeAbortController, NativeAbortListener, NativeAbortSignal } from "./abort/handles";

function nativeAbortSignalTimeout(milliseconds: uint32): NativeAbortSignal {
    return NativeAbortSignal.timeout(float64(milliseconds));
}

export class AbortController implements Clone {
    private readonly handle: NativeAbortController;
    readonly signal: AbortSignal;

    constructor() {
        const controller = new NativeAbortController();
        const signalHandle = controller.signal();
        this.handle = controller;
        this.signal = new AbortSignal(signalHandle);
    }

    abort(this: mut<AbortController>): void {
        this.handle.abort("");
    }

    abort(this: mut<AbortController>, reason: string): void {
        this.handle.abort(reason);
    }
}

export class AbortSignal implements Clone {
    private readonly handle: NativeAbortSignal;

    constructor(handle: NativeAbortSignal) {
        this.handle = handle;
    }

    static abort(): AbortSignal {
        return new AbortSignal(NativeAbortSignal.abort(""));
    }

    static abort(reason: string): AbortSignal {
        return new AbortSignal(NativeAbortSignal.abort(reason));
    }

    static timeout(milliseconds: uint32): AbortSignal {
        return new AbortSignal(nativeAbortSignalTimeout(milliseconds));
    }

    static any(signals: Slice<AbortSignal>): AbortSignal {
        let handles: NativeAbortSignal[] = [];
        for (const signal of signals) {
            handles.push(signal.handle);
        }
        return new AbortSignal(NativeAbortSignal.any(handles));
    }

    aborted(): boolean {
        return this.handle.aborted();
    }

    reason(): string | null {
        return nativeAbortSignalReason(this.handle);
    }

    throwIfAborted(): void {
        if (!this.aborted()) {
            return;
        }
        const text = this.reason();
        if (text === null || text === "") {
            throw new Error("AbortError");
        }
        throw new Error("AbortError: " + text);
    }

    onAbort(this: mut<AbortSignal>, listener: owned<() => void>): EventSubscription {
        if (this.aborted()) {
            const closed = closedSubscriptionHandle();
            return new EventSubscription(closed);
        }
        const closed = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
        const fired = closed.clone();
        const callback = move(listener);
        const token = nativeAbortSignalOnAbort(
            this.handle,
            move((): void => {
                fired.value.store(true);
                try {
                    callback();
                } catch (error) {
                    reportError(move(error));
                }
            }),
        );
        const cleanup = move((): void => {
            nativeAbortListenerRemove(token);
        });
        const handle = new SubscriptionHandle(move(cleanup), closed);
        return new EventSubscription(handle);
    }
}
