export declare class NativeAbortController {
    readonly signal: NativeAbortSignal;
    abort(reason: string): void;
    constructor();
    private readonly identity: never;
}
export declare class NativeAbortSignal {
    readonly aborted: boolean;
    static abort(reason: string): NativeAbortSignal;
    static timeout(milliseconds: number): NativeAbortSignal;
    static any(signals: NativeAbortSignal[]): NativeAbortSignal;
    private constructor();
    private readonly identity: never;
}
export declare class NativeAbortListener {
    private constructor();
    private readonly identity: never;
}
export declare function nativeAbortSignalReason(signal: NativeAbortSignal): string | null;
export declare function nativeAbortSignalOnAbort(signal: NativeAbortSignal, listener: () => void): NativeAbortListener;
export declare function nativeAbortListenerRemove(listener: NativeAbortListener): void;
