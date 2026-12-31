import { EventLoopUtilization } from "node:perf_hooks";
import { PerformanceEntry, PerformanceObserverEntryList, PerformanceObserverInit } from "js:performance";
import { stdout } from "node:process";

function check(ok: boolean, message: string): void {
    if (!ok) throw new Error(message);
}

function hasBothTypes(values: string[]): void {
    check(values.len() === 2, "entry type count");
    let mark = false;
    let measure = false;
    for (const value of values) {
        if (value === "mark") mark = true;
        if (value === "measure") measure = true;
    }
    check(mark && measure, "entry type values");
}

function requireTwoEntries(values: PerformanceEntry[]): void {
    check(values.len() === 2, "entry list count");
}

export function main(): void {
    const utilization = new EventLoopUtilization(0.25, 1.5, 4.5);
    check(utilization.utilization === 0.25, "elu utilization");
    check(utilization.active === 1.5, "elu active");
    check(utilization.idle === 4.5, "elu idle");

    const markRecord = new PerformanceEntry("alpha", "mark", 12.5, 0.0, "meta");
    check(markRecord.name === "alpha", "entry name");
    check(markRecord.entryType === "mark", "entry type");
    check(markRecord.startTime === 12.5, "entry start");
    check(markRecord.duration === 0.0, "entry duration");
    check((markRecord.detail ?? "") === "meta", "entry detail");
    const measureRecord = new PerformanceEntry("beta", "measure", 2.0, 3.5, null);
    check((measureRecord.detail ?? "missing") === "missing", "entry null detail");
    check(measureRecord.detail === null, "entry null");

    let records: PerformanceEntry[] = [];
    records.push(move(markRecord));
    records.push(move(measureRecord));
    const list = new PerformanceObserverEntryList(move(records));
    requireTwoEntries(list.getEntries());
    check(list.getEntriesByType("mark").len() === 1, "list type");
    check(list.getEntriesByName("beta", "measure").len() === 1, "list name type");
    check(list.getEntriesByName("beta").len() === 1, "list name null");
    check(list.getEntriesByName("alpha", "measure").len() === 0, "list miss");

    let options = observation(["mark", "measure"]);
    check(options.buffered === null, "buffered default");
    const types: borrow<string[] | null> = options.entryTypes;
    if (types === null) throw new Error("missing types");
    hasBothTypes(types);
    options.buffered = true;
    check((options.buffered ?? false) === true, "buffered true");
    options.buffered = false;
    check((options.buffered ?? true) === false, "buffered false");

    stdout().write("perf records ok\n");
}

function observation(types: owned<string[]>): PerformanceObserverInit {
    let options = new PerformanceObserverInit();
    options.entryTypes = move(types);
    return move(options);
}
