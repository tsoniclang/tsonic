import {
    PerformanceEntry,
    PerformanceMarkOptions,
    PerformanceMeasureOptions,
    PerformanceObserver,
    PerformanceObserverEntryList,
    PerformanceObserverInit,
    performance,
} from "js:performance";

export function main(): void {
    const start = performance.now();
    if (performance.now() < start || performance.timeOrigin() <= 0.0) {
        throw new Error("clock");
    }
    performance.mark("start");
    performance.clearMarks("start");
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkPerformanceEntryFields(subject: PerformanceEntry): void {
    observe(subject.name);
    observe(subject.entryType);
    observe(subject.startTime);
    observe(subject.duration);
    observe(subject.detail);
}

function checkPerformanceEntryConstruction(
    name: string,
    entryType: string,
    startTime: float64,
    duration: float64,
): void {
    new PerformanceEntry(name, entryType, startTime, duration);
}

function checkPerformanceMarkOptionsFields(subject: PerformanceMarkOptions): void {
    observe(subject.startTime);
    observe(subject.detail);
}

function checkPerformanceMarkOptionsConstruction(): void {
    new PerformanceMarkOptions();
}

function checkPerformanceMeasureOptionsFields(subject: PerformanceMeasureOptions): void {
    observe(subject.startMark);
    observe(subject.endMark);
    observe(subject.start);
    observe(subject.end);
    observe(subject.duration);
    observe(subject.detail);
}

function checkPerformanceMeasureOptionsConstruction(): void {
    new PerformanceMeasureOptions();
}

function checkPerformanceObserverConstruction(callback: owned<(list: PerformanceObserverEntryList) => void>): void {
    new PerformanceObserver(move(callback));
}

function checkPerformanceObserverSupportedEntryTypes(): void {
    PerformanceObserver.supportedEntryTypes();
}

function checkPerformanceObserverObserve(subject: mut<PerformanceObserver>, options: PerformanceObserverInit): void {
    subject.observe(options);
}

function checkPerformanceObserverDisconnect(subject: mut<PerformanceObserver>): void {
    subject.disconnect();
}
function checkPerformanceObserverTakeRecords(subject: mut<PerformanceObserver>): void {
    subject.takeRecords();
}

function checkPerformanceObserverEntryListConstruction(entries: owned<PerformanceEntry[]>): void {
    new PerformanceObserverEntryList(move(entries));
}

function checkPerformanceObserverEntryListGetEntries(subject: PerformanceObserverEntryList): void {
    subject.getEntries();
}

function checkPerformanceObserverEntryListGetEntriesByType(subject: PerformanceObserverEntryList, type: string): void {
    subject.getEntriesByType(type);
}

function checkPerformanceObserverEntryListGetEntriesByName(subject: PerformanceObserverEntryList, name: string): void {
    subject.getEntriesByName(name);
}

function checkPerformanceObserverInitFields(subject: PerformanceObserverInit): void {
    observe(subject.entryTypes);
    observe(subject.type);
    observe(subject.buffered);
}

function checkPerformanceObserverInitConstruction(): void {
    new PerformanceObserverInit();
}
function checkPerformanceNow(): void {
    performance.now();
}
function checkPerformanceTimeOrigin(): void {
    performance.timeOrigin();
}
function checkPerformanceMark(name: string): void {
    performance.mark(name);
}
function checkPerformanceMeasure(name: string): void {
    performance.measure(name);
}
function checkPerformanceClearMarks(): void {
    performance.clearMarks();
}
function checkPerformanceClearMeasures(): void {
    performance.clearMeasures();
}
function checkPerformanceGetEntries(): void {
    performance.getEntries();
}
function checkPerformanceGetEntriesByType(type: string): void {
    performance.getEntriesByType(type);
}
function checkPerformanceGetEntriesByName(name: string): void {
    performance.getEntriesByName(name);
}
