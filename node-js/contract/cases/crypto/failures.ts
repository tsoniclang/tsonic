import {
    createHash, createHmac, createSign, createVerify, hash, createCipheriv, createDecipheriv,
    createPublicKey, createSecretKey, sign, verify, KeyPairOptions, generateKeyPairSync,
    generateKeyPair, diffieHellman, randomBytes, hkdfSync, pbkdf2, pbkdf2Sync, ScryptOptions, scryptSync
} from "node:crypto";
import { stdout } from "node:process";

function algorithms(): void {
    const bytes: uint8[] = [1];
    try { hash("invalid", bytes); throw new Error("accepted hash"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_DIGEST:")) throw move(error); }
    try { createHmac("invalid", bytes); throw new Error("accepted createHmac"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_DIGEST:")) throw move(error); }
    try { createSign("invalid"); throw new Error("accepted createSign"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_DIGEST:")) throw move(error); }
    try { createVerify("invalid"); throw new Error("accepted createVerify"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_DIGEST:")) throw move(error); }
    try { hkdfSync("invalid", bytes, bytes, bytes, 16); throw new Error("accepted hkdfSync"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_DIGEST:")) throw move(error); }
}

function states(): void {
    const bytes: uint8[] = [1];
    let digest = createHash("sha256");
    digest.digest();
    let mac = createHmac("sha256", bytes);
    mac.digest();
    try { digest.update(bytes); throw new Error("accepted digest.update"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_HASH_FINALIZED:")) throw move(error); }
    try { digest.update("a"); throw new Error("accepted digest.update"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_HASH_FINALIZED:")) throw move(error); }
    try { digest.copy(); throw new Error("accepted digest.copy"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_HASH_FINALIZED:")) throw move(error); }
    try { mac.update(bytes); throw new Error("accepted mac.update"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_HASH_FINALIZED:")) throw move(error); }
    try { mac.update("a"); throw new Error("accepted mac.update"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_HASH_FINALIZED:")) throw move(error); }
}

function cipherState(): void {
    const data: uint8[] = [1];
    const iv = randomBytes(16);
    let cipher = createCipheriv("aes-256-cbc", randomBytes(32), iv);
    try { createCipheriv("aes-256-cbc", data, iv); throw new Error("accepted createCipheriv"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_KEYLEN:")) throw move(error); }
    try { cipher.setAAD(data); throw new Error("accepted cipher.setAAD"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_STATE:")) throw move(error); }
    try { cipher.getAuthTag(); throw new Error("accepted cipher.getAuthTag"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_STATE:")) throw move(error); }
    cipher.setAutoPadding(false);
    if (cipher.final().count !== 0) throw new Error("unexpected output");
    try { cipher.update(data); throw new Error("accepted update"); }
    catch (error) { if (!error.message.startsWith("Trying to add data in unsupported state")) throw move(error); }
    try { cipher.update("a"); throw new Error("accepted update"); }
    catch (error) { if (!error.message.startsWith("Trying to add data in unsupported state")) throw move(error); }
    try { cipher.update("a", "utf8"); throw new Error("accepted update"); }
    catch (error) { if (!error.message.startsWith("Trying to add data in unsupported state")) throw move(error); }
    try { cipher.final(); throw new Error("accepted final"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_STATE:")) throw move(error); }
    try { cipher.final("hex"); throw new Error("accepted final"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_STATE:")) throw move(error); }
    try { cipher.setAutoPadding(true); throw new Error("accepted setAutoPadding"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_STATE:")) throw move(error); }
}

function decipherState(): void {
    const data: uint8[] = [1];
    const iv = randomBytes(16);
    let decipher = createDecipheriv("aes-256-cbc", randomBytes(32), iv);
    try { createDecipheriv("aes-256-cbc", data, iv); throw new Error("accepted createDecipheriv"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_KEYLEN:")) throw move(error); }
    try { decipher.setAAD(data); throw new Error("accepted decipher.setAAD"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_STATE:")) throw move(error); }
    try { decipher.setAuthTag(data); throw new Error("accepted decipher.setAuthTag"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_STATE:")) throw move(error); }
    decipher.setAutoPadding(false);
    if (decipher.final().count !== 0) throw new Error("unexpected output");
    try { decipher.update(data); throw new Error("accepted update"); }
    catch (error) { if (!error.message.startsWith("Trying to add data in unsupported state")) throw move(error); }
    try { decipher.update("a"); throw new Error("accepted update"); }
    catch (error) { if (!error.message.startsWith("Trying to add data in unsupported state")) throw move(error); }
    try { decipher.update("a", "utf8"); throw new Error("accepted update"); }
    catch (error) { if (!error.message.startsWith("Trying to add data in unsupported state")) throw move(error); }
    try { decipher.final(); throw new Error("accepted final"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_STATE:")) throw move(error); }
    try { decipher.final("hex"); throw new Error("accepted final"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_STATE:")) throw move(error); }
    try { decipher.setAutoPadding(true); throw new Error("accepted setAutoPadding"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_STATE:")) throw move(error); }
}

function kinds(): void {
    const data: uint8[] = [1, 2, 3];
    const secret = createSecretKey(data);
    try { createPublicKey(secret); throw new Error("accepted createPublicKey"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_KEY_OBJECT_TYPE:")) throw move(error); }
    try { sign("sha256", data, secret); throw new Error("accepted sign"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_KEY_OBJECT_TYPE:")) throw move(error); }
    try { verify("sha256", data, secret, data); throw new Error("accepted verify"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_KEY_OBJECT_TYPE:")) throw move(error); }
    try { diffieHellman(secret, secret); throw new Error("accepted diffieHellman"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_KEY_OBJECT_TYPE:")) throw move(error); }
}

function invalidText(): void {
    const data: uint8[] = [1];
    let signer = createSign("sha256");
    let verifier = createVerify("sha256");
    try { signer.update("0", "hex"); throw new Error("sign accepted odd hex"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error); }
    try { verifier.update("0", "hex"); throw new Error("verify accepted odd hex"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error); }
    try { createPublicKey("invalid"); throw new Error("accepted createPublicKey"); }
    catch (error) { if (!error.message.startsWith("ERR_OSSL_UNSUPPORTED:")) throw move(error); }
    try { signer.sign("invalid"); throw new Error("accepted signer.sign"); }
    catch (error) { if (!error.message.startsWith("ERR_OSSL_UNSUPPORTED:")) throw move(error); }
    try { signer.sign("invalid", "hex"); throw new Error("accepted signer.sign"); }
    catch (error) { if (!error.message.startsWith("ERR_OSSL_UNSUPPORTED:")) throw move(error); }
    try { verifier.verify("invalid", data); throw new Error("accepted verifier.verify"); }
    catch (error) { if (!error.message.startsWith("ERR_OSSL_UNSUPPORTED:")) throw move(error); }
    try { verifier.verify("invalid", "01", "hex"); throw new Error("accepted verifier.verify"); }
    catch (error) { if (!error.message.startsWith("ERR_OSSL_UNSUPPORTED:")) throw move(error); }
}

export async function main(): Task<void> {
    algorithms();
    states();
    cipherState();
    decipherState();
    kinds();
    invalidText();
    const data: uint8[] = [1];
    let options = new ScryptOptions();
    options.N = 3;
    try { scryptSync(data, data, 16, options); throw new Error("accepted options"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_SCRYPT_PARAMS:")) throw move(error); }
    const empty = new KeyPairOptions();
    try { generateKeyPairSync("unsupported", empty); throw new Error("accepted family"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) throw move(error); }
    try { generateKeyPairSync("rsa", empty); throw new Error("accepted missing modulus"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_TYPE:")) throw move(error); }
    const pending = generateKeyPair("ec", empty);
    try { await move(pending); throw new Error("accepted missing curve"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_ARG_TYPE:")) throw move(error); }
    const unsuitable = pbkdf2([1], [2], 1, 1, "shake128");
    try { await move(unsuitable); throw new Error("accepted a variable-length digest"); }
    catch (error) { if (!error.message.startsWith("ERR_OSSL_XOF_DIGESTS_NOT_ALLOWED:")) throw move(error); }
    const tooSmall = generateKeyPair("rsa", new KeyPairOptions(1));
    try { await move(tooSmall); throw new Error("provider accepted a one-bit modulus"); }
    catch (error) { if (!error.message.startsWith("ERR_OSSL_KEY_SIZE_TOO_SMALL:")) throw move(error); }
    const rsa = generateKeyPairSync("rsa", new KeyPairOptions(2048));
    const ed = generateKeyPairSync("ed25519", empty);
    const x = generateKeyPairSync("x25519", empty);
    if ((createPublicKey(rsa.publicKey).asymmetricKeyType ?? "") !== "rsa") throw new Error("RSA");
    if ((createPublicKey(ed.publicKey).asymmetricKeyType ?? "") !== "ed25519") throw new Error("Ed25519");
    if ((createPublicKey(x.publicKey).asymmetricKeyType ?? "") !== "x25519") throw new Error("X25519");
    stdout().write("provider failures\n");
}
