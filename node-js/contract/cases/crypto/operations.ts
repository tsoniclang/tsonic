import {
    KeyPair,
    KeyPairOptions,
    ScryptOptions,
    createCipheriv,
    createDecipheriv,
    createHash,
    createHmac,
    createPrivateKey,
    createPublicKey,
    createSign,
    createVerify,
    diffieHellman,
    generateKeyPair,
    randomBytes,
    scrypt,
    scryptSync,
    timingSafeEqual
} from "node:crypto";
import { Buffer } from "node:buffer";
import { stdout } from "node:process";

function assertBytes(a: Slice<uint8>, b: Slice<uint8>, label: string): void {
    if (a.count !== b.count || !timingSafeEqual(a, b)) throw new Error(label);
}

async function agreementAndSignature(): Task<void> {
    let ecOptions = new KeyPairOptions();
    ecOptions.namedCurve = "P-256";
    if ((ecOptions.namedCurve ?? "") !== "P-256") throw new Error("namedCurve");
    const rsaOptions = new KeyPairOptions(2048);
    if ((rsaOptions.modulusLength ?? 0) !== 2048) throw new Error("modulusLength");

    const pairA = await generateKeyPair("ec", ecOptions);
    const pairB = await generateKeyPair("ec", ecOptions);
    if (pairA.publicKey === "" || pairA.privateKey === "") throw new Error("key pair");
    const record = new KeyPair(pairA.publicKey, pairA.privateKey);
    if (record.publicKey !== pairA.publicKey || record.privateKey !== pairA.privateKey) {
        throw new Error("key record");
    }

    const privA = createPrivateKey(pairA.privateKey);
    const pubA = createPublicKey(pairA.publicKey);
    const privB = createPrivateKey(pairB.privateKey);
    const pubB = createPublicKey(pairB.publicKey);
    if (privA.type !== "private" || pubA.type !== "public") throw new Error("key type");
    if ((privA.asymmetricKeyType ?? "") !== "ec") throw new Error("key family");
    const derivedA = createPublicKey(privA);
    if (derivedA.type !== "public" || (derivedA.asymmetricKeyType ?? "") !== "ec") {
        throw new Error("derived key");
    }
    const secretAB = diffieHellman(privA, pubB);
    const secretBA = diffieHellman(privB, derivedA);
    if (secretAB.count !== 32) throw new Error("agreement length");
    assertBytes(secretAB, secretBA, "ecdh");

    let signer = createSign("sha256");
    signer.update(Buffer.from("fixed message"));
    signer.update(" extra", "utf8");
    const signature = signer.sign(pairA.privateKey);
    let verifier = createVerify("sha256");
    verifier.update(Buffer.from("fixed message"));
    verifier.update(" extra", "utf8");
    if (!verifier.verify(pairA.publicKey, signature)) throw new Error("signature verify");
}

function digests(): void {
    let hashA = createHash("sha256");
    hashA.update("fixed payload", "utf8");
    const hashAHex = hashA.digest("hex");
    let hashB = createHash("sha256");
    hashB.update("fixed payload");
    const hashBHex = hashB.digest("hex");
    if (hashAHex !== "a11d476892b2a377e1b77770a3fb13b9222d28106cc9690cbda553a1229d9fa0" || hashAHex !== hashBHex) throw new Error("hash");

    const macKey = randomBytes(16);
    let hmacA = createHmac("sha256", macKey);
    hmacA.update("fixed payload", "utf8");
    const macAHex = hmacA.digest("hex");
    let hmacB = createHmac("sha256", macKey);
    hmacB.update("fixed payload");
    const macBHex = hmacB.digest("hex");
    if (macAHex.toBytes().count !== 64 || macAHex !== macBHex) throw new Error("hmac");
}

function encryption(): void {
    const key = randomBytes(32);
    const iv = randomBytes(16);
    let cipher = createCipheriv("aes-256-cbc", key, iv);
    cipher.setAutoPadding(true);
    const c1 = cipher.update("abc");
    const c2 = cipher.update("def", "utf8");
    const c3 = cipher.final("base64");
    if (c1.count !== 0 || c2.count !== 0 || c3 === "") throw new Error("cipher");

    let decipher = createDecipheriv("aes-256-cbc", key, iv);
    decipher.setAutoPadding(true);
    const empty = decipher.update("");
    if (empty.count !== 0) throw new Error("decipher empty");
    const dec = decipher.update(c3, "base64");
    if (dec.count !== 0) throw new Error("decipher update");
    const plain = decipher.final("utf8");
    if (plain !== "abcdef") throw new Error("cipher roundtrip");
}

async function derivation(): Task<void> {
    const pass = randomBytes(16);
    const salt = randomBytes(16);
    const scryptSyncResult = scryptSync(pass, salt, uint32(32));
    const scryptAsyncResult = await scrypt(move(pass), move(salt), uint32(32));
    assertBytes(scryptSyncResult, scryptAsyncResult, "scrypt");

    let scryptOptions = new ScryptOptions();
    if (scryptOptions.maxmem !== null) throw new Error("maxmem initial");
    scryptOptions.maxmem = uint32(67108864);
    if ((scryptOptions.maxmem ?? 0) !== 67108864) throw new Error("maxmem");
    const pass2 = randomBytes(16);
    const salt2 = randomBytes(16);
    const plainScrypt = scryptSync(pass2, salt2, uint32(32));
    const optionScrypt = scryptSync(pass2, salt2, uint32(32), scryptOptions);
    assertBytes(plainScrypt, optionScrypt, "scrypt maxmem");
}

export async function main(): Task<void> {
    await agreementAndSignature();
    digests();
    encryption();
    await derivation();
    stdout().write("crypto operations ok\n");
}
