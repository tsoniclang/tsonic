import type { NativeTimer } from "./handles-host.js";

export declare function nativeSetTimeout(callback: () => void, milliseconds: number): NativeTimer;
export declare function nativeSetInterval(callback: () => void, milliseconds: number): NativeTimer;
export declare function nativeSetImmediate(callback: () => void): NativeTimer;
export declare function nativeQueueMicrotask(callback: () => void): void;
export declare function nativeCancel(timer: NativeTimer): void;
export declare function nativeRefresh(timer: NativeTimer): void;
export declare function nativeHasRef(timer: NativeTimer): boolean;
export declare function nativeRef(timer: NativeTimer): void;
export declare function nativeUnref(timer: NativeTimer): void;
export declare function nativeCancelled(timer: NativeTimer): boolean;
