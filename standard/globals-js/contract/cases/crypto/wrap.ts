import { crypto, console, AesKeyGenParams, AesKeyImportParams, AesKwParams } from "js:globals";

export async function main(): Task<void> {
    const api = crypto.subtle();
    const wrapping = await api.generateKey(new AesKeyGenParams("AES-KW", 256), false, ["wrapKey", "unwrapKey"]);
    const key = await api.generateKey(new AesKeyGenParams("AES-GCM", 256), true, ["encrypt", "decrypt"]);
    const invalid = await api.wrapKey("raw", key, wrapping, new AesKwParams("aes-kw"));
    let refused = false;
    try {
        await api.unwrapKey(
            "raw", move(invalid), wrapping, new AesKwParams("AES-KW"),
            new AesKeyImportParams("AES-GCM"), false, ["sign"]
        );
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
        refused = true;
    }
    if (!refused) throw new Error("invalid key usage");
    const blob = await api.wrapKey("raw", key, wrapping, new AesKwParams("AES-KW"));
    const unwrapped = await api.unwrapKey(
        "raw", move(blob), wrapping, new AesKwParams("AES-KW"),
        new AesKeyImportParams("AES-GCM"), true, ["encrypt", "decrypt"]
    );
    const jwk = await api.exportJwk(key);
    if (jwk.kty !== "oct" || jwk.k === null) throw new Error("missing key fields");
    const imported = await api.importKey(
        "jwk", move(jwk), new AesKeyImportParams("AES-GCM"), true, ["encrypt", "decrypt"]
    );
    const expected = await api.exportKey("raw", key);
    const raw = await api.exportKey("raw", unwrapped);
    const restored = await api.exportKey("raw", imported);
    if (expected.count !== 32 || raw.count !== 32 || restored.count !== 32) throw new Error("length");
    for (let i: uint32 = 0; i < expected.count; i += 1) {
        if (raw[i] !== expected[i] || restored[i] !== expected[i]) throw new Error("round trip");
    }
    console.log("key round trips");
}
