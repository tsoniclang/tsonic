// Opaque platform stream handles shared by the public stream wrappers.
export declare class NativeReadableStreamDefaultController implements ImplicitlyCopyable {
    private constructor();
}

export declare class NativeReadableStreamDefaultReader implements ImplicitlyCopyable {
    private constructor();
}

export declare class NativeWritableStreamDefaultController implements ImplicitlyCopyable {
    private constructor();
}

export declare class NativeWritableStreamDefaultWriter implements ImplicitlyCopyable {
    private constructor();
}

export declare class NativeTransformStreamDefaultController implements ImplicitlyCopyable {
    private constructor();
}

export declare class NativeReadableStream implements ImplicitlyCopyable {
    private constructor();
}

// A resource-backed source ends when the last handle releases it.
export interface StreamLifetime {
    finish(): void;
}
