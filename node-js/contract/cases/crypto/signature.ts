import {
    KeyPairOptions,
    createPrivateKey,
    createPublicKey,
    createSign,
    createVerify,
    generateKeyPairSync,
    sign,
    verify
} from "node:crypto";
import { Buffer } from "node:buffer";
import { stdout } from "node:process";

export function main(): void {
    let options = new KeyPairOptions();
    options.namedCurve = "P-256";
    const pair = generateKeyPairSync("ec", options);
    if (pair.publicKey.isEmpty || pair.privateKey.isEmpty) throw new Error("empty key");
    const message = "fixed contract message";

    let signer = createSign("sha256");
    signer.update("fixed ");
    signer.update("contract message");
    const signature = signer.sign(pair.privateKey);

    let verifier = createVerify("sha256");
    verifier.update(message);
    if (!verifier.verify(pair.publicKey, signature)) throw new Error("signature verify");
    const byte: uint8[] = [0];
    try { signer.update(byte); throw new Error("signed twice"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_STATE:")) throw move(error); }
    try { verifier.update(byte); throw new Error("verified twice"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_STATE:")) throw move(error); }
    stdout().write("signature verified\n");

    let hexSigner = createSign("sha256");
    hexSigner.update(message);
    const signatureHex = hexSigner.sign(pair.privateKey, "hex");
    let hexVerifier = createVerify("sha256");
    hexVerifier.update(message);
    if (!hexVerifier.verify(pair.publicKey, signatureHex, "hex")) throw new Error("hex verify");

    let otherSigner = createSign("sha256");
    otherSigner.update("different message");
    const otherSignature = otherSigner.sign(pair.privateKey);
    let mismatch = createVerify("sha256");
    mismatch.update(message);
    if (mismatch.verify(pair.publicKey, otherSignature)) throw new Error("mismatch accepted");
    stdout().write("mismatch rejected\n");

    const privateKey = createPrivateKey(pair.privateKey);
    const publicKey = createPublicKey(pair.publicKey);
    if (privateKey.type !== "private" || publicKey.type !== "public") throw new Error("key type");
    if ((privateKey.asymmetricKeyType ?? "") !== "ec" || (publicKey.asymmetricKeyType ?? "") !== "ec") {
        throw new Error("key family");
    }
    const data = Buffer.from(message);
    const oneShot = sign("sha256", data, privateKey);
    if (!verify("sha256", data, publicKey, oneShot)) throw new Error("one shot verify");
    if (verify("sha256", Buffer.from("different message"), publicKey, oneShot)) {
        throw new Error("one shot mismatch");
    }
    stdout().write("key verified\n");

    try {
        const unused = createPrivateKey("not a private key");
        throw new Error("invalid key accepted");
    } catch (error) {
        if (error.message === "invalid key accepted") throw move(error);
        stdout().write("invalid key rejected\n");
    }
}
