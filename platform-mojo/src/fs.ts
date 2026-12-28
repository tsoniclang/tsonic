declare function mkdir(path: string, mode: int64): void;
declare function unlink(path: string): void;
declare function rmdir(path: string): void;
declare function symlink(target: string, path: string): void;
declare function link(target: string, path: string): void;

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
    statNumbers, readLink, accessPath, changeMode, changeOwner, changeTimes, fileSystemNumbers,
    directoryEntries, rename, removeTree, open, statFile, truncateOpen, syncFile
} from "service:fs";
export type { Entries } from "service:fs";
