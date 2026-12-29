import { startsWith } from "common:text";
import { createHash, createHmac, hash } from "node:crypto";
import { stdout } from "node:process";

export function main(): void {
    let hasher = createHash("sha256");
    hasher.update("a");
    const suffix: uint8[] = [98, 99];
    hasher.update(suffix);
    const incremental = hasher.digest("hex");
    const expected = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    if (incremental !== expected) throw new Error("incremental sha256");
    if (hash("sha256", "abc") !== expected) throw new Error("one shot sha256");
    stdout().write("sha256 " + incremental + "\n");

    const key: uint8[] = [11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11];
    let hmac = createHmac("sha256", key);
    hmac.update("Hi ");
    const tail: uint8[] = [84, 104, 101, 114, 101];
    hmac.update(tail);
    const mac = hmac.digest("hex");
    const expectedMac = "b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7";
    if (mac !== expectedMac) throw new Error("incremental hmac");
    stdout().write("hmac " + mac + "\n");

    try {
        const unused = createHash("not-a-digest");
        throw new Error("invalid algorithm accepted");
    } catch (error) {
        if (error.message === "invalid algorithm accepted") throw move(error);
        if (!error.message.startsWith("ERR_CRYPTO_INVALID_DIGEST")) throw move(error);
        stdout().write("invalid algorithm\n");
    }

    let closed = createHash("sha256");
    closed.update("abc");
    if (closed.digest("hex") !== expected) throw new Error("digest");
    try {
        const again = closed.digest("hex");
        throw new Error("second digest accepted " + again);
    } catch (error) {
        if (error.message.startsWith("second digest accepted")) throw move(error);
        stdout().write("second digest rejected\n");
    }
}
