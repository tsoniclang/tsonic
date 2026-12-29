import { mkdirSync, mkdtempSync, rmSync, RmOptions, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { stdout } from "node:process";

export function main(): void {
    const root = mkdtempSync(join(tmpdir(), "case-"));
    try {
        const folder = join(root, "folder");
        mkdirSync(folder);
        writeFileSync(join(folder, "file.txt"), "x");
        try {
            rmSync(folder);
            stdout().write("not thrown\n");
        } catch (error) {
            stdout().write("true\n");
        }
    } finally {
        let cleanup = new RmOptions();
        cleanup.recursive = true;
        cleanup.force = true;
        rmSync(root, cleanup);
    }
}
