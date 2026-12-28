import {
    crypto, console, EcKeyGenParams, EcdsaParams, RsaHashedKeyGenParams, RsaPssParams,
    RsaOaepParams, Ed25519Params
} from "js:globals";

export async function main(): Task<void> {
    const api = crypto.subtle();
    const message = "platform signature";
    const ec = await api.generateKey(new EcKeyGenParams("ECDSA", "P-256"), false, ["sign", "verify"]);
    const es = await api.sign(new EcdsaParams("ECDSA", "SHA-256"), ec.privateKey, message.toBytes());
    if (!await api.verify(new EcdsaParams("ECDSA", "SHA-256"), ec.publicKey, move(es), message.toBytes())) {
        throw new Error("ECDSA verification");
    }
    const ed = await api.generateKey(new Ed25519Params("Ed25519"), false, ["sign", "verify"]);
    const sig = await api.sign(new Ed25519Params("Ed25519"), ed.privateKey, message.toBytes());
    if (!await api.verify(new Ed25519Params("Ed25519"), ed.publicKey, move(sig), message.toBytes())) {
        throw new Error("Ed25519 verification");
    }
    const exponent: uint8[] = [1, 0, 1];
    const ps = await api.generateKey(
        new RsaHashedKeyGenParams("RSA-PSS", 2048, exponent, "SHA-256"), false, ["sign", "verify"]
    );
    const rsa = await api.sign(new RsaPssParams("RSA-PSS", 32), ps.privateKey, message.toBytes());
    if (!await api.verify(new RsaPssParams("RSA-PSS", 32), ps.publicKey, move(rsa), message.toBytes())) {
        throw new Error("RSA-PSS verification");
    }
    const pair = await api.generateKey(
        new RsaHashedKeyGenParams("RSA-OAEP", 2048, exponent, "SHA-256"), false, ["encrypt", "decrypt"]
    );
    const defaultLabel = await api.encrypt(new RsaOaepParams("rsa-oaep"), pair.publicKey, message.toBytes());
    const clear = await api.decrypt(new RsaOaepParams("RSA-OAEP"), pair.privateKey, move(defaultLabel));
    if ((string.fromBytes(clear) ?? "") !== message) throw new Error("default label");
    let encrypt = new RsaOaepParams("RSA-OAEP");
    encrypt.label = "public message".toBytes();
    let decrypt = new RsaOaepParams("RSA-OAEP");
    decrypt.label = "public message".toBytes();
    const encrypted = await api.encrypt(move(encrypt), pair.publicKey, message.toBytes());
    const result = await api.decrypt(move(decrypt), pair.privateKey, move(encrypted));
    if ((string.fromBytes(result) ?? "") !== message) throw new Error("RSA-OAEP text");
    console.log("public operations");
}
