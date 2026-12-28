import type {
    IntervalHistogram as NodeHistogram,
    Performance as NodePerformance,
    PerformanceEntry as NodePerformanceEntry,
    PerformanceMark as NodePerformanceMark,
    PerformanceMeasure as NodePerformanceMeasure,
    PerformanceObserver as NodePerformanceObserver
} from "../../node-types/perf_hooks.js";

export interface HostMeasureOptions {
    startMark: string | null;
    endMark: string | null;
    start: number | null;
    end: number | null;
    duration: number | null;
    detail: string | null;
}

export declare function observeNode(observer: NodePerformanceObserver, entryTypes: string[], buffered: boolean | null): void;
export declare function performanceMeasureNative(handle: NodePerformance, name: string, options: HostMeasureOptions): NodePerformanceMeasure;
export declare function monitorEventLoopDelayHandle(resolution: number): NodeHistogram;
