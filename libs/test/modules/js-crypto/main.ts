import { toBytes } from "common:text";
import { SubtleCrypto, crypto } from "js:crypto";

export async function main(): Task<void> {
    const subtle = crypto.subtle();
    const bytes = await subtle.digest("SHA-256", "abc".toBytes());
    if (bytes.len() !== 32 || bytes[0] !== 186 || bytes[31] !== 173) {
        throw new Error("digest");
    }
}

// The checker validates these calls without executing host operations.

function checkSubtleCryptoDigest(subject: SubtleCrypto, algorithm: string, data: owned<uint8[]>): void {
    subject.digest(algorithm, move(data));
}

function checkCryptoSubtle(): void {
    crypto.subtle();
}
