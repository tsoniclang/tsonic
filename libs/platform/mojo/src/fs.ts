import { unsafe } from "lang:unsafe";
import { mkdir, unlink, rmdir, symlink, link } from "std.os";

export function createDirectory(path: string, mode: uint32): void {
    unsafe(() => mkdir(path, int64(mode)));
}

export function removeFile(path: string): void {
    unsafe(() => unlink(path));
}
export function removeFolder(path: string): void {
    unsafe(() => rmdir(path));
}

export function createLink(target: string, path: string, symbolic: boolean): void {
    if (symbolic) {
        unsafe(() => symlink(target, path));
    } else {
        unsafe(() => link(target, path));
    }
}

export {
    statNumbers,
    readLink,
    accessPath,
    changeMode,
    changeOwner,
    changeTimes,
    fileSystemNumbers,
    directoryEntries,
    rename,
    removeTree,
    open,
    statFile,
    truncateOpen,
    syncFile,
} from "service:fs";
export type { Entries } from "service:fs";
