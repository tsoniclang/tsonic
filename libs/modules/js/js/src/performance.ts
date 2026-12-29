import { Copy } from "lang:capabilities";
import { drop } from "lang:classes";
import { reportError } from "./subscriptions/report";
import {
    timeline,
    HostNativeMeasureOptions,
    HostNativePerformanceEntry_Object,
    NativePerformanceObserver,
    nativePerformanceMark as jsNativePerformanceMark,
    nativePerformanceMeasureByMarks as jsNativePerformanceMeasureByMarks,
    nativePerformanceMeasureWithOptions as jsNativePerformanceMeasureWithOptions,
    nativePerformanceObserverCreate as jsNativePerformanceObserverCreate,
    nativePerformanceObserverDisconnect,
    nativePerformanceObserverEnd,
    nativePerformanceObserverObserveEntryTypes,
    nativePerformanceObserverObserveType,
    nativePerformanceObserverSupportedEntryTypes,
    nativePerformanceObserverTakeRecords as jsNativePerformanceObserverTakeRecords,
} from "./performance/host.js";
// Owns the performance timeline, entries and observer over platform globals.

type NativePerformanceEntry = {
    name: string;
    entryType: string;
    startTime: float64;
    duration: float64;
    detail: string | null;
};

function nativePerformanceMark(
    name: string,
    hasStartTime: boolean,
    startTime: float64,
    hasDetail: boolean,
    detail: string,
): NativePerformanceEntry {
    return readNativePerformanceEntry(jsNativePerformanceMark(name, hasStartTime, startTime, hasDetail, detail));
}
function nativePerformanceMeasure(name: string): NativePerformanceEntry {
    return readNativePerformanceEntry(timeline().measure(name));
}
function nativePerformanceMeasureByMarks(name: string, start: string, end: string): NativePerformanceEntry {
    return readNativePerformanceEntry(jsNativePerformanceMeasureByMarks(name, start, end));
}
type NativeMeasureOptions = {
    startMark: string | null;
    endMark: string | null;
    start: float64 | null;
    end: float64 | null;
    duration: float64 | null;
    detail: string | null;
};
function nativePerformanceMeasureWithOptions(name: string, options: NativeMeasureOptions): NativePerformanceEntry {
    return readNativePerformanceEntry(jsNativePerformanceMeasureWithOptions(name, sendNativeMeasureOptions(options)));
}

function nativePerformanceGetEntries(): NativePerformanceEntry[] {
    return readNativePerformanceEntryList(timeline().getEntries());
}
function nativePerformanceGetEntriesByType(type: string): NativePerformanceEntry[] {
    return readNativePerformanceEntryList(timeline().getEntriesByType(type));
}
function nativePerformanceGetEntriesByName(name: string, type: string | null): NativePerformanceEntry[] {
    return readNativePerformanceEntryList(
        type === null ? timeline().getEntriesByName(name) : timeline().getEntriesByName(name, type),
    );
}
function nativePerformanceObserverCreate(
    callback: owned<(entries: NativePerformanceEntry[]) => void>,
): NativePerformanceObserver {
    const stored = move(callback);
    return jsNativePerformanceObserverCreate(move(entries => stored(readNativePerformanceEntryList(entries))));
}

function nativePerformanceObserverTakeRecords(observer: NativePerformanceObserver): NativePerformanceEntry[] {
    return readNativePerformanceEntryList(jsNativePerformanceObserverTakeRecords(observer));
}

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

function entryFromNative(record: NativePerformanceEntry): PerformanceEntry {
    return new PerformanceEntry(record.name, record.entryType, record.startTime, record.duration, record.detail);
}

function entriesFromNative(records: Slice<NativePerformanceEntry>): PerformanceEntry[] {
    let result: PerformanceEntry[] = [];
    for (const record of records) {
        result.push(entryFromNative(record));
    }
    return move(result);
}

function snapshotEntry(entry: PerformanceEntry): PerformanceEntry {
    return new PerformanceEntry(entry.name, entry.entryType, entry.startTime, entry.duration, entry.detail);
}

function snapshotEntries(entries: Slice<PerformanceEntry>): PerformanceEntry[] {
    let result: PerformanceEntry[] = [];
    for (const entry of entries) {
        result.push(snapshotEntry(entry));
    }
    return move(result);
}

function filterByType(entries: Slice<PerformanceEntry>, type: string): PerformanceEntry[] {
    let result: PerformanceEntry[] = [];
    for (const entry of entries) {
        if (entry.entryType === type) {
            result.push(snapshotEntry(entry));
        }
    }
    return move(result);
}

function filterByName(entries: Slice<PerformanceEntry>, name: string, type: string | null): PerformanceEntry[] {
    let result: PerformanceEntry[] = [];
    for (const entry of entries) {
        if (entry.name !== name) {
            continue;
        }
        if (type !== null && entry.entryType !== type) {
            continue;
        }
        result.push(snapshotEntry(entry));
    }
    return move(result);
}

export class PerformanceObserverEntryList {
    private readonly entries: PerformanceEntry[];

    constructor(entries: owned<PerformanceEntry[]>) {
        this.entries = move(entries);
    }

    getEntries(): PerformanceEntry[] {
        return snapshotEntries(this.entries);
    }

