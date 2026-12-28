import {
    crypto, console, CryptoKey, HmacKeyGenParams, HmacImportParams, HmacParams,
    RsaHashedKeyGenParams, RsaHashedImportParams, RsaPssParams,
    EcKeyGenParams, EcKeyImportParams, EcdsaParams, Ed25519Params, X25519Params
} from "js:globals";

function identity(key: CryptoKey, type: string, name: string): void {
    if (key.type !== type || key.algorithm.name !== name || key.extractable) throw new Error("identity");
}

async function symmetric(): Task<void> {
    const api = crypto.subtle();
    let generation = new HmacKeyGenParams("HMAC", "SHA-256");
    generation.length = 256;
    const key = await api.generateKey(move(generation), true, ["sign", "verify"]);
    let bytes = await api.exportKey("raw", key);
    let options = new HmacImportParams("HMAC", "SHA-256");
    options.length = 256;
    const signer = await api.importKey("raw", move(bytes), move(options), false, ["sign"]);
    let record = await api.exportJwk(key);
    record.use = "sig";
    record.kid = "temporary";
    record.x5u = "https://example.invalid/certs";
    record.x5c = [];
    record.x5t = "example";
    record.x5tS256 = "example";
    const verifier = await api.importKey("jwk", move(record), new HmacImportParams("HMAC", "SHA-256"), false, ["verify"]);
    identity(verifier, "secret", "HMAC");
    const signature = await api.sign(new HmacParams("HMAC"), signer, "sample".toBytes());
    const matches = await api.verify(new HmacParams("HMAC"), verifier, move(signature), "sample".toBytes());
    if (!matches) throw new Error("HMAC interoperability");
}

async function signature(): Task<void> {
    const api = crypto.subtle();
    const exponent: uint8[] = [1, 0, 1];
    const pair = await api.generateKey(
        new RsaHashedKeyGenParams("RSA-PSS", 2048, exponent, "SHA-256"), true, ["sign", "verify"]
    );
    const record = await api.exportJwk(pair.privateKey);
    const signer = await api.importKey(
        "jwk", move(record), new RsaHashedImportParams("RSA-PSS", "SHA-256"), false, ["sign"]
    );
    const spki = await api.exportKey("spki", pair.publicKey);
    const verifier = await api.importKey(
        "spki", move(spki), new RsaHashedImportParams("RSA-PSS", "SHA-256"), false, ["verify"]
    );
    identity(signer, "private", "RSA-PSS");
    identity(verifier, "public", "RSA-PSS");
    const signed = await api.sign(new RsaPssParams("RSA-PSS", 32), signer, "sample".toBytes());
    if (!await api.verify(new RsaPssParams("RSA-PSS", 32), verifier, move(signed), "sample".toBytes())) {
        throw new Error("RSA interoperability");
    }
}

async function elliptic(): Task<void> {
    const api = crypto.subtle();
    const pair = await api.generateKey(new EcKeyGenParams("ECDSA", "P-384"), true, ["sign", "verify"]);
    const record = await api.exportJwk(pair.publicKey);
    const verifier = await api.importKey(
        "jwk", move(record), new EcKeyImportParams("ECDSA", "P-384"), false, ["verify"]
    );
    const raw = await api.exportKey("raw", pair.publicKey);
    const fromBytes = await api.importKey("raw", move(raw), new EcKeyImportParams("ECDSA", "P-384"), false, ["verify"]);
    const pkcs8 = await api.exportKey("pkcs8", pair.privateKey);
    const signer = await api.importKey("pkcs8", move(pkcs8), new EcKeyImportParams("ECDSA", "P-384"), false, ["sign"]);
    identity(fromBytes, "public", "ECDSA");
    const signed = await api.sign(new EcdsaParams("ECDSA", "SHA-384"), signer, "sample".toBytes());
    if (!await api.verify(new EcdsaParams("ECDSA", "SHA-384"), verifier, move(signed), "sample".toBytes())) {
        throw new Error("ECDSA interoperability");
    }
}

async function compact(): Task<void> {
    const api = crypto.subtle();
    const ed = await api.generateKey(new Ed25519Params("Ed25519"), true, ["sign", "verify"]);
    const edRecord = await api.exportJwk(ed.publicKey);
    const edRaw = await api.exportKey("raw", ed.publicKey);
    const edBytes = await api.exportKey("spki", ed.publicKey);
    identity(await api.importKey("jwk", move(edRecord), new Ed25519Params("Ed25519"), false, ["verify"]), "public", "Ed25519");
    identity(await api.importKey("raw", move(edRaw), new Ed25519Params("Ed25519"), false, ["verify"]), "public", "Ed25519");
    identity(await api.importKey("spki", move(edBytes), new Ed25519Params("Ed25519"), false, ["verify"]), "public", "Ed25519");
    const x = await api.generateKey(new X25519Params("X25519"), true, ["deriveKey"]);
    const xRecord = await api.exportJwk(x.publicKey);
    const xRaw = await api.exportKey("raw", x.publicKey);
    const xBytes = await api.exportKey("spki", x.publicKey);
    identity(await api.importKey("jwk", move(xRecord), new X25519Params("X25519"), false, []), "public", "X25519");
    identity(await api.importKey("raw", move(xRaw), new X25519Params("X25519"), false, []), "public", "X25519");
    identity(await api.importKey("spki", move(xBytes), new X25519Params("X25519"), false, []), "public", "X25519");
}

export async function main(): Task<void> {
    await symmetric();
    await signature();
    await elliptic();
    await compact();
    console.log("interchange ok");
}
