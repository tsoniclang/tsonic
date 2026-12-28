// All services on one thread share the same ICU installation.
export declare class ICU implements ImplicitlyCopyable {
    private constructor();
}

export declare function common(): ICU;

export declare class NativeIntl implements ImplicitlyCopyable {
    private constructor();
}

export declare function intl(): NativeIntl;
