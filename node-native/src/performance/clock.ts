export declare class NativeEntries implements ImplicitlyCopyable {
    private constructor();
}

export declare class NativeObserver implements ImplicitlyCopyable {
    private constructor();
}

export declare function nativeTimeline(): NativeEntries;
export declare function nativeObserver(): NativeObserver;
export declare function nativeRegister(observer: NativeObserver, handler: owned<() => void>): void;
export declare function nativeObserve(observer: NativeObserver, types: Slice<string>, single: boolean, buffered: boolean): void;
export declare function nativeTake(observer: NativeObserver): NativeEntries;
export declare function nativeDisconnect(observer: NativeObserver): void;
export declare function nativeEnd(observer: NativeObserver): void;
export declare function nativeNow(): float64;
export declare function nativeTimeOrigin(): float64;
export declare function nativeRecord(name: string, entryType: string, startTime: float64, duration: float64, detail: owned<string | null>): void;
export declare function nativeCount(source: NativeEntries): uint32;
export declare function nativeDetail(source: NativeEntries, index: uint32): string | null;
export declare function nativeName(source: NativeEntries, index: uint32): string;
export declare function nativeType(source: NativeEntries, index: uint32): string;
export declare function nativeStart(source: NativeEntries, index: uint32): float64;
export declare function nativeDuration(source: NativeEntries, index: uint32): float64;
export declare function nativeClear(entryType: string, name: owned<string | null>): void;
