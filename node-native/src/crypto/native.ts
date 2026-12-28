import { Buffer } from "../buffer";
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

declare function cipher(algorithm: string, key: Slice<uint8>, iv: Slice<uint8>): CipherHandle;
export declare function cipherUpdateDataNative(handle: CipherHandle, data: Slice<uint8>): uint8[];
export declare function cipherUpdateTextNative(handle: CipherHandle, data: string): uint8[];
export declare function cipherUpdateTextEncodingNative(handle: CipherHandle, data: string, encoding: string): uint8[];
export declare function cipherFinalNative(handle: CipherHandle): uint8[];
export declare function cipherFinalTextNative(handle: CipherHandle, encoding: string): string;
export declare function cipherSetAADNative(handle: CipherHandle, data: Slice<uint8>): void;
export declare function cipherGetAuthTagNative(handle: CipherHandle): uint8[];
export declare function cipherSetAutoPaddingNative(handle: CipherHandle, enabled: boolean): void;

declare function decipher(algorithm: string, key: Slice<uint8>, iv: Slice<uint8>): DecipherHandle;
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
declare function signBytesWithKey(handle: SignHandle, privateKey: Slice<uint8>): uint8[];
declare function signTextWithKey(handle: SignHandle, privateKey: Slice<uint8>, encoding: string): string;

export declare function createVerifyNative(algorithm: string): VerifyHandle;
export declare function verifyUpdateDataNative(handle: VerifyHandle, data: Slice<uint8>): void;
export declare function verifyUpdateTextNative(handle: VerifyHandle, data: string, encoding: string): void;
declare function verifyBytesWithKey(handle: VerifyHandle, publicKey: Slice<uint8>, signature: Slice<uint8>): boolean;
declare function verifyTextWithKey(handle: VerifyHandle, publicKey: Slice<uint8>, signature: string, encoding: string): boolean;

export declare function createPrivateKeyNative(pem: string): KeyObjectHandle;
export declare function createPublicKeyPemNative(pem: string): KeyObjectHandle;
export declare function createPublicKeyFromKeyNative(key: KeyObjectHandle): KeyObjectHandle;
export declare function createSecretKeyNative(bytes: Slice<uint8>): KeyObjectHandle;
export declare function diffieHellmanNative(privateKey: KeyObjectHandle, publicKey: KeyObjectHandle): uint8[];
export declare function keyObjectTypeNative(handle: KeyObjectHandle): string;
export declare function keyObjectAsymmetricTypeNative(handle: KeyObjectHandle): string | null;
export declare function keyObjectSymmetricKeySizeNative(handle: KeyObjectHandle): uint32 | null;
export declare function signDataKeyNative(algorithm: owned<string | null>, data: Slice<uint8>, key: KeyObjectHandle): uint8[];
export declare function verifyDataKeyNative(algorithm: owned<string | null>, data: Slice<uint8>, key: KeyObjectHandle, signature: Slice<uint8>): boolean;

declare function pairTask(type: string, modulusLength: uint32 | null, namedCurve: owned<string | null>): Task<Pair>;
declare function pair(type: string, modulusLength: uint32 | null, namedCurve: owned<string | null>): Pair;

export declare function pbkdf2SyncNative(password: Slice<uint8>, salt: Slice<uint8>, iterations: uint32, keylen: uint32, digest: string): uint8[];
export declare function pbkdf2Native(password: owned<uint8[]>, salt: owned<uint8[]>, iterations: uint32, keylen: uint32, digest: string): Task<uint8[]>;
declare function scryptBytes(password: Slice<uint8>, salt: Slice<uint8>, keylen: uint32, cost: owned<Cost>): uint8[];
declare function scryptJob(password: owned<uint8[]>, salt: owned<uint8[]>, keylen: uint32, cost: owned<Cost>): Task<uint8[]>;
export declare function hkdfSyncNative(digest: string, key: Slice<uint8>, salt: Slice<uint8>, info: Slice<uint8>, length: uint32): uint8[];
export declare function hkdfNative(digest: string, key: owned<uint8[]>, salt: owned<uint8[]>, info: owned<uint8[]>, length: uint32): Task<uint8[]>;

