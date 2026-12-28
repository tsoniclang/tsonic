import { normalizeEncoding } from "./buffer/encoding";
import { KeyInput } from "./crypto/state";
import type {
    HashHandle,
    HmacHandle,
    CipherHandle,
    DecipherHandle,
    SignHandle,
    VerifyHandle,
    KeyObjectHandle,
    ScryptCost
} from "./crypto/state";

import {
    createHashNative,
    hashUpdateNative,
    hashUpdateTextNative,
    hashDigestNative,
    hashDigestTextNative,
    hashCopyNative,
    createHmacNative,
    hmacUpdateNative,
    hmacUpdateTextNative,
    hmacDigestNative,
    hmacDigestTextNative,
    createCipherNative,
    cipherUpdateDataNative,
    cipherUpdateTextNative,
    cipherUpdateTextEncodingNative,
    cipherFinalNative,
    cipherFinalTextNative,
    cipherSetAADNative,
    cipherGetAuthTagNative,
    cipherSetAutoPaddingNative,
    createDecipherNative,
    decipherUpdateDataNative,
    decipherUpdateTextNative,
    decipherUpdateTextEncodingNative,
    decipherFinalNative,
    decipherFinalTextNative,
    decipherSetAADNative,
    decipherSetAuthTagNative,
    decipherSetAutoPaddingNative,
    createSignNative,
    signUpdateDataNative,
    signUpdateTextNative,
    signBytesNative,
    signTextNative,
    createVerifyNative,
    verifyUpdateDataNative,
    verifyUpdateTextNative,
    verifyBytesNative,
    verifyTextNative,
    createPrivateKeyNative,
    createPublicKeyPemNative,
    createPublicKeyFromKeyNative,
    createSecretKeyNative,
    diffieHellmanNative,
    keyObjectTypeNative,
    keyObjectAsymmetricTypeNative,
    keyObjectSymmetricKeySizeNative,
    signDataKeyNative,
    verifyDataKeyNative,
    generateKeyPairNative,
    generateKeyPairSyncNative,
    pbkdf2SyncNative,
    pbkdf2Native,
    scryptSyncNative,
    scryptNative,
    hkdfSyncNative,
    hkdfNative,
    randomFillSyncNative,
    randomFillNative,
    digestText,
    digestBytes,
    nodeGetHashes,
    nodeGetCiphers,
    nodeTimingSafeEqual,
    randomList,
    nodeRandomInt,
    uuidText
} from "./crypto/native";

export class Hash {
    private readonly handle: HashHandle;

    constructor(handle: owned<HashHandle>) {
        this.handle = move(handle);
    }

    update(this: mut<Hash>, data: string): Hash {
        hashUpdateTextNative(this.handle, data, "utf8");
        return new Hash(this.handle);
    }
    update(this: mut<Hash>, data: Slice<uint8>): Hash {
        hashUpdateNative(this.handle, data);
        return new Hash(this.handle);
    }
    update(this: mut<Hash>, data: string, encoding: string): Hash {
        hashUpdateTextNative(this.handle, data, normalizeEncoding(encoding));
        return new Hash(this.handle);
    }
    digest(this: mut<Hash>): uint8[] { return hashDigestNative(this.handle); }
    digest(this: mut<Hash>, encoding: string): string {
        return hashDigestTextNative(this.handle, normalizeEncoding(encoding));
    }
    copy(): Hash { return new Hash(hashCopyNative(this.handle)); }
}

export class Hmac {
    private readonly handle: HmacHandle;

    constructor(handle: owned<HmacHandle>) {
        this.handle = move(handle);
    }

    update(this: mut<Hmac>, data: string): Hmac {
        hmacUpdateTextNative(this.handle, data, "utf8");
        return new Hmac(this.handle);
    }
    update(this: mut<Hmac>, data: Slice<uint8>): Hmac {
        hmacUpdateNative(this.handle, data);
        return new Hmac(this.handle);
    }
    update(this: mut<Hmac>, data: string, encoding: string): Hmac {
        hmacUpdateTextNative(this.handle, data, normalizeEncoding(encoding));
        return new Hmac(this.handle);
    }
    digest(this: mut<Hmac>): uint8[] { return hmacDigestNative(this.handle); }
    digest(this: mut<Hmac>, encoding: string): string {
        return hmacDigestTextNative(this.handle, normalizeEncoding(encoding));
    }
}

