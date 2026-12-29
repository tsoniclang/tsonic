import { size } from "./names";
import { MD5, SHA1, SHA256, SHA384, SHA512 } from "System.Security.Cryptography";

export function digest(name: string, data: Slice<uint8>): uint8[] {
    size(name);
    if (name === "sha256") {
        return SHA256.HashData(data).toList();
    }
    if (name === "sha384") {
        return SHA384.HashData(data).toList();
    }
    if (name === "sha512") {
        return SHA512.HashData(data).toList();
    }
    if (name === "sha1") {
        return SHA1.HashData(data).toList();
    }
    return MD5.HashData(data).toList();
}
