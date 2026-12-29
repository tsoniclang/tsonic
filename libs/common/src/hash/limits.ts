import { size } from "./names";

export function checkHkdf(name: string, info: Slice<uint8>, length: uint32): void {
    if (info.len() > 1024 || length > 255 * size(name)) {
        throw new Error("ERR_OUT_OF_RANGE: HKDF length");
    }
}

export function checkPbkdf2(name: string, iterations: uint32, length: uint32): void {
    if (iterations === 0 || iterations > 2147483647 || length > 2147483647) {
        throw new Error("ERR_OUT_OF_RANGE: PBKDF2");
    }
    size(name);
}
