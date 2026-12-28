import {
    hash as nodeHash,
    createHash as nodeCreateHash,
    createHmac as nodeCreateHmac,
    createCipheriv as nodeCreateCipheriv,
    createDecipheriv as nodeCreateDecipheriv,
    pbkdf2 as nodePbkdf2,
    pbkdf2Sync as nodePbkdf2Sync,
    scrypt as nodeScrypt,
    scryptSync as nodeScryptSync,
    createSign as nodeCreateSign,
    createVerify as nodeCreateVerify,
    generateKeyPair as nodeGenerateKeyPair,
    generateKeyPairSync as nodeGenerateKeyPairSync,
    createPrivateKey as nodeCreatePrivateKey,
    createPublicKey as nodeCreatePublicKey,
    createSecretKey as nodeCreateSecretKey,
    diffieHellman as nodeDiffieHellman,
    hkdf as nodeHkdf,
    hkdfSync as nodeHkdfSync,
    sign as nodeSignData,
    verify as nodeVerifyData,
    randomBytes as nodeRandomBytes,
    randomFillSync as nodeRandomFillSync,
    randomFill as nodeRandomFill,
} from "crypto";
import { coded } from "../events/transport.mjs";

function bytesOf(value) {
    return new Uint8Array(value.buffer ?? value, value.byteOffset, value.byteLength);
}

function fail(error) {
    throw coded(error);
}

export function digestBytes(algorithm, data) {
    return nodeHash(algorithm, data);
}

export function createHashNative(algorithm) {
    try { return nodeCreateHash(algorithm); }
    catch (error) { throw new Error("ERR_CRYPTO_INVALID_DIGEST: " + error.message); }
}

export function hashUpdateNative(handle, data) {
    try { handle.update(data); } catch (error) { fail(error); }
}

export function hashUpdateTextNative(handle, data, encoding) {
    try { handle.update(data, encoding); } catch (error) { fail(error); }
}

export function hashDigestNative(handle) {
    try { return bytesOf(handle.digest()); } catch (error) { fail(error); }
}

export function hashDigestTextNative(handle, encoding) {
    try { return handle.digest(encoding); } catch (error) { fail(error); }
}

export function hashCopyNative(handle) {
    try { return handle.copy(); } catch (error) { fail(error); }
}

export function createHmacNative(algorithm, key) {
    try { return nodeCreateHmac(algorithm, key); } catch (error) { fail(error); }
}

export function hmacUpdateNative(handle, data) {
    try { handle.update(data); } catch (error) { fail(error); }
}

export function hmacUpdateTextNative(handle, data, encoding) {
    try { handle.update(data, encoding); } catch (error) { fail(error); }
}

export function hmacDigestNative(handle) {
    try { return bytesOf(handle.digest()); } catch (error) { fail(error); }
}

export function hmacDigestTextNative(handle, encoding) {
    try { return handle.digest(encoding); } catch (error) { fail(error); }
}

export function createCipherNative(algorithm, key, iv) {
    try { return nodeCreateCipheriv(algorithm, key, iv, { authTagLength: 16 }); } catch (error) { fail(error); }
}

export function cipherUpdateDataNative(handle, data) {
    try { return bytesOf(handle.update(data)); } catch (error) { fail(error); }
}

export function cipherUpdateTextNative(handle, data) {
    try { return bytesOf(handle.update(data)); } catch (error) { fail(error); }
}

export function cipherUpdateTextEncodingNative(handle, data, encoding) {
    try { return bytesOf(handle.update(data, encoding)); } catch (error) { fail(error); }
}

export function cipherFinalNative(handle) {
    try { return bytesOf(handle.final()); } catch (error) { fail(error); }
}

export function cipherFinalTextNative(handle, encoding) {
    try { return handle.final(encoding); } catch (error) { fail(error); }
}

export function cipherSetAADNative(handle, data) {
    try { handle.setAAD(data); } catch (error) { fail(error); }
}

export function cipherGetAuthTagNative(handle) {
    try { return bytesOf(handle.getAuthTag()); } catch (error) { fail(error); }
}

export function cipherSetAutoPaddingNative(handle, enabled) {
    try { handle.setAutoPadding(enabled); } catch (error) { fail(error); }
}

export function createDecipherNative(algorithm, key, iv) {
    try { return nodeCreateDecipheriv(algorithm, key, iv, { authTagLength: 16 }); } catch (error) { fail(error); }
}

export function decipherUpdateDataNative(handle, data) {
    try { return bytesOf(handle.update(data)); } catch (error) { fail(error); }
}

export function decipherUpdateTextNative(handle, data) {
    try { return bytesOf(handle.update(data)); } catch (error) { fail(error); }
}

export function decipherUpdateTextEncodingNative(handle, data, encoding) {
    try { return bytesOf(handle.update(data, encoding)); } catch (error) { fail(error); }
}

export function decipherFinalNative(handle) {
    try { return bytesOf(handle.final()); } catch (error) { fail(error); }
}

export function decipherFinalTextNative(handle, encoding) {
    try { return handle.final(encoding); } catch (error) { fail(error); }
}

export function decipherSetAADNative(handle, data) {
    try { handle.setAAD(data); } catch (error) { fail(error); }
}

export function decipherSetAuthTagNative(handle, tag) {
    try { handle.setAuthTag(tag); } catch (error) { fail(error); }
}

export function decipherSetAutoPaddingNative(handle, enabled) {
    try { handle.setAutoPadding(enabled); } catch (error) { fail(error); }
}

export function createSignNative(algorithm) {
    try { return nodeCreateSign(algorithm); } catch (error) { fail(error); }
}

