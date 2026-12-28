import { lstat, stat } from "std.os";

declare function mkdir(path: string, mode: int64): void;
declare function unlink(path: string): void;
declare function rmdir(path: string): void;
declare function symlink(target: string, path: string): void;
declare function link(target: string, path: string): void;

export function statNumbers(path: string, follow: boolean): int64[8] {
    const info = follow ? stat(path) : lstat(path);
    return [
        info.st_mode, info.st_size, info.st_mtimespec.tv_sec, info.st_mtimespec.tv_nsec,
        info.st_dev, info.st_ino, info.st_atimespec.tv_sec, info.st_atimespec.tv_nsec
    ];
}

export function createDirectory(path: string, mode: uint32): void {
    mkdir(path, int64(mode));
}

export function removeFile(path: string): void { unlink(path); }
export function removeFolder(path: string): void { rmdir(path); }

export function createLink(target: string, path: string, symbolic: boolean): void {
    if (symbolic) symlink(target, path);
    else link(target, path);
}

export {
    readLink, accessPath, changeMode, changeOwner, changeTimes, fileSystemNumbers,
    directoryEntries, rename, removeTree, open, statFile, truncateOpen, syncFile
} from "service:fs";
export type { Entries } from "service:fs";
