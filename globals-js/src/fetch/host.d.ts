export declare class NativeHeaders {
    private constructor();
}
export declare class NativeBlob {
    private constructor();
}
export declare class NativeFormData {
    private constructor();
}
export declare class NativeRequest {
    private constructor();
}
export declare class NativeResponse {
    private constructor();
}
export declare class NativeFetchGuard {
    private constructor();
}
export declare function nativeFetch(request: NativeRequest, guard: NativeFetchGuard): Promise<NativeResponse>;
