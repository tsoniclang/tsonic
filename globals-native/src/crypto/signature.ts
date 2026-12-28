import type { NativeCryptoKey } from "./handles";

export declare function signMac(key: NativeCryptoKey, data: owned<uint8[]>): Task<uint8[]>;
export declare function verifyMac(key: NativeCryptoKey, data: owned<uint8[]>, signature: owned<uint8[]>): Task<boolean>;

export declare class SigningInput implements ImplicitlyCopyable {
    private constructor();
}

export declare function signing(key: NativeCryptoKey, hash: string, salt: int32): SigningInput;
export declare function sign(input: SigningInput, data: owned<uint8[]>): Task<uint8[]>;
export declare function verify(input: SigningInput, signature: owned<uint8[]>, data: owned<uint8[]>): Task<boolean>;
