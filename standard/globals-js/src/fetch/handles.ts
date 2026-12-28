// Opaque platform fetch handles shared by the public fetch wrappers.
export declare class NativeHeaders implements ImplicitlyCopyable {
    private constructor();
}

export declare class NativeBlob implements ImplicitlyCopyable {
    private constructor();
}

export declare class NativeFormData implements ImplicitlyCopyable {
    private constructor();
}

export declare class NativeRequest implements ImplicitlyCopyable {
    private constructor();
}

export declare class NativeResponse implements ImplicitlyCopyable {
    private constructor();
}

export declare class NativeFetchGuard implements ImplicitlyCopyable {
    private constructor();
}

// Only this library can prepare a platform input.
export class FetchInput<T extends ImplicitlyCopyable> {
    value: T | null;
    constructor() { this.value = null; }
    get(): T {
        const result = this.value;
        if (result === null) throw new Error("ERR_INVALID_ARG_VALUE: The fetch adapter must supply a handle before reading FetchInput");
        return result;
    }
}
