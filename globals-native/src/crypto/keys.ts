// The key owns its metadata and all native material.
import type { NativeCryptoKey } from "./handles";

export declare class NativeSpec implements ImplicitlyCopyable {
    private constructor();
}

export declare function nativeSpec(name: string, hash: owned<string | null>, curve: owned<string | null>, length: int32 | null): NativeSpec;
export declare function nativePolicy(spec: NativeSpec, kind: string, extractable: boolean, usages: owned<string[]>): NativeSpec;

export declare function keyType(key: NativeCryptoKey): string;
export declare function keyExtractable(key: NativeCryptoKey): boolean;
export declare function keyUsages(key: NativeCryptoKey): string[];
export declare function keyName(key: NativeCryptoKey): string;
export declare function keyHash(key: NativeCryptoKey): string | null;
export declare function keyLength(key: NativeCryptoKey): int32 | null;
export declare function keyModulus(key: NativeCryptoKey): int32 | null;
export declare function keyExponent(key: NativeCryptoKey): uint8[] | null;
export declare function keyCurve(key: NativeCryptoKey): string | null;

export declare function generateSecret(spec: NativeSpec): Task<NativeCryptoKey>;
export declare function importSecret(spec: NativeSpec, data: owned<uint8[]>): Task<NativeCryptoKey>;
export declare function exportSecret(key: NativeCryptoKey): Task<uint8[]>;

export declare class NativePair implements ImplicitlyCopyable {
    private constructor();
}

export declare function generatePair(
    publicInfo: NativeSpec, privateInfo: NativeSpec, modulus: int32, exponent: owned<uint8[]>
): Task<NativePair>;
export declare function publicHandle(pair: NativePair): NativeCryptoKey;
export declare function privateHandle(pair: NativePair): NativeCryptoKey;
export declare function importDer(spec: NativeSpec, data: owned<uint8[]>): Task<NativeCryptoKey>;
export declare function exportDer(key: NativeCryptoKey): Task<uint8[]>;
