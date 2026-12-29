import { lstatSync, mkdirSync, mkdtempSync, rmSync, statSync, symlinkSync, writeFileSync, RmOptions, Stats } from "node:fs";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { stdout } from "node:process";

function show(name: string, stats: Stats): void {
    const file = stats.isFile();
    const folder = stats.isDirectory();
    const link = stats.isSymbolicLink();
    stdout().write(`${name}: file ${file} folder ${folder} link ${link}\n`);
}

function same(first: Stats, second: Stats): boolean {
    return first.size === second.size && first.mtimeMs === second.mtimeMs && first.isFile() === second.isFile()
        && first.isDirectory() === second.isDirectory() && first.isSymbolicLink() === second.isSymbolicLink();
}

async function compare(path: string): Task<void> {
    const found = statSync(path);
    const own = lstatSync(path);
    const later = await stat(path);
    show("stat", found);
    show("lstat", own);
    const both = same(found, later);
    stdout().write(`stat of both modules ${both}\n`);
}

export async function main(): Task<void> {
    const root = mkdtempSync(join(tmpdir(), "case-"));
    try {
        const file = join(root, "file.txt");
        const folder = join(root, "folder");
        const link = join(root, "link.txt");
        writeFileSync(file, "four");
        mkdirSync(folder);
        symlinkSync(file, link);
        await compare(file);
        await compare(folder);
        await compare(link);
        const size = statSync(link).size;
        stdout().write(`size ${size}\n`);
    } finally {
        let cleanup = new RmOptions();
        cleanup.recursive = true;
        cleanup.force = true;
        rmSync(root, cleanup);
    }
}
