// Private same-executor task completion. The runtime provides this binding.
export declare class NativeSignal implements ImplicitlyCopyable {
    private constructor();
}
export declare function nativeSignal(): NativeSignal;
export declare function nativeWait(signal: NativeSignal): Task<void>;
export declare function nativeWake(signal: NativeSignal): void;
