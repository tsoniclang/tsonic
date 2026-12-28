import {
    hash, createHash, createHmac, createSecretKey, randomBytes, randomFill,
    randomFillSync, randomInt, timingSafeEqual, getHashes, getCiphers
} from "node:crypto";
import { stdout } from "node:process";

export async function main(): Task<void> {
    let first = createHash("sha3-256");
    first.update("a");
    let second = first.copy();
    first.update("b");
    second.update("c");
    if (first.digest("hex") !== hash("sha3-256", "ab")) throw new Error("incremental");
    if (second.digest("hex") !== hash("sha3-256", "ac")) throw new Error("independent copy");
    try {
        first.digest();
        throw new Error("hash reuse accepted");
    } catch (error) {
        if (!error.message.startsWith("ERR_CRYPTO_HASH_FINALIZED:")) throw move(error);
    }
    const key = randomBytes(32);
    let mac = createHmac("sha256", key);
    mac.update("fixture");
    if (mac.digest().count !== 32 || mac.digest().count !== 0) throw new Error("mac reuse");
    const secret = createSecretKey(key);
    if (secret.type !== "secret" || (secret.symmetricKeySize ?? 0) !== 32) throw new Error("metadata");
    let bytes: uint8[] = [17, 0, 0, 0, 19];
    randomFillSync(bytes.slice(1, 4));
    if (bytes[0] !== 17 || bytes[4] !== 19) throw new Error("slice boundary");
    const filled = await randomFill(move(bytes));
    if (filled.count !== 5 || !timingSafeEqual(filled, filled)) throw new Error("fill");
    if (randomInt(4, 5) !== 4 || randomInt(1) !== 0) throw new Error("random range");
    if (getHashes().count === 0 || getCiphers().count === 0) throw new Error("catalog");
    stdout().write("provider operations\n");
}
