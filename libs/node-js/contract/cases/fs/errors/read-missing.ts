import { startsWith } from "common:text";
import { mkdtempSync, readFileSync, rmSync, RmOptions } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { stdout } from "node:process";

export function main(): void {
    const root = mkdtempSync(join(tmpdir(), "case-"));
    try {
        const missing = join(root, "missing.txt");
        try {
            readFileSync(missing);
            stdout().write("not thrown\n");
        } catch (error) {
            stdout().write(`read missing ${error.message.startsWith("ENOENT")}\n`);
        }
    } finally {
        let cleanup = new RmOptions();
        cleanup.recursive = true;
        cleanup.force = true;
        rmSync(root, cleanup);
    }
}
