import { keep } from "../events/kept.mjs";
import { setTimeout, setInterval, setImmediate, clearTimeout, clearImmediate } from "node:timers";

function schedule(start, callback, repeat) {
    const handle = { timer: null, call: keep(callback) };
    function fire() {
        if (!repeat) handle.timer = null;
        try {
            handle.call();
        } catch (error) {
            if (repeat) clearTimeoutNative(handle);
            throw error;
        } finally {
            if (!repeat) handle.call.end();
        }
    }
    try {
        handle.timer = start(fire);
        return handle;
    } catch (error) {
        handle.call.end();
        throw error;
    }
}

export function setTimeoutNative(callback, delay, repeat) {
    const start = repeat ? setInterval : setTimeout;
    return schedule(run => start(run, delay), callback, repeat);
}

export function setImmediateNative(callback) {
    return schedule(setImmediate, callback, false);
}

export function clearTimeoutNative(handle) {
    clearTimeout(handle.timer);
    handle.timer = null;
    handle.call.end();
}

export function clearImmediateNative(handle) {
    clearImmediate(handle.timer);
    handle.timer = null;
    handle.call.end();
}

export function refreshNativeTimer(handle) { handle.timer.refresh(); }
export function refTimeoutNative(handle) { handle.timer.ref(); }
export function unrefTimeoutNative(handle) { handle.timer.unref(); }
export function hasRefTimeoutNative(handle) { return handle.timer.hasRef(); }
export function isClosedTimeoutNative(handle) { return handle.timer === null; }

export {
    refTimeoutNative as refImmediateNative,
    unrefTimeoutNative as unrefImmediateNative,
    hasRefTimeoutNative as hasRefImmediateNative,
    isClosedTimeoutNative as isClosedImmediateNative
};
