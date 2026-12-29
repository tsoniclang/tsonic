import { startsWith } from "common:text";
import { createHash, createHmac, hash, hkdfSync, pbkdf2Sync, randomInt, timingSafeEqual } from "node:crypto";
import { stdout } from "node:process";

function algorithms(): void {
    const bytes: uint8[] = [1];
    try { hash("invalid", bytes); throw new Error("accepted hash"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_INVALID_DIGEST:")) throw move(error); }
    try { createHmac("invalid", bytes); throw new Error("accepted createHmac"); }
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

function limits(): void {
    const bytes: uint8[] = [1];
    const empty: uint8[] = [];
    try { randomInt(4, 4); throw new Error("empty range"); }
    catch (error) { if (!error.message.startsWith("ERR_OUT_OF_RANGE:")) throw move(error); }
    try { hkdfSync("sha256", bytes, bytes, bytes, 8161); throw new Error("HKDF length"); }
    catch (error) { if (!error.message.startsWith("ERR_OUT_OF_RANGE:")) throw move(error); }
    try { pbkdf2Sync(bytes, bytes, 0, 8, "sha1"); throw new Error("zero iterations"); }
    catch (error) { if (!error.message.startsWith("ERR_OUT_OF_RANGE:")) throw move(error); }
    try { timingSafeEqual(bytes, empty); throw new Error("different lengths"); }
    catch (error) { if (!error.message.startsWith("ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH:")) throw move(error); }
}

export function main(): void {
    algorithms();
    states();
    limits();
    stdout().write("provider failures\n");
}
