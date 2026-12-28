import {
    HostMeasureOptions,
    HostUtilizationFields_Object,
    eventLoopUtilizationSinceNative as jsEventLoopUtilizationSinceNative,
    monitorEventLoopDelayHandle,
    observeNode,
    performanceMarkWithDetailNative,
    performanceMeasureNative as jsPerformanceMeasureNative,
    timelineEntries
} from "./perf_hooks/host.js";
import {
    PerformanceEntry, MarkOptions, MeasureOptions, PerformanceObserverOptions,
    PerformanceObserverEntryList, EventLoopUtilization, validateMeasureOptions
} from "./perf_hooks/records";
export {
    PerformanceEntry, MarkOptions, MeasureOptions, PerformanceObserverOptions,
    PerformanceObserverEntryList, EventLoopUtilization
} from "./perf_hooks/records";
import {
    performance as nodePerformance,
    monitorEventLoopDelay as nodeMonitorEventLoopDelay,
    PerformanceObserver as NodePerformanceObserver
} from "perf_hooks";
import type {
    Performance as NodePerformance,
    PerformanceEntry as NodePerformanceEntry,
    IntervalHistogram as NodeHistogram,
    PerformanceMark as NodePerformanceMark,
    PerformanceMeasure as NodePerformanceMeasure,
    PerformanceObserverEntryList as NodePerformanceObserverEntryList
} from "perf_hooks";
import {
    PerformanceHandle,
    HistogramHandle,
    fromNodeEntries,
    fromNodeMark,
    fromNodeMeasure
} from "./perf_hooks/entries";

type UtilizationFields = { utilization: float64, active: float64, idle: float64 };

function performanceMeasureNative(handle: NodePerformance, name: string, options: MeasureOptions): NodePerformanceMeasure {
    return jsPerformanceMeasureNative(handle, name, sendMeasureOptions(options));
}

function eventLoopUtilizationSinceNative(handle: NodePerformance, utilization: float64, active: float64, idle: float64): UtilizationFields {
    return readUtilizationFields(jsEventLoopUtilizationSinceNative(handle, utilization, active, idle));
}

export class PerformanceObserver {
    private readonly observer: NodePerformanceObserver;

    constructor(callback: owned<(list: PerformanceObserverEntryList) => void>) {
        const stored = move(callback);
        const sink = move((
            entries: NodePerformanceObserverEntryList,
            observer: NodePerformanceObserver
        ): void => {
            const list = new PerformanceObserverEntryList(
                fromNodeEntries(entries.getEntries())
            );
            stored(list);
        });
        this.observer = new NodePerformanceObserver(move(sink));
    }

    observe(options: PerformanceObserverOptions): void {
        observeNode(this.observer, options.entryTypes, options.buffered);
    }

    disconnect(): void {
        this.observer.disconnect();
    }

    takeRecords(): PerformanceEntry[] {
        return fromNodeEntries(this.observer.takeRecords());
    }
}

export class Performance {
    private readonly handle: NodePerformance;

    constructor(handle: owned<PerformanceHandle>) {
        this.handle = handle.value;
    }

    now(): float64 {
        return this.handle.now();
    }

    timeOrigin(): float64 {
        return this.handle.timeOrigin();
    }

    mark(name: string): PerformanceEntry {
        const entry = this.handle.mark(name);
        return fromNodeMark(entry, null);
    }

    mark(name: string, options: MarkOptions): PerformanceEntry {
        const detail = options.detail;
        if (detail === null) {
            const entry = this.handle.mark(name);
            return fromNodeMark(entry, null);
        }
        const entry = performanceMarkWithDetailNative(this.handle, name, detail);
        return fromNodeMark(entry, detail);
    }

    measure(name: string): PerformanceEntry {
        return fromNodeMeasure(this.handle.measure(name), null);
    }

    measure(name: string, options: MeasureOptions): PerformanceEntry {
        validateMeasureOptions(options);
        const entry = performanceMeasureNative(this.handle, name, options);
        return fromNodeMeasure(entry, options.detail);
    }

    clearMarks(name: string | null): void {
        if (name === null) this.handle.clearMarks();
        else this.handle.clearMarks(name);
    }

    clearMeasures(name: string | null): void {
        if (name === null) this.handle.clearMeasures();
        else this.handle.clearMeasures(name);
    }

    getEntries(): PerformanceEntry[] {
        return fromNodeEntries(this.handle.getEntries());
    }

    getEntriesByName(name: string, type: string | null): PerformanceEntry[] {
        if (type === null) return fromNodeEntries(this.handle.getEntriesByName(name));
        return fromNodeEntries(timelineEntries(this.handle, name, type));
    }

    getEntriesByType(type: string): PerformanceEntry[] {
        return fromNodeEntries(timelineEntries(this.handle, null, type));
    }

    eventLoopUtilization(): EventLoopUtilization {
        const result = this.handle.eventLoopUtilization();
        return new EventLoopUtilization(result.utilization(), result.active(), result.idle());
    }

    eventLoopUtilization(previous: EventLoopUtilization): EventLoopUtilization {
        return toUtilization(
            eventLoopUtilizationSinceNative(
                this.handle,
                previous.utilization,
                previous.active,
                previous.idle
            )
        );
    }
}

export class IntervalHistogram {
    private readonly handle: NodeHistogram;

    constructor(handle: owned<HistogramHandle>) {
        this.handle = handle.value;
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

function toUtilization(fields: UtilizationFields): EventLoopUtilization {
    return new EventLoopUtilization(
        fields.utilization,
        fields.active,
        fields.idle
    );
}

export function eventLoopUtilization(): EventLoopUtilization {
    return performance().eventLoopUtilization();
}

export function eventLoopUtilization(previous: EventLoopUtilization): EventLoopUtilization {
    return performance().eventLoopUtilization(previous);
}

export function monitorEventLoopDelay(): IntervalHistogram {
    const handle: HistogramHandle = { value: nodeMonitorEventLoopDelay() };
    return new IntervalHistogram(move(handle));
}

export function monitorEventLoopDelay(resolution: uint32): IntervalHistogram {
    const handle: HistogramHandle = { value: monitorEventLoopDelayHandle(float64(resolution)) };
    return new IntervalHistogram(move(handle));
}

export function performance(): Performance {
    const handle: PerformanceHandle = { value: nodePerformance() };
    return new Performance(move(handle));
}

function sendMeasureOptions(item: MeasureOptions): HostMeasureOptions {
    return new HostMeasureOptions(
        item.startMark,
        item.endMark,
        item.start,
        item.end,
        item.duration,
        item.detail
    );
}

function readUtilizationFields(item: HostUtilizationFields_Object): UtilizationFields {
    return {
        utilization: item.utilization(),
        active: item.active(),
        idle: item.idle()
    };
}
