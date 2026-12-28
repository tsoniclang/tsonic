import {
    crypto,
    console,
    AesKeyGenParams,
    AesKeyImportParams,
    AesGcmParams,
    TextEncoder,
    TextDecoder
} from "js:globals";

async function checkNonExtractableExportRejected(): Task<void> {
    const subtle = crypto.subtle();
    let fixedParams = new AesKeyGenParams("AES-GCM", 256);
    let fixedUsages: string[] = [];
    fixedUsages.add("encrypt");
    const fixedKey = await subtle.generateKey(move(fixedParams), false, move(fixedUsages));
    try {
        await subtle.exportKey("raw", fixedKey);
        throw new Error("non-extractable exported");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ACCESS:")) {
            throw new Error("unexpected export error: " + error.message);
        }
        console.log("non-extractable export rejected");
    }
}

export async function main(): Task<void> {
    const subtle = crypto.subtle();
    let keyParams = new AesKeyGenParams("AES-GCM", 256);
    let usages: string[] = [];
    usages.add("encrypt");
    usages.add("decrypt");
    const key = await subtle.generateKey(move(keyParams), true, move(usages));
    if (key.type !== "secret" || !key.extractable) throw new Error("generated key metadata");
    if (key.algorithm.name !== "AES-GCM" || (key.algorithm.length ?? 0) !== 256) {
        throw new Error("generated key algorithm");
    }
    let canEncrypt = false;
    let canDecrypt = false;
    for (const name of key.usages()) {
        if (name === "encrypt") canEncrypt = true;
        if (name === "decrypt") canDecrypt = true;
    }
    if (!canEncrypt || !canDecrypt) throw new Error("generated key usages");
    console.log("generated key metadata ok");

    let raw = await subtle.exportKey("raw", key);
    if (raw.count !== 32) throw new Error("raw key length");
    console.log("raw export length: 32");

    let importParams = new AesKeyImportParams("AES-GCM");
    let importUsages: string[] = [];
    importUsages.add("encrypt");
    importUsages.add("decrypt");
    const imported = await subtle.importKey(
        "raw", move(raw), move(importParams), true, move(importUsages)
    );
    if (imported.type !== "secret" || !imported.extractable) {
        throw new Error("imported key metadata");
    }
    if (imported.algorithm.name !== "AES-GCM" || (imported.algorithm.length ?? 0) !== 256) {
        throw new Error("imported key algorithm");
    }

    let iv: uint8[] = [];
    for (let i: uint32 = 0; i < 12; i += 1) iv.add(0);
    crypto.getRandomValues(iv);
    let encoder = new TextEncoder();
    const message = "raw key re-import round trip";
    let plain = encoder.encode(message);
    let encryptParams = new AesGcmParams("AES-GCM", iv);
    let cipher = await subtle.encrypt(move(encryptParams), key, move(plain));
    let decryptParams = new AesGcmParams("AES-GCM", iv);
    let recovered = await subtle.decrypt(move(decryptParams), imported, move(cipher));
    let decoder = new TextDecoder();
    let cleartext = decoder.decode(recovered);
    if (cleartext !== message) throw new Error("re-import round trip text");
    console.log("raw re-import round trip ok");

    await checkNonExtractableExportRejected();
}