export class Cipher {
    private readonly handle: CipherHandle;

    constructor(handle: owned<CipherHandle>) {
        this.handle = move(handle);
    }

    update(this: mut<Cipher>, data: string): uint8[] {
        return cipherUpdateTextNative(this.handle, data);
    }
    update(this: mut<Cipher>, data: Slice<uint8>): uint8[] {
        return cipherUpdateDataNative(this.handle, data);
    }
    update(this: mut<Cipher>, data: string, inputEncoding: string): uint8[] {
        return cipherUpdateTextEncodingNative(this.handle, data, normalizeEncoding(inputEncoding));
    }
    final(this: mut<Cipher>): uint8[] { return cipherFinalNative(this.handle); }
    final(this: mut<Cipher>, outputEncoding: string): string {
        return cipherFinalTextNative(this.handle, normalizeEncoding(outputEncoding));
    }
    setAAD(this: mut<Cipher>, data: Slice<uint8>): void { cipherSetAADNative(this.handle, data); }
    getAuthTag(this: mut<Cipher>): uint8[] { return cipherGetAuthTagNative(this.handle); }
    setAutoPadding(this: mut<Cipher>, enabled: boolean): Cipher {
        cipherSetAutoPaddingNative(this.handle, enabled);
        return new Cipher(this.handle);
    }
}

export class Decipher {
    private readonly handle: DecipherHandle;

    constructor(handle: owned<DecipherHandle>) {
        this.handle = move(handle);
    }

    update(this: mut<Decipher>, data: string): uint8[] {
        return decipherUpdateTextNative(this.handle, data);
    }
    update(this: mut<Decipher>, data: Slice<uint8>): uint8[] {
        return decipherUpdateDataNative(this.handle, data);
    }
    update(this: mut<Decipher>, data: string, inputEncoding: string): uint8[] {
        return decipherUpdateTextEncodingNative(this.handle, data, normalizeEncoding(inputEncoding));
    }
    final(this: mut<Decipher>): uint8[] { return decipherFinalNative(this.handle); }
    final(this: mut<Decipher>, outputEncoding: string): string {
        return decipherFinalTextNative(this.handle, normalizeEncoding(outputEncoding));
    }
    setAAD(this: mut<Decipher>, data: Slice<uint8>): void { decipherSetAADNative(this.handle, data); }
    setAuthTag(this: mut<Decipher>, tag: Slice<uint8>): void { decipherSetAuthTagNative(this.handle, tag); }
    setAutoPadding(this: mut<Decipher>, enabled: boolean): Decipher {
        decipherSetAutoPaddingNative(this.handle, enabled);
        return new Decipher(this.handle);
    }
}

export class Sign {
    private readonly handle: SignHandle;

    constructor(handle: owned<SignHandle>) {
        this.handle = move(handle);
    }

    update(this: mut<Sign>, data: string): Sign {
        signUpdateTextNative(this.handle, data, "utf8");
        return new Sign(this.handle);
    }
    update(this: mut<Sign>, data: Slice<uint8>): Sign {
        signUpdateDataNative(this.handle, data);
        return new Sign(this.handle);
    }
    update(this: mut<Sign>, data: string, encoding: string): Sign {
        signUpdateTextNative(this.handle, data, normalizeEncoding(encoding));
        return new Sign(this.handle);
    }
    sign(this: mut<Sign>, privateKey: string | uint8[]): uint8[] {
        return signBytesNative(this.handle, privateKey);
    }
    sign(this: mut<Sign>, privateKey: string | uint8[], encoding: string): string {
        return signTextNative(this.handle, privateKey, normalizeEncoding(encoding));
    }
}

export class Verify {
    private readonly handle: VerifyHandle;

    constructor(handle: owned<VerifyHandle>) {
        this.handle = move(handle);
    }

