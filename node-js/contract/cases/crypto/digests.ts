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

    const sha3_224 = hash("sha3-224", "abc");
    if (sha3_224 !== "e642824c3f8cf24ad09234ee7d3c766fc9a3a5168d0c94ad73b46fdf") {
        throw new Error(`sha3-224 mismatch: ${sha3_224}`);
    }

    const sha3_384 = hash("sha3-384", "abc");
    if (sha3_384 !== "ec01498288516fc926459f58e2c6ad8df9b473cb0fc08c2596da7cf0e49be4b298d88cea927ac7f539f1edf228376d25") {
        throw new Error(`sha3-384 mismatch: ${sha3_384}`);
    }

    const sha3_512 = hash("sha3-512", "abc");
    if (sha3_512 !== "b751850b1a57168a5693cd924b6b096e08f621827444f70d884f5d0240d2712e10e116e9192af3c91a7ec57647e3934057340b4cf408d5a56592f8274eec53f0") {
        throw new Error(`sha3-512 mismatch: ${sha3_512}`);
    }

    if (hash("sHa256", "abc") !== hash("sha256", "abc")) throw new Error("case");
    let incremental = createHash("SHA256");
    incremental.update("abc");
    if (incremental.digest("hex") !== hash("sha256", "abc")) throw new Error("alias");
    const names = getHashes();
    for (const name of names) {
        if (name === "sha224" && hash(name, "abc") !== "23097d223405d8228642a477bda255b32aadbce4bda0b3f7e36c9da7") {
            throw new Error("provider extension");
        }
    }
    stdout().write("digest ok\n");
}
