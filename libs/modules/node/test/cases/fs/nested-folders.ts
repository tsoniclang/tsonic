import { existsSync, mkdirSync, mkdtempSync, rmSync, MakeDirectoryOptions, RmOptions } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { stdout } from "node:process";

export function main(): void {
    const root = mkdtempSync(join(tmpdir(), "case-"));
    try {
        const nested = join(root, "a", "b", "c");
        let options = new MakeDirectoryOptions();
        options.recursive = true;
        mkdirSync(nested, options);
        stdout().write(`exists ${existsSync(nested)}\n`);
    } finally {
        let cleanup = new RmOptions();
        cleanup.recursive = true;
        cleanup.force = true;
        rmSync(root, cleanup);
    }
}
