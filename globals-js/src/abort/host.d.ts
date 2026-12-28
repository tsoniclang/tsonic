export declare class NativeAbortController {
    private constructor();
    private readonly identity: never;
}
export declare class NativeAbortSignal {
    private constructor();
    private readonly identity: never;
}
export declare class NativeAbortListener {
    private constructor();
    private readonly identity: never;
}
export declare function nativeCreateAbortController(): NativeAbortController;
export declare function nativeAbortControllerSignal(controller: NativeAbortController): NativeAbortSignal;
export declare function nativeAbortControllerAbort(controller: NativeAbortController, reason: string): void;
export declare function nativeAbortSignalAbort(reason: string): NativeAbortSignal;
export declare function nativeAbortSignalTimeout(milliseconds: number): NativeAbortSignal;
export declare function nativeAbortSignalAny(signals: NativeAbortSignal[]): NativeAbortSignal;
export declare function nativeAbortSignalAborted(signal: NativeAbortSignal): boolean;
export declare function nativeAbortSignalReason(signal: NativeAbortSignal): string | null;
export declare function nativeAbortSignalOnAbort(signal: NativeAbortSignal, listener: () => void): NativeAbortListener;
export declare function nativeAbortListenerRemove(listener: NativeAbortListener): void;
