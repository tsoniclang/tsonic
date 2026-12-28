import { byteCount, toBytes } from "common:text";
import { randomBytes, randomFillSync, randomUUID } from "node:crypto";
import { stdout } from "node:process";

function isHexDigit(value: uint8): boolean {
    return (value >= 0x30 && value <= 0x39)
        || (value >= 0x41 && value <= 0x46)
        || (value >= 0x61 && value <= 0x66);
}

function checkUuid(text: string): void {
    const bytes = text.toBytes();
    if (bytes.len() !== 36) throw new Error("uuid length");
    let i: uint32 = 0;
    while (i < bytes.len()) {
        if (i === 8 || i === 13 || i === 18 || i === 23) {
            if (bytes[i] !== 0x2D) throw new Error("uuid hyphen");
        } else if (!isHexDigit(bytes[i])) {
            throw new Error("uuid digit");
        }
        i += 1;
    }
    if (bytes[14] !== 0x34) throw new Error("uuid version");
    const variant = bytes[19];
    if (variant !== 0x38 && variant !== 0x39 && variant !== 0x61 && variant !== 0x62) {
        throw new Error("uuid variant");
    }
}

export function main(): void {
    const bytes = randomBytes(16);
    stdout().write(`${bytes.len() === 16}\n`);
    let region: uint8[] = [];
    for (let i: uint32 = 0; i < 32; i += 1) region.push(0xA5);
    randomFillSync(region.slice(1, 31));
    if (region[0] !== 0xA5 || region[31] !== 0xA5) throw new Error("random slice");
    if (region.len() !== 32) throw new Error("random count");
    const id = randomUUID();
    checkUuid(id);
    stdout().write(`${id.byteCount() === 36}\n`);
    stdout().write(`${id.toBytes()[14] === 0x34}\n`);
}
