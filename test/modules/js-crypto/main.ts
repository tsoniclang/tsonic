import { crypto } from "js:crypto";

export async function main(): Task<void> {
    const subtle = crypto.subtle();
    const bytes = await subtle.digest("SHA-256", "abc".toBytes());
    if (bytes.count !== 32 || bytes[0] !== 186 || bytes[31] !== 173) throw new Error("digest");
}
