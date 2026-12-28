import { randomBytes, randomUUID } from "node:crypto";
import { stdout } from "node:process";

export function main(): void {
    const bytes = randomBytes(16);
    stdout().write(`${bytes.count === 16}\n`);
    const id = randomUUID();
    const other = randomUUID();
    stdout().write(`${id.compare("") > 0}\n`);
    stdout().write(`${id !== other}\n`);
}
