// Owns the Web Crypto globals and SubtleCrypto over opaque platform handles.
import { nativeSubtle, fillRandom, randomUUID, digestBytes } from "./crypto/bytes";
import { cipherOptions, cipherBytes } from "./crypto/cipher";
import { peerInput, keyInput, bits, derived, NativeDerivation } from "./crypto/derive";
import { importPublic, exportPublic, importFields, exportFields } from "./crypto/fields";
import { algorithmName, validateJwk, member, fieldsOf, recordOf } from "./crypto/jwk";
import {
    keyType, keyExtractable, keyUsages, keyName, keyHash, keyLength, keyModulus, keyExponent, keyCurve,
    nativeSpec, nativePolicy, generateSecret, importSecret, exportSecret,
    generatePair, publicHandle, privateHandle, importDer, exportDer
} from "./crypto/keys";
import { signMac, verifyMac, signing, sign, verify } from "./crypto/signature";
import { splitUsages, usagesFor } from "./crypto/usages";
import { KeyInput, NativeCryptoKey, NativeSubtleCrypto } from "./crypto/handles";
import { CryptoKeyAlgorithm, Jwk } from "./crypto/model";
import type {
    AesKeyGenParams, AesCbcParams, AesCtrParams, AesGcmParams, AesKwParams,
    HmacParams, HmacKeyGenParams, RsaHashedKeyGenParams, RsaPssParams, RsaOaepParams,
    EcKeyGenParams, EcdsaParams, HkdfParams, Pbkdf2Params, Ed25519Params, X25519Params,
    ImportKeyAlgorithm
} from "./crypto/model";
import {
    checkDigestName, checkExportFormat, checkAlgorithm, failInvalid,
    validateImportAlgorithm, validateSignAlgorithm, validateSymmetricKeyGen
} from "./crypto/validation";
import type { ImportAlgorithmInfo } from "./crypto/validation";
import { normalizeCipher, normalizeAsymmetricKeyGen } from "./crypto/operations";

export {
    CryptoKeyAlgorithm, Jwk, AesKeyGenParams, AesKeyImportParams, AesCbcParams, AesCtrParams,
    AesGcmParams, AesKwParams, HmacParams, HmacImportParams, HmacKeyGenParams,
    RsaHashedKeyGenParams, RsaHashedImportParams, RsaPssParams, RsaOaepParams, EcKeyGenParams,
    EcKeyImportParams, EcdsaParams, HkdfParams, Pbkdf2Params, Ed25519Params, X25519Params
} from "./crypto/model";
export type { ImportKeyAlgorithm } from "./crypto/model";

export class CryptoKey {
    private readonly handle: NativeCryptoKey;
    readonly type: string;
    readonly extractable: boolean;
    readonly algorithm: CryptoKeyAlgorithm;
    private readonly usageNames: string[];

    constructor(handle: NativeCryptoKey) {
        this.handle = handle;
        this.type = keyType(handle);
        this.extractable = keyExtractable(handle);
        this.algorithm = new CryptoKeyAlgorithm(
            keyName(handle), keyHash(handle), keyModulus(handle), keyExponent(handle), keyCurve(handle), keyLength(handle)
        );
        this.usageNames = keyUsages(handle);
    }

