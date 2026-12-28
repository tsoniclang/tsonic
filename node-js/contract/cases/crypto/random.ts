import { randomBytes, randomUUID } from "node:crypto";
import { stdout } from "node:process";

export function main(): void {
    const bytes = randomBytes(16);
    stdout().write(`${bytes.count === 16}\n`);
    const id = randomUUID();
    stdout().write(`${id.byteCount === 36}\n`);
    stdout().write(`${id.toBytes()[14] === 0x34}\n`);
}
