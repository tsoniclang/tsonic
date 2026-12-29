import { startsWith } from "common:text";
import { performance, PerformanceMarkOptions, PerformanceMeasureOptions, PerformanceObserver, PerformanceObserverEntryList, PerformanceObserverInit } from "js:performance";
import { console } from "js:console";

function intervals(): void {
    let mark = new PerformanceMarkOptions();
    mark.startTime = 30.0;
    performance.mark("start", mark);
    mark.startTime = 10.0;
    performance.mark("start", mark);
    mark.startTime = 20.0;
    performance.mark("finish", mark);
    let measured = new PerformanceMeasureOptions();
    measured.startMark = "start";
    measured.endMark = "finish";
    measured.detail = "sample";
    const result = performance.measure("named", measured);
    const saved = performance.getEntriesByName("named");
    if (result.duration !== 10.0 || (result.detail ?? "") !== "sample" || (saved[0].detail ?? "") !== "sample") {
        throw new Error("named endpoints");
    }
    performance.clearMeasures("named");
    const marks = performance.getEntriesByName("start", "mark");
    if (marks[0].startTime !== 10.0 || marks[1].startTime !== 30.0) throw new Error("order");
    if (performance.measure("span", "start", "finish").duration !== 10.0) throw new Error("latest");
    if (performance.measure("back", "finish", "start").duration !== -10.0) throw new Error("reverse");

    let span = new PerformanceMeasureOptions();
    span.duration = 10.0;
    const begin = performance.now();
    const elapsed = performance.measure("default", span);
    if (elapsed.startTime !== 0.0 || elapsed.duration < begin || elapsed.duration > performance.now()) {
        throw new Error("duration alone");
    }
    span.start = 10.0;
    if (performance.measure("from", span).duration !== 10.0) throw new Error("start and duration");
    span.start = null;
    span.end = 5.0;
    if (performance.measure("until", span).startTime !== -5.0) throw new Error("end and duration");
    span.duration = null;
    span.start = 10.0;
    if (performance.measure("signed", span).duration !== -5.0) throw new Error("signed");

    let rejected = 0;
    span.duration = 1.0;
    try { performance.measure("all", span); }
    catch (error) { if (error.message.startsWith("ERR_INVALID_ARG_VALUE:")) rejected += 1; }
    span.end = null;
    span.duration = -1.0;
    try { performance.measure("negative", span); }
    catch (error) { if (error.message.startsWith("ERR_INVALID_ARG_VALUE:")) rejected += 1; }
    span.start = null;
    const beforeNegative = performance.now();
    const ignored = performance.measure("negative alone", span);
    if (ignored.startTime !== 0.0 || ignored.duration < beforeNegative || ignored.duration > performance.now()) {
        throw new Error("ignored duration");
    }
    performance.clearMarks("start");
    try { performance.measure("missing", "start", "finish"); }
    catch (error) { if (error.message.startsWith("ERR_INVALID_ARG_VALUE:")) rejected += 1; }
    if (rejected !== 3) throw new Error("measure validation");
    performance.clearMarks();
    performance.clearMeasures();
}

export function main(): void {
    intervals();
    const before = performance.now();
    let observer = new PerformanceObserver((list: PerformanceObserverEntryList): void => {
        console.log("unexpected callback");
    });
    let init = new PerformanceObserverInit();
    init.entryTypes = ["mark", "measure"];
    observer.observe(init);
    let options = new PerformanceMarkOptions();
    options.startTime = 2.0;
    performance.mark("a", options);
    options.startTime = 7.0;
    performance.mark("b", options);
    const elapsed = performance.measure("elapsed", "a", "b");
    if (elapsed.duration !== 5.0 || elapsed.entryType !== "measure") throw new Error("duration");
    const entries = observer.takeRecords();
    observer.disconnect();
    if (entries.len() !== 3) throw new Error("entry count");
    const snapshot = performance.getEntriesByName("b", "mark");
    performance.clearMarks();
    performance.clearMeasures("elapsed");
    if (snapshot.len() !== 1 || snapshot[0].startTime !== 7.0) throw new Error("snapshot");
    if (performance.now() < before || performance.timeOrigin() <= 0.0) throw new Error("clock");
    console.log("timeline ok");
}
