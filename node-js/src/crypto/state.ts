export declare class HashHandle implements ImplicitlyCopyable {
}

export declare class HmacHandle implements ImplicitlyCopyable {
}

export declare class CipherHandle implements ImplicitlyCopyable {
}

export declare class DecipherHandle implements ImplicitlyCopyable {
}

export declare class SignHandle implements ImplicitlyCopyable {
}

export declare class VerifyHandle implements ImplicitlyCopyable {
}

export declare class KeyObjectHandle implements ImplicitlyCopyable {
}

export class KeyInput {
    value: KeyObjectHandle | null;

    constructor() {
        this.value = null;
    }
}

export type ScryptCost = {
    N: uint32 | null,
    r: uint32 | null,
    p: uint32 | null,
    maxmem: uint32 | null
};
