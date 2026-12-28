import {
    crypto,
    console,
    AesKeyGenParams,
    AesGcmParams,
    TextEncoder,
    TextDecoder
} from "js:globals";

export async function main(): Task<void> {
    const subtle = crypto.subtle();
    let keyParams = new AesKeyGenParams("aeS-Gcm", 256);
    let usages: string[] = [];
    usages.add("encrypt");
    usages.add("decrypt");
    const key = await subtle.generateKey(move(keyParams), true, move(usages));
    if (key.type !== "secret" || !key.extractable) throw new Error("generated key metadata");
    if (key.algorithm.name !== "AES-GCM" || (key.algorithm.length ?? 0) !== 256) {
        throw new Error("generated key algorithm");
    }

    let iv: uint8[] = [];
    for (let i: uint32 = 0; i < 12; i += 1) iv.add(0);
    crypto.getRandomValues(iv);

    let encoder = new TextEncoder();
    const message = "Tsonic Web Crypto synthetic text";
    let plain = encoder.encode(message);
    const plainLength = plain.count;
    let encryptParams = new AesGcmParams("aes-gcm", iv);
    encryptParams.additionalData = "header".toBytes();
    encryptParams.tagLength = 128;
    let cipher = await subtle.encrypt(move(encryptParams), key, move(plain));
    if (cipher.count !== plainLength + 16) throw new Error("cipher length");

    let tampered: uint8[] = [];
    for (const byte of cipher) tampered.add(byte);
    if (tampered[0] === 0) tampered[0] = 1;
    else tampered[0] = tampered[0] - 1;

    let decryptParams = new AesGcmParams("AES-GCM", iv);
    decryptParams.additionalData = "header".toBytes();
    decryptParams.tagLength = 128;
    let recovered = await subtle.decrypt(move(decryptParams), key, move(cipher));
    let decoder = new TextDecoder();
    let cleartext = decoder.decode(recovered);
    if (cleartext !== message) throw new Error("round trip text");
    console.log("aes-gcm round trip ok");

    let badParams = new AesGcmParams("AES-GCM", iv);
    badParams.additionalData = "header".toBytes();
    badParams.tagLength = 128;
    try {
        await subtle.decrypt(move(badParams), key, move(tampered));
        throw new Error("modified ciphertext accepted");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) {
            throw new Error("unexpected decrypt error: " + error.message);
        }
        console.log("modified ciphertext rejected");
    }
}
