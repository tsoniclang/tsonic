// Owns the Web Crypto globals and SubtleCrypto over opaque platform handles.
import { KeyInput, NativeCryptoKey, NativeSubtleCrypto } from "./crypto/handles";
import { CryptoKeyAlgorithm, Jwk } from "./crypto/model";
import type {
    AesKeyGenParams, AesCbcParams, AesCtrParams, AesGcmParams, AesKwParams,
    HmacParams, HmacKeyGenParams, RsaHashedKeyGenParams, RsaPssParams, RsaOaepParams,
    EcKeyGenParams, EcdsaParams, HkdfParams, Pbkdf2Params, Ed25519Params, X25519Params,
    ImportKeyAlgorithm
} from "./crypto/model";
import {
    checkDigestName, checkExportFormat, checkAlgorithm, checkUsages, failInvalid,
    validateImportAlgorithm, validateSignAlgorithm, validateSymmetricKeyGen
} from "./crypto/validation";
import type { CipherParams, AsymmetricKeyGenInfo } from "./crypto/operations";
import type { ImportAlgorithmInfo, SignAlgorithmInfo, SymmetricKeyGenInfo } from "./crypto/validation";
import {
    normalizeCipher, normalizeAsymmetricKeyGen
} from "./crypto/operations";

export {
    CryptoKeyAlgorithm, Jwk, AesKeyGenParams, AesKeyImportParams, AesCbcParams, AesCtrParams,
    AesGcmParams, AesKwParams, HmacParams, HmacImportParams, HmacKeyGenParams,
    RsaHashedKeyGenParams, RsaHashedImportParams, RsaPssParams, RsaOaepParams, EcKeyGenParams,
    EcKeyImportParams, EcdsaParams, HkdfParams, Pbkdf2Params, Ed25519Params, X25519Params
} from "./crypto/model";
export type { ImportKeyAlgorithm } from "./crypto/model";

type NativeJwkData = {
    kty: string, use: string | null, key_ops: string[] | null, alg: string | null,
    kid: string | null, x5u: string | null, x5c: string[] | null, x5t: string | null,
    x5tS256: string | null, ext: boolean | null, n: string | null, e: string | null,
    d: string | null, p: string | null, q: string | null, dp: string | null,
    dq: string | null, qi: string | null, k: string | null, crv: string | null,
    x: string | null, y: string | null
};
type ImportOptions = {
    format: string, algorithm: ImportAlgorithmInfo, extractable: boolean, usages: string[]
};
type DerivedKeyOptions = {
    algorithm: SymmetricKeyGenInfo, extractable: boolean, usages: string[]
};
type NativeKeyPair = { publicKey: NativeCryptoKey, privateKey: NativeCryptoKey };

