import { startsWith } from "common:text";
import { console } from "js:console";
import { performance, PerformanceMarkOptions, PerformanceMeasureOptions, PerformanceObserver, PerformanceObserverEntryList, PerformanceObserverInit } from "js:performance";

function newObserver(): PerformanceObserver {
    let observer = new PerformanceObserver(move((list: PerformanceObserverEntryList): void => {
        throw new Error("unexpected observer delivery");
    }));
    return move(observer);
}

function rejectObserve(observer: mut<PerformanceObserver>, options: mut<PerformanceObserverInit>): void {
    try {
        observer.observe(options);
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
        return;
    }
    throw new Error("observe accepted invalid options");
}

function rejectMark(name: string, options: PerformanceMarkOptions): void {
    try {
        performance.mark(name, options);
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
        return;
    }
    throw new Error("mark accepted invalid startTime");
}

function rejectMeasure(name: string, options: PerformanceMeasureOptions): void {
    try {
        performance.measure(name, options);
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
        return;
    }
    throw new Error("measure accepted invalid end");
}

export function main(): void {
    let missingObserver = newObserver();
    let missing = new PerformanceObserverInit();
    rejectObserve(missingObserver, missing);

    let bothObserver = newObserver();
    let both = new PerformanceObserverInit();
    both.type = "mark";
    let bothTypes: string[] = ["mark"];
    both.entryTypes = move(bothTypes);
    rejectObserve(bothObserver, both);

    let switchToMeasureObserver = newObserver();
    let markOnly = new PerformanceObserverInit();
    markOnly.type = "mark";
    switchToMeasureObserver.observe(markOnly);
    let measureOnly = new PerformanceObserverInit();
    let measureTypes: string[] = ["measure"];
    measureOnly.entryTypes = move(measureTypes);
    rejectObserve(switchToMeasureObserver, measureOnly);

    let switchToMarkObserver = newObserver();
    let measureFirst = new PerformanceObserverInit();
    let firstTypes: string[] = ["measure"];
    measureFirst.entryTypes = move(firstTypes);
    switchToMarkObserver.observe(measureFirst);
    let markSecond = new PerformanceObserverInit();
    markSecond.type = "mark";
    rejectObserve(switchToMarkObserver, markSecond);

    missing.entryTypes = [];
    missingObserver.observe(missing);
    const before = performance.now();
    const current = performance.mark("present", new PerformanceMarkOptions());
    if (current.startTime < before || current.startTime > performance.now()) throw new Error("default mark");
    if (missingObserver.takeRecords().len() !== 0) throw new Error("empty entry list");
    missingObserver.disconnect();
    bothObserver.disconnect();
    switchToMeasureObserver.disconnect();
    switchToMarkObserver.disconnect();

    let markOptions = new PerformanceMarkOptions();
    markOptions.startTime = -1.0;
    rejectMark("m", markOptions);

    let measureOptions = new PerformanceMeasureOptions();
    measureOptions.end = -1.0;
    rejectMeasure("d", measureOptions);

    console.log("validation ok");
}
