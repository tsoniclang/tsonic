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
export class Performance {
    readonly timeOrigin: number;
    now(): number;
    mark(name: string): PerformanceMark;
    measure(name: string): PerformanceMeasure;
    clearMarks(name?: string): void;
    clearMeasures(name?: string): void;
    getEntries(): PerformanceEntry[];
    getEntriesByName(name: string): PerformanceEntry[];
    eventLoopUtilization(): { idle: number; active: number; utilization: number };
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
