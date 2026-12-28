import { startsWith } from "common:text";
import { existsSync, lstatSync, mkdtempSync, rmSync, statSync, symlinkSync, RmOptions } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { stdout } from "node:process";

export function main(): void {
    const root = mkdtempSync(join(tmpdir(), "case-"));
    try {
        const link = join(root, "link.txt");
        symlinkSync(join(root, "missing.txt"), link);
        const exists = existsSync(link);
        const isLink = lstatSync(link).isSymbolicLink();
        stdout().write(`exists ${exists} link ${isLink}\n`);
        try {
            statSync(link);
            stdout().write("stat works\n");
        } catch (error) {
            const missing = error.message.startsWith("ENOENT: ");
            stdout().write(`stat missing ${missing}\n`);
        }
    } finally {
        let cleanup = new RmOptions();
        cleanup.recursive = true;
        cleanup.force = true;
        rmSync(root, cleanup);
    }
}
