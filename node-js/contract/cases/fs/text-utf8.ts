import { mkdtempSync, readFileSync, rmSync, RmOptions, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { stdout } from "node:process";

export function main(): void {
    const folder = mkdtempSync(join(tmpdir(), "case-"));
    try {
        const path = join(folder, "text.txt");
        writeFileSync(path, "café 😀");
        const text = readFileSync(path, "utf8");
        const info = statSync(path);
        stdout().write(`${text}\n${info.size}\n`);
    } finally {
        let options = new RmOptions();
        options.recursive = true;
        rmSync(folder, options);
    }
}
