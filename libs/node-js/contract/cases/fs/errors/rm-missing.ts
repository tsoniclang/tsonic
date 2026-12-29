import { startsWith } from "common:text";
import { mkdtempSync, rmSync, RmOptions } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { stdout } from "node:process";

export function main(): void {
    const root = mkdtempSync(join(tmpdir(), "case-"));
    try {
        const missing = join(root, "missing");
        try {
            rmSync(missing);
            stdout().write("not thrown\n");
        } catch (error) {
            stdout().write(`without force ${error.message.startsWith("ENOENT")}\n`);
        }
        let options = new RmOptions();
        options.force = true;
        rmSync(missing, options);
        stdout().write("with force ok\n");
    } finally {
        let cleanup = new RmOptions();
        cleanup.recursive = true;
        cleanup.force = true;
        rmSync(root, cleanup);
    }
}
