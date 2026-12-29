import { toUppercase } from "../text";
import { HashAlgorithmName, HKDF, Rfc2898DeriveBytes } from "System.Security.Cryptography";
import { checkHkdf, checkPbkdf2 } from "./limits";
import { hkdf as commonHkdf, pbkdf2 as commonPbkdf2 } from "./rounds";

export function hkdf(name: string, key: Slice<uint8>, salt: Slice<uint8>, info: Slice<uint8>, length: uint32): uint8[] {
    checkHkdf(name, info, length);
    if (length === 0) {
        return [];
    }
    if (name === "md5" || key.len() === 0) {
        return commonHkdf(name, key, salt, info, length);
    }
    let output: uint8[] = [];
    output.reserve(length);
    while (output.len() < length) {
        output.push(0);
    }
    HKDF.DeriveKey(new HashAlgorithmName(name.toUppercase()), key, output.slice(0, length), salt, info);
    return move(output);
}

export function pbkdf2(
    name: string,
    password: Slice<uint8>,
    salt: Slice<uint8>,
    iterations: uint32,
    length: uint32,
): uint8[] {
    checkPbkdf2(name, iterations, length);
    if (name === "md5") {
        return commonPbkdf2(name, password, salt, iterations, length);
    }
    if (length === 0) {
        return [];
    }
    return Rfc2898DeriveBytes.Pbkdf2(
        password,
        salt,
        int32(iterations),
        new HashAlgorithmName(name.toUppercase()),
        int32(length),
    ).toList();
}
