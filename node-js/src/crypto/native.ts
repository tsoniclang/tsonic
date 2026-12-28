import { timingSafeEqual as hostTimingSafeEqual } from "crypto";
import { getCiphers as hostGetCiphers } from "crypto";
import { getHashes as hostGetHashes } from "crypto";
import { randomInt as hostRandomInt } from "crypto";
import { hash as hostHash } from "crypto";
import { randomUUID as hostRandomUUID } from "crypto";
import type {
    HashHandle,
    HmacHandle,
    CipherHandle,
    DecipherHandle,
    SignHandle,
    VerifyHandle,
    KeyObjectHandle,
    ScryptCost
} from "./state";


type KeyPairRecord = {
    publicKey: string,
    privateKey: string
};

export declare function createHashNative(algorithm: string): HashHandle;
export declare function hashUpdateNative(handle: HashHandle, data: Slice<uint8>): void;
export declare function hashUpdateTextNative(handle: HashHandle, data: string, encoding: string): void;
export declare function hashDigestNative(handle: HashHandle): uint8[];
export declare function hashDigestTextNative(handle: HashHandle, encoding: string): string;
export declare function hashCopyNative(handle: HashHandle): HashHandle;

export declare function createHmacNative(algorithm: string, key: Slice<uint8>): HmacHandle;
export declare function hmacUpdateNative(handle: HmacHandle, data: Slice<uint8>): void;
export declare function hmacUpdateTextNative(handle: HmacHandle, data: string, encoding: string): void;
export declare function hmacDigestNative(handle: HmacHandle): uint8[];
export declare function hmacDigestTextNative(handle: HmacHandle, encoding: string): string;

export declare function createCipherNative(algorithm: string, key: Slice<uint8>, iv: uint8[] | null): CipherHandle;
export declare function cipherUpdateDataNative(handle: CipherHandle, data: Slice<uint8>): uint8[];
export declare function cipherUpdateTextNative(handle: CipherHandle, data: string): uint8[];
export declare function cipherUpdateTextEncodingNative(handle: CipherHandle, data: string, encoding: string): uint8[];
export declare function cipherFinalNative(handle: CipherHandle): uint8[];
export declare function cipherFinalTextNative(handle: CipherHandle, encoding: string): string;
export declare function cipherSetAADNative(handle: CipherHandle, data: Slice<uint8>): void;
export declare function cipherGetAuthTagNative(handle: CipherHandle): uint8[];
export declare function cipherSetAutoPaddingNative(handle: CipherHandle, enabled: boolean): void;

export declare function createDecipherNative(algorithm: string, key: Slice<uint8>, iv: uint8[] | null): DecipherHandle;
export declare function decipherUpdateDataNative(handle: DecipherHandle, data: Slice<uint8>): uint8[];
export declare function decipherUpdateTextNative(handle: DecipherHandle, data: string): uint8[];
export declare function decipherUpdateTextEncodingNative(handle: DecipherHandle, data: string, encoding: string): uint8[];
export declare function decipherFinalNative(handle: DecipherHandle): uint8[];
export declare function decipherFinalTextNative(handle: DecipherHandle, encoding: string): string;
export declare function decipherSetAADNative(handle: DecipherHandle, data: Slice<uint8>): void;
export declare function decipherSetAuthTagNative(handle: DecipherHandle, tag: Slice<uint8>): void;
export declare function decipherSetAutoPaddingNative(handle: DecipherHandle, enabled: boolean): void;

export declare function createSignNative(algorithm: string): SignHandle;
export declare function signUpdateDataNative(handle: SignHandle, data: Slice<uint8>): void;
export declare function signUpdateTextNative(handle: SignHandle, data: string, encoding: string): void;
export declare function signBytesNative(handle: SignHandle, privateKey: string | uint8[]): uint8[];
export declare function signTextNative(handle: SignHandle, privateKey: string | uint8[], encoding: string): string;

export declare function createVerifyNative(algorithm: string): VerifyHandle;
export declare function verifyUpdateDataNative(handle: VerifyHandle, data: Slice<uint8>): void;
export declare function verifyUpdateTextNative(handle: VerifyHandle, data: string, encoding: string): void;
export declare function verifyBytesNative(handle: VerifyHandle, publicKey: string | uint8[], signature: Slice<uint8>): boolean;
export declare function verifyTextNative(handle: VerifyHandle, publicKey: string | uint8[], signature: string, encoding: string): boolean;

export declare function createPrivateKeyNative(pem: string): KeyObjectHandle;
export declare function createPublicKeyPemNative(pem: string): KeyObjectHandle;
export declare function createPublicKeyFromKeyNative(key: KeyObjectHandle): KeyObjectHandle;
export declare function createSecretKeyNative(bytes: Slice<uint8>): KeyObjectHandle;
export declare function diffieHellmanNative(privateKey: KeyObjectHandle, publicKey: KeyObjectHandle): uint8[];
export declare function keyObjectTypeNative(handle: KeyObjectHandle): string;
export declare function keyObjectAsymmetricTypeNative(handle: KeyObjectHandle): string | null;
export declare function keyObjectSymmetricKeySizeNative(handle: KeyObjectHandle): uint32 | null;
export declare function signDataKeyNative(algorithm: string | null, data: Slice<uint8>, key: KeyObjectHandle): uint8[];
export declare function verifyDataKeyNative(algorithm: string | null, data: Slice<uint8>, key: KeyObjectHandle, signature: Slice<uint8>): boolean;

export declare function generateKeyPairNative(type: string, modulusLength: uint32 | null, namedCurve: string | null): Task<KeyPairRecord>;
export declare function generateKeyPairSyncNative(type: string, modulusLength: uint32 | null, namedCurve: string | null): KeyPairRecord;

export declare function pbkdf2SyncNative(password: Slice<uint8>, salt: Slice<uint8>, iterations: uint32, keylen: uint32, digest: string): uint8[];
export declare function pbkdf2Native(password: owned<uint8[]>, salt: owned<uint8[]>, iterations: uint32, keylen: uint32, digest: string): Task<uint8[]>;
export declare function scryptSyncNative(password: Slice<uint8>, salt: Slice<uint8>, keylen: uint32, cost: ScryptCost): uint8[];
export declare function scryptNative(password: owned<uint8[]>, salt: owned<uint8[]>, keylen: uint32, cost: ScryptCost): Task<uint8[]>;
export declare function hkdfSyncNative(digest: string, key: Slice<uint8>, salt: Slice<uint8>, info: Slice<uint8>, length: uint32): uint8[];
export declare function hkdfNative(digest: string, key: owned<uint8[]>, salt: owned<uint8[]>, info: owned<uint8[]>, length: uint32): Task<uint8[]>;

export declare function randomFillSyncNative(buffer: mut<Slice<uint8>>): void;
export declare function randomFillNative(buffer: owned<uint8[]>): Task<uint8[]>;

export function digestText(algorithm: string, data: string): string {
    return hostHash(algorithm, data);
}

export declare function digestBytes(algorithm: string, data: Slice<uint8>): string;

export function nodeTimingSafeEqual(a: Slice<uint8>, b: Slice<uint8>): boolean {
    return hostTimingSafeEqual(a, b);
}

export declare function randomList(count: uint32): uint8[];

export function nodeRandomInt(min: uint32, max: uint32): uint32 {
    return uint32(hostRandomInt(float64(min), float64(max)));
}

export function uuidText(): string { return hostRandomUUID(); }
export function nodeGetHashes(): string[] { return hostGetHashes(); }
export function nodeGetCiphers(): string[] { return hostGetCiphers(); }
