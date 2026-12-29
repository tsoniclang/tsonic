import { lstatSync, mkdtempSync, rmSync, statSync, symlinkSync, writeFileSync, RmOptions } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { stdout } from "node:process";

export function main(): void {
    const root = mkdtempSync(join(tmpdir(), "case-"));
    try {
        const target = join(root, "target.txt");
        const link = join(root, "link.txt");
        writeFileSync(target, "x");
        symlinkSync(target, link);
        const linkStats = lstatSync(link);
        const targetStats = statSync(link);
        const linkIsLink = linkStats.isSymbolicLink();
        const targetIsLink = targetStats.isSymbolicLink();
        const targetIsFile = targetStats.isFile();
        stdout().write(`lstat ${linkIsLink} stat ${targetIsLink} file ${targetIsFile}\n`);
    } finally {
        let cleanup = new RmOptions();
        cleanup.recursive = true;
        cleanup.force = true;
        rmSync(root, cleanup);
    }
}
