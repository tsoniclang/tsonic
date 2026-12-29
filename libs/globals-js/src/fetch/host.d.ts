export declare class NativeHeaders {
    constructor(initial?: NativeHeaders);
    append(name: string, value: string): void;
    set(name: string, value: string): void;
    delete(name: string): void;
    get(name: string): string | null;
    has(name: string): boolean;
    getSetCookie(): string[];
    private readonly identity: never;
}
export declare class NativeBlob {
    readonly type: string;
    private constructor();
    private readonly identity: never;
}
export declare class NativeFormData {
    private constructor();
    private readonly identity: never;
}
export declare class NativeRequest {
    private constructor();
    private readonly identity: never;
}
export declare class NativeResponse {
    private constructor();
    private readonly identity: never;
}
export declare class NativeFetchGuard {
    private constructor();
    private readonly identity: never;
}
export declare function nativeFetch(request: NativeRequest, guard: NativeFetchGuard): Promise<NativeResponse>;
