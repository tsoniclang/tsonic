import { Copy } from "lang:capabilities";
import { nativeNow, nativeTimeOrigin } from "common:performance/clock";
import {
    nativeRecord,
    nativeClear,
    Observer,
    Entry,
    nativeTimeline,
    entries as select,
    markTime as lastMark,
} from "common:performance/timeline";
import { reportError } from "../subscriptions/report";

export class PerformanceEntry implements Copy {
    readonly name: string;
    readonly entryType: string;
    readonly startTime: float64;
    readonly duration: float64;
    readonly detail: string | null;

    constructor(name: string, entryType: string, startTime: float64, duration: float64) {
        this.name = name;
        this.entryType = entryType;
        this.startTime = startTime;
        this.duration = duration;
        this.detail = null;
    }

    constructor(name: string, entryType: string, startTime: float64, duration: float64, detail: string | null) {
        this.name = name;
        this.entryType = entryType;
        this.startTime = startTime;
        this.duration = duration;
        this.detail = detail;
    }
}

export class PerformanceMarkOptions {
    startTime: float64 | null;
    detail: string | null;

    constructor() {
        this.startTime = null;
        this.detail = null;
    }
}

function validatePerformanceMeasureOptions(options: PerformanceMeasureOptions): void {
    if (options.startMark !== null && options.start !== null) {
        throw new Error("ERR_INVALID_ARG_VALUE: PerformanceMeasureOptions cannot set both startMark and start");
    }
    if (options.endMark !== null && options.end !== null) {
        throw new Error("ERR_INVALID_ARG_VALUE: PerformanceMeasureOptions cannot set both endMark and end");
    }
}

export class PerformanceMeasureOptions {
    startMark: string | null;
    endMark: string | null;
    start: float64 | null;
    end: float64 | null;
    duration: float64 | null;
    detail: string | null;

    constructor() {
        this.startMark = null;
        this.endMark = null;
        this.start = null;
        this.end = null;
        this.duration = null;
        this.detail = null;
    }
}

function invalidArgument(text: string): Error {
    return new Error("ERR_INVALID_ARG_VALUE: " + text);
}

function markTime(name: string): float64 {
    return lastMark(nativeTimeline(), name);
}

function record(
    name: string,
    entryType: string,
    startTime: float64,
    duration: float64,
    detail: string | null,
): PerformanceEntry {
    nativeRecord(name, entryType, startTime, duration, detail);
    return new PerformanceEntry(name, entryType, startTime, duration, detail);
}

function measured(name: string, start: float64, end: float64, detail: string | null): PerformanceEntry {
    return record(name, "measure", start, end - start, detail);
}

function entries(kind: string | null, name: string | null): PerformanceEntry[] {
    return snapshot(select(nativeTimeline(), kind, name));
}

function snapshot(rows: Slice<Entry>): PerformanceEntry[] {
    let out: PerformanceEntry[] = [];
    for (const row of rows) {
        out.push(new PerformanceEntry(row.name, row.kind, row.start, row.duration, row.detail));
    }
    return move(out);
}

export class performance {
    private constructor() {}

    static now(): float64 {
        return nativeNow();
    }

    static timeOrigin(): float64 {
        return nativeTimeOrigin();
    }

    static mark(name: string): PerformanceEntry {
        return record(name, "mark", nativeNow(), 0.0, null);
    }

    static mark(name: string, options: PerformanceMarkOptions): PerformanceEntry {
        const start = options.startTime ?? nativeNow();
        if (start < 0.0) {
            throw invalidArgument("The start time of a mark cannot be negative");
        }
        return record(name, "mark", start, 0.0, options.detail);
    }

    static measure(name: string): PerformanceEntry {
        return measured(name, 0.0, nativeNow(), null);
    }

    static measure(name: string, start: string, end: string): PerformanceEntry {
        return measured(name, markTime(start), markTime(end), null);
    }

