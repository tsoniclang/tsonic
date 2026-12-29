import { hkdf as expand, pbkdf2 as derive } from "./rounds";

export function hkdf(name: string, key: Slice<uint8>, salt: Slice<uint8>, info: Slice<uint8>, length: uint32): uint8[] {
    return expand(name, key, salt, info, length);
}

export function pbkdf2(
    name: string,
    password: Slice<uint8>,
    salt: Slice<uint8>,
    iterations: uint32,
    length: uint32,
): uint8[] {
    return derive(name, password, salt, iterations, length);
}
