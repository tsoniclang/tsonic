export interface HostNativePerformanceEntry {
    name: string;
    entryType: string;
    startTime: number;
    duration: number;
}

export interface HostNativeMeasureOptions {
    start: number | null;
    end: number | null;
    duration: number | null;
    detail: string | null;
}

export declare class NativePerformanceObserver {
    private constructor();
    private readonly identity: never;
}
export declare function nativePerformanceNow(): number;
export declare function nativePerformanceTimeOrigin(): number;
export declare function nativePerformanceMark(name: string, hasStartTime: boolean, startTime: number, hasDetail: boolean, detail: string): HostNativePerformanceEntry;
export declare function nativePerformanceMeasure(name: string): HostNativePerformanceEntry;
export declare function nativePerformanceMeasureByMarks(name: string, start: string, end: string): HostNativePerformanceEntry;
export declare function nativePerformanceMeasureWithOptions(name: string, options: HostNativeMeasureOptions): HostNativePerformanceEntry;
export declare function nativePerformanceClearMarks(name: string | null): void;
export declare function nativePerformanceClearMeasures(name: string | null): void;
export declare function nativePerformanceGetEntries(): HostNativePerformanceEntry[];
export declare function nativePerformanceGetEntriesByType(type: string): HostNativePerformanceEntry[];
export declare function nativePerformanceGetEntriesByName(name: string, type: string | null): HostNativePerformanceEntry[];
export declare function nativePerformanceObserverCreate(callback: (entries: HostNativePerformanceEntry[]) => void): NativePerformanceObserver;
export declare function nativePerformanceObserverObserveEntryTypes(observer: NativePerformanceObserver, entryTypes: string[]): void;
export declare function nativePerformanceObserverObserveType(observer: NativePerformanceObserver, type: string, buffered: boolean): void;
export declare function nativePerformanceObserverDisconnect(observer: NativePerformanceObserver): void;
export declare function nativePerformanceObserverEnd(observer: NativePerformanceObserver): void;
export declare function nativePerformanceObserverTakeRecords(observer: NativePerformanceObserver): HostNativePerformanceEntry[];
export declare function nativePerformanceObserverSupportedEntryTypes(): string[];
