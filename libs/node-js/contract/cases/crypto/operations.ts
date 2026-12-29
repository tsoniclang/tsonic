import { startsWith, toBytes } from "common:text";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { stdout } from "node:process";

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
    if (macAHex.toBytes().len() !== 64 || macAHex !== macBHex) throw new Error("hmac");
}

export function main(): void {
    digests();
    let initial = createHash("sha256");
    let alias = initial.update("6162", "hex");
    initial.update("c");
    if (alias.digest("base64") !== "ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0=") throw new Error("alias content");
    try { initial.digest(); throw new Error("alias remained open"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_HASH_FINALIZED:")) throw move(error); }
    const left: uint8[] = [9, 1, 2, 3, 8];
    const right: uint8[] = [1, 2, 3, 9];
    if (!timingSafeEqual(left.slice(1, 4), right.slice(0, 3))) throw new Error("slice");
    if (timingSafeEqual(left.slice(0, 4), right)) throw new Error("difference");
    stdout().write("crypto operations ok\n");
}
