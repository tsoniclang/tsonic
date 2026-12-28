import { MeasureOptions, performance } from "node:perf_hooks";
import { stdout } from "node:process";

function finite(value: float64): boolean {
    return value >= 0.0 && value <= 1.7976931348623157e308;
}

function checkPlain(): void {
    const perf = performance();
    const plain = perf.measure("plain");
    if (plain.name !== "plain" || plain.entryType !== "measure" || plain.detail !== null || plain.startTime !== 0.0 || !finite(plain.duration)) {
        throw new Error("measure no options");
    }
    stdout().write("plain\n");
}

function checkMarkAndTimeOptions(): void {
    const perf = performance();
    const startMark = perf.mark("start");
    const endMark = perf.mark("end");
    let betweenOptions = new MeasureOptions();
    betweenOptions.startMark = "start";
    betweenOptions.endMark = "end";
    betweenOptions.detail = "between";
    const between = perf.measure("between", betweenOptions);
    if (between.entryType !== "measure" || between.startTime !== startMark.startTime || between.duration !== endMark.startTime - startMark.startTime || (between.detail ?? "") !== "between") {
        throw new Error("between marks");
    }
    stdout().write("between\n");

    let exactOptions = new MeasureOptions();
    exactOptions.start = 10.25;
    exactOptions.end = 13.75;
    exactOptions.detail = "fixed";
    const exact = perf.measure("fixed", exactOptions);
    if (exact.entryType !== "measure" || exact.startTime !== 10.25 || exact.duration !== 3.5 || (exact.detail ?? "") !== "fixed") {
        throw new Error("exact times");
    }
    exactOptions.detail = "changed";
    if ((exact.detail ?? "") !== "fixed") throw new Error("measure detail owned");

    let timedOptions = new MeasureOptions();
    timedOptions.start = 4.0;
    timedOptions.duration = 2.5;
    timedOptions.detail = "duration";
    const timed = perf.measure("duration", timedOptions);
    if (timed.entryType !== "measure" || timed.startTime !== 4.0 || timed.duration !== 2.5 || (timed.detail ?? "") !== "duration") {
        throw new Error("duration option");
    }
    stdout().write("options\n");
}

function checkClear(): void {
    const perf = performance();
    perf.mark("shared");
    let sharedOptions = new MeasureOptions();
    sharedOptions.start = 1.0;
    sharedOptions.end = 2.0;
    sharedOptions.detail = "shared";
    perf.measure("shared", sharedOptions);
    if (perf.getEntriesByName("shared", null).count !== 2 || perf.getEntriesByName("shared", "mark").count !== 1 || perf.getEntriesByName("shared", "measure").count !== 1) {
        throw new Error("mixed name query");
    }
    perf.clearMeasures("shared");
    if (perf.getEntriesByName("shared", null).count !== 1 || perf.getEntriesByName("shared", "mark").count !== 1) {
        throw new Error("clear measure by name");
    }
    perf.clearMeasures(null);
    if (perf.getEntriesByType("measure").count !== 0) throw new Error("clear measures");
    stdout().write("clear\n");
}

function checkInvalidOptions(): void {
    const perf = performance();
    let bothStart = new MeasureOptions();
    bothStart.startMark = "start";
    bothStart.start = 1.0;
    try { perf.measure("bad-start", bothStart); }
    catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE")) throw move(error);
        stdout().write("both start\n");
    }
    let bothEnd = new MeasureOptions();
    bothEnd.endMark = "end";
    bothEnd.end = 1.0;
    try { perf.measure("bad-end", bothEnd); }
    catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE")) throw move(error);
        stdout().write("both end\n");
    }
    let missing = new MeasureOptions();
    missing.startMark = "missing";
    missing.end = 5.0;
    try { perf.measure("missing", missing); }
    catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE")) throw move(error);
        stdout().write("unknown mark\n");
    }
    let negative = new MeasureOptions();
    negative.duration = -1.0;
    const beforeNegative = perf.now();
    const alone = perf.measure("negative alone", negative);
    if (alone.startTime !== 0.0 || alone.duration < beforeNegative || alone.duration > perf.now()) {
        throw new Error("ignored duration");
    }
    negative.end = 10.0;
    try { perf.measure("negative", negative); }
    catch (error) {
        if (!error.message.startsWith("ERR_PERFORMANCE_INVALID_TIMESTAMP")) throw move(error);
        stdout().write("negative duration\n");
    }
}

export function main(): void {
    const perf = performance();
    perf.clearMarks(null);
    perf.clearMeasures(null);
    checkPlain();
    checkMarkAndTimeOptions();
    checkClear();
    checkInvalidOptions();
}
