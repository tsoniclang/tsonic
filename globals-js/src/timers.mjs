import { keep } from "./subscriptions/kept.mjs";
import { NativeTimer } from "./timers/handles.mjs";

export function nativeSetTimeout(callback, milliseconds) {
    const handle = new NativeTimer(clearTimeout, callback);
    handle.timer = setTimeout(handle.once(), milliseconds);
    return handle;
}

export function nativeSetInterval(callback, milliseconds) {
    const handle = new NativeTimer(clearInterval, callback);
    handle.timer = setInterval(handle.call, milliseconds);
    return handle;
}

export function nativeSetImmediate(callback) {
    const handle = new NativeTimer(clearImmediate, callback);
    handle.timer = setImmediate(handle.once());
    return handle;
}

export function nativeQueueMicrotask(callback) {
    const call = keep(callback);
    queueMicrotask(() => {
        try { call(); }
        finally { call.end(); }
    });
}
export function nativeCancel(handle) { handle.cancel(); }
export function nativeRefresh(handle) { handle.timer?.refresh?.(); }
export function nativeHasRef(handle) { return handle.timer?.hasRef() ?? false; }
export function nativeRef(handle) { handle.timer?.ref(); }
export function nativeUnref(handle) { handle.timer?.unref(); }
export function nativeCancelled(handle) { return handle.cancelled; }
