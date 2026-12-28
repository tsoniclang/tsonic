import {
    cipher, decipher, signBytesWithKey, signTextWithKey, verifyBytesWithKey, verifyTextWithKey, pairTask, pair,
    scryptBytes, scryptJob, Cost
} from "platform:crypto/native";
import { Buffer } from "../buffer";
import type { CipherHandle, DecipherHandle, SignHandle, VerifyHandle, ScryptCost } from "./state";

export {
    createHashNative, hashUpdateNative, hashUpdateTextNative, hashDigestNative, hashDigestTextNative,
    hashCopyNative, createHmacNative, hmacUpdateNative, hmacUpdateTextNative, hmacDigestNative,
    hmacDigestTextNative, cipherUpdateDataNative, cipherUpdateTextNative, cipherUpdateTextEncodingNative,
    cipherFinalNative, cipherFinalTextNative, cipherSetAADNative, cipherGetAuthTagNative,
    cipherSetAutoPaddingNative, decipherUpdateDataNative, decipherUpdateTextNative,
    decipherUpdateTextEncodingNative, decipherFinalNative, decipherFinalTextNative, decipherSetAADNative,
    decipherSetAuthTagNative, decipherSetAutoPaddingNative, createSignNative, signUpdateDataNative,
    signUpdateTextNative, createVerifyNative, verifyUpdateDataNative, verifyUpdateTextNative,
    createPrivateKeyNative, createPublicKeyPemNative, createPublicKeyFromKeyNative, createSecretKeyNative,
    diffieHellmanNative, keyObjectTypeNative, keyObjectAsymmetricTypeNative, keyObjectSymmetricKeySizeNative,
    signDataKeyNative, verifyDataKeyNative, pbkdf2SyncNative, pbkdf2Native, hkdfSyncNative, hkdfNative,
    randomFillSyncNative, randomFillNative, nodeTimingSafeEqual, nodeGetCiphers, nodeGetHashes, nodeRandomInt,
    digestText, digestBytes, randomList, uuidText
} from "platform:crypto/native";

type KeyPairRecord = {
    publicKey: string,
    privateKey: string
};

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