export function signUpdateDataNative(handle, data) {
    try { handle.update(data); } catch (error) { fail(error); }
}

export function signUpdateTextNative(handle, data, encoding) {
    try { handle.update(data, encoding); } catch (error) { fail(error); }
}

export function signBytesNative(handle, privateKey) {
    try { return bytesOf(handle.sign(privateKey)); } catch (error) { fail(error); }
}

export function signTextNative(handle, privateKey, encoding) {
    try { return handle.sign(privateKey, encoding); } catch (error) { fail(error); }
}

export function createVerifyNative(algorithm) {
    try { return nodeCreateVerify(algorithm); } catch (error) { fail(error); }
}

export function verifyUpdateDataNative(handle, data) {
    try { handle.update(data); } catch (error) { fail(error); }
}

export function verifyUpdateTextNative(handle, data, encoding) {
    try { handle.update(data, encoding); } catch (error) { fail(error); }
}

export function verifyBytesNative(handle, publicKey, signature) {
    try { return handle.verify(publicKey, signature) === true; } catch (error) { fail(error); }
}

export function verifyTextNative(handle, publicKey, signature, encoding) {
    try { return handle.verify(publicKey, signature, encoding) === true; } catch (error) { fail(error); }
}

export function createPrivateKeyNative(pem) {
    try { return nodeCreatePrivateKey(pem); } catch (error) { fail(error); }
}

export function createPublicKeyPemNative(pem) {
    try { return nodeCreatePublicKey(pem); } catch (error) { fail(error); }
}

export function createPublicKeyFromKeyNative(key) {
    try { return nodeCreatePublicKey(key); } catch (error) { fail(error); }
}

export function createSecretKeyNative(bytes) {
    return nodeCreateSecretKey(bytes);
}

export function diffieHellmanNative(privateKey, publicKey) {
    try {
        return bytesOf(nodeDiffieHellman({ privateKey: privateKey, publicKey: publicKey }));
    } catch (error) {
        fail(error);
    }
}

export function keyObjectTypeNative(handle) { return handle.type; }
export function keyObjectAsymmetricTypeNative(handle) { return handle.asymmetricKeyType ?? null; }
export function keyObjectSymmetricKeySizeNative(handle) { return handle.symmetricKeySize ?? null; }

export function signDataKeyNative(algorithm, data, key) {
    try { return bytesOf(nodeSignData(algorithm, data, key)); } catch (error) { fail(error); }
}

export function verifyDataKeyNative(algorithm, data, key, signature) {
    try { return nodeVerifyData(algorithm, data, key, signature) === true; } catch (error) { fail(error); }
}

function keyPairOptions(type, modulusLength, namedCurve) {
    const options = {
        publicKeyEncoding: { type: "spki", format: "pem" },
        privateKeyEncoding: { type: "pkcs8", format: "pem" }
    };
    if (type === "rsa" && modulusLength !== null) {
        options.modulusLength = modulusLength;
    }
    if (type === "ec" && namedCurve !== null) {
        options.namedCurve = namedCurve;
    }
    return options;
}

export function generateKeyPairSyncNative(type, modulusLength, namedCurve) {
    try {
        return nodeGenerateKeyPairSync(type, keyPairOptions(type, modulusLength, namedCurve));
    } catch (error) {
        fail(error);
    }
}

export function generateKeyPairNative(type, modulusLength, namedCurve) {
    return new Promise((resolve, reject) => {
        nodeGenerateKeyPair(type, keyPairOptions(type, modulusLength, namedCurve), (error, publicKey, privateKey) => {
            if (error) reject(error);
            else resolve({ publicKey, privateKey });
        });
    }).catch(fail);
}

export function pbkdf2SyncNative(password, salt, iterations, keylen, digest) {
    try {
        return bytesOf(nodePbkdf2Sync(password, salt, iterations, keylen, digest));
    } catch (error) {
        fail(error);
    }
}

function completeBytes(start) {
    return new Promise((resolve, reject) => {
        start((error, data) => error ? reject(error) : resolve(bytesOf(data)));
    }).catch(fail);
}

export function pbkdf2Native(password, salt, iterations, keylen, digest) {
    return completeBytes(done => nodePbkdf2(password, salt, iterations, keylen, digest, done));
}

function scryptOptions({ N, r, p, maxmem }) {
    const options = {};
    if (N !== null) options.N = N;
    if (r !== null) options.r = r;
    if (p !== null) options.p = p;
    if (maxmem !== null) options.maxmem = maxmem;
    return options;
}

export function scryptSyncNative(password, salt, keylen, cost) {
    const options = scryptOptions(cost);
    try { return bytesOf(nodeScryptSync(password, salt, keylen, options)); } catch (error) { fail(error); }
}

export function scryptNative(password, salt, keylen, cost) {
    const options = scryptOptions(cost);
    return completeBytes(done => nodeScrypt(password, salt, keylen, options, done));
}

export function hkdfSyncNative(digest, key, salt, info, length) {
    try {
        return bytesOf(nodeHkdfSync(digest, key, salt, info, length));
    } catch (error) {
        fail(error);
    }
}

export function hkdfNative(digest, key, salt, info, length) {
    return completeBytes(done => nodeHkdf(digest, key, salt, info, length, done));
}

export function randomList(count) {
    try { return bytesOf(nodeRandomBytes(count)); }
    catch (error) { fail(error); }
}

export function randomFillSyncNative(buffer) {
    try { nodeRandomFillSync(buffer); } catch (error) { fail(error); }
}

export function randomFillNative(buffer) {
    return completeBytes(done => nodeRandomFill(buffer, done));
}
