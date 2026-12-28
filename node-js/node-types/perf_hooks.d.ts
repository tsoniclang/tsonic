export class PerformanceEntry {
    readonly name: string;
    readonly entryType: string;
    readonly startTime: number;
    readonly duration: number;
}
export class PerformanceMark extends PerformanceEntry {}
export class PerformanceMeasure extends PerformanceEntry {}
export class PerformanceObserverEntryList {
    getEntries(): PerformanceEntry[];
}
export class PerformanceObserver {
    constructor(callback: (entries: PerformanceObserverEntryList, observer: PerformanceObserver) => void);
    disconnect(): void;
    takeRecords(): PerformanceEntry[];
}
export interface DetailOptions { detail: string }
export interface Utilization { utilization: number; active: number; idle: number }
export class Performance {
    readonly timeOrigin: number;
    now(): number;
    mark(name: string, options?: DetailOptions): PerformanceMark;
    measure(name: string): PerformanceMeasure;
    clearMarks(name?: string): void;
    clearMeasures(name?: string): void;
    getEntries(): PerformanceEntry[];
    getEntriesByName(name: string, type?: string): PerformanceEntry[];
    getEntriesByType(type: string): PerformanceEntry[];
    eventLoopUtilization(previous?: Utilization): Utilization;
}
export class IntervalHistogram {
    enable(): boolean;
    disable(): boolean;
    reset(): void;
    readonly min: number;
    readonly max: number;
    readonly mean: number;
    readonly stddev: number;
    percentile(percentile: number): number;
}
export const performance: Performance;
export function monitorEventLoopDelay(): IntervalHistogram;
