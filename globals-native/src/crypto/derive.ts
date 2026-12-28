import type { NativeCryptoKey } from "./handles";
import type { NativeSpec } from "./keys";

export declare class NativeDerivation implements ImplicitlyCopyable {
    private constructor();
}

export declare function keyInput(hash: string, salt: owned<uint8[]>, info: owned<uint8[]>, iterations: int32): NativeDerivation;
export declare function bits(input: NativeDerivation, key: NativeCryptoKey, length: int32): Task<uint8[]>;
export declare function derived(input: NativeDerivation, key: NativeCryptoKey, output: NativeSpec): Task<NativeCryptoKey>;
export declare function peerInput(peer: NativeCryptoKey): NativeDerivation;
