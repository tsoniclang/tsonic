import { createHash, createHmac, hkdfSync, pbkdf2Sync, timingSafeEqual } from "crypto";
import { Buffer } from "buffer";

export function equal(a: Slice<uint8>, b: Slice<uint8>): boolean {
    return timingSafeEqual(a, b);
}

export function digest(name: string, data: Slice<uint8>): uint8[] {
    const state = createHash(name);
    state.update(data);
    return state.digest();
}

export function mac(name: string, key: Slice<uint8>, data: Slice<uint8>): uint8[] {
    const state = createHmac(name, key);
    state.update(data);
    return state.digest();
}

export function hkdf(name: string, key: Slice<uint8>, salt: Slice<uint8>, info: Slice<uint8>, length: uint32): uint8[] {
    return Buffer.from(hkdfSync(name, key, salt, info, float64(length)));
}

export function pbkdf2(
    name: string,
    password: Slice<uint8>,
    salt: Slice<uint8>,
    iterations: uint32,
    length: uint32,
): uint8[] {
    return pbkdf2Sync(password, salt, float64(iterations), float64(length), name);
}