declare function nativeCryptoSubtle(): NativeSubtleCrypto;
declare function nativeCryptoGetRandomValues(bytes: mut<Slice<uint8>>): void;
declare function nativeCryptoRandomUUID(): string;
type KeyInfo = {
    type: string, extractable: boolean, name: string, hash: string | null,
    modulusLength: int32 | null, publicExponent: uint8[] | null,
    namedCurve: string | null, length: int32 | null, usages: string[]
};
declare function nativeCryptoKeyInfo(key: NativeCryptoKey): KeyInfo;
declare function nativeCryptoDigest(
    subtle: NativeSubtleCrypto, algorithm: string, data: owned<uint8[]>
): Task<uint8[]>;
declare function nativeCryptoEncrypt(
    subtle: NativeSubtleCrypto, algorithm: CipherParams, key: NativeCryptoKey,
    data: owned<uint8[]>
): Task<uint8[]>;
declare function nativeCryptoDecrypt(
    subtle: NativeSubtleCrypto, algorithm: CipherParams, key: NativeCryptoKey,
    data: owned<uint8[]>
): Task<uint8[]>;
declare function nativeCryptoSign(
    subtle: NativeSubtleCrypto, algorithm: SignAlgorithmInfo, key: NativeCryptoKey,
    data: owned<uint8[]>
): Task<uint8[]>;
declare function nativeCryptoVerify(
    subtle: NativeSubtleCrypto, algorithm: SignAlgorithmInfo, key: NativeCryptoKey,
    signature: owned<uint8[]>, data: owned<uint8[]>
): Task<boolean>;
declare function nativeCryptoGenerateKey(
    subtle: NativeSubtleCrypto, algorithm: SymmetricKeyGenInfo, extractable: boolean,
    usages: owned<string[]>
): Task<NativeCryptoKey>;
declare function nativeCryptoGenerateKeyPair(
    subtle: NativeSubtleCrypto, algorithm: AsymmetricKeyGenInfo, extractable: boolean,
    usages: owned<string[]>
): Task<NativeKeyPair>;
declare function nativeCryptoImportKey(
    subtle: NativeSubtleCrypto, data: owned<uint8[]>, options: owned<ImportOptions>
): Task<NativeCryptoKey>;
declare function nativeCryptoImportJwk(
    subtle: NativeSubtleCrypto, data: NativeJwkData, options: owned<ImportOptions>
): Task<NativeCryptoKey>;
declare function nativeCryptoExportKey(
    subtle: NativeSubtleCrypto, format: string, key: NativeCryptoKey
): Task<uint8[]>;
declare function nativeCryptoExportJwk(
    subtle: NativeSubtleCrypto, key: NativeCryptoKey
): Task<NativeJwkData>;
declare function nativeCryptoDeriveBits(
    subtle: NativeSubtleCrypto, algorithm: DeriveAlgorithmInfo, baseKey: NativeCryptoKey,
    length: int32 | null
): Task<uint8[]>;
declare function nativeCryptoDeriveKey(
    subtle: NativeSubtleCrypto, algorithm: DeriveAlgorithmInfo, baseKey: NativeCryptoKey,
    options: owned<DerivedKeyOptions>
): Task<NativeCryptoKey>;
declare function nativeCryptoWrapKey(
    subtle: NativeSubtleCrypto, format: string, key: NativeCryptoKey,
    wrappingKey: NativeCryptoKey, algorithm: CipherParams
): Task<uint8[]>;
declare function nativeCryptoUnwrapKey(
    subtle: NativeSubtleCrypto, wrappedKey: owned<uint8[]>, unwrappingKey: NativeCryptoKey,
    algorithm: CipherParams, options: owned<ImportOptions>
): Task<NativeCryptoKey>;

export class CryptoKey {
    private readonly handle: NativeCryptoKey;
    readonly type: string;
    readonly extractable: boolean;
    readonly algorithm: CryptoKeyAlgorithm;
    private readonly usageNames: string[];

    constructor(handle: NativeCryptoKey) {
        this.handle = handle;
        const { type, extractable, name, hash, modulusLength, publicExponent, namedCurve, length, usages } = nativeCryptoKeyInfo(handle);
        this.type = type;
        this.extractable = extractable;
        this.algorithm = new CryptoKeyAlgorithm(name, hash, modulusLength, publicExponent, namedCurve, length);
        this.usageNames = move(usages);
    }

    usages(): string[] {
        let result: string[] = [];
        for (const usage of this.usageNames) result.add(usage);
        return move(result);
    }

    supply(target: mut<KeyInput>): void {
        target.value = this.handle;
    }
}

function nativeKey(key: CryptoKey): NativeCryptoKey {
    let target = new KeyInput();
    key.supply(target);
    const handle = target.value;
    if (handle === null) throw new Error("ERR_INVALID_ACCESS: CryptoKey.supply must provide its native key");
    return handle;
}

export class CryptoKeyPair {
    readonly publicKey: CryptoKey;
    readonly privateKey: CryptoKey;

    constructor(publicKey: owned<CryptoKey>, privateKey: owned<CryptoKey>) {
        this.publicKey = move(publicKey);
        this.privateKey = move(privateKey);
    }
}

export class EcdhKeyDeriveParams {
    readonly name: string;
    readonly publicKey: CryptoKey;

    constructor(name: string, publicKey: CryptoKey) {
        this.name = name;
        this.publicKey = new CryptoKey(nativeKey(publicKey));
    }
}

export class X25519KeyDeriveParams {
    readonly name: string;
    readonly publicKey: CryptoKey;

    constructor(name: string, publicKey: CryptoKey) {
        this.name = name;
        this.publicKey = new CryptoKey(nativeKey(publicKey));
    }
}

type DeriveAlgorithmInfo = {
    name: string,
    hash: string | null,
    salt: uint8[] | null,
    info: uint8[] | null,
    iterations: int32 | null,
    publicKey: NativeCryptoKey | null
};

