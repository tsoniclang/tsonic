import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { RmOptions, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const folder = await mkdtemp(join(tmpdir(), "case-"));
    try {
        const path = join(folder, "text.txt");
        await writeFile(path, "héllo wörld");
        const first = await readFile(path, "utf8");
        stdout().write(`${first}\n`);
        await writeFile(path, "second: 世界");
        const second = await readFile(path, "utf8");
        stdout().write(`${second}\n`);
    } finally {
        let options = new RmOptions();
        options.recursive = true;
        rmSync(folder, options);
    }
}
