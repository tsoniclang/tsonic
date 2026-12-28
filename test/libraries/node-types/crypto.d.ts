export class Hash {
    update(data: string | Uint8Array): this;
    digest(encoding: "hex" | "base64"): string;
}
export class Hmac {
    update(data: string | Uint8Array): this;
    digest(encoding: "hex" | "base64"): string;
}
export function createHash(algorithm: string): Hash;
export function hash(algorithm: string, data: string | Uint8Array, options?: "hex" | "base64"): string;
export function randomBytes(size: number): Uint8Array;
export function randomUUID(): string;
export function getHashes(): string[];
export function createHmac(algorithm: string, key: string | Uint8Array): Hmac;
export function scryptSync(password: string | Uint8Array, salt: string | Uint8Array, keylen: number): Uint8Array;
