import type { DirectoryPage } from "common:fs/types";
import {
    rename as renamePath,
    makeFolder as rustMakeFolder,
    makeHardLink as rustMakeHardLink,
    removeFile as rustRemoveFile,
    copyContents as rustCopyContents,
    statNumbers as rustStatNumbers,
    directoryPage as rustDirectoryPage,
    readLink as rustReadLink,
    removeEntry as rustRemoveEntry,
    truncateFile as rustTruncateFile,
    changeMode as rustChangeMode,
    changeOwner as rustChangeOwner,
    changeTimes as rustChangeTimes
} from "platform:fs";

export function rename(source: string, target: string): void {
    renamePath(source, target);
}

export function statNumbers(path: string, follow: boolean): int64[8] {
    return rustStatNumbers(path, follow);
}

export function directoryPage(path: string): DirectoryPage {
    return rustDirectoryPage(path);
}

export function readLink(path: string): string {
    return rustReadLink(path);
}

export function removeEntry(path: string, force: boolean, recursive: boolean): void {
    rustRemoveEntry(path, force, recursive);
}

export function truncateFile(path: string, length: int64): void {
    rustTruncateFile(path, length);
}

export function changeMode(path: string, mode: uint32): void {
    rustChangeMode(path, mode);
}

export function changeOwner(path: string, uid: int32, gid: int32, follow: boolean): void {
    rustChangeOwner(path, uid, gid, follow);
}

export function changeTimes(path: string, times: int64[4], follow: boolean): void {
    rustChangeTimes(path, times, follow);
}

export function copyContents(source: string, target: string): void {
    rustCopyContents(source, target);
}

export function createDirectory(path: string): void {
    rustMakeFolder(path, false);
}

export function makeHardLink(from: string, to: string): void {
    rustMakeHardLink(from, to);
}

export function removeFile(path: string): void {
    rustRemoveFile(path);
}
