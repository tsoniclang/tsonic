import {
    crypto, console, CryptoKey, CryptoKeyPair, Jwk, AesKeyGenParams, AesKeyImportParams, AesKwParams,
    AesCbcParams, HmacImportParams, HmacKeyGenParams, RsaHashedImportParams,
    RsaPssParams, EcKeyImportParams, EcKeyGenParams, EcdsaParams, Ed25519Params,
    X25519Params, X25519KeyDeriveParams, EcdhKeyDeriveParams, HkdfParams
} from "js:globals";

type Operation = Task<CryptoKey> | Task<CryptoKeyPair> | Task<Jwk> | Task<uint8[]> | Task<boolean>;

async function refused(operation: owned<Operation>, code: string): Task<void> {
    try {
        switch (operation) {
            case is<Task<CryptoKey>>: await move(operation);
            case is<Task<CryptoKeyPair>>: await move(operation);
            case is<Task<Jwk>>: await move(operation);
            case is<Task<uint8[]>>: await move(operation);
            case is<Task<boolean>>: await move(operation);
        }
    } catch (error) {
        if (!error.message.startsWith(code + ":")) throw move(error);
        return;
    }
    throw new Error("expected " + code);
}

async function options(): Task<void> {
    const api = crypto.subtle();
    const digest = await api.digest("sha-256", []);
    if (digest.count !== 32) throw new Error("digest case");
    const mac = new HmacKeyGenParams("hMac", "sha-256");
    if (mac.name !== "hMac" || mac.hash !== "sha-256") throw new Error("written name");
    const symmetric = await api.generateKey(move(mac), false, ["sign"]);
    if (symmetric.algorithm.name !== "HMAC" || (symmetric.algorithm.hash ?? "") !== "SHA-256") {
        throw new Error("canonical name");
    }
    await refused(api.digest("unknown", []), "ERR_INVALID_ARG_VALUE");
    await refused(api.digest("ſha-256", []), "ERR_INVALID_ARG_VALUE");
    await refused(api.digest(" SHA-256", []), "ERR_INVALID_ARG_VALUE");
    await refused(api.generateKey(new EcKeyGenParams("ECDSA", "p-256"), false, ["sign"]), "ERR_INVALID_ARG_VALUE");
    await refused(api.generateKey(new AesKeyGenParams("AES-GCM", 256), false, ["ENCRYPT"]), "ERR_INVALID_ARG_VALUE");
    await refused(api.importKey("RAW", "fixture".toBytes(), "hkdf", false, ["deriveBits"]), "ERR_INVALID_ARG_VALUE");
    await refused(api.generateKey(new AesKeyGenParams("unknown", 256), false, ["encrypt"]), "ERR_INVALID_ARG_VALUE");
    await refused(api.generateKey(new AesKeyGenParams("AES-GCM", 17), false, ["encrypt"]), "ERR_INVALID_ARG_VALUE");
    await refused(api.generateKey(new HmacKeyGenParams("unknown", "SHA-256"), false, ["sign"]), "ERR_INVALID_ARG_VALUE");
    await refused(api.generateKey(new EcKeyGenParams("unknown", "P-256"), false, ["sign"]), "ERR_INVALID_ARG_VALUE");
    await refused(api.generateKey(new EcKeyGenParams("ECDSA", "unknown"), false, ["sign"]), "ERR_INVALID_ARG_VALUE");
    await refused(api.generateKey(new Ed25519Params("Ed25519"), false, ["encrypt"]), "ERR_INVALID_ARG_VALUE");
    await refused(api.importKey("raw", "sample".toBytes(), "unknown", false, ["deriveBits"]), "ERR_INVALID_ARG_VALUE");
    await refused(api.importKey("raw", "sample".toBytes(), new RsaHashedImportParams("unknown", "SHA-256"), false, ["verify"]), "ERR_INVALID_ARG_VALUE");
    await refused(api.importKey("raw", "sample".toBytes(), new RsaHashedImportParams("RSA-PSS", "SHA-256"), false, ["verify"]), "ERR_INVALID_ARG_VALUE");
    await refused(api.importKey("raw", "sample".toBytes(), new AesKeyImportParams("AES-GCM"), false, ["encrypt"]), "ERR_INVALID_ARG_VALUE");
}

