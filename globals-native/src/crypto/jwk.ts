import { decodeText } from "../text/base64";
import { Jwk } from "./model";
import { failInvalid } from "./validation";

function isSigning(name: string): boolean {
    return name === "HMAC" || name === "RSA-PSS" || name === "ECDSA" || name === "Ed25519";
}

export function algorithmName(name: string, hash: string | null, length: int32 | null): string | null {
    if (name.startsWith("AES-") && length !== null) return "A" + `${length}` + name.replaceAll("AES-", "");
    if (name === "Ed25519") return "Ed25519";
    if (hash === null) return null;
    const bits = hash.replaceAll("SHA-", "");
    if (name === "HMAC") return "HS" + bits;
    if (name === "RSA-PSS") return "PS" + bits;
    if (name === "RSA-OAEP") return bits === "1" ? name : name + "-" + bits;
    return null;
}

function verifyOperations(ops: Slice<string>, usages: Slice<string>): void {
    let found = new Set<string>();
    for (const operation of ops) {
        if (found.has(operation)) failInvalid("Duplicate key_ops entry");
        found.add(operation);
    }
    for (const usage of usages) {
        if (!found.has(usage)) failInvalid("Missing JWK usage");
    }
}

export function validateJwk(jwk: Jwk, name: string, alg: string | null, extractable: boolean, usages: Slice<string>): void {
    const ext = jwk.ext;
    if (ext !== null && !ext && extractable) failInvalid("JWK disallows extraction");
    const use = jwk.use;
    if (use !== null && usages.count > 0 && use !== (isSigning(name) ? "sig" : "enc")) {
        failInvalid("Invalid JWK use");
    }
    if (jwk.key_ops !== null) verifyOperations(jwk.key_ops, usages);
    const actual = jwk.alg;
    if (actual !== null && alg !== null && actual !== alg) failInvalid("Invalid JWK algorithm");
}

export function member(value: string | null): uint8[] {
    if (value === null) failInvalid("DataError. Missing JWK field");
    const data = decodeText(value, true);
    if (data === null) failInvalid("DataError. Invalid Base64url in JWK");
    return move(data);
}

function required(value: string | null): string {
    if (value === null) failInvalid("Missing JWK field");
    return value;
}

export function fieldsOf(jwk: Jwk): string[] {
    if (jwk.kty === "RSA") {
        const n = required(jwk.n);
        const e = required(jwk.e);
        if (jwk.d === null) return [n, e];
        return [n, e, required(jwk.d), required(jwk.p), required(jwk.q),
            required(jwk.dp), required(jwk.dq), required(jwk.qi)];
    }
    if (jwk.crv === null) failInvalid("Missing JWK curve");
    const x = required(jwk.x);
    if (jwk.kty === "EC") {
        const y = required(jwk.y);
        if (jwk.d === null) return [x, y];
        return [x, y, required(jwk.d)];
    }
    if (jwk.d === null) return [x];
    return [x, required(jwk.d)];
}

export function recordOf(name: string, curve: string | null, fields: Slice<string>): Jwk {
    if (name === "RSA-PSS" || name === "RSA-OAEP") {
        let result = new Jwk("RSA");
        result.n = fields[0];
        result.e = fields[1];
        if (fields.count === 8) {
            result.d = fields[2];
            result.p = fields[3];
            result.q = fields[4];
            result.dp = fields[5];
            result.dq = fields[6];
            result.qi = fields[7];
        }
        return move(result);
    }
    if (curve !== null) {
        let result = new Jwk("EC");
        result.crv = curve;
        result.x = fields[0];
        result.y = fields[1];
        if (fields.count === 3) result.d = fields[2];
        return move(result);
    }
    if (name === "Ed25519" || name === "X25519") {
        let result = new Jwk("OKP");
        result.crv = name;
        result.x = fields[0];
        if (fields.count === 2) result.d = fields[1];
        return move(result);
    }
    let result = new Jwk("oct");
    result.k = fields[0];
    return move(result);
}
