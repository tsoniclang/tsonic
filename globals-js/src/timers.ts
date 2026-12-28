// Owns the timer API and its native declarations.
import type { NativeTimer } from "./timers/handles";

declare function nativeSetTimeout(callback: owned<() => void>, milliseconds: uint32): NativeTimer;
declare function nativeSetInterval(callback: owned<() => void>, milliseconds: uint32): NativeTimer;
declare function nativeSetImmediate(callback: owned<() => void>): NativeTimer;
declare function nativeQueueMicrotask(callback: owned<() => void>): void;
declare function nativeCancel(timer: NativeTimer): void;
declare function nativeRefresh(timer: NativeTimer): void;
declare function nativeHasRef(timer: NativeTimer): boolean;
declare function nativeRef(timer: NativeTimer): void;
declare function nativeUnref(timer: NativeTimer): void;
declare function nativeCancelled(timer: NativeTimer): boolean;

export class Timer implements ImplicitlyCopyable {
    private readonly handle: NativeTimer;

    constructor(handle: NativeTimer) {
        this.handle = handle;
    }

    cancel(): void {
        nativeCancel(this.handle);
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

    cancelled(): boolean {
        return nativeCancelled(this.handle);
    }
}

export function setTimeout(callback: owned<() => void>, milliseconds: uint32): Timer {
    return new Timer(nativeSetTimeout(move(callback), milliseconds));
}

export function clearTimeout(timer: Timer | null): void {
    if (timer !== null) timer.cancel();
}

export function setInterval(callback: owned<() => void>, milliseconds: uint32): Timer {
    return new Timer(nativeSetInterval(move(callback), milliseconds));
}

export function clearInterval(timer: Timer | null): void {
    if (timer !== null) timer.cancel();
}

export function setImmediate(callback: owned<() => void>): Timer {
    return new Timer(nativeSetImmediate(move(callback)));
}

export function clearImmediate(timer: Timer | null): void {
    if (timer !== null) timer.cancel();
}

export function queueMicrotask(callback: owned<() => void>): void {
    nativeQueueMicrotask(move(callback));
}
