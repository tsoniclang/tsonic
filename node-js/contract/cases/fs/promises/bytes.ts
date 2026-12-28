import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { RmOptions, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const folder = await mkdtemp(join(tmpdir(), "case-"));
    try {
        const path = join(folder, "bytes.bin");
        let bytes: uint8[] = [0, 1, 2, 127, 128, 254, 255];
        await writeFile(path, move(bytes));
        const data = await readFile(path);
        stdout().write(`${data.count}\n`);
        for (let i: uint32 = 0; i < data.count; i += 1) {
            stdout().write(`${data[i]}\n`);
        }
    } finally {
        let options = new RmOptions();
        options.recursive = true;
        rmSync(folder, options);
    }
}
