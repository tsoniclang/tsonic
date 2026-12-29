import { console } from "js:console";
import { PerformanceEntry, PerformanceObserver, PerformanceObserverEntryList, PerformanceObserverInit } from "js:performance";

function assertEntry(
    entry: PerformanceEntry,
    name: string,
    entryType: string,
    startTime: float64,
    duration: float64
): void {
    if (entry.name !== name || entry.entryType !== entryType || entry.startTime !== startTime || entry.duration !== duration) {
        throw new Error("unexpected performance entry");
    }
}

function assertSingle(
    entries: Slice<PerformanceEntry>,
    name: string,
    entryType: string,
    startTime: float64,
    duration: float64
): void {
    if (entries.len() !== 1) throw new Error("unexpected single entry count");
    for (const entry of entries) assertEntry(entry, name, entryType, startTime, duration);
}

function assertEmpty(entries: Slice<PerformanceEntry>): void {
    if (entries.len() !== 0) throw new Error("expected empty entries");
}

function assertAll(entries: Slice<PerformanceEntry>): void {
    if (entries.len() !== 3) throw new Error("unexpected all count");
    let alphaMarks = 0;
    let alphaMeasures = 0;
    let betaMarks = 0;
    for (const entry of entries) {
        if (entry.name === "alpha" && entry.entryType === "mark") {
            assertEntry(entry, "alpha", "mark", 1.0, 0.0);
            alphaMarks += 1;
        } else if (entry.name === "alpha" && entry.entryType === "measure") {
            assertEntry(entry, "alpha", "measure", 2.0, 3.5);
            alphaMeasures += 1;
        } else if (entry.name === "beta" && entry.entryType === "mark") {
            assertEntry(entry, "beta", "mark", 5.0, 0.0);
            betaMarks += 1;
        } else {
            throw new Error("unexpected entry");
        }
    }
    if (alphaMarks !== 1 || alphaMeasures !== 1 || betaMarks !== 1) throw new Error("unexpected entry mix");
}

function assertAlphaByName(entries: Slice<PerformanceEntry>): void {
    if (entries.len() !== 2) throw new Error("unexpected alpha count");
    let marks = 0;
    let measures = 0;
    for (const entry of entries) {
        if (entry.name !== "alpha") throw new Error("unexpected alpha name");
        if (entry.entryType === "mark") {
            assertEntry(entry, "alpha", "mark", 1.0, 0.0);
            marks += 1;
        } else if (entry.entryType === "measure") {
            assertEntry(entry, "alpha", "measure", 2.0, 3.5);
            measures += 1;
        } else {
            throw new Error("unexpected alpha type");
        }
    }
    if (marks !== 1 || measures !== 1) throw new Error("unexpected alpha mix");
}

function assertSupported(types: Slice<string>): void {
    if (types.len() === 0) throw new Error("no supported entry types");
    let hasMark = false;
    let hasMeasure = false;
    for (const entryType of types) {
        if (entryType === "mark") hasMark = true;
        if (entryType === "measure") hasMeasure = true;
    }
    if (!hasMark || !hasMeasure) throw new Error("missing supported entry type");
}

export function main(): void {
    let entries: PerformanceEntry[] = [];
    entries.push(new PerformanceEntry("alpha", "mark", 1.0, 0.0));
    entries.push(new PerformanceEntry("alpha", "measure", 2.0, 3.5));
    entries.push(new PerformanceEntry("beta", "mark", 5.0, 0.0));
    const list = new PerformanceObserverEntryList(move(entries));

    const filtered = list.getEntriesByType("measure");
    assertSingle(filtered, "alpha", "measure", 2.0, 3.5);
    const all = list.getEntries();
    assertAll(all);
    const byName = list.getEntriesByName("alpha");
    assertAlphaByName(byName);
    const byNameType = list.getEntriesByName("alpha", "measure");
    assertSingle(byNameType, "alpha", "measure", 2.0, 3.5);
    const missingType = list.getEntriesByName("alpha", "resource");
    assertEmpty(missingType);

    const supported = PerformanceObserver.supportedEntryTypes();
    assertSupported(supported);

    let options = new PerformanceObserverInit();
    if (options.buffered !== null) throw new Error("unexpected default buffered");
    options.buffered = true;
    if ((options.buffered ?? false) !== true) throw new Error("unexpected true buffered");
    options.buffered = false;
    if ((options.buffered ?? true) !== false) throw new Error("unexpected false buffered");
    options.buffered = null;
    if (options.buffered !== null) throw new Error("unexpected null buffered");

    console.log("performance observer-list ok");
}
