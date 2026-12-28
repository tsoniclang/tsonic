import { monitorEventLoopDelay } from "perf_hooks";
import { coded } from "../events/transport.mjs";

export function observeNode(observer, entryTypes, buffered) {
    observer.observe({ entryTypes, buffered: buffered ?? undefined });
}

export function performanceMeasureNative(handle, name, input) {
    const start = input.startMark ?? input.start;
    const end = input.endMark ?? input.end;
    const { duration, detail } = input;
    const options = {};
    if (start !== null) options.start = start;
    if (end !== null) options.end = end;
    if (duration !== null) options.duration = duration;
    if (detail !== null) options.detail = detail;
    try {
        return handle.measure(name, options);
    } catch (error) {
        if (error.name === "SyntaxError") throw new Error("ERR_INVALID_ARG_VALUE: " + error.message);
        throw coded(error);
    }
}

export function monitorEventLoopDelayHandle(resolution) {
    try {
        return monitorEventLoopDelay({ resolution });
    } catch (error) {
        throw coded(error);
    }
}
