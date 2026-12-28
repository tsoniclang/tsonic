import { nativeRecord, entries, markTime, Entry, Timeline } from "common:performance/timeline";
import { nativeNow } from "common:performance/clock";
import type { NativeDelay } from "./samples";
import { MeasureOptions, PerformanceEntry, validateMeasureOptions } from "./records";

export type PerformanceHandle = { value: Shared<Timeline> };
export type HistogramHandle = { value: NativeDelay };

export function convert(rows: Slice<Entry>): PerformanceEntry[] {
    let out: PerformanceEntry[] = [];
    for (const row of rows) out.add(new PerformanceEntry(row.name, row.kind, row.start, row.duration, row.detail));
    return move(out);
}

export function snapshot(
    source: Shared<Timeline>, entryType: string | null, name: string | null
): PerformanceEntry[] {
    return convert(entries(source, entryType, name));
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

function endpoint(source: Shared<Timeline>, name: string | null, time: float64 | null): float64 | null {
    if (name === null) {
        if (time !== null && time < 0.0) throw invalidTime();
        return time;
    }
    return markTime(source, name);
}

export function measure(source: Shared<Timeline>, name: string, options: MeasureOptions): PerformanceEntry {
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
