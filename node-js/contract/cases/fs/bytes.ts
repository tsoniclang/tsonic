import { mkdtempSync, readFileSync, rmSync, RmOptions, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { stdout } from "node:process";

export function main(): void {
    const folder = mkdtempSync(join(tmpdir(), "case-"));
    try {
        const path = join(folder, "bytes.bin");
        const data: uint8[] = [uint8(0), uint8(1), uint8(2), uint8(255)];
        writeFileSync(path, data);
        const bytes = readFileSync(path);
        stdout().write(`${bytes.count}\n`);
        for (const byte of bytes) {
            stdout().write(`${byte}\n`);
        }
    } finally {
        let options = new RmOptions();
        options.recursive = true;
        rmSync(folder, options);
    }
}
