import { appendFileSync, mkdtempSync, readFileSync, rmSync, RmOptions, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { stdout } from "node:process";

export function main(): void {
    const folder = mkdtempSync(join(tmpdir(), "case-"));
    try {
        const path = join(folder, "append.txt");
        writeFileSync(path, "first");
        appendFileSync(path, "second");
        const text = readFileSync(path, "utf8");
        stdout().write(`${text}\n`);
    } finally {
        let options = new RmOptions();
        options.recursive = true;
        rmSync(folder, options);
    }
}
