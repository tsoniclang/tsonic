import { drop } from "lang:classes";
import { uncaught } from "common:tasks";
import {
    PerformanceEntry, MarkOptions, MeasureOptions, PerformanceObserverOptions,
    PerformanceObserverEntryList, EventLoopUtilization
} from "./perf_hooks/records";
export {
    PerformanceEntry, MarkOptions, MeasureOptions, PerformanceObserverOptions,
    PerformanceObserverEntryList, EventLoopUtilization
} from "./perf_hooks/records";
import { nativeTimeline, Observer, Entry, Timeline, nativeClear } from "common:performance/timeline";
import { nativeNow, nativeTimeOrigin } from "common:performance/clock";
import { usage } from "./performance/clock";
import { PerformanceHandle, HistogramHandle, measure, record, snapshot, convert } from "./perf_hooks/entries";
import { NativeDelay } from "./perf_hooks/samples";

export class PerformanceObserver {
    private readonly owner: Observer;

    constructor(callback: owned<(list: PerformanceObserverEntryList) => void>) {
        this.owner = new Observer(move((rows: owned<Entry[]>): void => {
            const batch = new PerformanceObserverEntryList(convert(rows));
            callback(batch);
        }));
    }

    observe(options: PerformanceObserverOptions): void {
        this.owner.observe(options.entryTypes, false, false);
    }

    disconnect(): void { this.owner.disconnect(); }
    takeRecords(): PerformanceEntry[] { return convert(this.owner.take()); }
}

export class Performance {
    private readonly handle: Shared<Timeline>;

    constructor(handle: owned<PerformanceHandle>) {
        const { value } = move(handle);
        this.handle = move(value);
    }

    now(): float64 { return nativeNow(); }
    timeOrigin(): float64 { return nativeTimeOrigin(); }

    mark(name: string): PerformanceEntry {
        return record(name, "mark", nativeNow(), 0.0, null);
    }

    mark(name: string, options: MarkOptions): PerformanceEntry {
        return record(name, "mark", nativeNow(), 0.0, options.detail);
    }

    measure(name: string): PerformanceEntry {
        return record(name, "measure", 0.0, nativeNow(), null);
    }

    measure(name: string, options: MeasureOptions): PerformanceEntry {
        return measure(this.handle, name, options);
    }

    clearMarks(name: string | null): void { nativeClear("mark", name); }
    clearMeasures(name: string | null): void { nativeClear("measure", name); }
    getEntries(): PerformanceEntry[] { return snapshot(this.handle, null, null); }

    getEntriesByName(name: string, type: string | null): PerformanceEntry[] {
        return snapshot(this.handle, type, name);
    }

    getEntriesByType(type: string): PerformanceEntry[] {
        return snapshot(this.handle, type, null);
    }

    eventLoopUtilization(): EventLoopUtilization { return usage(0.0, 0.0); }

    eventLoopUtilization(previous: EventLoopUtilization): EventLoopUtilization {
        return usage(previous.active, previous.idle);
    }
}

export function eventLoopUtilization(): EventLoopUtilization { return usage(0.0, 0.0); }

export function eventLoopUtilization(previous: EventLoopUtilization): EventLoopUtilization {
    return usage(previous.active, previous.idle);
}

export function monitorEventLoopDelay(): IntervalHistogram {
    return monitorEventLoopDelay(10);
}

export function monitorEventLoopDelay(resolution: uint32): IntervalHistogram {
    if (resolution === 0) throw new Error("ERR_OUT_OF_RANGE: The resolution must be greater than zero");
    const handle: HistogramHandle = { value: new NativeDelay(resolution) };
    return new IntervalHistogram(move(handle));
}

export function performance(): Performance {
    const handle: PerformanceHandle = { value: nativeTimeline() };
    return new Performance(move(handle));
}

export class IntervalHistogram {
    private readonly handle: NativeDelay;

    constructor(handle: owned<HistogramHandle>) {
        const { value } = move(handle);
        this.handle = move(value);
    }

    @drop
    private release(this: mut<IntervalHistogram>): void {
        try { this.handle.disable(); }
        catch (error) { uncaught(move(error)); }
    }

    enable(): boolean { return this.handle.enable(); }
    disable(): boolean { return this.handle.disable(); }
    reset(): void { this.handle.reset(); }
    min(): float64 { return this.handle.min(); }
    max(): float64 { return this.handle.max(); }
    mean(): float64 { return this.handle.mean(); }
    stddev(): float64 { return this.handle.stddev(); }

    percentile(percentile: float64): float64 {
        if (!(percentile > 0.0 && percentile <= 100.0)) {
            throw new Error("ERR_OUT_OF_RANGE: The percentile must be greater than zero and at most 100");
        }
        return this.handle.percentile(percentile);
    }
}
