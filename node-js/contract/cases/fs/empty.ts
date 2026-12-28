import { mkdtempSync, readFileSync, rmSync, RmOptions, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { stdout } from "node:process";

export function main(): void {
    const folder = mkdtempSync(join(tmpdir(), "case-"));
    try {
        const path = join(folder, "empty.txt");
        writeFileSync(path, "");
        const bytes = readFileSync(path);
        const info = statSync(path);
        stdout().write(`${bytes.count}\n${info.size}\n`);
    } finally {
        let options = new RmOptions();
        options.recursive = true;
        rmSync(folder, options);
    }
}
