import {
    PerformanceEntry, MarkOptions, MeasureOptions, PerformanceObserverOptions,
    PerformanceObserverEntryList, EventLoopUtilization
} from "./perf_hooks/records";
export {
    PerformanceEntry, MarkOptions, MeasureOptions, PerformanceObserverOptions,
    PerformanceObserverEntryList, EventLoopUtilization
} from "./perf_hooks/records";
import {
    NativeEntries, NativeObserver, nativeTimeline, nativeObserver, nativeRegister,
    nativeObserve, nativeTake, nativeDisconnect, nativeEnd, nativeNow, nativeTimeOrigin, nativeClear
} from "./performance/clock";
import { PerformanceHandle, HistogramHandle, measure, record, snapshot } from "./perf_hooks/entries";
import { NativeDelay, sampleUsage } from "./perf_hooks/samples";

class ObserverHold {
    readonly handle: NativeObserver;

    constructor(handle: NativeObserver) {
        this.handle = handle;
    }

    @drop
    release(this: mut<ObserverHold>): void {
        nativeEnd(this.handle);
    }
}

export class PerformanceObserver {
    private readonly owner: ObserverHold;

    constructor(callback: owned<(list: PerformanceObserverEntryList) => void>) {
        const handle = nativeObserver();
        this.owner = new ObserverHold(handle);
        nativeRegister(handle, move((): void => {
            const values = snapshot(nativeTake(handle), null, null, true);
            if (values.count === 0) return;
            const batch = new PerformanceObserverEntryList(move(values));
            callback(batch);
        }));
    }

    observe(options: PerformanceObserverOptions): void {
        nativeObserve(this.owner.handle, options.entryTypes, false, false);
    }

    disconnect(): void {
        nativeDisconnect(this.owner.handle);
    }

    takeRecords(): PerformanceEntry[] {
        return snapshot(nativeTake(this.owner.handle), null, null, false);
    }
}

export class Performance {
    private readonly handle: NativeEntries;

    constructor(handle: owned<PerformanceHandle>) {
        this.handle = handle.value;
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
    getEntries(): PerformanceEntry[] { return snapshot(this.handle, null, null, true); }

    getEntriesByName(name: string, type: string | null): PerformanceEntry[] {
        return snapshot(this.handle, type, name, true);
    }

    getEntriesByType(type: string): PerformanceEntry[] {
        return snapshot(this.handle, type, null, true);
    }

    eventLoopUtilization(): EventLoopUtilization { return usage(0.0, 0.0); }

    eventLoopUtilization(previous: EventLoopUtilization): EventLoopUtilization {
        return usage(previous.active, previous.idle);
    }
}

function usage(previousActive: float64, previousIdle: float64): EventLoopUtilization {
    const current = sampleUsage();
    const active = current.active() - previousActive;
    const idle = current.idle() - previousIdle;
    const total = active + idle;
    return new EventLoopUtilization(total === 0.0 ? 0.0 : active / total, active, idle);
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
        this.handle = handle.value;
    }

    @drop
    private release(this: mut<IntervalHistogram>): void { this.handle.disable(); }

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
