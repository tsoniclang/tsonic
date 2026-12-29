import { toLowercase } from "../text";
export function names(): string[] {
    return ["md5", "sha1", "sha256", "sha384", "sha512"];
}

export function canonical(name: string): string {
    const lower = name.toLowercase();
    if (lower === "md5") {
        return "md5";
    }
    if (lower === "sha1" || lower === "sha-1") {
        return "sha1";
    }
    if (lower === "sha256" || lower === "sha-256") {
        return "sha256";
    }
    if (lower === "sha384" || lower === "sha-384") {
        return "sha384";
    }
    if (lower === "sha512" || lower === "sha-512") {
        return "sha512";
    }
    throw new Error("ERR_CRYPTO_INVALID_DIGEST: " + name);
}

export function size(name: string): uint32 {
    if (name === "md5") {
        return 16;
    }
    if (name === "sha1") {
        return 20;
    }
    if (name === "sha256") {
        return 32;
    }
    if (name === "sha384") {
        return 48;
    }
    if (name === "sha512") {
        return 64;
    }
    throw new Error("ERR_CRYPTO_INVALID_DIGEST: " + name);
}

export function blockSize(name: string): uint32 {
    return size(name) > 32 ? 128 : 64;
}