export declare function randomFillSyncNative(buffer: mut<Slice<uint8>>): void;
export declare function randomFillNative(buffer: owned<uint8[]>): Task<uint8[]>;

export declare function nodeTimingSafeEqual(a: Slice<uint8>, b: Slice<uint8>): boolean;
export declare function nodeGetCiphers(): string[];
export declare function nodeGetHashes(): string[];
export declare function nodeRandomInt(min: uint32, max: uint32): uint32;
export declare function digestText(algorithm: string, data: string): string;
export declare function digestBytes(algorithm: string, data: Slice<uint8>): string;
export declare function randomList(count: uint32): uint8[];
export declare function uuidText(): string;

export function signBytesNative(handle: SignHandle, privateKey: string | uint8[]): uint8[] {
    if (is<string>(privateKey)) {
        const data = Buffer.from(privateKey);
        return signBytesWithKey(handle, data);
    }
    return signBytesWithKey(handle, privateKey);
}

export function signTextNative(handle: SignHandle, privateKey: string | uint8[], encoding: string): string {
    if (is<string>(privateKey)) {
        const data = Buffer.from(privateKey);
        return signTextWithKey(handle, data, encoding);
    }
    return signTextWithKey(handle, privateKey, encoding);
}

export function verifyBytesNative(handle: VerifyHandle, publicKey: string | uint8[], signature: Slice<uint8>): boolean {
    if (is<string>(publicKey)) {
        const data = Buffer.from(publicKey);
        return verifyBytesWithKey(handle, data, signature);
    }
    return verifyBytesWithKey(handle, publicKey, signature);
}

export function verifyTextNative(handle: VerifyHandle, publicKey: string | uint8[], signature: string, encoding: string): boolean {
    if (is<string>(publicKey)) {
        const data = Buffer.from(publicKey);
        return verifyTextWithKey(handle, data, signature, encoding);
    }
    return verifyTextWithKey(handle, publicKey, signature, encoding);
}

declare class Pair {
    publicPem(): string;
    privatePem(): string;
}

declare class Cost {
    constructor(n: uint32 | null, r: uint32 | null, p: uint32 | null, maximum: uint32 | null);
}

export async function generateKeyPairNative(type: string, modulusLength: uint32 | null, namedCurve: string | null): Task<KeyPairRecord> {
    const result = await pairTask(type, modulusLength, namedCurve);
    return { publicKey: result.publicPem(), privateKey: result.privatePem() };
}

export function generateKeyPairSyncNative(type: string, modulusLength: uint32 | null, namedCurve: string | null): KeyPairRecord {
    const result = pair(type, modulusLength, namedCurve);
    return { publicKey: result.publicPem(), privateKey: result.privatePem() };
}

export function scryptSyncNative(password: Slice<uint8>, salt: Slice<uint8>, keylen: uint32, cost: ScryptCost): uint8[] {
    const settings = new Cost(cost.N, cost.r, cost.p, cost.maxmem);
    return scryptBytes(password, salt, keylen, move(settings));
}

export function scryptNative(password: owned<uint8[]>, salt: owned<uint8[]>, keylen: uint32, cost: ScryptCost): Task<uint8[]> {
    const settings = new Cost(cost.N, cost.r, cost.p, cost.maxmem);
    return scryptJob(move(password), move(salt), keylen, move(settings));
}

export function createCipherNative(algorithm: string, key: Slice<uint8>, iv: uint8[] | null): CipherHandle {
    if (iv === null) return cipher(algorithm, key, []);
    return cipher(algorithm, key, iv);
}

export function createDecipherNative(algorithm: string, key: Slice<uint8>, iv: uint8[] | null): DecipherHandle {
    if (iv === null) return decipher(algorithm, key, []);
    return decipher(algorithm, key, iv);
}
