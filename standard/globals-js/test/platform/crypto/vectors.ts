import {
    crypto, AesKeyImportParams, AesCbcParams, AesCtrParams, AesGcmParams,
    HmacImportParams, HmacParams, HkdfParams, Pbkdf2Params, EcKeyImportParams,
    EcdsaParams, Jwk, RsaHashedImportParams, RsaOaepParams, RsaPssParams
} from "js:globals";

function nibble(digit: uint8): uint8 {
    if (digit >= 48 && digit <= 57) return digit - 48;
    if (digit >= 97 && digit <= 102) return digit - 87;
    throw new Error("Invalid hexadecimal digit");
}

function hex(text: string): uint8[] {
    const chars = text.toBytes();
    if (chars.count % 2 !== 0) throw new Error("Odd hexadecimal length");
    let out: uint8[] = [];
    for (let i: uint32 = 0; i < chars.count; i += 2) {
        out.add(nibble(chars[i]) * 16 + nibble(chars[i + 1]));
    }
    return move(out);
}

function matches(id: string, actual: Slice<uint8>, expected: string, extra: uint32): void {
    const want = hex(expected);
    if (actual.count !== want.count + extra) throw new Error(id + " length");
    for (let i: uint32 = 0; i < want.count; i += 1) {
        if (want[i] !== actual[i]) throw new Error(id + " bytes");
    }
}

async function checkHkdf(row: owned<Hkdf>): Task<void> {
    const api = crypto.subtle();
    const key = await api.importKey("raw", hex(row.key), "HKDF", false, ["deriveBits"]);
    const salt = hex(row.salt);
    const info = hex(row.info);
    const params = new HkdfParams("HKDF", row.hash, salt, info);
    const answer = await api.deriveBits(move(params), key, int32(row.expected.toBytes().count * 4));
    matches(row.id, answer, row.expected, 0);
}

async function checkHmac(row: owned<Hmac>): Task<void> {
    const api = crypto.subtle();
    const params = new HmacImportParams("HMAC", row.hash);
    const key = await api.importKey("raw", hex(row.key), move(params), false, ["sign", "verify"]);
    const mac = await api.sign(new HmacParams("HMAC"), key, hex(row.message));
    const size: uint32 = row.hash === "SHA-256" ? 32 : row.hash === "SHA-384" ? 48 : 64;
    const extra: uint32 = row.expected.toBytes().count === 32 ? size - 16 : 0;
    matches(row.id, mac, row.expected, extra);
    if (!await api.verify(new HmacParams("HMAC"), key, move(mac), hex(row.message))) throw new Error(row.id);
}

async function checkPbkdf2(row: owned<Pbkdf2>): Task<void> {
    const api = crypto.subtle();
    const key = await api.importKey("raw", hex(row.key), "PBKDF2", false, ["deriveBits"]);
    const salt = hex(row.salt);
    const params = new Pbkdf2Params("PBKDF2", "SHA-1", salt, row.iterations);
    const answer = await api.deriveBits(move(params), key, int32(row.expected.toBytes().count * 4));
    matches(row.id, answer, row.expected, 0);
}

async function checkCbc(row: owned<Cbc>): Task<void> {
    const api = crypto.subtle();
    const key = await api.importKey("raw", hex(row.key), new AesKeyImportParams("AES-CBC"), false, ["encrypt", "decrypt"]);
    const iv = hex(row.iv);
    const bytes = await api.encrypt(new AesCbcParams("AES-CBC", iv), key, hex(row.message));
    matches(row.id, bytes, row.expected, 16);
    const plain = await api.decrypt(new AesCbcParams("AES-CBC", iv), key, move(bytes));
    matches(row.id, plain, row.message, 0);
}

async function checkCtr(row: owned<Ctr>): Task<void> {
    const api = crypto.subtle();
    const key = await api.importKey("raw", hex(row.key), new AesKeyImportParams("AES-CTR"), false, ["encrypt", "decrypt"]);
    const counter = hex(row.iv);
    const bytes = await api.encrypt(new AesCtrParams("AES-CTR", counter, 128), key, hex(row.message));
    matches(row.id, bytes, row.expected, 0);
    const plain = await api.decrypt(new AesCtrParams("AES-CTR", counter, 128), key, hex(row.expected));
    matches(row.id, plain, row.message, 0);
}

function gcm(row: Gcm): AesGcmParams {
    const iv = hex(row.iv);
    let params = new AesGcmParams("AES-GCM", iv);
    params.additionalData = hex(row.aad);
    params.tagLength = row.tagLength;
    return move(params);
}

async function checkGcm(row: owned<Gcm>): Task<void> {
    const api = crypto.subtle();
    const key = await api.importKey("raw", hex(row.key), new AesKeyImportParams("AES-GCM"), false, ["encrypt", "decrypt"]);
    const bytes = await api.encrypt(gcm(row), key, hex(row.message));
    matches(row.id, bytes, row.expected, 0);
    const plain = await api.decrypt(gcm(row), key, hex(row.expected));
    matches(row.id, plain, row.message, 0);
}

async function checkPss(row: owned<Pss>): Task<void> {
    const api = crypto.subtle();
    let jwk = new Jwk("RSA");
    jwk.n = row.n;
    jwk.e = row.e;
    try {
        const key = await api.importKey(
            "jwk", move(jwk), new RsaHashedImportParams("RSA-PSS", row.hash), false, ["verify"]
        );
        if (!await api.verify(
            new RsaPssParams("RSA-PSS", row.saltLength), key, hex(row.signature), hex(row.message)
        )) throw new Error(row.id);
    } catch (error) {
        throw new Error(row.id + " " + error.message);
    }
}

async function checkEcdsa(row: owned<Ecdsa>): Task<void> {
    const api = crypto.subtle();
    try {
        const key = await api.importKey(
            "raw", hex(row.raw), new EcKeyImportParams("ECDSA", row.curve), false, ["verify"]
        );
        if (!await api.verify(
            new EcdsaParams("ECDSA", row.hash), key, hex(row.signature), hex(row.message)
        )) throw new Error(row.id);
    } catch (error) {
        throw new Error(row.id + " " + error.message);
    }
}

async function checkOaep(row: owned<Oaep>): Task<void> {
    const api = crypto.subtle();
    let jwk = new Jwk("RSA");
    jwk.n = row.n;
    jwk.e = row.e;
    jwk.d = row.d;
    jwk.p = row.p;
    jwk.q = row.q;
    jwk.dp = row.dp;
    jwk.dq = row.dq;
    jwk.qi = row.qi;
    try {
        const key = await api.importKey(
            "jwk", move(jwk), new RsaHashedImportParams("RSA-OAEP", "SHA-1"), false, ["decrypt"]
        );
        const plain = await api.decrypt(new RsaOaepParams("RSA-OAEP"), key, hex(row.cipher));
        matches(row.id, plain, row.message, 0);
    } catch (error) {
        throw new Error(row.id + " " + error.message);
    }
}
