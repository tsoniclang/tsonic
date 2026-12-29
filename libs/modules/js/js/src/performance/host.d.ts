export interface HostNativePerformanceEntry {
    name: string;
    entryType: string;
    startTime: number;
    duration: number;
    detail: string | null;
}

export interface HostNativeMeasureOptions {
    startMark: string | null;
    endMark: string | null;
    start: number | null;
    end: number | null;
    duration: number | null;
    detail: string | null;
}

export declare class NativePerformanceObserver {
    private constructor();
    private readonly identity: never;
}
export declare function nativePerformanceMark(
    name: string,
    hasStartTime: boolean,
    startTime: number,
    hasDetail: boolean,
    detail: string,
): HostNativePerformanceEntry;
export declare function nativePerformanceMeasureByMarks(
    name: string,
    start: string,
    end: string,
): HostNativePerformanceEntry;
export declare function nativePerformanceMeasureWithOptions(
    name: string,
    options: HostNativeMeasureOptions,
): HostNativePerformanceEntry;
export declare function nativePerformanceObserverCreate(
    callback: (entries: HostNativePerformanceEntry[]) => void,
): NativePerformanceObserver;
export declare function nativePerformanceObserverObserveEntryTypes(
    observer: NativePerformanceObserver,
    entryTypes: string[],
): void;
export declare function nativePerformanceObserverObserveType(
    observer: NativePerformanceObserver,
    type: string,
    buffered: boolean,
): void;
export declare function nativePerformanceObserverDisconnect(observer: NativePerformanceObserver): void;
export declare function nativePerformanceObserverEnd(observer: NativePerformanceObserver): void;
export declare function nativePerformanceObserverTakeRecords(
    observer: NativePerformanceObserver,
): HostNativePerformanceEntry[];
export declare function nativePerformanceObserverSupportedEntryTypes(): string[];

declare class Timeline {
    private constructor();
    readonly timeOrigin: number;
    now(): number;
    clearMarks(name?: string): void;
    clearMeasures(name?: string): void;
    measure(name: string): HostNativePerformanceEntry;
    getEntries(): HostNativePerformanceEntry[];
    getEntriesByType(type: string): HostNativePerformanceEntry[];
    getEntriesByName(name: string, type?: string): HostNativePerformanceEntry[];
}
export declare const timeline: Timeline;