    usages(): string[] {
        return [...this.usageNames];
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

function secretLength(name: string, hash: string | null, length: int32 | null): int32 {
    if (name === "HMAC") {
        const digest = hash ?? "";
        const result = length ?? ((digest === "SHA-384" || digest === "SHA-512") ? 1024 : 512);
        if (result <= 0 || result % 8 !== 0) failInvalid("Invalid HMAC key length");
        return result;
    }
    if (length === null) failInvalid("Missing AES key length");
    if (length === 128 || length === 192 || length === 256) return length;
    failInvalid("Invalid AES key length");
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

function nativeDerivation(params: owned<DeriveAlgorithmInfo>): NativeDerivation {
    const { name, hash, salt, info, iterations, publicKey } = move(params);
    if (publicKey !== null) {
        if (keyType(publicKey) !== "public" || keyName(publicKey) !== name) {
            throw new Error("ERR_INVALID_ACCESS: Peer key is incompatible");
        }
        return peerInput(publicKey);
    }
    if (name === "PBKDF2" && (iterations ?? 0) <= 0) failInvalid("Iterations must be positive");
    if (salt === null || hash === null) failInvalid("Missing derivation parameter");
    if (info === null) return keyInput(hash, move(salt), [], iterations ?? 0);
    return keyInput(hash, move(salt), move(info), iterations ?? 0);
}

function checkKeyAccess(key: CryptoKey, expectedType: string, usage: string, label: string): void {
    if (key.type !== expectedType) {
        failInvalid(label + " requires a " + expectedType + " key");
    }
    if (key.algorithm.name !== label) throw new Error("ERR_INVALID_ACCESS: Key algorithm mismatch");
    let found = false;
    const current = key.usages();
    for (const name of current) {
        if (name === usage) found = true;
    }
    if (!found) failInvalid(label + " requires the " + usage + " key usage");
}

async function readKey(
    keyData: owned<uint8[]>, info: ImportAlgorithmInfo, extractable: boolean, usages: owned<string[]>, jwk: Jwk | null
): Task<CryptoKey> {
    usagesFor(info.name, "secret", usages);
    let length: int32 | null = null;
    if (info.name === "HKDF" || info.name === "PBKDF2") {
        if (extractable) failInvalid("A derivation key cannot be extractable");
    } else {
        length = secretLength(info.name, info.hash, info.length ?? int32(keyData.count * 8));
        if (length !== int32(keyData.count * 8)) failInvalid("Invalid secret length");
    }
    if (jwk !== null) validateJwk(jwk, info.name, algorithmName(info.name, info.hash, length), extractable, usages);
    const spec = nativeSpec(info.name, info.hash, null, length);
    const policy = nativePolicy(spec, "secret", extractable, move(usages));
    return new CryptoKey(await importSecret(policy, move(keyData)));
}

async function importBytes(
    format: string, keyData: owned<uint8[]>, info: ImportAlgorithmInfo, extractable: boolean, usages: owned<string[]>
): Task<CryptoKey> {
    const curve = info.namedCurve !== null || info.name === "Ed25519" || info.name === "X25519";
    if (curve || format === "pkcs8" || format === "spki") {
        const kind = format === "pkcs8" ? "private" : "public";
        usagesFor(info.name, kind, usages);
        const spec = nativeSpec(info.name, info.hash, info.namedCurve, null);
        const policy = nativePolicy(spec, kind, extractable, move(usages));
        if (format === "raw") return new CryptoKey(await importPublic(policy, move(keyData)));
        return new CryptoKey(await importDer(policy, move(keyData)));
    }
    return await readKey(move(keyData), info, extractable, move(usages), null);
}

export class SubtleCrypto {
    private readonly handle: NativeSubtleCrypto;

    constructor(handle: NativeSubtleCrypto) {
        this.handle = handle;
    }

    async digest(algorithm: string, data: owned<uint8[]>): Task<uint8[]> {
        const name = checkDigestName(algorithm, "digest");
        return await digestBytes(name, move(data));
    }

    async encrypt(
        algorithm: owned<AesCbcParams | AesCtrParams | AesGcmParams | RsaOaepParams>,
        key: CryptoKey,
        data: owned<uint8[]>
    ): Task<uint8[]> {
        const params = normalizeCipher(move(algorithm));
        checkKeyAccess(key, params.name === "RSA-OAEP" ? "public" : "secret", "encrypt", params.name);
        return await cipherBytes(cipherOptions(move(params)), nativeKey(key), move(data), true);
    }

    async decrypt(
        algorithm: owned<AesCbcParams | AesCtrParams | AesGcmParams | RsaOaepParams>,
        key: CryptoKey,
        data: owned<uint8[]>
    ): Task<uint8[]> {
        const params = normalizeCipher(move(algorithm));
        checkKeyAccess(key, params.name === "RSA-OAEP" ? "private" : "secret", "decrypt", params.name);
        return await cipherBytes(cipherOptions(move(params)), nativeKey(key), move(data), false);
    }

    async sign(
        algorithm: owned<HmacParams | RsaPssParams | EcdsaParams | Ed25519Params>,
        key: CryptoKey,
        data: owned<uint8[]>
    ): Task<uint8[]> {
        const info = validateSignAlgorithm(algorithm);
        checkKeyAccess(key, info.name === "HMAC" ? "secret" : "private", "sign", info.name);
        if (info.name === "HMAC") return await signMac(nativeKey(key), move(data));
        const options = signing(nativeKey(key), info.hash ?? key.algorithm.hash ?? "", info.saltLength ?? 0);
        return await sign(options, move(data));
    }

    async verify(
        algorithm: owned<HmacParams | RsaPssParams | EcdsaParams | Ed25519Params>,
        key: CryptoKey,
        signature: owned<uint8[]>,
        data: owned<uint8[]>
    ): Task<boolean> {
        const info = validateSignAlgorithm(algorithm);
        checkKeyAccess(key, info.name === "HMAC" ? "secret" : "public", "verify", info.name);
        if (info.name === "HMAC") return await verifyMac(nativeKey(key), move(data), move(signature));
        const options = signing(nativeKey(key), info.hash ?? key.algorithm.hash ?? "", info.saltLength ?? 0);
        return await verify(options, move(signature), move(data));
    }

    async generateKey(
        algorithm: owned<AesKeyGenParams | HmacKeyGenParams>,
        extractable: boolean,
        usages: owned<string[]>
    ): Task<CryptoKey> {
        const info = validateSymmetricKeyGen(algorithm);
        usagesFor(info.name, "secret", usages);
        const count = secretLength(info.name, info.hash, info.length);
        const spec = nativeSpec(info.name, info.hash, null, count);
        const key = await generateSecret(nativePolicy(spec, "secret", extractable, move(usages)));
        return new CryptoKey(key);
    }

    async generateKey(
        algorithm: owned<RsaHashedKeyGenParams | EcKeyGenParams | Ed25519Params | X25519Params>,
        extractable: boolean,
        usages: owned<string[]>
    ): Task<CryptoKeyPair> {
        const params = normalizeAsymmetricKeyGen(move(algorithm));
        const { name, hash, namedCurve, modulusLength, publicExponent } = move(params);
        const spec = nativeSpec(name, hash, namedCurve, null);
        const publicInfo = nativePolicy(spec, "public", true, splitUsages(name, usages, "public"));
        const privateInfo = nativePolicy(spec, "private", extractable, splitUsages(name, usages, "private"));
        const pair = await generatePair(publicInfo, privateInfo, modulusLength ?? 0, move(publicExponent) ?? []);
        return new CryptoKeyPair(new CryptoKey(publicHandle(pair)), new CryptoKey(privateHandle(pair)));
    }

    async importKey(
        format: string,
        keyData: owned<uint8[]>,
        algorithm: owned<ImportKeyAlgorithm>,
        extractable: boolean,
        usages: owned<string[]>
    ): Task<CryptoKey> {
        const info: ImportAlgorithmInfo = validateImportAlgorithm(algorithm, format, null);
        return await importBytes(format, move(keyData), info, extractable, move(usages));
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
        if (jwk.kty === "oct") return await readKey(member(jwk.k), info, extractable, move(usages), jwk);
        const kind = jwk.d === null ? "public" : "private";
        usagesFor(info.name, kind, usages);
        validateJwk(jwk, info.name, algorithmName(info.name, info.hash, null), extractable, usages);
        const spec = nativeSpec(info.name, info.hash, info.namedCurve, null);
        const policy = nativePolicy(spec, kind, extractable, move(usages));
        return new CryptoKey(await importFields(policy, fieldsOf(jwk)));
    }

    async deriveBits(
        algorithm: owned<HkdfParams | Pbkdf2Params | EcdhKeyDeriveParams | X25519KeyDeriveParams>,
        baseKey: CryptoKey,
        length: int32 | null
    ): Task<uint8[]> {
        const params = normalizeDeriveAlgorithm(move(algorithm));
        const agree = params.publicKey !== null;
        checkKeyAccess(baseKey, agree ? "private" : "secret", "deriveBits", params.name);
        if (!agree && (length === null || length <= 0 || length % 8 !== 0)) failInvalid("Invalid derivation length");
        const curve = baseKey.algorithm.namedCurve ?? "";
        const max: int32 = curve === "P-384" ? 384 : curve === "P-521" ? 528 : 256;
        const requested = length ?? max;
        if (requested < 0 || (agree && requested > max)) failInvalid("Invalid derivation length");
        return await bits(nativeDerivation(move(params)), nativeKey(baseKey), requested);
    }

    async deriveKey(
        algorithm: owned<HkdfParams | Pbkdf2Params | EcdhKeyDeriveParams | X25519KeyDeriveParams>,
        baseKey: CryptoKey,
        derivedKeyAlgorithm: owned<AesKeyGenParams | HmacKeyGenParams>,
        extractable: boolean,
        usages: owned<string[]>
    ): Task<CryptoKey> {
        const params = normalizeDeriveAlgorithm(move(algorithm));
        const target = validateSymmetricKeyGen(derivedKeyAlgorithm);
        checkKeyAccess(baseKey, params.publicKey === null ? "secret" : "private", "deriveKey", params.name);
        usagesFor(target.name, "secret", usages);
        const count = secretLength(target.name, target.hash, target.length);
        const spec = nativeSpec(target.name, target.hash, null, count);
        const policy = nativePolicy(spec, "secret", extractable, move(usages));
        const result = await derived(nativeDerivation(move(params)), nativeKey(baseKey), policy);
        return new CryptoKey(result);
    }

    async exportKey(format: string, key: CryptoKey): Task<uint8[]> {
        checkExportFormat(format);
        if (!key.extractable) throw new Error("ERR_INVALID_ACCESS: Key is not extractable");
        if (format === "raw" && key.type === "public" && !key.algorithm.name.startsWith("RSA-")) {
            return await exportPublic(nativeKey(key));
        }
        if (key.type !== "secret") {
            if (format !== (key.type === "private" ? "pkcs8" : "spki")) failInvalid("Wrong key format");
            return await exportDer(nativeKey(key));
        }
        if (format !== "raw") failInvalid("A secret key requires raw export");
        return await exportSecret(nativeKey(key));
    }

    async exportJwk(key: CryptoKey): Task<Jwk> {
        if (!key.extractable) throw new Error("ERR_INVALID_ACCESS: Key is not extractable");
        const name = key.algorithm.name;
        const curve = key.algorithm.namedCurve;
        const alg = algorithmName(name, key.algorithm.hash, key.algorithm.length);
        const usages = key.usages();
        const fields = await exportFields(nativeKey(key));
        let jwk = recordOf(name, curve, fields);
        jwk.alg = alg;
        jwk.ext = true;
        jwk.key_ops = move(usages);
        return move(jwk);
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
        checkKeyAccess(wrappingKey, "secret", "wrapKey", params.name);
        const wrapper = nativeKey(wrappingKey);
        const options = cipherOptions(move(params));
        const bytes = await this.exportKey(format, key);
        return await cipherBytes(options, wrapper, move(bytes), true);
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
        checkKeyAccess(unwrappingKey, "secret", "unwrapKey", params.name);
        const bytes = await cipherBytes(cipherOptions(move(params)), nativeKey(unwrappingKey), move(wrappedKey), false);
        return await importBytes(format, move(bytes), info, extractable, move(usages));
    }
}

export class crypto {
    private constructor() {}

    static subtle(): SubtleCrypto {
        return new SubtleCrypto(nativeSubtle());
    }

    static getRandomValues(bytes: mut<Slice<uint8>>): void {
        if (bytes.count > 65536) {
            throw new Error("ERR_INVALID_ARG_VALUE: The byte length must not exceed 65536");
        }
        fillRandom(bytes);
    }

    static randomUUID(): string {
        return randomUUID();
    }
}
