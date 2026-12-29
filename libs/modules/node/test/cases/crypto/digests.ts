import { join } from "common:text";
import { hash, createHash, getHashes } from "node:crypto";
import { stdout } from "node:process";

export function main(): void {
    const sha1 = hash("sha1", "abc");
    if (sha1 !== "a9993e364706816aba3e25717850c26c9cd0d89d") {
        throw new Error(`sha1 mismatch: ${sha1}`);
    }

    const sha384 = hash("sha384", "abc");
    if (sha384 !== "cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7") {
        throw new Error(`sha384 mismatch: ${sha384}`);
    }

    const sha512 = hash("sha512", "abc");
    if (sha512 !== "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f") {
        throw new Error(`sha512 mismatch: ${sha512}`);
    }

    if (hash("sHa256", "abc") !== hash("sha256", "abc")) throw new Error("case");
    let incremental = createHash("SHA256");
    incremental.update("abc");
    if (incremental.digest("hex") !== hash("sha256", "abc")) throw new Error("alias");
    const names = getHashes();
    if (names.join(",") !== "md5,sha1,sha256,sha384,sha512") throw new Error("digest catalog");
    stdout().write("digest ok\n");
}
