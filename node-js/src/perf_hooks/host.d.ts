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

export interface HostUtilizationFields {
    utilization: number;
    active: number;
    idle: number;
}

export declare function timelineEntries(handle: NodePerformance, name: string | null, type: string): NodePerformanceEntry[];
export declare function observeNode(observer: NodePerformanceObserver, entryTypes: string[], buffered: boolean | null): void;
export declare function performanceMarkWithDetailNative(handle: NodePerformance, name: string, detail: string): NodePerformanceMark;
export declare function performanceMeasureNative(handle: NodePerformance, name: string, options: HostMeasureOptions): NodePerformanceMeasure;
export declare function eventLoopUtilizationSinceNative(handle: NodePerformance, utilization: number, active: number, idle: number): HostUtilizationFields;
export declare function monitorEventLoopDelayHandle(resolution: number): NodeHistogram;
