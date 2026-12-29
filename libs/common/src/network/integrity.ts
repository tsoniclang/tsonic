import { digest } from "../hash/digest";

export function integrityDigest(bytes: Slice<uint8>, bits: int32): uint8[] {
    if (bits === 256) {
        return digest("sha256", bytes);
    }
    if (bits === 384) {
        return digest("sha384", bytes);
    }
    if (bits === 512) {
        return digest("sha512", bytes);
    }
    throw new Error("Unknown fetch integrity algorithm");
}
