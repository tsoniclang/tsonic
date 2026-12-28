// Portable literal validation for Web Crypto algorithm names, formats and records.
import {
    AesKeyGenParams,
    AesKeyImportParams,
    EcKeyImportParams,
    Ed25519Params,
    HmacImportParams,
    HmacKeyGenParams,
    HmacParams,
    RsaHashedImportParams,
    RsaPssParams,
    EcdsaParams,
    X25519Params,
    Jwk
} from "./model";
import type { ImportKeyAlgorithm } from "./model";

export function failInvalid(detail: string): never {
    throw new Error("ERR_INVALID_ARG_VALUE: " + detail);
}

function checkName(actual: string, expected: string, label: string): void {
    if (actual !== expected) failInvalid(label + " does not match " + expected);
}

function algorithmName(input: string): string {
    for (const code of input) {
        if (code > 127) failInvalid("Algorithm names must use ASCII");
    }
    return input.upper();
}

export function checkAlgorithm(actual: string, expected: string, label: string): void {
    checkName(algorithmName(actual), expected, label);
}

export function checkDigestName(input: string, label: string): string {
    const name = algorithmName(input);
    if (name !== "SHA-1" && name !== "SHA-256" && name !== "SHA-384" && name !== "SHA-512") {
        failInvalid(label + " hash is not supported");
    }
    return name;
}

export function checkCurveName(curve: string, label: string): void {
    if (curve !== "P-256" && curve !== "P-384" && curve !== "P-521") {
        failInvalid(label + " named curve is not supported");
    }
}

function checkAesModeName(input: string, label: string): string {
    const name = algorithmName(input);
    if (name !== "AES-CBC" && name !== "AES-CTR" && name !== "AES-GCM" && name !== "AES-KW") {
        failInvalid(label + " name is not supported");
    }
    return name;
}

export function checkRsaHashedName(input: string, label: string): string {
    const name = algorithmName(input);
    if (name !== "RSA-OAEP" && name !== "RSA-PSS") {
        failInvalid(label + " name is not supported");
    }
    return name;
}

export function checkEcName(input: string, label: string): string {
    const name = algorithmName(input);
    if (name !== "ECDSA" && name !== "ECDH") {
        failInvalid(label + " name is not supported");
    }
    return name;
}

function checkUsageValue(usage: string): void {
    if (usage !== "encrypt" && usage !== "decrypt" && usage !== "sign"
        && usage !== "verify" && usage !== "deriveKey" && usage !== "deriveBits"
        && usage !== "wrapKey" && usage !== "unwrapKey") {
        failInvalid("Invalid key usage");
    }
}

export function checkUsages(usages: Slice<string>): void {
    for (const usage of usages) {
        checkUsageValue(usage);
    }
}

function checkRawFormat(format: string, label: string): void {
    if (format !== "raw") failInvalid(label + " requires raw format");
}

function checkAsymmetricFormat(format: string, label: string): void {
    if (format !== "pkcs8" && format !== "spki") {
        failInvalid(label + " requires pkcs8 or spki format");
    }
}

export function checkExportFormat(format: string): void {
    if (format !== "raw" && format !== "pkcs8" && format !== "spki") {
        failInvalid("Unsupported export format");
    }
}

function checkJwkRecord(jwk: Jwk): void {
    const kty = jwk.kty;
    if (kty !== "RSA" && kty !== "EC" && kty !== "oct" && kty !== "OKP") {
        failInvalid("Invalid JWK key type");
    }
    const use = jwk.use;
    if (use !== null && use !== "sig" && use !== "enc") {
        failInvalid("Invalid JWK use");
    }
    if (jwk.key_ops !== null) checkUsages(jwk.key_ops);
    const crv = jwk.crv;
    if (kty === "EC") {
        if (crv !== null) checkCurveName(crv, "JWK");
    } else if (kty === "OKP") {
        if (crv !== null && crv !== "Ed25519" && crv !== "X25519") {
            failInvalid("Invalid JWK curve");
        }
    } else if (crv !== null) {
        failInvalid("Invalid JWK curve");
    }
}

export type ImportAlgorithmInfo = {
    name: string,
    hash: string | null,
    namedCurve: string | null,
    length: int32 | null
};

function checkOctetImport(jwk: Jwk | null, format: string, label: string): void {
    if (jwk !== null) checkName(jwk.kty, "oct", "JWK key type");
    else checkRawFormat(format, label);
}

function checkCurveImport(
    jwk: Jwk | null,
    kty: string,
    format: string,
    curve: string,
    label: string
): void {
    if (jwk !== null) {
        checkName(jwk.kty, kty, "JWK key type");
        const crv = jwk.crv;
        if (crv !== null && crv !== curve) {
            failInvalid("JWK curve does not match the import algorithm");
        }
    } else if (format !== "raw") {
        checkAsymmetricFormat(format, label);
    }
}

