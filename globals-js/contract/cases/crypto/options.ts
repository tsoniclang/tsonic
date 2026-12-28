import {
    console, AesCbcParams, AesCtrParams, AesGcmParams, AesKeyGenParams,
    AesKeyImportParams, AesKwParams, CryptoKeyAlgorithm, EcKeyGenParams,
    EcKeyImportParams, EcdsaParams, Ed25519Params, HkdfParams,
    HmacImportParams, HmacKeyGenParams, HmacParams, Jwk, Pbkdf2Params,
    RsaHashedImportParams, RsaHashedKeyGenParams, RsaOaepParams,
    RsaPssParams, X25519Params
} from "js:globals";

function checkString(actual: string | null, expected: string): void {
    if ((actual ?? "") !== expected) throw new Error("string field");
}
function checkNum(actual: int32 | null, expected: int32): void {
    if ((actual ?? -1) !== expected) throw new Error("number field");
}
function checkFlag(actual: boolean | null, expected: boolean): void {
    if (actual === null || actual !== expected) throw new Error("flag field");
}
function checkBytes(actual: Slice<uint8>, expected: Slice<uint8>): void {
    if (actual.count !== expected.count) throw new Error("bytes count");
    let i: uint32 = 0;
    for (const b of actual) {
        if (b !== expected[i]) throw new Error("bytes value");
        i += 1;
    }
}
function checkNullableBytes(actual: uint8[] | null, expected: Slice<uint8>): void {
    if (actual === null) throw new Error("missing bytes");
    checkBytes(actual, expected);
}
function checkStrings(actual: string[] | null, expected: Slice<string>): void {
    if (actual === null) throw new Error("missing strings");
    if (actual.count !== expected.count) throw new Error("string count");
    let i: uint32 = 0;
    for (const s of actual) {
        if (s !== expected[i]) throw new Error("string value");
        i += 1;
    }
}

function checkAes(): void {
    let iv: uint8[] = [1, 2, 3, 4];
    const cbc = new AesCbcParams("AES-CBC", iv);
    checkString(cbc.name, "AES-CBC");
    checkBytes(cbc.iv, iv);
    const counter: uint8[] = [5, 6, 7, 8];
    const ctr = new AesCtrParams("AES-CTR", counter, 64);
    checkString(ctr.name, "AES-CTR");
    checkBytes(ctr.counter, counter);
    checkNum(ctr.length, 64);
    let gcm = new AesGcmParams("AES-GCM", iv);
    checkString(gcm.name, "AES-GCM");
    checkBytes(gcm.iv, iv);
    iv[0] = 42;
    if (cbc.iv[0] !== 1 || gcm.iv[0] !== 1) throw new Error("shared IV storage");
    const adExpected: uint8[] = [9, 10];
    let ad: uint8[] = [9, 10];
    gcm.additionalData = move(ad);
    gcm.tagLength = 128;
    checkNullableBytes(gcm.additionalData, adExpected);
    checkNum(gcm.tagLength, 128);
    const gen = new AesKeyGenParams("AES-GCM", 256);
    checkString(gen.name, "AES-GCM");
    checkNum(gen.length, 256);
    const imp = new AesKeyImportParams("AES-CBC");
    checkString(imp.name, "AES-CBC");
    const kw = new AesKwParams("AES-KW");
    checkString(kw.name, "AES-KW");
}

function checkRsaHmac(): void {
    const exp: uint8[] = [1, 0, 1];
    let algExp: uint8[] = [1, 0, 1];
    const alg = new CryptoKeyAlgorithm("RSA-OAEP", "SHA-256", 2048, algExp, "P-256", 256);
    checkString(alg.name, "RSA-OAEP");
    checkString(alg.hash, "SHA-256");
    checkNum(alg.modulusLength, 2048);
    checkNullableBytes(alg.publicExponent, exp);
    checkString(alg.namedCurve, "P-256");
    checkNum(alg.length, 256);
    let hmacImport = new HmacImportParams("HMAC", "SHA-256");
    hmacImport.length = 512;
    checkString(hmacImport.name, "HMAC");
    checkString(hmacImport.hash, "SHA-256");
    checkNum(hmacImport.length, 512);
    let hmacGen = new HmacKeyGenParams("HMAC", "SHA-256");
    hmacGen.length = 256;
    checkString(hmacGen.name, "HMAC");
    checkString(hmacGen.hash, "SHA-256");
    checkNum(hmacGen.length, 256);
    const hmac = new HmacParams("HMAC");
    checkString(hmac.name, "HMAC");
    const rsaGen = new RsaHashedKeyGenParams("RSA-OAEP", 2048, exp, "SHA-256");
    checkString(rsaGen.name, "RSA-OAEP");
    checkNum(rsaGen.modulusLength, 2048);
    checkBytes(rsaGen.publicExponent, exp);
    checkString(rsaGen.hash, "SHA-256");
    const rsaImp = new RsaHashedImportParams("RSA-OAEP", "SHA-256");
    checkString(rsaImp.name, "RSA-OAEP");
    checkString(rsaImp.hash, "SHA-256");
    const pss = new RsaPssParams("RSA-PSS", 32);
    checkString(pss.name, "RSA-PSS");
    checkNum(pss.saltLength, 32);
    let oaep = new RsaOaepParams("RSA-OAEP");
    const labelExpected: uint8[] = [7, 8];
    let label: uint8[] = [7, 8];
    oaep.label = move(label);
    checkString(oaep.name, "RSA-OAEP");
    checkNullableBytes(oaep.label, labelExpected);
}