    update(this: mut<Verify>, data: string): Verify {
        verifyUpdateTextNative(this.handle, data, "utf8");
        return new Verify(this.handle);
    }
    update(this: mut<Verify>, data: Slice<uint8>): Verify {
        verifyUpdateDataNative(this.handle, data);
        return new Verify(this.handle);
    }
    update(this: mut<Verify>, data: string, encoding: string): Verify {
        verifyUpdateTextNative(this.handle, data, normalizeEncoding(encoding));
        return new Verify(this.handle);
    }
    verify(this: mut<Verify>, publicKey: string | uint8[], signature: Slice<uint8>): boolean {
        return verifyBytesNative(this.handle, publicKey, signature);
    }
    verify(this: mut<Verify>, publicKey: string | uint8[], signature: string, encoding: string): boolean {
        return verifyTextNative(this.handle, publicKey, signature, normalizeEncoding(encoding));
    }
}

export class ScryptOptions {
    N: uint32 | null;
    r: uint32 | null;
    p: uint32 | null;
    maxmem: uint32 | null;

    constructor() {
        this.N = null;
        this.r = null;
        this.p = null;
        this.maxmem = null;
    }
}

export class KeyPairOptions {
    namedCurve: string | null;
    modulusLength: uint32 | null;

    constructor() {
        this.namedCurve = null;
        this.modulusLength = null;
    }

    constructor(modulusLength: uint32) {
        this.namedCurve = null;
        this.modulusLength = modulusLength;
    }
}

export class KeyPair {
    readonly publicKey: string;
    readonly privateKey: string;

    constructor(publicKey: string, privateKey: string) {
        this.publicKey = publicKey;
        this.privateKey = privateKey;
    }
}

export class KeyObject {
    readonly type: string;
    readonly asymmetricKeyType: string | null;
    readonly symmetricKeySize: uint32 | null;
    private readonly handle: KeyObjectHandle;

    constructor(handle: owned<KeyObjectHandle>) {
        this.type = keyObjectTypeNative(handle);
        this.asymmetricKeyType = keyObjectAsymmetricTypeNative(handle);
        this.symmetricKeySize = keyObjectSymmetricKeySizeNative(handle);
        this.handle = move(handle);
    }

    supply(target: mut<KeyInput>): void { target.value = this.handle; }
}

function nativeKey(key: KeyObject): KeyObjectHandle {
    let target = new KeyInput();
    key.supply(target);
    const value = target.value;
    if (value === null) throw new Error("ERR_CRYPTO_INVALID_KEY_OBJECT_TYPE: Missing key");
    return value;
}

export function hash(algorithm: string, data: string): string {
    try { return digestText(algorithm, data); }
    catch (error) { throw new Error("ERR_CRYPTO_INVALID_DIGEST: " + error.message); }
}

export function hash(algorithm: string, data: Slice<uint8>): string {
    try { return digestBytes(algorithm, data); }
    catch (error) { throw new Error("ERR_CRYPTO_INVALID_DIGEST: " + error.message); }
}

export function createHash(algorithm: string): Hash {
    return new Hash(createHashNative(algorithm));
}

export function createHmac(algorithm: string, key: Slice<uint8>): Hmac {
    return new Hmac(createHmacNative(algorithm, key));
}

export function createCipheriv(algorithm: string, key: Slice<uint8>, iv: uint8[] | null): Cipher {
    return new Cipher(createCipherNative(algorithm, key, iv));
}

export function createDecipheriv(algorithm: string, key: Slice<uint8>, iv: uint8[] | null): Decipher {
    return new Decipher(createDecipherNative(algorithm, key, iv));
}

export function timingSafeEqual(a: Slice<uint8>, b: Slice<uint8>): boolean {
    return nodeTimingSafeEqual(a, b);
}

export function randomBytes(count: uint32): uint8[] {
    return randomList(count);
}

export function randomUUID(): string { return uuidText(); }

export function randomInt(max: uint32): uint32 {
    return nodeRandomInt(0, max);
}

export function randomInt(min: uint32, max: uint32): uint32 {
    return nodeRandomInt(min, max);
}

export function pbkdf2Sync(password: Slice<uint8>, salt: Slice<uint8>, iterations: uint32, keylen: uint32, digest: string): uint8[] {
    return pbkdf2SyncNative(password, salt, iterations, keylen, digest);
}

export async function pbkdf2(password: owned<uint8[]>, salt: owned<uint8[]>, iterations: uint32, keylen: uint32, digest: string): Task<uint8[]> {
    const result = await pbkdf2Native(move(password), move(salt), iterations, keylen, digest);
    return move(result);
}

