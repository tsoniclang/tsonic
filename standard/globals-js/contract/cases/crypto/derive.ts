import { crypto, console, HkdfParams, Pbkdf2Params, AesKeyGenParams } from "js:globals";

export async function main(): Task<void> {
    const api = crypto.subtle();
    let input: uint8[] = [11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11];
    const k = await api.importKey("raw", move(input), "HKDF", false, ["deriveBits", "deriveKey"]);
    const salt: uint8[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    const info: uint8[] = [240, 241, 242, 243, 244, 245, 246, 247, 248, 249];
    const bits = await api.deriveBits(new HkdfParams("HKDF", "SHA-256", salt, info), k, 256);
    const derived = await api.deriveKey(
        new HkdfParams("HKDF", "SHA-256", salt, info), k,
        new AesKeyGenParams("AES-GCM", 256), true, ["encrypt"]
    );
    const raw = await api.exportKey("raw", derived);
    if (bits.count !== 32 || raw.count !== 32) throw new Error("length");
    for (let i: uint32 = 0; i < raw.count; i += 1) {
        if (bits[i] !== raw[i]) throw new Error("output mismatch");
    }
    const base = await api.importKey("raw", "fixture".toBytes(), "PBKDF2", false, ["deriveBits"]);
    const output = await api.deriveBits(new Pbkdf2Params("PBKDF2", "SHA-256", salt, 1000), base, 256);
    if (output.count !== 32 || base.extractable) throw new Error("derivation");
    console.log("derivation inputs");
}