function checkCurvesKdf(): void {
    const ecGen = new EcKeyGenParams("ECDSA", "P-256");
    checkString(ecGen.name, "ECDSA");
    checkString(ecGen.namedCurve, "P-256");
    const ecImp = new EcKeyImportParams("ECDSA", "P-256");
    checkString(ecImp.name, "ECDSA");
    checkString(ecImp.namedCurve, "P-256");
    const ecdsa = new EcdsaParams("ECDSA", "SHA-256");
    checkString(ecdsa.name, "ECDSA");
    checkString(ecdsa.hash, "SHA-256");
    const ed = new Ed25519Params("Ed25519");
    checkString(ed.name, "Ed25519");
    const x = new X25519Params("X25519");
    checkString(x.name, "X25519");
    const salt: uint8[] = [1, 2];
    const info: uint8[] = [3, 4];
    const hkdf = new HkdfParams("HKDF", "SHA-256", salt, info);
    checkString(hkdf.name, "HKDF");
    checkString(hkdf.hash, "SHA-256");
    checkBytes(hkdf.salt, salt);
    checkBytes(hkdf.info, info);
    const pbkdfSalt: uint8[] = [5, 6];
    const pbkdf = new Pbkdf2Params("PBKDF2", "SHA-256", pbkdfSalt, 1000);
    checkString(pbkdf.name, "PBKDF2");
    checkString(pbkdf.hash, "SHA-256");
    checkBytes(pbkdf.salt, pbkdfSalt);
    checkNum(pbkdf.iterations, 1000);
}

function checkJwkIdentity(): void {
    let jwk = new Jwk("oct");
    jwk.use = "sig";
    const opsExpected: string[] = ["sign", "verify"];
    let ops: string[] = ["sign", "verify"];
    jwk.key_ops = move(ops);
    jwk.alg = "HS256";
    jwk.kid = "kid-1";
    jwk.x5u = "https://example.invalid/cert";
    const x5cExpected: string[] = ["certificate-placeholder"];
    let x5c: string[] = ["certificate-placeholder"];
    jwk.x5c = move(x5c);
    jwk.x5t = "thumb";
    jwk.x5tS256 = "thumb256";
    jwk.ext = true;
    checkString(jwk.use, "sig");
    checkStrings(jwk.key_ops, opsExpected);
    checkString(jwk.alg, "HS256");
    checkString(jwk.kid, "kid-1");
    checkString(jwk.x5u, "https://example.invalid/cert");
    checkStrings(jwk.x5c, x5cExpected);
    checkString(jwk.x5t, "thumb");
    checkString(jwk.x5tS256, "thumb256");
    checkFlag(jwk.ext, true);
}

function checkJwkMaterial(): void {
    let jwk = new Jwk("EC");
    jwk.crv = "P-256";
    jwk.d = "d-value";
    jwk.dp = "dp-value";
    jwk.dq = "dq-value";
    jwk.e = "e-value";
    jwk.n = "n-value";
    jwk.p = "p-value";
    jwk.q = "q-value";
    jwk.qi = "qi-value";
    jwk.x = "x-value";
    jwk.y = "y-value";
    checkString(jwk.crv, "P-256");
    checkString(jwk.d, "d-value");
    checkString(jwk.dp, "dp-value");
    checkString(jwk.dq, "dq-value");
    checkString(jwk.e, "e-value");
    checkString(jwk.n, "n-value");
    checkString(jwk.p, "p-value");
    checkString(jwk.q, "q-value");
    checkString(jwk.qi, "qi-value");
    checkString(jwk.x, "x-value");
    checkString(jwk.y, "y-value");
}

export function main(): void {
    checkAes();
    checkRsaHmac();
    checkCurvesKdf();
    checkJwkIdentity();
    checkJwkMaterial();
    console.log("crypto options ok");
}
