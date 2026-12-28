export declare class TimeoutHandle {
    private constructor();
    private readonly identity: never;
}
export declare class ImmediateHandle {
    private constructor();
    private readonly identity: never;
}
export declare function setTimeoutNative(callback: () => void, delay: number, repeat: boolean): TimeoutHandle;
export declare function setImmediateNative(callback: () => void): ImmediateHandle;
export declare function clearTimeoutNative(timer: TimeoutHandle): void;
export declare function clearImmediateNative(immediate: ImmediateHandle): void;
export declare function refreshNativeTimer(timer: TimeoutHandle): void;
export declare function refTimeoutNative(timer: TimeoutHandle): void;
export declare function unrefTimeoutNative(timer: TimeoutHandle): void;
export declare function hasRefTimeoutNative(timer: TimeoutHandle): boolean;
export declare function isClosedTimeoutNative(timer: TimeoutHandle): boolean;
export declare function refImmediateNative(immediate: ImmediateHandle): void;
export declare function unrefImmediateNative(immediate: ImmediateHandle): void;
export declare function hasRefImmediateNative(immediate: ImmediateHandle): boolean;
export declare function isClosedImmediateNative(immediate: ImmediateHandle): boolean;
