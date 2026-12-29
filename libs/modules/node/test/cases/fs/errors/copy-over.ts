import { copyFileSync, mkdtempSync, readFileSync, rmSync, RmOptions, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { stdout } from "node:process";

export function main(): void {
    const folder = mkdtempSync(join(tmpdir(), "case-"));
    try {
        const from = join(folder, "from.txt");
        const to = join(folder, "to.txt");
        writeFileSync(from, "new");
        writeFileSync(to, "old");
        copyFileSync(from, to);
        const text = readFileSync(to, "utf8");
        stdout().write(`${text}\n`);
    } finally {
        let options = new RmOptions();
        options.recursive = true;
        rmSync(folder, options);
    }
}