function normalizeDeriveAlgorithm(
    algorithm: owned<HkdfParams | Pbkdf2Params | EcdhKeyDeriveParams | X25519KeyDeriveParams>
): DeriveAlgorithmInfo {
    switch (algorithm) {
        case is<HkdfParams>: {
            const { name, hash, salt, info } = move(algorithm);
            checkAlgorithm(name, "HKDF", "HKDF algorithm");
            return { name: "HKDF", hash: checkDigestName(hash, "HKDF"),
                salt: move(salt), info: move(info), iterations: null, publicKey: null };
        }
        case is<Pbkdf2Params>: {
            const { name, hash, salt, iterations } = move(algorithm);
            checkAlgorithm(name, "PBKDF2", "PBKDF2 algorithm");
            return { name: "PBKDF2", hash: checkDigestName(hash, "PBKDF2"),
                salt: move(salt), info: null, iterations, publicKey: null };
        }
        case is<EcdhKeyDeriveParams>:
            checkAlgorithm(algorithm.name, "ECDH", "ECDH algorithm");
            return {
                name: "ECDH", hash: null, salt: null, info: null,
                iterations: null, publicKey: nativeKey(algorithm.publicKey)
            };
        case is<X25519KeyDeriveParams>:
            checkAlgorithm(algorithm.name, "X25519", "X25519 algorithm");
            return {
                name: "X25519", hash: null, salt: null, info: null,
                iterations: null, publicKey: nativeKey(algorithm.publicKey)
            };
    }
}

function checkKeyAccess(key: CryptoKey, expectedType: string, usage: string, label: string): void {
    if (key.type !== expectedType) {
        failInvalid(label + " requires a " + expectedType + " key");
    }
    let found = false;
    const current = key.usages();
    for (const name of current) {
        if (name === usage) found = true;
    }
    if (!found) failInvalid(label + " requires the " + usage + " key usage");
}

export class SubtleCrypto {
    private readonly handle: NativeSubtleCrypto;

    constructor(handle: NativeSubtleCrypto) {
        this.handle = handle;
    }

    async digest(algorithm: string, data: owned<uint8[]>): Task<uint8[]> {
        const name = checkDigestName(algorithm, "digest");
        const handle = this.handle;
        return await nativeCryptoDigest(handle, name, move(data));
    }

    async encrypt(
        algorithm: owned<AesCbcParams | AesCtrParams | AesGcmParams | RsaOaepParams>,
        key: CryptoKey,
        data: owned<uint8[]>
    ): Task<uint8[]> {
        const params = normalizeCipher(move(algorithm));
        const handle = this.handle;
        const keyHandle = nativeKey(key);
        const keyType = params.name === "RSA-OAEP" ? "public" : "secret";
        checkKeyAccess(key, keyType, "encrypt", params.name + " encryption");
        return await nativeCryptoEncrypt(handle, params, keyHandle, move(data));
    }

    async decrypt(
        algorithm: owned<AesCbcParams | AesCtrParams | AesGcmParams | RsaOaepParams>,
        key: CryptoKey,
        data: owned<uint8[]>
    ): Task<uint8[]> {
        const params = normalizeCipher(move(algorithm));
        const handle = this.handle;
        const keyHandle = nativeKey(key);
        const keyType = params.name === "RSA-OAEP" ? "private" : "secret";
        checkKeyAccess(key, keyType, "decrypt", params.name + " decryption");
        return await nativeCryptoDecrypt(handle, params, keyHandle, move(data));
    }

    async sign(
        algorithm: owned<HmacParams | RsaPssParams | EcdsaParams | Ed25519Params>,
        key: CryptoKey,
        data: owned<uint8[]>
    ): Task<uint8[]> {
        const info = validateSignAlgorithm(algorithm);
        const handle = this.handle;
        const keyHandle = nativeKey(key);
        const keyType = info.name === "HMAC" ? "secret" : "private";
        checkKeyAccess(key, keyType, "sign", info.name + " signing");
        return await nativeCryptoSign(handle, info, keyHandle, move(data));
    }

