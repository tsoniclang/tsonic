import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { PerformanceMarkOptions, PerformanceMeasureOptions, PerformanceObserver, PerformanceObserverEntryList, PerformanceObserverInit, performance } from "js:performance";
import { setTimeout } from "node:timers/promises";
import { stdout } from "node:process";

function clearOwnEntries(): void {
    performance.clearMarks("hx-history-mark-detail");
    performance.clearMarks("hx-history-rec-mark");
    performance.clearMarks("hx-history-silent-mark");
    performance.clearMeasures("hx-history-tie-a");
    performance.clearMeasures("hx-history-tie-b");
    performance.clearMeasures("hx-history-measure-detail");
    performance.clearMeasures("hx-history-rec-measure");
}

function testTimeline(): void {
    clearOwnEntries();
    const tieStart = 1000000000000.0;
    let markOptions = new PerformanceMarkOptions();
    markOptions.detail = "timeline-mark-detail";
    performance.mark("hx-history-mark-detail", markOptions);
    let measureOptions = new PerformanceMeasureOptions();
    measureOptions.start = tieStart;
    measureOptions.end = tieStart + 1.0;
    performance.measure("hx-history-tie-a", measureOptions);
    measureOptions.end = tieStart + 2.0;
    performance.measure("hx-history-tie-b", measureOptions);
    measureOptions.start = tieStart + 10.0;
    measureOptions.end = tieStart + 15.0;
    measureOptions.detail = "timeline-measure-detail";
    performance.measure("hx-history-measure-detail", measureOptions);
    const snapshot = performance.getEntries();
    clearOwnEntries();
    if (performance.getEntriesByName("hx-history-mark-detail", "mark").len() !== 0 ||
        performance.getEntriesByName("hx-history-tie-a", "measure").len() !== 0 ||
        performance.getEntriesByName("hx-history-tie-b", "measure").len() !== 0 ||
        performance.getEntriesByName("hx-history-measure-detail", "measure").len() !== 0) {
        throw new Error("own entries clear");
    }
    let previous = -1.0;
    let seenTieA = false;
    let seenTieB = false;
    let seenMark = false;
    let seenMeasure = false;
    for (const entry of snapshot) {
        if (entry.startTime < previous) throw new Error("timeline ascending");
        previous = entry.startTime;
        if (entry.name === "hx-history-tie-a") {
            if (entry.entryType !== "measure" || entry.startTime !== tieStart) throw new Error("tie a");
            seenTieA = true;
        } else if (entry.name === "hx-history-tie-b") {
            if (!seenTieA || entry.entryType !== "measure" || entry.startTime !== tieStart) throw new Error("tie stability");
            seenTieB = true;
        } else if (entry.name === "hx-history-mark-detail") {
            if (entry.entryType !== "mark" || (entry.detail ?? "") !== "timeline-mark-detail" || entry.duration !== 0.0) throw new Error("mark detail");
            seenMark = true;
        } else if (entry.name === "hx-history-measure-detail") {
            if (entry.entryType !== "measure" || (entry.detail ?? "") !== "timeline-measure-detail" || entry.startTime !== tieStart + 10.0 || entry.duration !== 5.0) throw new Error("measure detail");
            seenMeasure = true;
        }
    }
    if (!seenTieA || !seenTieB || !seenMark || !seenMeasure) throw new Error("timeline snapshot");
    clearOwnEntries();
}

function testTakeRecords(): void {
    clearOwnEntries();
    let observer = new PerformanceObserver(move((list: PerformanceObserverEntryList): void => {
        const entries = list.getEntries();
        if (entries.len() === 0) throw new Error("empty takeRecords callback");
        throw new Error("unexpected takeRecords callback");
    }));
    observer.observe(observation(["mark", "measure"]));
    let markOptions = new PerformanceMarkOptions();
    markOptions.detail = "records-mark-detail";
    performance.mark("hx-history-rec-mark", markOptions);
    let measureOptions = new PerformanceMeasureOptions();
    measureOptions.start = 40.0;
    measureOptions.end = 45.0;
    measureOptions.detail = "records-measure-detail";
    performance.measure("hx-history-rec-measure", measureOptions);
    const records = observer.takeRecords();
    if (observer.takeRecords().len() !== 0) throw new Error("takeRecords once");
    observer.disconnect();
    if (records.len() !== 2) throw new Error("takeRecords count");
    let seenMark = false;
    let seenMeasure = false;
    for (const entry of records) {
        if (entry.entryType === "mark" && entry.name === "hx-history-rec-mark" && (entry.detail ?? "") === "records-mark-detail") {
            seenMark = true;
        } else if (entry.entryType === "measure" && entry.name === "hx-history-rec-measure" && (entry.detail ?? "") === "records-measure-detail" && entry.startTime === 40.0 && entry.duration === 5.0) {
            seenMeasure = true;
        } else {
            throw new Error("takeRecords entry");
        }
    }
    if (!seenMark || !seenMeasure) throw new Error("takeRecords details");
    clearOwnEntries();
}

async function testDisconnectSuppresses(): Task<void> {
    clearOwnEntries();
    const countBox = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const count = countBox.clone();
    let observer = new PerformanceObserver(move((list: PerformanceObserverEntryList): void => {
        count.value.store(count.value.load() + 1);
    }));
    observer.observe(observation(["mark"]));
    performance.mark("hx-history-silent-mark");
    observer.disconnect();
    const pause = setTimeout(8);
    await move(pause);
    if (countBox.value.load() !== 0) throw new Error("disconnect suppression");
    clearOwnEntries();
}

export async function main(): Task<void> {
    testTimeline();
    testTakeRecords();
    const suppression = testDisconnectSuppresses();
    await move(suppression);
    clearOwnEntries();
    stdout().write("history ok\n");
}

function observation(types: owned<string[]>): PerformanceObserverInit {
    let options = new PerformanceObserverInit();
    options.entryTypes = move(types);
    return move(options);
}
