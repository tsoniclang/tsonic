import { existsSync, mkdtempSync, renameSync, rmSync, writeFileSync, RmOptions } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { stdout } from "node:process";

export function main(): void {
    const root = mkdtempSync(join(tmpdir(), "case-"));
    try {
        const from = join(root, "old.txt");
        const to = join(root, "new.txt");
        writeFileSync(from, "hello");
        renameSync(from, to);
        stdout().write(`old ${existsSync(from)} new ${existsSync(to)}\n`);
    } finally {
        let cleanup = new RmOptions();
        cleanup.recursive = true;
        cleanup.force = true;
        rmSync(root, cleanup);
    }
}
