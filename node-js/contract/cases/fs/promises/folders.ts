import { copyFile, mkdir, mkdtemp, readFile, readdir, rename, rm, stat, unlink, writeFile } from "node:fs/promises";
import { existsSync, MakeDirectoryOptions, RmOptions, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const folder = await mkdtemp(join(tmpdir(), "case-"));
    try {
        const simple = join(folder, "simple");
        await mkdir(simple);

        const deep = join(folder, "nested", "deep");
        let mkdirOptions = new MakeDirectoryOptions();
        mkdirOptions.recursive = true;
        await mkdir(deep, mkdirOptions);

        const listing = join(folder, "listing");
        await mkdir(listing);
        const listedFile = join(listing, "entry.txt");
        await writeFile(listedFile, "entry");
        const entries = await readdir(listing);
        stdout().write(`${entries.count}\n`);
        stdout().write(`${entries[0]}\n`);

        const original = join(folder, "original.txt");
        await writeFile(original, "content");
        const renamed = join(folder, "renamed.txt");
        await rename(original, renamed);
        const fileInfo = await stat(renamed);
        stdout().write(`${fileInfo.isFile()}\n`);
        stdout().write(`${fileInfo.isDirectory()}\n`);
        stdout().write(`${fileInfo.size}\n`);

        const copied = join(folder, "copied.txt");
        await copyFile(renamed, copied);
        const copiedText = await readFile(copied, "utf8");
        stdout().write(`${copiedText}\n`);

        const dirInfo = await stat(deep);
        stdout().write(`${dirInfo.isDirectory()}\n`);

        await unlink(copied);
        let removeOptions = new RmOptions();
        removeOptions.recursive = true;
        await rm(listing, removeOptions);
        stdout().write(`${existsSync(listing)}\n`);
    } finally {
        let options = new RmOptions();
        options.recursive = true;
        rmSync(folder, options);
    }
}
