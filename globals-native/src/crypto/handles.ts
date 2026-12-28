// The opaque platform Web Crypto handles shared by the crypto wrappers.
export declare class NativeSubtleCrypto implements ImplicitlyCopyable {
    private constructor();
}

export declare class NativeCryptoKey implements ImplicitlyCopyable {
    private constructor();
}

export class KeyInput {
    value: NativeCryptoKey | null;

    constructor() {
        this.value = null;
    }
}
