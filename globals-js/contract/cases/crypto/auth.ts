import {
    crypto,
    console,
    HmacKeyGenParams,
    HmacParams,
    TextEncoder
} from "js:globals";

export async function main(): Task<void> {
    const subtle = crypto.subtle();
    let keyParams = new HmacKeyGenParams("HMAC", "SHA-256");
    let usages: string[] = [];
    usages.add("sign");
    usages.add("verify");
    const key = await subtle.generateKey(move(keyParams), false, move(usages));
    if (key.type !== "secret" || key.extractable) throw new Error("hmac key metadata");
    if (key.algorithm.name !== "HMAC" || (key.algorithm.hash ?? "") !== "SHA-256") {
        throw new Error("hmac key algorithm");
    }

    let encoder = new TextEncoder();
    let message = encoder.encode("Tsonic HMAC synthetic message");
    let signParams = new HmacParams("HMAC");
    let signature = await subtle.sign(move(signParams), key, move(message));
    if (signature.count !== 32) throw new Error("hmac signature length");
    console.log("hmac signature length: 32");

    let copySignature: uint8[] = [];
    for (const byte of signature) copySignature.add(byte);
    let verifyParams = new HmacParams("HMAC");
    let verifyMessage = encoder.encode("Tsonic HMAC synthetic message");
    const valid = await subtle.verify(
        move(verifyParams), key, move(copySignature), move(verifyMessage)
    );
    if (!valid) throw new Error("valid hmac rejected");
    console.log("hmac verified");

    let wrongParams = new HmacParams("HMAC");
    let wrongMessage = encoder.encode("Tsonic HMAC synthetic messagf");
    const wrong = await subtle.verify(
        move(wrongParams), key, move(signature), move(wrongMessage)
    );
    if (wrong) throw new Error("wrong message verified");
    console.log("hmac wrong message rejected");

    let signOnlyUsages: string[] = [];
    signOnlyUsages.add("sign");
    let signOnlyParams = new HmacKeyGenParams("HMAC", "SHA-256");
    const signOnly = await subtle.generateKey(move(signOnlyParams), false, move(signOnlyUsages));
    let fakeSignature = encoder.encode("not-a-real-signature");
    let fakeMessage = encoder.encode("ignored");
    let badParams = new HmacParams("HMAC");
    try {
        await subtle.verify(
            move(badParams), signOnly, move(fakeSignature), move(fakeMessage)
        );
        throw new Error("verify usage accepted");
    } catch (error) {
        if (!error.message.startsWith("ERR_INVALID_ARG_VALUE:")) {
            throw new Error("unexpected usage error: " + error.message);
        }
        console.log("verify usage rejected");
    }
}
