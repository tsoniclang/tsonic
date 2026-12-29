import { Clone } from "lang:capabilities";
import { EventSubscription } from "./subscriptions/handle";
import { NativeAbortSignal } from "./abort/handles";
import { setTimeout } from "./timers";

export class AbortController implements Clone {
    private readonly handle: NativeAbortSignal;
    readonly signal: AbortSignal;

    constructor() {
        const handle = new NativeAbortSignal();
        this.signal = new AbortSignal(handle);
        this.handle = move(handle);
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
        this.handle = handle.clone();
    }

    static abort(): AbortSignal {
        return AbortSignal.abort("");
    }

    static abort(reason: string): AbortSignal {
        const handle = new NativeAbortSignal();
        handle.abort(reason);
        return new AbortSignal(handle);
    }

    static timeout(milliseconds: uint32): AbortSignal {
        const handle = new NativeAbortSignal();
        const signal = new AbortSignal(handle);
        setTimeout(
            move((): void => {
                handle.abort("TimeoutError");
            }),
            milliseconds,
        );
        return move(signal);
    }

    static any(signals: Slice<AbortSignal>): AbortSignal {
        for (const signal of signals) {
            const reason = signal.reason();
            if (reason !== null) {
                return AbortSignal.abort(reason);
            }
        }
        const handle = new NativeAbortSignal();
        for (const signal of signals) {
            handle.follow(signal.handle);
        }
        return new AbortSignal(handle);
    }

    aborted(): boolean {
        return this.handle.reason() !== null;
    }

    reason(): string | null {
        return this.handle.reason();
    }

    throwIfAborted(): void {
        const text = this.reason();
        if (text === null) {
            return;
        }
        if (text === "") {
            throw new Error("AbortError");
        }
        throw new Error("AbortError: " + text);
    }

    onAbort(this: mut<AbortSignal>, listener: owned<() => void>): EventSubscription {
        return this.handle.listen(
            move((reason: string): void => {
                listener();
            }),
        );
    }
}
