import { size } from "./names";
import { HMACMD5, HMACSHA1, HMACSHA256, HMACSHA384, HMACSHA512 } from "System.Security.Cryptography";

export { Mac } from "./keyed";

export function mac(name: string, key: Slice<uint8>, data: Slice<uint8>): uint8[] {
    size(name);
    if (name === "sha256") {
        return HMACSHA256.HashData(key, data).toList();
    }
    if (name === "sha384") {
        return HMACSHA384.HashData(key, data).toList();
    }
    if (name === "sha512") {
        return HMACSHA512.HashData(key, data).toList();
    }
    if (name === "sha1") {
        return HMACSHA1.HashData(key, data).toList();
    }
    return HMACMD5.HashData(key, data).toList();
}