function cost(options: ScryptOptions): ScryptCost {
    return { N: options.N, r: options.r, p: options.p, maxmem: options.maxmem };
}

export function scryptSync(password: Slice<uint8>, salt: Slice<uint8>, keylen: uint32): uint8[] {
    return scryptSyncNative(password, salt, keylen, cost(new ScryptOptions()));
}

export function scryptSync(password: Slice<uint8>, salt: Slice<uint8>, keylen: uint32, options: ScryptOptions): uint8[] {
    return scryptSyncNative(password, salt, keylen, cost(options));
}

export function scrypt(password: owned<uint8[]>, salt: owned<uint8[]>, keylen: uint32): Task<uint8[]> {
    return scryptTask(move(password), move(salt), keylen, cost(new ScryptOptions()));
}

export function scrypt(password: owned<uint8[]>, salt: owned<uint8[]>, keylen: uint32, options: ScryptOptions): Task<uint8[]> {
    return scryptTask(move(password), move(salt), keylen, cost(options));
}

async function scryptTask(password: owned<uint8[]>, salt: owned<uint8[]>, keylen: uint32, settings: owned<ScryptCost>): Task<uint8[]> {
    const result = await scryptNative(move(password), move(salt), keylen, settings);
    return move(result);
}

export function createSign(algorithm: string): Sign {
    return new Sign(createSignNative(algorithm));
}

export function createVerify(algorithm: string): Verify {
    return new Verify(createVerifyNative(algorithm));
}

export async function generateKeyPair(type: string, options: KeyPairOptions): Task<KeyPair> {
    const keyType = requireKeyPairType(type);
    const pair = await generateKeyPairNative(keyType, options.modulusLength, options.namedCurve);
    return new KeyPair(pair.publicKey, pair.privateKey);
}

export function generateKeyPairSync(type: string, options: KeyPairOptions): KeyPair {
    const keyType = requireKeyPairType(type);
    const pair = generateKeyPairSyncNative(keyType, options.modulusLength, options.namedCurve);
    return new KeyPair(pair.publicKey, pair.privateKey);
}

export function createPrivateKey(pem: string): KeyObject {
    return new KeyObject(createPrivateKeyNative(pem));
}

export function createPublicKey(pem: string): KeyObject {
    return new KeyObject(createPublicKeyPemNative(pem));
}

export function createPublicKey(key: KeyObject): KeyObject {
    return new KeyObject(createPublicKeyFromKeyNative(nativeKey(key)));
}

export function createSecretKey(bytes: Slice<uint8>): KeyObject {
    return new KeyObject(createSecretKeyNative(bytes));
}

export function diffieHellman(privateKey: KeyObject, publicKey: KeyObject): uint8[] {
    return diffieHellmanNative(nativeKey(privateKey), nativeKey(publicKey));
}

export function hkdfSync(digest: string, key: Slice<uint8>, salt: Slice<uint8>, info: Slice<uint8>, length: uint32): uint8[] {
    return hkdfSyncNative(digest, key, salt, info, length);
}

export async function hkdf(digest: string, key: owned<uint8[]>, salt: owned<uint8[]>, info: owned<uint8[]>, length: uint32): Task<uint8[]> {
    const result = await hkdfNative(digest, move(key), move(salt), move(info), length);
    return move(result);
}

export function sign(algorithm: string | null, data: Slice<uint8>, key: KeyObject): uint8[] {
    return signDataKeyNative(algorithm, data, nativeKey(key));
}

export function verify(algorithm: string | null, data: Slice<uint8>, key: KeyObject, signature: Slice<uint8>): boolean {
    return verifyDataKeyNative(algorithm, data, nativeKey(key), signature);
}

export function randomFillSync(buffer: mut<Slice<uint8>>): void {
    randomFillSyncNative(buffer);
}

export function randomFill(buffer: owned<uint8[]>): Task<uint8[]> {
    return randomFillNative(move(buffer));
}

export function getHashes(): string[] { return nodeGetHashes(); }

export function getCiphers(): string[] { return nodeGetCiphers(); }

function requireKeyPairType(type: string): string {
    if (type === "rsa" || type === "ec" || type === "ed25519" || type === "x25519") return type;
    throw new Error("ERR_INVALID_ARG_VALUE: The key type must be rsa, ec, ed25519 or x25519");
}
