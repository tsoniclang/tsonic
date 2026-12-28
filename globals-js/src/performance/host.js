import { keep } from "../subscriptions/kept.mjs";
// Owns the JavaScript natives for the performance timeline and observers.

function invalidValue(error) {
    return new Error("ERR_INVALID_ARG_VALUE: " + error.message);
}

function recordOf(entry) {
    return {
        name: entry.name,
        entryType: entry.entryType,
        startTime: entry.startTime,
        duration: entry.duration
    };
}

function recordsOf(entries) {
    const result = [];
    for (const entry of entries) {
        result.push(recordOf(entry));
    }
    return result;
}

export function nativePerformanceNow() {
    return performance.now();
}

export function nativePerformanceTimeOrigin() {
    return performance.timeOrigin;
}

export function nativePerformanceMark(name, hasStartTime, startTime, hasDetail, detail) {
    const options = {};
    if (hasStartTime) options.startTime = startTime;
    if (hasDetail) options.detail = detail;
    try {
        return recordOf(performance.mark(name, options));
    } catch (error) {
        throw invalidValue(error);
    }
}

export function nativePerformanceMeasure(name) {
    return recordOf(performance.measure(name));
}

export function nativePerformanceMeasureByMarks(name, start, end) {
    try {
        return recordOf(performance.measure(name, start, end));
    } catch (error) {
        throw invalidValue(error);
    }
}

export function nativePerformanceMeasureWithOptions(name, normalized) {
    const options = {};
    if (normalized.start !== null) options.start = normalized.start;
    if (normalized.end !== null) options.end = normalized.end;
    if (normalized.duration !== null) options.duration = normalized.duration;
    if (normalized.detail !== null) options.detail = normalized.detail;
    try {
        return recordOf(performance.measure(name, options));
    } catch (error) {
        throw invalidValue(error);
    }
}

export function nativePerformanceClearMarks(name) {
    if (name === null) {
        performance.clearMarks();
    } else {
        performance.clearMarks(name);
    }
}

export function nativePerformanceClearMeasures(name) {
    if (name === null) {
        performance.clearMeasures();
    } else {
        performance.clearMeasures(name);
    }
}

export function nativePerformanceGetEntries() {
    return recordsOf(performance.getEntries());
}

export function nativePerformanceGetEntriesByType(type) {
    return recordsOf(performance.getEntriesByType(type));
}

export function nativePerformanceGetEntriesByName(name, type) {
    if (type === null) {
        return recordsOf(performance.getEntriesByName(name));
    }
    return recordsOf(performance.getEntriesByName(name, type));
}

export function nativePerformanceObserverCreate(callback) {
    const call = keep(callback);
    const observer = new PerformanceObserver(list => call(recordsOf(list.getEntries())));
    return { observer, call };
}

export function nativePerformanceObserverEnd({ observer, call }) {
    try { observer.disconnect(); }
    finally { call.end(); }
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
    return recordsOf(observer.takeRecords());
}

export function nativePerformanceObserverSupportedEntryTypes() {
    return Array.from(PerformanceObserver.supportedEntryTypes);
}
