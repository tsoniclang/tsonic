import { startsWith } from "common:text";
import { hkdfSync, pbkdf2Sync } from "node:crypto";
import { Buffer } from "node:buffer";
import { stdout } from "node:process";

export function main(): void {
    const password = Buffer.from("password");
    const salt = Buffer.from("salt");
    const pbkdf2Expected = "ae4d0c95af6b46d32d0adff928f06dd02a303f8ef3c251dfd6e2d85a95474c43";
    const pbkdf2SyncResult = pbkdf2Sync(password, salt, 2, 32, "sha256");
    const pbkdf2Vector = Buffer.from(pbkdf2Expected, "hex");
    if (!Buffer.equals(pbkdf2SyncResult, pbkdf2Vector)) {
        throw new Error("pbkdf2 parity");
    }
    stdout().write("pbkdf2 passed\n");

    const ikm: uint8[] = [11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11, 11];
    const hkdfSalt: uint8[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    const hkdfInfo: uint8[] = [0xf0, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8, 0xf9];
    const hkdfExpected = "3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf34007208d5b887185865";
    const hkdfSyncResult = hkdfSync("sha256", ikm, hkdfSalt, hkdfInfo, 42);
    const hkdfVector = Buffer.from(hkdfExpected, "hex");
    if (!Buffer.equals(hkdfSyncResult, hkdfVector)) {
        throw new Error("hkdf parity");
    }
    stdout().write("hkdf passed\n");
    invalidDigests();
}

function invalidDigests(): void {
    try {
        const p = Buffer.from("p");
        const s = Buffer.from("s");
        const unused = pbkdf2Sync(p, s, 2, 32, "invalid-digest");
        throw new Error("invalid digest accepted");
    } catch (error) {
        if (error.message === "invalid digest accepted") throw move(error);
        if (!error.message.startsWith("ERR_CRYPTO_INVALID_DIGEST")) throw move(error);
        stdout().write("sync error\n");
    }
}
