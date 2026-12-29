import { byteCount } from "common:text";
import {
    Hash,
    Hmac,
    createHash,
    createHmac,
    getHashes,
    hash,
    hkdfSync,
    pbkdf2Sync,
    randomBytes,
    randomFill,
    randomFillSync,
    randomInt,
    randomUUID,
    timingSafeEqual,
} from "node:crypto";

export function main(): void {
    const id = randomUUID();
    const bytes = randomBytes(16);
    if (id.byteCount() !== 36 || bytes.len() !== 16) {
        throw new Error("random");
    }
}

// The checker validates these calls without executing host operations.

function checkHashUpdate(subject: mut<Hash>, data: string): void {
    subject.update(data);
}
function checkHashDigest(subject: mut<Hash>): void {
    subject.digest();
}
function checkHashCopy(subject: Hash): void {
    subject.copy();
}
function checkHmacUpdate(subject: mut<Hmac>, data: string): void {
    subject.update(data);
}
function checkHmacDigest(subject: mut<Hmac>): void {
    subject.digest();
}
function checkCreateHash(algorithm: string): void {
    createHash(algorithm);
}
function checkCreateHmac(algorithm: string, key: Slice<uint8>): void {
    createHmac(algorithm, key);
}
function checkGetHashes(): void {
    getHashes();
}
function checkHash(algorithm: string, data: string): void {
    hash(algorithm, data);
}

function checkHkdfSync(
    digest: string,
    key: Slice<uint8>,
    salt: Slice<uint8>,
    info: Slice<uint8>,
    length: uint32,
): void {
    hkdfSync(digest, key, salt, info, length);
}

function checkPbkdf2Sync(
    password: Slice<uint8>,
    salt: Slice<uint8>,
    iterations: uint32,
    keylen: uint32,
    digest: string,
): void {
    pbkdf2Sync(password, salt, iterations, keylen, digest);
}

function checkRandomBytes(count: uint32): void {
    randomBytes(count);
}
function checkRandomFill(buffer: owned<uint8[]>): void {
    randomFill(move(buffer));
}
function checkRandomFillSync(buffer: mut<Slice<uint8>>): void {
    randomFillSync(buffer);
}
function checkRandomInt(max: uint32): void {
    randomInt(max);
}
function checkRandomUUID(): void {
    randomUUID();
}
function checkTimingSafeEqual(a: Slice<uint8>, b: Slice<uint8>): void {
    timingSafeEqual(a, b);
}
