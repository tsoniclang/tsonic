// Owns performance and its entries. The timeline of a thread is kept by the native file.
import { reportError } from "../subscriptions/report";

declare class NativeEntries implements ImplicitlyCopyable {
    private constructor();
}

declare class NativeObserver implements ImplicitlyCopyable {
    private constructor();
}

declare function nativeTimeline(): NativeEntries;
declare function nativeObserver(): NativeObserver;
declare function nativeRegister(observer: NativeObserver, handler: owned<() => void>): void;
declare function nativeObserve(observer: NativeObserver, types: Slice<string>, single: boolean, buffered: boolean): void;
declare function nativeTake(observer: NativeObserver): NativeEntries;
declare function nativeDisconnect(observer: NativeObserver): void;
declare function nativeEnd(observer: NativeObserver): void;
declare function nativeNow(): float64;
declare function nativeTimeOrigin(): float64;
declare function nativeRecord(name: string, entryType: string, startTime: float64, duration: float64, detail: owned<string | null>): void;
declare function nativeCount(source: NativeEntries): uint32;
declare function nativeName(source: NativeEntries, index: uint32): string;
declare function nativeType(source: NativeEntries, index: uint32): string;
declare function nativeStart(source: NativeEntries, index: uint32): float64;
declare function nativeDuration(source: NativeEntries, index: uint32): float64;
declare function nativeClear(entryType: string, name: owned<string | null>): void;

export class PerformanceEntry implements ImplicitlyCopyable {
    readonly name: string;
    readonly entryType: string;
    readonly startTime: float64;
    readonly duration: float64;

    constructor(name: string, entryType: string, startTime: float64, duration: float64) {
        this.name = name;
        this.entryType = entryType;
        this.startTime = startTime;
        this.duration = duration;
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

export class PerformanceMeasureOptions {
    start: float64 | null;
    end: float64 | null;
    duration: float64 | null;
    detail: string | null;

    constructor() {
        this.start = null;
        this.end = null;
        this.duration = null;
        this.detail = null;
    }
}

function invalidArgument(text: string): Error {
    return new Error("ERR_INVALID_ARG_VALUE: " + text);
}

// The time of the last mark with this name.
function markTime(name: string): float64 {
    const source = nativeTimeline();
    let i = nativeCount(source);
    while (i > 0) {
        i -= 1;
        if (nativeType(source, i) === "mark" && nativeName(source, i) === name) return nativeStart(source, i);
    }
    throw invalidArgument(`The "${name}" performance mark has not been set`);
}

function record(name: string, entryType: string, startTime: float64, duration: float64): PerformanceEntry {
    nativeRecord(name, entryType, startTime, duration, null);
    return new PerformanceEntry(name, entryType, startTime, duration);
}

function measured(name: string, start: float64, end: float64): PerformanceEntry {
    return record(name, "measure", start, end - start);
}

// The entries of the timeline that have this type and name; null stands for every one.
function entries(entryType: string | null, name: string | null): PerformanceEntry[] {
    return snapshot(nativeTimeline(), entryType, name, true);
}

function snapshot(
    source: NativeEntries, entryType: string | null, name: string | null, ordered: boolean
): PerformanceEntry[] {
    let out: PerformanceEntry[] = [];
    const count = nativeCount(source);
    for (let i: uint32 = 0; i < count; i += 1) {
        const type = nativeType(source, i);
        if (entryType !== null && entryType !== type) continue;
        const entryName = nativeName(source, i);
        if (name !== null && name !== entryName) continue;
        const entry = new PerformanceEntry(entryName, type, nativeStart(source, i), nativeDuration(source, i));
        let at = out.count;
        out.add(entry);
        while (ordered && at > 0 && out[at - 1].startTime > entry.startTime) {
            out[at] = out[at - 1];
            at -= 1;
        }
        out[at] = entry;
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
        return record(name, "mark", nativeNow(), 0.0);
    }

    static mark(name: string, options: PerformanceMarkOptions): PerformanceEntry {
        const start = options.startTime ?? nativeNow();
        if (start < 0.0) throw invalidArgument("The start time of a mark cannot be negative");
        return record(name, "mark", start, 0.0);
    }

    static measure(name: string): PerformanceEntry {
        return measured(name, 0.0, nativeNow());
    }

    static measure(name: string, start: string, end: string): PerformanceEntry {
        return measured(name, markTime(start), markTime(end));
    }

    static measure(name: string, options: PerformanceMeasureOptions): PerformanceEntry {
        const duration = options.duration;
        const start = options.start;
        const end = options.end;
        if (start !== null && start < 0.0) throw invalidArgument("The start time cannot be negative");
        if (end !== null && end < 0.0) throw invalidArgument("The end time cannot be negative");
        if (duration === null) return measured(name, start ?? 0.0, end ?? nativeNow());
        if (start !== null && end !== null) throw invalidArgument("A measure takes at most two of start, end and duration");
        if (duration < 0.0 && (start !== null || end !== null)) {
            throw invalidArgument("The duration of a measure cannot be negative");
        }
        if (end !== null) return measured(name, end - duration, end);
        if (start === null) return measured(name, 0.0, nativeNow());
        return measured(name, start, start + duration);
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

function matching(
    entries: Slice<PerformanceEntry>, name: string | null, type: string | null
): PerformanceEntry[] {
    let result: PerformanceEntry[] = [];
    for (const entry of entries) {
        if (name !== null && entry.name !== name) continue;
        if (type !== null && entry.entryType !== type) continue;
        result.add(entry);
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

class ObserverHold {
    readonly handle: NativeObserver;

    constructor(handle: NativeObserver) {
        this.handle = handle;
    }

    @drop
    release(this: mut<ObserverHold>): void {
        nativeEnd(this.handle);
    }
}

export class PerformanceObserver {
    private readonly owner: ObserverHold;

    constructor(callback: owned<(list: PerformanceObserverEntryList) => void>) {
        const handle = nativeObserver();
        this.owner = new ObserverHold(handle);
        nativeRegister(handle, move((): void => {
            const values = snapshot(nativeTake(handle), null, null, true);
            if (values.count === 0) return;
            const batch = new PerformanceObserverEntryList(move(values));
            try { callback(batch); }
            catch (error) { reportError(move(error)); }
        }));
    }

    static supportedEntryTypes(): string[] {
        return ["mark", "measure"];
    }

    observe(this: mut<PerformanceObserver>, options: PerformanceObserverInit): void {
        const type = options.type;
        const types: borrow<string[] | null> = options.entryTypes;
        if (type !== null) {
            if (types !== null) throw invalidArgument("Cannot supply type and entryTypes together");
            const single: string[] = [type];
            nativeObserve(this.owner.handle, single, true, options.buffered ?? false);
            return;
        }
        if (types === null) throw invalidArgument("An observer needs type or entryTypes");
        nativeObserve(this.owner.handle, types, false, false);
    }

    disconnect(this: mut<PerformanceObserver>): void {
        nativeDisconnect(this.owner.handle);
    }

    takeRecords(this: mut<PerformanceObserver>): PerformanceEntry[] {
        return snapshot(nativeTake(this.owner.handle), null, null, false);
    }
}
