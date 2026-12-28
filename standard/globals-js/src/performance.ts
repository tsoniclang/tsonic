// Owns the performance timeline, entries and observer over platform globals.

type NativePerformanceEntry = {
    name: string,
    entryType: string,
    startTime: float64,
    duration: float64
};

declare class NativePerformanceObserver implements ImplicitlyCopyable {}

declare function nativePerformanceNow(): float64;
declare function nativePerformanceTimeOrigin(): float64;
declare function nativePerformanceMark(
    name: string,
    hasStartTime: boolean,
    startTime: float64,
    hasDetail: boolean,
    detail: string
): NativePerformanceEntry;
declare function nativePerformanceMeasure(name: string): NativePerformanceEntry;
declare function nativePerformanceMeasureByMarks(
    name: string,
    start: string,
    end: string
): NativePerformanceEntry;
type NativeMeasureOptions = {
    start: float64 | null, end: float64 | null, duration: float64 | null, detail: string | null
};
declare function nativePerformanceMeasureWithOptions(
    name: string, options: NativeMeasureOptions
): NativePerformanceEntry;
declare function nativePerformanceClearMarks(name: string | null): void;
declare function nativePerformanceClearMeasures(name: string | null): void;
declare function nativePerformanceGetEntries(): NativePerformanceEntry[];
declare function nativePerformanceGetEntriesByType(type: string): NativePerformanceEntry[];
declare function nativePerformanceGetEntriesByName(
    name: string,
    type: string | null
): NativePerformanceEntry[];
declare function nativePerformanceObserverCreate(
    callback: owned<(entries: NativePerformanceEntry[]) => void>
): NativePerformanceObserver;
declare function nativePerformanceObserverObserveEntryTypes(
    observer: NativePerformanceObserver,
    entryTypes: string[]
): void;
declare function nativePerformanceObserverObserveType(
    observer: NativePerformanceObserver,
    type: string,
    buffered: boolean
): void;
declare function nativePerformanceObserverDisconnect(observer: NativePerformanceObserver): void;
declare function nativePerformanceObserverEnd(observer: NativePerformanceObserver): void;
declare function nativePerformanceObserverTakeRecords(
    observer: NativePerformanceObserver
): NativePerformanceEntry[];
declare function nativePerformanceObserverSupportedEntryTypes(): string[];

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
    return new PerformanceEntry(record.name, record.entryType, record.startTime, record.duration);
}

function entriesFromNative(records: Slice<NativePerformanceEntry>): PerformanceEntry[] {
    let result: PerformanceEntry[] = [];
    for (const record of records) {
        result.add(entryFromNative(record));
    }
    return move(result);
}

function snapshotEntry(entry: PerformanceEntry): PerformanceEntry {
    return new PerformanceEntry(entry.name, entry.entryType, entry.startTime, entry.duration);
}

function snapshotEntries(entries: Slice<PerformanceEntry>): PerformanceEntry[] {
    let result: PerformanceEntry[] = [];
    for (const entry of entries) {
        result.add(snapshotEntry(entry));
    }
    return move(result);
}

function filterByType(entries: Slice<PerformanceEntry>, type: string): PerformanceEntry[] {
    let result: PerformanceEntry[] = [];
    for (const entry of entries) {
        if (entry.entryType === type) {
            result.add(snapshotEntry(entry));
        }
    }
    return move(result);
}

function filterByName(
    entries: Slice<PerformanceEntry>,
    name: string,
    type: string | null
): PerformanceEntry[] {
    let result: PerformanceEntry[] = [];
    for (const entry of entries) {
        if (entry.name !== name) continue;
        if (type !== null && entry.entryType !== type) continue;
        result.add(snapshotEntry(entry));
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
        nativePerformanceObserverEnd(this.handle);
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
        return nativePerformanceNow();
    }

    static timeOrigin(): float64 {
        return nativePerformanceTimeOrigin();
    }

    static mark(name: string): PerformanceEntry {
        return entryFromNative(nativePerformanceMark(name, false, 0.0, false, ""));
    }

    static mark(name: string, options: PerformanceMarkOptions): PerformanceEntry {
        const startTime = options.startTime;
        const detail = options.detail;
        return entryFromNative(nativePerformanceMark(
            name,
            startTime !== null,
            startTime ?? 0.0,
            detail !== null,
            detail ?? ""
        ));
    }

    static measure(name: string): PerformanceEntry {
        return entryFromNative(nativePerformanceMeasure(name));
    }

    static measure(name: string, start: string, end: string): PerformanceEntry {
        return entryFromNative(nativePerformanceMeasureByMarks(name, start, end));
    }

    static measure(name: string, options: PerformanceMeasureOptions): PerformanceEntry {
        return entryFromNative(nativePerformanceMeasureWithOptions(name, {
            start: options.start, end: options.end, duration: options.duration, detail: options.detail
        }));
    }

    static clearMarks(): void {
        nativePerformanceClearMarks(null);
    }

    static clearMarks(name: string): void {
        nativePerformanceClearMarks(name);
    }

    static clearMeasures(): void {
        nativePerformanceClearMeasures(null);
    }

    static clearMeasures(name: string): void {
        nativePerformanceClearMeasures(name);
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