export function validateImportAlgorithm(
    algorithm: ImportKeyAlgorithm,
    format: string,
    jwk: Jwk | null
): ImportAlgorithmInfo {
    if (jwk !== null) {
        checkName(format, "jwk", "JWK import format");
        checkJwkRecord(jwk);
    }
    switch (algorithm) {
        case is<string>: {
            const name = algorithmName(algorithm);
            if (name !== "HKDF" && name !== "PBKDF2") {
                failInvalid("String imports require HKDF or PBKDF2");
            }
            checkRawFormat(format, algorithm);
            return { name, hash: null, namedCurve: null, length: null };
        }
        case is<AesKeyImportParams>: {
            const name = checkAesModeName(algorithm.name, "AES import algorithm");
            checkOctetImport(jwk, format, "AES import");
            return { name, hash: null, namedCurve: null, length: null };
        }
        case is<HmacImportParams>: {
            checkAlgorithm(algorithm.name, "HMAC", "HMAC import algorithm");
            const hash = checkDigestName(algorithm.hash, "HMAC import");
            checkOctetImport(jwk, format, "HMAC import");
            return { name: "HMAC", hash, namedCurve: null, length: algorithm.length };
        }
        case is<RsaHashedImportParams>: {
            const name = checkRsaHashedName(algorithm.name, "RSA import algorithm");
            const hash = checkDigestName(algorithm.hash, "RSA import");
            if (jwk !== null) checkName(jwk.kty, "RSA", "JWK key type");
            else checkAsymmetricFormat(format, "RSA import");
            return { name, hash, namedCurve: null, length: null };
        }
        case is<EcKeyImportParams>: {
            const name = checkEcName(algorithm.name, "EC import algorithm");
            checkCurveName(algorithm.namedCurve, "EC import");
            checkCurveImport(jwk, "EC", format, algorithm.namedCurve, "EC import");
            return { name, hash: null, namedCurve: algorithm.namedCurve, length: null };
        }
        case is<Ed25519Params>: {
            checkAlgorithm(algorithm.name, "ED25519", "Ed25519 import algorithm");
            checkCurveImport(jwk, "OKP", format, "Ed25519", "Ed25519 import");
            return { name: "Ed25519", hash: null, namedCurve: null, length: null };
        }
        case is<X25519Params>: {
            checkAlgorithm(algorithm.name, "X25519", "X25519 import algorithm");
            checkCurveImport(jwk, "OKP", format, "X25519", "X25519 import");
            return { name: "X25519", hash: null, namedCurve: null, length: null };
        }
    }
}

export type SymmetricKeyGenInfo = {
    name: string,
    length: int32 | null,
    hash: string | null
};

export function validateSymmetricKeyGen(
    algorithm: AesKeyGenParams | HmacKeyGenParams
): SymmetricKeyGenInfo {
    switch (algorithm) {
        case is<AesKeyGenParams>: {
            const name = checkAesModeName(algorithm.name, "AES key generation");
            return { name, length: algorithm.length, hash: null };
        }
        case is<HmacKeyGenParams>: {
            checkAlgorithm(algorithm.name, "HMAC", "HMAC key generation");
            const hash = checkDigestName(algorithm.hash, "HMAC key generation");
            return { name: "HMAC", length: algorithm.length, hash };
        }
    }
}

export type SignAlgorithmInfo = {
    name: string,
    hash: string | null,
    saltLength: int32 | null
};

export function validateSignAlgorithm(
    algorithm: HmacParams | RsaPssParams | EcdsaParams | Ed25519Params
): SignAlgorithmInfo {
    switch (algorithm) {
        case is<HmacParams>: {
            checkAlgorithm(algorithm.name, "HMAC", "HMAC algorithm");
            return { name: "HMAC", hash: null, saltLength: null };
        }
        case is<RsaPssParams>: {
            checkAlgorithm(algorithm.name, "RSA-PSS", "RSA-PSS algorithm");
            if (algorithm.saltLength < 0) failInvalid("RSA-PSS saltLength must be non-negative");
            return { name: "RSA-PSS", hash: null, saltLength: algorithm.saltLength };
        }
        case is<EcdsaParams>: {
            checkAlgorithm(algorithm.name, "ECDSA", "ECDSA algorithm");
            const hash = checkDigestName(algorithm.hash, "ECDSA");
            return { name: "ECDSA", hash, saltLength: null };
        }
        case is<Ed25519Params>: {
            checkAlgorithm(algorithm.name, "ED25519", "Ed25519 algorithm");
            return { name: "Ed25519", hash: null, saltLength: null };
        }
    }
}