    static measure(name: string, options: PerformanceMeasureOptions): PerformanceEntry {
        validatePerformanceMeasureOptions(options);
        const duration = options.duration;
        const startName = options.startMark;
        const endName = options.endMark;
        const start = startName === null ? options.start : markTime(startName);
        const end = endName === null ? options.end : markTime(endName);
        if (start !== null && start < 0.0) {
            throw invalidArgument("The start time cannot be negative");
        }
        if (end !== null && end < 0.0) {
            throw invalidArgument("The end time cannot be negative");
        }
        if (duration === null) {
            return measured(name, start ?? 0.0, end ?? nativeNow(), options.detail);
        }
        if (start !== null && end !== null) {
            throw invalidArgument("A measure takes at most two of start, end and duration");
        }
        if (duration < 0.0 && (start !== null || end !== null)) {
            throw invalidArgument("The duration of a measure cannot be negative");
        }
        if (end !== null) {
            return measured(name, end - duration, end, options.detail);
        }
        if (start === null) {
            return measured(name, 0.0, nativeNow(), options.detail);
        }
        return measured(name, start, start + duration, options.detail);
    }

    static clearMarks(): void {
        nativeClear("mark", null);
    }

    static clearMarks(name: string): void {
        nativeClear("mark", name);
    }

    static clearMeasures(): void {
        nativeClear("measure", null);
    }

    static clearMeasures(name: string): void {
        nativeClear("measure", name);
    }

    static getEntries(): PerformanceEntry[] {
        return entries(null, null);
    }

    static getEntriesByType(type: string): PerformanceEntry[] {
        return entries(type, null);
    }

    static getEntriesByName(name: string): PerformanceEntry[] {
        return entries(null, name);
    }

    static getEntriesByName(name: string, type: string): PerformanceEntry[] {
        return entries(type, name);
    }
}

export class PerformanceObserverInit {
    entryTypes: string[] | null;
    type: string | null;
    buffered: boolean | null;

    constructor() {
        this.entryTypes = null;
        this.type = null;
        this.buffered = null;
    }
}

function matching(entries: Slice<PerformanceEntry>, name: string | null, type: string | null): PerformanceEntry[] {
    let result: PerformanceEntry[] = [];
    for (const entry of entries) {
        if (name !== null && entry.name !== name) {
            continue;
        }
        if (type !== null && entry.entryType !== type) {
            continue;
        }
        result.push(entry);
    }
    return move(result);
}

export class PerformanceObserverEntryList {
    private readonly entries: PerformanceEntry[];

    constructor(entries: owned<PerformanceEntry[]>) {
        this.entries = move(entries);
    }

    getEntries(): PerformanceEntry[] {
        return matching(this.entries, null, null);
    }

    getEntriesByType(type: string): PerformanceEntry[] {
        return matching(this.entries, null, type);
    }

    getEntriesByName(name: string): PerformanceEntry[] {
        return matching(this.entries, name, null);
    }

    getEntriesByName(name: string, type: string): PerformanceEntry[] {
        return matching(this.entries, name, type);
    }
}

export class PerformanceObserver {
    private readonly owner: Observer;

    constructor(callback: owned<(list: PerformanceObserverEntryList) => void>) {
        this.owner = new Observer(
            move((rows: owned<Entry[]>): void => {
                const batch = new PerformanceObserverEntryList(snapshot(rows));
                try {
                    callback(batch);
                } catch (error) {
                    reportError(move(error));
                }
            }),
        );
    }

    static supportedEntryTypes(): string[] {
        return ["mark", "measure"];
    }

    observe(this: mut<PerformanceObserver>, options: PerformanceObserverInit): void {
        const type = options.type;
        const types: borrow<string[] | null> = options.entryTypes;
        if (type !== null) {
            if (types !== null) {
                throw invalidArgument("Cannot supply type and entryTypes together");
            }
            const single: string[] = [type];
            this.owner.observe(single, true, options.buffered ?? false);
            return;
        }
        if (types === null) {
            throw invalidArgument("An observer needs type or entryTypes");
        }
        this.owner.observe(types, false, false);
    }

    disconnect(this: mut<PerformanceObserver>): void {
        this.owner.disconnect();
    }

    takeRecords(this: mut<PerformanceObserver>): PerformanceEntry[] {
        return snapshot(this.owner.take());
    }
}
