export declare class NativeBrotli implements ImplicitlyCopyable {
    private constructor();
}

export declare function nativeBrotli(): NativeBrotli;
export declare function putBrotli(decoder: NativeBrotli, data: owned<uint8[]>, finish: boolean): void;
export declare function nextBrotli(decoder: NativeBrotli): uint8[] | null;
