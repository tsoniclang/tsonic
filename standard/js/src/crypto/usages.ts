import { failInvalid, checkUsages } from "./validation";

function permits(name: string, kind: string, usage: string): boolean {
    if (name === "AES-CBC" || name === "AES-CTR" || name === "AES-GCM") {
        return kind === "secret" && (usage === "encrypt" || usage === "decrypt" || usage === "wrapKey" || usage === "unwrapKey");
    }
    if (name === "AES-KW") {
        return kind === "secret" && (usage === "wrapKey" || usage === "unwrapKey");
    }
    if (name === "HMAC") {
        return kind === "secret" && (usage === "sign" || usage === "verify");
    }
    if (name === "RSA-OAEP") {
        return (kind === "public" && (usage === "encrypt" || usage === "wrapKey"))
            || (kind === "private" && (usage === "decrypt" || usage === "unwrapKey"));
    }
    if (name === "RSA-PSS" || name === "ECDSA" || name === "Ed25519") {
        return (kind === "public" && usage === "verify") || (kind === "private" && usage === "sign");
    }
    if (name === "ECDH" || name === "X25519") {
        return kind === "private" && (usage === "deriveKey" || usage === "deriveBits");
    }
    if (name === "HKDF" || name === "PBKDF2") {
        return kind === "secret" && (usage === "deriveKey" || usage === "deriveBits");
    }
    return false;
}

export function usagesFor(name: string, kind: string, usages: Slice<string>): void {
    checkUsages(usages);
    if (kind !== "public" && usages.count === 0) failInvalid("Private and secret keys require a usage");
    for (const usage of usages) {
        if (!permits(name, kind, usage)) failInvalid("Unsupported " + name + " key usage");
    }
}

export function splitUsages(name: string, usages: Slice<string>, kind: string): string[] {
    let result: string[] = [];
    for (const usage of usages) {
        if (permits(name, kind, usage)) result.add(usage);
        else if (!permits(name, "public", usage) && !permits(name, "private", usage)) {
            failInvalid("Unsupported " + name + " key usage");
        }
    }
    if (kind === "private" && result.count === 0) failInvalid("Private keys require a usage");
    return move(result);
}
