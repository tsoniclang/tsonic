import { toBytes } from "common:text";
import { normalizeEncoding } from "./buffer/encoding";
import { encodeText, decodeBytes } from "common:buffer";
import { Engine } from "common:hash/engine";
import { canonical, names } from "common:hash/names";
import { digest as calculate } from "common:hash/digest";
import { Mac } from "common:hash/mac";
import { hkdf, pbkdf2 } from "common:hash/derive";
import { timingSafeEqual as equal } from "common:hash/compare";
import { draw, fillRandom, integer, uuidText } from "./crypto/random";
import { HashHandle } from "./crypto/state";

export class Hash {
    private readonly handle: HashHandle;

    constructor(handle: owned<HashHandle>) {
        this.handle = move(handle);
    }

    update(this: mut<Hash>, data: string): Hash {
        return this.update(data.toBytes());
    }

    update(this: mut<Hash>, data: Slice<uint8>): Hash {
        this.handle.update(data);
        return new Hash(this.handle.clone());
    }

    update(this: mut<Hash>, data: string, encoding: string): Hash {
        return this.update(encodeText(data, normalizeEncoding(encoding)));
    }

    digest(this: mut<Hash>): uint8[] {
        return this.handle.digest();
    }

    digest(this: mut<Hash>, encoding: string): string {
        const format = normalizeEncoding(encoding);
        return decodeBytes(this.handle.digest(), format);
    }

    copy(): Hash {
        return new Hash(this.handle.snapshot());
    }
}

export class Hmac {
    private readonly handle: HashHandle;

    constructor(handle: owned<HashHandle>) {
        this.handle = move(handle);
    }

    update(this: mut<Hmac>, data: string): Hmac {
        return this.update(data.toBytes());
    }

    update(this: mut<Hmac>, data: Slice<uint8>): Hmac {
        this.handle.update(data);
        return new Hmac(this.handle.clone());
    }

    update(this: mut<Hmac>, data: string, encoding: string): Hmac {
        return this.update(encodeText(data, normalizeEncoding(encoding)));
    }

    digest(this: mut<Hmac>): uint8[] {
        return this.handle.digest();
    }

    digest(this: mut<Hmac>, encoding: string): string {
        const format = normalizeEncoding(encoding);
        return decodeBytes(this.handle.digest(), format);
    }
}

export function hash(algorithm: string, data: string): string {
    return hash(algorithm, data.toBytes());
}

export function hash(algorithm: string, data: Slice<uint8>): string {
    return decodeBytes(calculate(canonical(algorithm), data), "hex");
}

export function createHash(algorithm: string): Hash {
    return new Hash(new HashHandle(new Engine(canonical(algorithm)), null));
}

export function createHmac(algorithm: string, key: Slice<uint8>): Hmac {
    const mac = new Mac(canonical(algorithm), key);
    const engine = mac.start();
    return new Hmac(new HashHandle(move(engine), move(mac)));
}

export function getHashes(): string[] {
    return names();
}

export function timingSafeEqual(a: Slice<uint8>, b: Slice<uint8>): boolean {
    return equal(a, b);
}

export function hkdfSync(
    digest: string,
    key: Slice<uint8>,
    salt: Slice<uint8>,
    info: Slice<uint8>,
    length: uint32,
): uint8[] {
    return hkdf(canonical(digest), key, salt, info, length);
}

export function pbkdf2Sync(
    password: Slice<uint8>,
    salt: Slice<uint8>,
    iterations: uint32,
    keylen: uint32,
    digest: string,
): uint8[] {
    return pbkdf2(canonical(digest), password, salt, iterations, keylen);
}

function checkSize(count: uint32): void {
    if (count > 2147483647) {
        throw new Error("ERR_OUT_OF_RANGE: random byte length");
    }
}

export function randomBytes(count: uint32): uint8[] {
    checkSize(count);
    return draw(count);
}

export function randomFillSync(buffer: mut<Slice<uint8>>): void {
    checkSize(buffer.len());
    fillRandom(buffer);
}

export async function randomFill(buffer: owned<uint8[]>): Task<uint8[]> {
    let bytes = move(buffer);
    randomFillSync(bytes);
    return move(bytes);
}

export function randomUUID(): string {
    return uuidText();
}

export function randomInt(max: uint32): uint32 {
    return randomInt(0, max);
}

export function randomInt(min: uint32, max: uint32): uint32 {
    if (min >= max) {
        throw new Error("ERR_OUT_OF_RANGE: empty random range");
    }
    return integer(min, max);
}
