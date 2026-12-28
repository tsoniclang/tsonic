import {
    console, crypto, AesKeyGenParams, AesCbcParams, AesKeyImportParams, AesCtrParams, Jwk
} from "js:globals";

export async function main(): Task<void> {
    const api = crypto.subtle();
    const key = await api.generateKey(new AesKeyGenParams("AES-CBC", 256), false, ["encrypt", "decrypt"]);
    let iv: uint8[] = [0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0];
    crypto.getRandomValues(iv);
    const data = "CBC message";
    const cipher = await api.encrypt(new AesCbcParams("AES-CBC", iv), key, data.toBytes());
    const value = await api.decrypt(new AesCbcParams("AES-CBC", iv), key, move(cipher));
    if ((string.fromBytes(value) ?? "") !== data) throw new Error("CBC bytes");
    const ctr = await api.generateKey(new AesKeyGenParams("AES-CTR", 256), false, ["encrypt", "decrypt"]);
    crypto.getRandomValues(iv);
    const out = await api.encrypt(new AesCtrParams("AES-CTR", iv, 64), ctr, data.toBytes());
    const bytes = await api.decrypt(new AesCtrParams("AES-CTR", iv, 64), ctr, move(out));
    if ((string.fromBytes(bytes) ?? "") !== data) throw new Error("CTR bytes");
    try {
        await api.importKey("jwk", new Jwk("unknown"), new AesKeyImportParams("AES-CBC"), true, ["encrypt"]);
        throw new Error("unknown key type accepted");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
    }
    try {
        await api.generateKey(new AesKeyGenParams("AES-GCM", 256), false, ["unknown"]);
        throw new Error("unknown usage accepted");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
    }
    try {
        await api.importKey("unknown", data.toBytes(), new AesKeyImportParams("AES-CTR"), false, ["encrypt"]);
        throw new Error("unknown key format accepted");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error);
    }
    console.log("cipher formats");
}
