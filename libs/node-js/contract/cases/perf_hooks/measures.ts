import { startsWith } from "common:text";
import { PerformanceMeasureOptions, performance } from "js:performance";
import { stdout } from "node:process";

function finite(value: float64): boolean {
    return value >= 0.0 && value <= 1.7976931348623157e308;
}

function checkPlain(): void {
    const plain = performance.measure("plain");
    if (plain.name !== "plain" || plain.entryType !== "measure" || plain.detail !== null || plain.startTime !== 0.0 || !finite(plain.duration)) {
        throw new Error("measure no options");
    }
    stdout().write("plain\n");
}

function checkMarkAndTimeOptions(): void {
    const startMark = performance.mark("start");
    const endMark = performance.mark("end");
    let betweenOptions = new PerformanceMeasureOptions();
    betweenOptions.startMark = "start";
    betweenOptions.endMark = "end";
    betweenOptions.detail = "between";
    const between = performance.measure("between", betweenOptions);
    if (between.entryType !== "measure" || between.startTime !== startMark.startTime || between.duration !== endMark.startTime - startMark.startTime || (between.detail ?? "") !== "between") {
        throw new Error("between marks");
    }
    stdout().write("between\n");

    let exactOptions = new PerformanceMeasureOptions();
    exactOptions.start = 10.25;
    exactOptions.end = 13.75;
    exactOptions.detail = "fixed";
    const exact = performance.measure("fixed", exactOptions);
    if (exact.entryType !== "measure" || exact.startTime !== 10.25 || exact.duration !== 3.5 || (exact.detail ?? "") !== "fixed") {
        throw new Error("exact times");
    }
    exactOptions.detail = "changed";
    if ((exact.detail ?? "") !== "fixed") throw new Error("measure detail owned");

    let timedOptions = new PerformanceMeasureOptions();
    timedOptions.start = 4.0;
    timedOptions.duration = 2.5;
    timedOptions.detail = "duration";
    const timed = performance.measure("duration", timedOptions);
    if (timed.entryType !== "measure" || timed.startTime !== 4.0 || timed.duration !== 2.5 || (timed.detail ?? "") !== "duration") {
        throw new Error("duration option");
    }
    stdout().write("options\n");
}

function checkClear(): void {
    performance.mark("shared");
    let sharedOptions = new PerformanceMeasureOptions();
    sharedOptions.start = 1.0;
    sharedOptions.end = 2.0;
    sharedOptions.detail = "shared";
    performance.measure("shared", sharedOptions);
    if (performance.getEntriesByName("shared").len() !== 2 || performance.getEntriesByName("shared", "mark").len() !== 1 || performance.getEntriesByName("shared", "measure").len() !== 1) {
        throw new Error("mixed name query");
    }
    performance.clearMeasures("shared");
    if (performance.getEntriesByName("shared").len() !== 1 || performance.getEntriesByName("shared", "mark").len() !== 1) {
        throw new Error("clear measure by name");
    }
    performance.clearMeasures();
    if (performance.getEntriesByType("measure").len() !== 0) throw new Error("clear measures");
    stdout().write("clear\n");
}

function checkInvalidOptions(): void {
    let bothStart = new PerformanceMeasureOptions();
    bothStart.startMark = "start";
    bothStart.start = 1.0;
    try { performance.measure("bad-start", bothStart); }
    catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE")) throw move(error);
        stdout().write("both start\n");
    }
    let bothEnd = new PerformanceMeasureOptions();
    bothEnd.endMark = "end";
    bothEnd.end = 1.0;
    try { performance.measure("bad-end", bothEnd); }
    catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE")) throw move(error);
        stdout().write("both end\n");
    }
    let missing = new PerformanceMeasureOptions();
    missing.startMark = "missing";
    missing.end = 5.0;
    try { performance.measure("missing", missing); }
    catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE")) throw move(error);
        stdout().write("unknown mark\n");
    }
    let negative = new PerformanceMeasureOptions();
    negative.duration = -1.0;
    const beforeNegative = performance.now();
    const alone = performance.measure("negative alone", negative);
    if (alone.startTime !== 0.0 || alone.duration < beforeNegative || alone.duration > performance.now()) {
        throw new Error("ignored duration");
    }
    negative.end = 10.0;
    try { performance.measure("negative", negative); }
    catch (error) {
        if (!error.message.startsWith("ERR_PERFORMANCE_INVALID_TIMESTAMP")) throw move(error);
        stdout().write("negative duration\n");
    }
}

export function main(): void {
    performance.clearMarks();
    performance.clearMeasures();
    checkPlain();
    checkMarkAndTimeOptions();
    checkClear();
    checkInvalidOptions();
}
