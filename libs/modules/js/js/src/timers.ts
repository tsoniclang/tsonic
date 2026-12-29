import { Clone } from "lang:capabilities";
import {
    nativeHasRef,
    nativeQueueMicrotask,
    nativeRef,
    nativeRefresh,
    nativeSetImmediate,
    nativeSetInterval as jsNativeSetInterval,
    nativeSetTimeout as jsNativeSetTimeout,
    nativeUnref,
} from "./timers/host.js";
// Owns the timer API and its native declarations.
import type { NativeTimer } from "./timers/handles";

function nativeSetTimeout(callback: owned<() => void>, milliseconds: uint32): NativeTimer {
    return jsNativeSetTimeout(move(callback), float64(milliseconds));
}
function nativeSetInterval(callback: owned<() => void>, milliseconds: uint32): NativeTimer {
    return jsNativeSetInterval(move(callback), float64(milliseconds));
}

export class Timer implements Clone {
    private readonly handle: NativeTimer;

    constructor(handle: NativeTimer) {
        this.handle = handle;
    }

    cancel(): void {
        this.handle.cancel();
    }

    refresh(): void {
        nativeRefresh(this.handle);
    }

    hasRef(): boolean {
        return nativeHasRef(this.handle);
    }

    ref(): void {
        nativeRef(this.handle);
    }

    unref(): void {
        nativeUnref(this.handle);
    }

    isClosed(): boolean {
        return this.handle.isClosed();
    }

    cancelled(): boolean {
        return this.handle.cancelled();
    }
}

export function setTimeout(callback: owned<() => void>, milliseconds: uint32): Timer {
    return new Timer(nativeSetTimeout(move(callback), milliseconds));
}

export function setInterval(callback: owned<() => void>, milliseconds: uint32): Timer {
    return new Timer(nativeSetInterval(move(callback), milliseconds));
}

export function setImmediate(callback: owned<() => void>): Timer {
    return new Timer(nativeSetImmediate(move(callback)));
}

export function queueMicrotask(callback: owned<() => void>): void {
    nativeQueueMicrotask(move(callback));
}
