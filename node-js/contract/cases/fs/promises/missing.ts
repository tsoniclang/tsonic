import { mkdtemp, readFile, stat, unlink } from "node:fs/promises";
import { RmOptions, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const folder = await mkdtemp(join(tmpdir(), "case-"));
    try {
        const missing = join(folder, "missing.txt");
        try {
            await readFile(missing);
        } catch {
            stdout().write("error\n");
        }
        try {
            await stat(missing);
        } catch {
            stdout().write("error\n");
        }
        try {
            await unlink(missing);
        } catch {
            stdout().write("error\n");
        }
    } finally {
        let options = new RmOptions();
        options.recursive = true;
        rmSync(folder, options);
    }
}
