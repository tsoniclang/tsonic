import { randomUUID, randomBytes } from "node:crypto";

export function main(): void {
    const id = randomUUID();
    const bytes = randomBytes(16);
    if (id.byteCount !== 36 || bytes.count !== 16) throw new Error("random");
}