    async verify(
        algorithm: owned<HmacParams | RsaPssParams | EcdsaParams | Ed25519Params>,
        key: CryptoKey,
        signature: owned<uint8[]>,
        data: owned<uint8[]>
    ): Task<boolean> {
        const info = validateSignAlgorithm(algorithm);
        const handle = this.handle;
        const keyHandle = nativeKey(key);
        const keyType = info.name === "HMAC" ? "secret" : "public";
        checkKeyAccess(key, keyType, "verify", info.name + " verification");
        return await nativeCryptoVerify(
            handle, info, keyHandle, move(signature), move(data)
        );
    }

    async generateKey(
        algorithm: owned<AesKeyGenParams | HmacKeyGenParams>,
        extractable: boolean,
        usages: owned<string[]>
    ): Task<CryptoKey> {
        const info = validateSymmetricKeyGen(algorithm);
        checkUsages(usages);
        const handle = this.handle;
        const key = await nativeCryptoGenerateKey(handle, info, extractable, move(usages));
        return new CryptoKey(key);
    }

    async generateKey(
        algorithm: owned<RsaHashedKeyGenParams | EcKeyGenParams | Ed25519Params | X25519Params>,
        extractable: boolean,
        usages: owned<string[]>
    ): Task<CryptoKeyPair> {
        const params = normalizeAsymmetricKeyGen(move(algorithm));
        checkUsages(usages);
        const handle = this.handle;
        const pair = await nativeCryptoGenerateKeyPair(handle, params, extractable, move(usages));
        return new CryptoKeyPair(new CryptoKey(pair.publicKey), new CryptoKey(pair.privateKey));
    }

    async importKey(
        format: string,
        keyData: owned<uint8[]>,
        algorithm: owned<ImportKeyAlgorithm>,
        extractable: boolean,
        usages: owned<string[]>
    ): Task<CryptoKey> {
        const info: ImportAlgorithmInfo = validateImportAlgorithm(algorithm, format, null);
        checkUsages(usages);
        const handle = this.handle;
        const key = await nativeCryptoImportKey(
            handle, move(keyData), { format, algorithm: info, extractable, usages: move(usages) }
        );
        return new CryptoKey(key);
    }

    async importKey(
        format: string,
        keyData: owned<Jwk>,
        algorithm: owned<ImportKeyAlgorithm>,
        extractable: boolean,
        usages: owned<string[]>
    ): Task<CryptoKey> {
        const jwk = move(keyData);
        const info: ImportAlgorithmInfo = validateImportAlgorithm(algorithm, format, jwk);
        checkUsages(usages);
        const handle = this.handle;
        const {
            kty, use, key_ops, alg, kid, x5u, x5c, x5t, x5tS256, ext,
            n, e, d, p, q, dp, dq, qi, k, crv, x, y
        } = move(jwk);
        const data: NativeJwkData = {
            kty, use, key_ops: move(key_ops), alg, kid, x5u, x5c: move(x5c), x5t, x5tS256, ext,
            n, e, d, p, q, dp, dq, qi, k, crv, x, y
        };
        const key = await nativeCryptoImportJwk(
            handle, data, { format, algorithm: info, extractable, usages: move(usages) }
        );
        return new CryptoKey(key);
    }

    async exportKey(format: string, key: CryptoKey): Task<uint8[]> {
        checkExportFormat(format);
        if (!key.extractable) throw new Error("ERR_INVALID_ACCESS: Key is not extractable");
        const handle = this.handle;
        const keyHandle = nativeKey(key);
        return await nativeCryptoExportKey(handle, format, keyHandle);
    }

    async exportJwk(key: CryptoKey): Task<Jwk> {
        if (!key.extractable) throw new Error("ERR_INVALID_ACCESS: Key is not extractable");
        const handle = this.handle;
        const keyHandle = nativeKey(key);
        const {
            kty, use, key_ops, alg, kid, x5u, x5c, x5t, x5tS256, ext,
            n, e, d, p, q, dp, dq, qi, k, crv, x, y
        } = await nativeCryptoExportJwk(handle, keyHandle);
        let result = new Jwk(kty);
        result.use = use;
        result.key_ops = move(key_ops);
        result.alg = alg;
        result.kid = kid;
        result.x5u = x5u;
        result.x5c = move(x5c);
        result.x5t = x5t;
        result.x5tS256 = x5tS256;
        result.ext = ext;
        result.n = n;
        result.e = e;
        result.d = d;
        result.p = p;
        result.q = q;
        result.dp = dp;
        result.dq = dq;
        result.qi = qi;
        result.k = k;
        result.crv = crv;
        result.x = x;
        result.y = y;
        return move(result);
    }

