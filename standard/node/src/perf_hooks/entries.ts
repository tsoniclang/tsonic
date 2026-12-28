import {
    NativeEntries, nativeRecord, nativeCount, nativeName, nativeType, nativeNow, nativeStart, nativeDuration, nativeDetail
} from "../performance/clock";
import type { NativeDelay } from "./samples";
import { MeasureOptions, PerformanceEntry, validateMeasureOptions } from "./records";

export type PerformanceHandle = { value: NativeEntries };
export type HistogramHandle = { value: NativeDelay };

export function snapshot(
    source: NativeEntries, entryType: string | null, name: string | null, ordered: boolean
): PerformanceEntry[] {
    let out: PerformanceEntry[] = [];
    const count = nativeCount(source);
    for (let i: uint32 = 0; i < count; i += 1) {
        const type = nativeType(source, i);
        if (entryType !== null && entryType !== type) continue;
        const entryName = nativeName(source, i);
        if (name !== null && name !== entryName) continue;
        const start = nativeStart(source, i);
        const entry = new PerformanceEntry(entryName, type, start, nativeDuration(source, i), nativeDetail(source, i));
        let at = out.count;
        while (ordered && at > 0 && out[at - 1].startTime > start) at -= 1;
        out.insert(at, move(entry));
    }
    return move(out);
}

export function record(
    name: string, kind: string, start: float64, duration: float64, detail: string | null
): PerformanceEntry {
    nativeRecord(name, kind, start, duration, copy(detail));
    return new PerformanceEntry(name, kind, start, duration, detail);
}

function invalidTime(): Error {
    return new Error("ERR_PERFORMANCE_INVALID_TIMESTAMP: A timestamp cannot be negative");
}

function endpoint(source: NativeEntries, name: string | null, time: float64 | null): float64 | null {
    if (name === null) {
        if (time !== null && time < 0.0) throw invalidTime();
        return time;
    }
    let i = nativeCount(source);
    while (i > 0) {
        i -= 1;
        if (nativeType(source, i) === "mark" && nativeName(source, i) === name) return nativeStart(source, i);
    }
    throw new Error(`ERR_INVALID_ARG_VALUE: The "${name}" performance mark has not been set`);
}

export function measure(source: NativeEntries, name: string, options: MeasureOptions): PerformanceEntry {
    validateMeasureOptions(options);
    const start = endpoint(source, options.startMark, options.start);
    const end = endpoint(source, options.endMark, options.end);
    const duration = options.duration;
    if (duration !== null && (start !== null || end !== null)) {
        if (start !== null && end !== null) {
            throw new Error("ERR_INVALID_ARG_VALUE: A measure takes at most two of start, end and duration");
        }
        if (duration < 0.0) throw invalidTime();
        const from = start ?? ((end ?? 0.0) - duration);
        return record(name, "measure", from, duration, options.detail);
    }
    const from = start ?? 0.0;
    return record(name, "measure", from, (end ?? nativeNow()) - from, options.detail);
}