    getEntriesByType(type: string): PerformanceEntry[] {
        return filterByType(this.entries, type);
    }

    getEntriesByName(name: string): PerformanceEntry[] {
        return filterByName(this.entries, name, null);
    }

    getEntriesByName(name: string, type: string): PerformanceEntry[] {
        return filterByName(this.entries, name, type);
    }
}

class ObserverHold {
    readonly handle: NativePerformanceObserver;

    constructor(handle: NativePerformanceObserver) {
        this.handle = handle;
    }

    @drop
    release(this: mut<ObserverHold>): void {
        try {
            nativePerformanceObserverEnd(this.handle);
        } catch (error) {
            reportError(move(error));
        }
    }
}

export class PerformanceObserver {
    private readonly owner: ObserverHold;

    constructor(callback: owned<(list: PerformanceObserverEntryList) => void>) {
        const handler = move((records: NativePerformanceEntry[]): void => {
            const entries = entriesFromNative(records);
            const list = new PerformanceObserverEntryList(move(entries));
            callback(list);
        });
        const observer = nativePerformanceObserverCreate(move(handler));
        this.owner = new ObserverHold(observer);
    }

    static supportedEntryTypes(): string[] {
        return nativePerformanceObserverSupportedEntryTypes();
    }

    observe(this: mut<PerformanceObserver>, options: PerformanceObserverInit): void {
        const type = options.type;
        const entryTypes: borrow<string[] | null> = options.entryTypes;
        const buffered = options.buffered ?? false;
        if (type !== null) {
            if (entryTypes !== null) {
                throw new Error("ERR_INVALID_ARG_VALUE: options cannot contain both type and entryTypes");
            }
            nativePerformanceObserverObserveType(this.owner.handle, type, buffered);
            return;
        }
        if (entryTypes === null) {
            throw new Error("ERR_INVALID_ARG_VALUE: options must contain either type or entryTypes");
        }
        nativePerformanceObserverObserveEntryTypes(this.owner.handle, entryTypes);
    }

    disconnect(this: mut<PerformanceObserver>): void {
        nativePerformanceObserverDisconnect(this.owner.handle);
    }

    takeRecords(this: mut<PerformanceObserver>): PerformanceEntry[] {
        return entriesFromNative(nativePerformanceObserverTakeRecords(this.owner.handle));
    }
}

export class performance {
    private constructor() {}

    static now(): float64 {
        return timeline().now();
    }

    static timeOrigin(): float64 {
        return timeline().timeOrigin();
    }

    static mark(name: string): PerformanceEntry {
        return entryFromNative(nativePerformanceMark(name, false, 0.0, false, ""));
    }

    static mark(name: string, options: PerformanceMarkOptions): PerformanceEntry {
        const startTime = options.startTime;
        const detail = options.detail;
        return entryFromNative(
            nativePerformanceMark(name, startTime !== null, startTime ?? 0.0, detail !== null, detail ?? ""),
        );
    }

    static measure(name: string): PerformanceEntry {
        return entryFromNative(nativePerformanceMeasure(name));
    }

    static measure(name: string, start: string, end: string): PerformanceEntry {
        return entryFromNative(nativePerformanceMeasureByMarks(name, start, end));
    }

    static measure(name: string, options: PerformanceMeasureOptions): PerformanceEntry {
        validatePerformanceMeasureOptions(options);
        return entryFromNative(
            nativePerformanceMeasureWithOptions(name, {
                startMark: options.startMark,
                endMark: options.endMark,
                start: options.start,
                end: options.end,
                duration: options.duration,
                detail: options.detail,
            }),
        );
    }

    static clearMarks(): void {
        timeline().clearMarks();
    }

    static clearMarks(name: string): void {
        timeline().clearMarks(name);
    }

    static clearMeasures(): void {
        timeline().clearMeasures();
    }

    static clearMeasures(name: string): void {
        timeline().clearMeasures(name);
    }

    static getEntries(): PerformanceEntry[] {
        return entriesFromNative(nativePerformanceGetEntries());
    }

    static getEntriesByType(type: string): PerformanceEntry[] {
        return entriesFromNative(nativePerformanceGetEntriesByType(type));
    }

    static getEntriesByName(name: string): PerformanceEntry[] {
        return entriesFromNative(nativePerformanceGetEntriesByName(name, null));
    }

    static getEntriesByName(name: string, type: string): PerformanceEntry[] {
        return entriesFromNative(nativePerformanceGetEntriesByName(name, type));
    }
}

function readNativePerformanceEntry(item: HostNativePerformanceEntry_Object): NativePerformanceEntry {
    return {
        name: item.name(),
        entryType: item.entryType(),
        startTime: item.startTime(),
        duration: item.duration(),
        detail: item.detail(),
    };
}

function sendNativeMeasureOptions(item: NativeMeasureOptions): HostNativeMeasureOptions {
    return new HostNativeMeasureOptions(item.startMark, item.endMark, item.start, item.end, item.duration, item.detail);
}

function readNativePerformanceEntryList(items: HostNativePerformanceEntry_Object[]): NativePerformanceEntry[] {
    let result: NativePerformanceEntry[] = [];
    result.reserve(items.len());
    for (const item of items) {
        result.push(readNativePerformanceEntry(item));
    }
    return move(result);
}