    async deriveBits(
        algorithm: owned<HkdfParams | Pbkdf2Params | EcdhKeyDeriveParams | X25519KeyDeriveParams>,
        baseKey: CryptoKey,
        length: int32 | null
    ): Task<uint8[]> {
        const params = normalizeDeriveAlgorithm(move(algorithm));
        const handle = this.handle;
        const baseHandle = nativeKey(baseKey);
        const secret = params.name === "HKDF" || params.name === "PBKDF2";
        if (secret && length === null) throw new Error("ERR_INVALID_ARG_VALUE: deriveBits requires a length");
        if (length !== null && length < 0) throw new Error("ERR_INVALID_ARG_VALUE: length must be non-negative");
        checkKeyAccess(baseKey, secret ? "secret" : "private", "deriveBits", params.name);
        return await nativeCryptoDeriveBits(handle, params, baseHandle, length);
    }

    async deriveKey(
        algorithm: owned<HkdfParams | Pbkdf2Params | EcdhKeyDeriveParams | X25519KeyDeriveParams>,
        baseKey: CryptoKey,
        derivedKeyAlgorithm: owned<AesKeyGenParams | HmacKeyGenParams>,
        extractable: boolean,
        usages: owned<string[]>
    ): Task<CryptoKey> {
        const params = normalizeDeriveAlgorithm(move(algorithm));
        const derived = validateSymmetricKeyGen(derivedKeyAlgorithm);
        checkUsages(usages);
        const handle = this.handle;
        const baseHandle = nativeKey(baseKey);
        const keyType = params.name === "HKDF" || params.name === "PBKDF2" ? "secret" : "private";
        checkKeyAccess(baseKey, keyType, "deriveKey", params.name);
        const key = await nativeCryptoDeriveKey(
            handle, params, baseHandle, { algorithm: derived, extractable, usages: move(usages) }
        );
        return new CryptoKey(key);
    }

    async wrapKey(
        format: string,
        key: CryptoKey,
        wrappingKey: CryptoKey,
        wrapAlgorithm: owned<AesCbcParams | AesCtrParams | AesGcmParams | AesKwParams>
    ): Task<uint8[]> {
        const params = normalizeCipher(move(wrapAlgorithm));
        checkExportFormat(format);
        if (!key.extractable) throw new Error("ERR_INVALID_ACCESS: Key is not extractable");
        checkKeyAccess(wrappingKey, "secret", "wrapKey", "key wrapping");
        const handle = this.handle;
        const keyHandle = nativeKey(key);
        const wrapHandle = nativeKey(wrappingKey);
        return await nativeCryptoWrapKey(handle, format, keyHandle, wrapHandle, params);
    }

    async unwrapKey(
        format: string,
        wrappedKey: owned<uint8[]>,
        unwrappingKey: CryptoKey,
        unwrapAlgorithm: owned<AesCbcParams | AesCtrParams | AesGcmParams | AesKwParams>,
        unwrappedKeyAlgorithm: owned<ImportKeyAlgorithm>,
        extractable: boolean,
        usages: owned<string[]>
    ): Task<CryptoKey> {
        const params = normalizeCipher(move(unwrapAlgorithm));
        const info: ImportAlgorithmInfo = validateImportAlgorithm(unwrappedKeyAlgorithm, format, null);
        checkUsages(usages);
        checkKeyAccess(unwrappingKey, "secret", "unwrapKey", "key unwrapping");
        const handle = this.handle;
        const unwrapHandle = nativeKey(unwrappingKey);
        const key = await nativeCryptoUnwrapKey(
            handle, move(wrappedKey), unwrapHandle, params,
            { format, algorithm: info, extractable, usages: move(usages) }
        );
        return new CryptoKey(key);
    }
}

export class crypto {
    private constructor() {}

    static subtle(): SubtleCrypto {
        return new SubtleCrypto(nativeCryptoSubtle());
    }

    static getRandomValues(bytes: mut<Slice<uint8>>): void {
        if (bytes.count > 65536) {
            throw new Error("ERR_INVALID_ARG_VALUE: The byte length must not exceed 65536");
        }
        nativeCryptoGetRandomValues(bytes);
    }

    static randomUUID(): string {
        return nativeCryptoRandomUUID();
    }
}