async function records(): Task<void> {
    const api = crypto.subtle();
    let incomplete = new Jwk("oct");
    incomplete.use = "enc";
    await refused(api.importKey("jwk", move(incomplete), new AesKeyImportParams("AES-GCM"), false, ["encrypt"]), "ERR_INVALID_ARG_VALUE");
    let badUsage = new Jwk("oct");
    badUsage.use = "unknown";
    await refused(api.importKey("jwk", move(badUsage), new HmacImportParams("HMAC", "SHA-256"), false, ["sign"]), "ERR_INVALID_ARG_VALUE");
    let wrong = new Jwk("oct");
    wrong.crv = "P-256";
    await refused(api.importKey("jwk", move(wrong), new AesKeyImportParams("AES-GCM"), false, ["encrypt"]), "ERR_INVALID_ARG_VALUE");
    let unsupported = new Jwk("OKP");
    unsupported.crv = "unknown";
    await refused(api.importKey("jwk", move(unsupported), new Ed25519Params("Ed25519"), false, ["verify"]), "ERR_INVALID_ARG_VALUE");
    let ed = new Jwk("OKP");
    ed.crv = "Ed25519";
    await refused(api.importKey("jwk", move(ed), new X25519Params("X25519"), false, []), "ERR_INVALID_ARG_VALUE");
    let x = new Jwk("OKP");
    x.crv = "X25519";
    await refused(api.importKey("jwk", move(x), new Ed25519Params("Ed25519"), false, ["verify"]), "ERR_INVALID_ARG_VALUE");
    let ec = new Jwk("EC");
    ec.crv = "P-384";
    await refused(api.importKey("jwk", move(ec), new EcKeyImportParams("ECDSA", "P-256"), false, ["verify"]), "ERR_INVALID_ARG_VALUE");
    await refused(api.importKey("jwk", new Jwk("EC"), new EcKeyImportParams("ECDSA", "P-256"), false, ["verify"]), "ERR_INVALID_ARG_VALUE");
    await refused(api.importKey("jwk", new Jwk("OKP"), new Ed25519Params("Ed25519"), false, ["verify"]), "ERR_INVALID_ARG_VALUE");
}

async function access(): Task<void> {
    const api = crypto.subtle();
    const sealed = await api.generateKey(new AesKeyGenParams("AES-GCM", 256), false, ["encrypt"]);
    await refused(api.exportJwk(sealed), "ERR_INVALID_ACCESS");
    await refused(api.exportKey("bad", sealed), "ERR_INVALID_ARG_VALUE");
    const wrapper = await api.generateKey(new AesKeyGenParams("AES-KW", 256), false, ["wrapKey"]);
    await refused(api.wrapKey("raw", sealed, wrapper, new AesKwParams("AES-KW")), "ERR_INVALID_ACCESS");
    const clear = await api.generateKey(new AesKeyGenParams("AES-GCM", 256), true, ["encrypt"]);
    await refused(api.exportKey("spki", clear), "ERR_INVALID_ARG_VALUE");
    await refused(api.wrapKey("spki", clear, wrapper, new AesKwParams("AES-KW")), "ERR_INVALID_ARG_VALUE");
    const iv: uint8[] = [];
    await refused(api.encrypt(new AesCbcParams("AES-CBC", iv), sealed, []), "ERR_INVALID_ACCESS");
    const pair = await api.generateKey(new Ed25519Params("Ed25519"), false, ["sign", "verify"]);
    await refused(api.sign(new Ed25519Params("Ed25519"), pair.publicKey, []), "ERR_INVALID_ARG_VALUE");
    await refused(api.sign(new RsaPssParams("RSA-PSS", -1), pair.privateKey, []), "ERR_INVALID_ARG_VALUE");
    await refused(api.sign(new EcdsaParams("ECDSA", "SHA-256"), pair.privateKey, []), "ERR_INVALID_ACCESS");
    await refused(api.verify(new EcdsaParams("ECDSA", "SHA-256"), pair.publicKey, [], []), "ERR_INVALID_ACCESS");
}

async function lengths(): Task<void> {
    const api = crypto.subtle();
    const empty: uint8[] = [];
    const base = await api.importKey("raw", "fixture".toBytes(), "HKDF", false, ["deriveBits"]);
    await refused(api.deriveBits(new HkdfParams("HKDF", "SHA-256", empty, empty), base, null), "ERR_INVALID_ARG_VALUE");
    await refused(api.deriveBits(new HkdfParams("HKDF", "SHA-256", empty, empty), base, -1), "ERR_INVALID_ARG_VALUE");
    const ec = await api.generateKey(new EcKeyGenParams("ECDH", "P-256"), false, ["deriveBits"]);
    const peer = await api.generateKey(new EcKeyGenParams("ECDH", "P-256"), false, ["deriveBits"]);
    await refused(api.deriveBits(new EcdhKeyDeriveParams("ECDH", peer.publicKey), ec.privateKey, -1), "ERR_INVALID_ARG_VALUE");
    const first = await api.generateKey(new X25519Params("X25519"), false, ["deriveBits", "deriveKey"]);
    const last = await api.generateKey(new X25519Params("X25519"), false, ["deriveBits"]);
    const whole = await api.deriveBits(new X25519KeyDeriveParams("x25519", last.publicKey), first.privateKey, null);
    const partial = await api.deriveBits(new X25519KeyDeriveParams("X25519", last.publicKey), first.privateKey, 128);
    if (whole.count !== 32 || partial.count !== 16) throw new Error("X25519 length");
    await refused(api.deriveBits(new X25519KeyDeriveParams("X25519", last.publicKey), first.privateKey, 512), "ERR_INVALID_ARG_VALUE");
    await refused(api.deriveKey(
        new X25519KeyDeriveParams("X25519", last.publicKey), first.privateKey,
        new AesKeyGenParams("AES-GCM", 256), false, ["sign"]
    ), "ERR_INVALID_ARG_VALUE");
    const key = await api.deriveKey(
        new X25519KeyDeriveParams("X25519", last.publicKey), first.privateKey,
        new AesKeyGenParams("AES-GCM", 256), false, ["encrypt"]
    );
    if (key.algorithm.name !== "AES-GCM" || key.extractable) throw new Error("derived key metadata");
}

export async function main(): Task<void> {
    await options();
    await records();
    await access();
    await lengths();
    console.log("validation ok");
}
