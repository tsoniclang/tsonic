import { startsWith } from "common:text";
import { hash } from "node:crypto";
import { stdout } from "node:process";

export function main(): void {
    let bytes: uint8[] = [97, 98, 99];
    const value = hash("sha256", bytes);
    const framed: uint8[] = [0, 97, 98, 99, 0];
    if (hash("sha256", framed.slice(1, 4)) !== value) throw new Error("slice boundaries");
    if (hash("sha256", framed.slice(1, 1)) !== hash("sha256", "")) throw new Error("empty slice");
    let rejected = false;
    try { hash("unknown-digest", framed.slice(1, 4)); }
    catch (error) { rejected = error.message.startsWith("ERR_CRYPTO_INVALID_DIGEST:"); }
    if (!rejected) throw new Error("digest failure");
    stdout().write(`${value}\n`);
}
