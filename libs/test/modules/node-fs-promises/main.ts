import {
    access,
    appendFile,
    chmod,
    chown,
    copyFile,
    cp,
    glob,
    lchown,
    link,
    lstat,
    lutimes,
    mkdir,
    mkdtemp,
    open,
    opendir,
    readFile,
    readdir,
    readdirEntries,
    readlink,
    rename,
    rm,
    rmdir,
    stat,
    statfs,
    symlink,
    truncate,
    unlink,
    utimes,
    watch,
    writeFile,
} from "node:fs/promises";

export async function main(): Task<void> {
    await access("package.json");
    const bytes = await readFile("package.json");
    if (bytes.len() === 0) {
        throw new Error("read");
    }
}

// The checker validates these calls without executing host operations.

function checkAccess(path: string): void {
    access(path);
}
function checkAppendFile(path: string, data: string): void {
    appendFile(path, data);
}
function checkChmod(path: string, mode: uint32): void {
    chmod(path, mode);
}
function checkChown(path: string, uid: int32, gid: int32): void {
    chown(path, uid, gid);
}
function checkCopyFile(from: string, to: string): void {
    copyFile(from, to);
}
function checkCp(from: string, to: string): void {
    cp(from, to);
}
function checkGlob(pattern: string): void {
    glob(pattern);
}
function checkLchown(path: string, uid: int32, gid: int32): void {
    lchown(path, uid, gid);
}
function checkLink(existing: string, path: string): void {
    link(existing, path);
}
function checkLstat(path: string): void {
    lstat(path);
}

function checkLutimes(path: string, atimeSeconds: float64, mtimeSeconds: float64): void {
    lutimes(path, atimeSeconds, mtimeSeconds);
}

function checkMkdir(path: string): void {
    mkdir(path);
}
function checkMkdtemp(prefix: string): void {
    mkdtemp(prefix);
}
function checkOpen(path: string): void {
    open(path);
}
function checkOpendir(path: string): void {
    opendir(path);
}
function checkReadFile(path: string): void {
    readFile(path);
}
function checkReaddir(path: string): void {
    readdir(path);
}
function checkReaddirEntries(path: string): void {
    readdirEntries(path);
}
function checkReadlink(path: string): void {
    readlink(path);
}
function checkRename(from: string, to: string): void {
    rename(from, to);
}
function checkRm(path: string): void {
    rm(path);
}
function checkRmdir(path: string): void {
    rmdir(path);
}
function checkStat(path: string): void {
    stat(path);
}
function checkStatfs(path: string): void {
    statfs(path);
}
function checkSymlink(target: string, path: string): void {
    symlink(target, path);
}
function checkTruncate(path: string, length: int64): void {
    truncate(path, length);
}
function checkUnlink(path: string): void {
    unlink(path);
}

function checkUtimes(path: string, atimeSeconds: float64, mtimeSeconds: float64): void {
    utimes(path, atimeSeconds, mtimeSeconds);
}

function checkWatch(path: string): void {
    watch(path);
}
function checkWriteFile(path: string, data: string): void {
    writeFile(path, data);
}
