import { checkHkdf, checkPbkdf2 } from "./limits";
import { hkdf as extractExpand, pbkdf2 as derive } from "platform:hash";

export function hkdf(name: string, key: Slice<uint8>, salt: Slice<uint8>, info: Slice<uint8>, length: uint32): uint8[] {
    checkHkdf(name, info, length);
    if (length === 0) {
        return [];
    }
    return extractExpand(name, key, salt, info, length);
}

export function pbkdf2(
    name: string,
    password: Slice<uint8>,
    salt: Slice<uint8>,
    iterations: uint32,
    length: uint32,
): uint8[] {
    checkPbkdf2(name, iterations, length);
    if (length === 0) {
        return [];
    }
    return derive(name, password, salt, iterations, length);
}
