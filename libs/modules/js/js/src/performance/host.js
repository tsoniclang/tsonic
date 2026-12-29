import { keep } from "../subscriptions/kept.mjs";
// Owns the JavaScript natives for the performance timeline and observers.

export const timeline = performance;

function invalidValue(error) {
    return new Error("ERR_INVALID_ARG_VALUE: " + error.message);
}

export function nativePerformanceMark(name, hasStartTime, startTime, hasDetail, detail) {
    const options = {};
    if (hasStartTime) {
        options.startTime = startTime;
    }
    if (hasDetail) {
        options.detail = detail;
    }
    try {
        return performance.mark(name, options);
    } catch (error) {
        throw invalidValue(error);
    }
}

export function nativePerformanceMeasureByMarks(name, start, end) {
    try {
        return performance.measure(name, start, end);
    } catch (error) {
        throw invalidValue(error);
    }
}

export function nativePerformanceMeasureWithOptions(name, normalized) {
    const options = {};
    if (normalized.startMark !== null) {
        options.start = normalized.startMark;
    }
    if (normalized.endMark !== null) {
        options.end = normalized.endMark;
    }
    if (normalized.start !== null) {
        options.start = normalized.start;
    }
    if (normalized.end !== null) {
        options.end = normalized.end;
    }
    if (normalized.duration !== null) {
        options.duration = normalized.duration;
    }
    if (normalized.detail !== null) {
        options.detail = normalized.detail;
    }
    try {
        return performance.measure(name, options);
    } catch (error) {
        throw invalidValue(error);
    }
}

export function nativePerformanceObserverCreate(callback) {
    const call = keep(callback);
    const observer = new PerformanceObserver(list => call(list.getEntries()));
    return { observer, call };
}

export function nativePerformanceObserverEnd({ observer, call }) {
    try {
        observer.disconnect();
    } finally {
        call.end();
    }
}

export function nativePerformanceObserverObserveEntryTypes({ observer }, entryTypes) {
    try {
        observer.observe({ entryTypes });
    } catch (error) {
        throw invalidValue(error);
    }
}

export function nativePerformanceObserverObserveType({ observer }, type, buffered) {
    try {
        observer.observe({ type, buffered });
    } catch (error) {
        throw invalidValue(error);
    }
}

export function nativePerformanceObserverDisconnect({ observer }) {
    observer.disconnect();
}

export function nativePerformanceObserverTakeRecords({ observer }) {
    return observer.takeRecords();
}

export function nativePerformanceObserverSupportedEntryTypes() {
    return Array.from(PerformanceObserver.supportedEntryTypes);
}
