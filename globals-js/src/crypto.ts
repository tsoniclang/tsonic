import { digest as calculate } from "common:hash/digest";
import { fillRandom, uuidText } from "./crypto/random";

function webDigest(algorithm: string): string {
    const name = algorithm.lower();
    if (name === "sha-1") return "sha1";
    if (name === "sha-256") return "sha256";
    if (name === "sha-384") return "sha384";
    if (name === "sha-512") return "sha512";
    throw new Error("ERR_INVALID_ARG_VALUE: digest hash is not supported");
}

export class SubtleCrypto {
    async digest(algorithm: string, data: owned<uint8[]>): Task<uint8[]> {
        return calculate(webDigest(algorithm), data);
    }
}

export class crypto {
    private constructor() {}

    static subtle(): SubtleCrypto { return new SubtleCrypto(); }

    static getRandomValues(bytes: mut<Slice<uint8>>): void {
        if (bytes.count > 65536) throw new Error("ERR_INVALID_ARG_VALUE: The byte length must not exceed 65536");
        fillRandom(bytes);
    }

    static randomUUID(): string { return uuidText(); }
}
