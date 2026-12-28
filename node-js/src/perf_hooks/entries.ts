import type {
    Performance as NodePerformance,
    IntervalHistogram as NodeHistogram,
    PerformanceEntry as NodePerformanceEntry,
    PerformanceMark as NodePerformanceMark,
    PerformanceMeasure as NodePerformanceMeasure
} from "perf_hooks";
import { PerformanceEntry } from "./records";

export type PerformanceHandle = { value: NodePerformance };
export type HistogramHandle = { value: NodeHistogram };

declare function readNodeEntryDetail(entry: NodePerformanceEntry): string | null;

function fromNodeEntry(entry: NodePerformanceEntry): PerformanceEntry {
    return new PerformanceEntry(
        entry.name(),
        entry.entryType(),
        entry.startTime(),
        entry.duration(),
        readNodeEntryDetail(entry)
    );
}

export function fromNodeMark(
    entry: NodePerformanceMark,
    detail: string | null
): PerformanceEntry {
    return new PerformanceEntry(
        entry.name(),
        entry.entryType(),
        entry.startTime(),
        entry.duration(),
        detail
    );
}

export function fromNodeMeasure(
    entry: NodePerformanceMeasure,
    detail: string | null
): PerformanceEntry {
    return new PerformanceEntry(
        entry.name(),
        entry.entryType(),
        entry.startTime(),
        entry.duration(),
        detail
    );
}

export function fromNodeEntries(entries: NodePerformanceEntry[]): PerformanceEntry[] {
    let result: PerformanceEntry[] = [];
    result.reserve(entries.count);
    for (const entry of entries) {
        result.add(fromNodeEntry(entry));
    }
    return move(result);
}
