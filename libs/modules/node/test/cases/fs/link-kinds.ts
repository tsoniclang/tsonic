import { startsWith } from "common:text";
import { cpSync, existsSync, lstatSync, mkdirSync, statSync, symlinkSync, writeFileSync, CopyOptions, Stats } from "node:fs";
import { symlink } from "node:fs/promises";
import { stdout } from "node:process";

function isInvalidArgumentValue(error: Error): boolean {
    return error.message.startsWith("ERR_INVALID_ARG_VALUE:");
}

function checkFileLink(path: string): void {
    const linkStats: Stats | null = lstatSync(path);
    if (linkStats === null) throw new Error("missing link stats");
    if (!linkStats.isSymbolicLink()) throw new Error("expected symbolic link");
    const targetStats: Stats | null = statSync(path);
    if (targetStats === null) throw new Error("missing target stats");
    if (!targetStats.isFile()) throw new Error("expected file target");
}

function checkDirLink(path: string): void {
    const linkStats: Stats | null = lstatSync(path);
    if (linkStats === null) throw new Error("missing link stats");
    if (!linkStats.isSymbolicLink()) throw new Error("expected symbolic link");
    const targetStats: Stats | null = statSync(path);
    if (targetStats === null) throw new Error("missing target stats");
    if (!targetStats.isDirectory()) throw new Error("expected directory target");
}

export async function main(): Task<void> {
    writeFileSync("item.txt", "payload");
    mkdirSync("folder");

    symlinkSync("folder", "sync-dir-link", "dir");
    checkDirLink("sync-dir-link");

    symlinkSync("folder", "sync-junction-link", "junction");
    checkDirLink("sync-junction-link");

    await symlink("item.txt", "async-file-link", "file");
    checkFileLink("async-file-link");

    await symlink("folder", "async-junction-link", "junction");
    checkDirLink("async-junction-link");

    let syncAbsentThrew = false;
    try {
        symlinkSync("folder", "absent-sync-link", "absent");
    } catch (error) {
        if (!isInvalidArgumentValue(error)) throw new Error("symlinkSync absent code");
        syncAbsentThrew = true;
    }
    if (!syncAbsentThrew) throw new Error("symlinkSync absent did not throw");
    if (existsSync("absent-sync-link")) throw new Error("absent sync link exists");

    let asyncAbsentThrew = false;
    try {
        await symlink("folder", "absent-async-link", "absent");
    } catch (error) {
        if (!isInvalidArgumentValue(error)) throw new Error("symlink absent code");
        asyncAbsentThrew = true;
    }
    if (!asyncAbsentThrew) throw new Error("symlink absent did not throw");
    if (existsSync("absent-async-link")) throw new Error("absent async link exists");

    let copyOptions = new CopyOptions();
    copyOptions.dereference = true;
    copyOptions.verbatimSymlinks = true;
    let copyThrew = false;
    try {
        cpSync("item.txt", "copy-dest.txt", copyOptions);
    } catch (error) {
        if (!isInvalidArgumentValue(error)) throw new Error("cpSync options code");
        copyThrew = true;
    }
    if (!copyThrew) throw new Error("cpSync options did not throw");
    if (existsSync("copy-dest.txt")) throw new Error("copy destination exists");

    stdout().write("link-kinds ok\n");
}
