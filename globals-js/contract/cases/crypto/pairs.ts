import {
    crypto, console, CryptoKeyPair,
    EcKeyGenParams, EcdhKeyDeriveParams, X25519Params, X25519KeyDeriveParams
} from "js:globals";

function check(condition: boolean, message: string): void {
    if (!condition) throw new Error(message);
}

function checkUsage(usages: string[], expected: string): void {
    let found = false;
    for (const usage of usages) {
        if (usage === expected) found = true;
    }
    if (!found) throw new Error("missing usage");
}

export async function main(): Task<void> {
    const api = crypto.subtle();

    const ecdhPair = await api.generateKey(new EcKeyGenParams("ECDH", "P-256"), false, ["deriveBits"]);
    const ecdh = new EcdhKeyDeriveParams("ECDH", ecdhPair.publicKey);
    check(ecdh.name === "ECDH", "ecdh name");
    check(ecdh.publicKey.type === "public", "ecdh public type");
    check(ecdh.publicKey.algorithm.name === "ECDH", "ecdh public algorithm");

    const xPair = await api.generateKey(new X25519Params("X25519"), true, ["deriveBits"]);
    const x = new X25519KeyDeriveParams("X25519", xPair.publicKey);
    check(x.name === "X25519", "x25519 name");
    check(x.publicKey.type === "public", "x25519 public type");
    check(x.publicKey.algorithm.name === "X25519", "x25519 public algorithm");

    const publicBytes = await api.exportKey("spki", xPair.publicKey);
    const privateBytes = await api.exportKey("pkcs8", xPair.privateKey);
    const importedPublic = await api.importKey("spki", move(publicBytes), new X25519Params("X25519"), true, []);
    const importedPrivate = await api.importKey("pkcs8", move(privateBytes), new X25519Params("X25519"), false, ["deriveBits"]);
    const pair = new CryptoKeyPair(move(importedPublic), move(importedPrivate));
    check(pair.publicKey.type === "public", "pair public type");
    check(pair.privateKey.type === "private", "pair private type");
    check(pair.publicKey.extractable, "pair public extractable");
    check(!pair.privateKey.extractable, "pair private extractable");
    check(pair.publicKey.usages().count === 0, "pair public usages");
    checkUsage(pair.privateKey.usages(), "deriveBits");

    console.log("crypto pairs ok");
}
