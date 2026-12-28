import type { NativeFetchGuard, NativeRequest, NativeResponse } from "./host.js";

export declare function nativeFetchGuardCreate(): NativeFetchGuard;
export declare function nativeRequestGuard(request: NativeRequest): NativeFetchGuard;
export declare function nativeResponseGuard(response: NativeResponse): NativeFetchGuard;
export declare function nativeFetchGuardCancel(guard: NativeFetchGuard, message: string): void;
export declare function nativeFetchGuardFinish(guard: NativeFetchGuard): void;
