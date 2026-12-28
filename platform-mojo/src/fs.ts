import { open } from "std.io.file";
import { link, listdir, mkdir, rmdir, symlink, unlink } from "std.os";
import { stat } from "std.os.fstat";
import { dirname, exists, isdir, realpath } from "std.os.path";
import { random_ui64 } from "std.random";
import { AlreadyExists, NotFound } from "common:failure";
import { hostFailure } from "common:host-failure";
import type { DirectoryPage } from "common:fs/types";
import {
    rename as renamePath,
    statNumbers as hostStatNumbers,
    directoryPage as hostDirectoryPage,
    readLink as hostReadLink,
    removeEntry as hostRemoveEntry,
    truncateFile as hostTruncateFile,
    changeMode as hostChangeMode,
    changeOwner as hostChangeOwner,
    changeTimes as hostChangeTimes
} from "host:fs";

export function rename(source: string, target: string): void {
    renamePath(source, target);
}

export function pathExists(path: string): boolean {
    return exists(path);
}

export function readBytes(path: string): uint8[] {
    const file = open(path, "rb");
    try {
        return file.read_bytes();
    } finally {
        move(file).close();
    }
}

export function writeBytes(path: string, data: Slice<uint8>, append: boolean): void {
    let file = open(path, append ? "ab" : "wb");
    try {
        file.write_all(data);
    } finally {
        move(file).close();
    }
}

export function writeText(path: string, data: string, append: boolean): void {
    writeBytes(path, data.toBytes(), append);
}

function sameFile(source: string, target: string): boolean {
    const first = stat(source);
    if ((first.st_mode & 61440) === 16384) throw new Error("Cannot copy a directory as a file");
    try {
        const second = stat(target);
        return first.st_dev === second.st_dev && first.st_ino === second.st_ino;
    } catch (e) {
        const detail = hostFailure(e);
        if (detail !== null && is<NotFound>(detail.kind)) return false;
        throw move(e);
    }
}

export function copyContents(source: string, target: string): void {
    if (sameFile(source, target)) throw new Error("Source and destination are the same file");
    const bytes = readBytes(source);
    writeBytes(target, bytes, false);
}

function createFolder(path: string): boolean {
    try {
        mkdir(path);
        return true;
    } catch (e) {
        const detail = hostFailure(e);
        if (detail !== null && is<AlreadyExists>(detail.kind) && isdir(path)) return false;
        throw move(e);
    }
}

export function makeFolder(path: string, parents: boolean): string | null {
    if (!parents || path.isEmpty) {
        mkdir(path);
        return null;
    }
    let missing: string[] = [];
    let current = path;
    while (!current.isEmpty && !isdir(current)) {
        missing.add(current);
        const parent = dirname(current);
        if (parent === current) break;
        current = parent;
    }
    let first: string | null = null;
    while (missing.count !== 0) {
        const next = missing.remove(missing.count - 1);
        if (createFolder(next) && first === null) first = next;
    }
    return first;
}

function suffix(value: uint64): string {
    let n = value;
    let result = "";
    for (let i: uint32 = 0; i < 6; i += 1) {
        const digit = uint32(n % 62);
        const code = digit < 10 ? digit + 48 : digit < 36 ? digit + 55 : digit + 61;
        result += string.fromCode(code) ?? "";
        n /= 62;
    }
    return result;
}

export function makeTemporary(prefix: string): string {
    const space: uint64 = 56800235584;
    const start = random_ui64(0, space - 1);
    let next = start;
    while (true) {
        const candidate = prefix + suffix(next);
        try {
            mkdir(candidate, 0o700);
            return candidate;
        } catch (e) {
            const detail = hostFailure(e);
            if (detail === null || !is<AlreadyExists>(detail.kind)) throw move(e);
            next = (next + 1) % space;
            if (next === start) throw move(e);
        }
    }
}

export function listFolder(path: string): string[] {
    const entries = listdir(path);
    let names: string[] = [];
    for (const entry of entries) {
        if (entry !== "." && entry !== "..") names.add(entry);
    }
    return names;
}

export function fullPath(path: string): string { return realpath(path); }

export function makeLink(target: string, path: string): void { symlink(target, path); }

export function makeHardLink(path: string, destination: string): void { link(path, destination); }

export function removeFile(path: string): void { unlink(path); }

export function removeFolder(path: string): void { rmdir(path); }

export function statNumbers(path: string, follow: boolean): int64[4] {
    return hostStatNumbers(path, follow);
}

export function statOptional(path: string, follow: boolean, required: boolean): int64[4] | null {
    try {
        return statNumbers(path, follow);
    } catch (error) {
        if (!required) {
            const detail = hostFailure(error);
            if (detail !== null && is<NotFound>(detail.kind)) return null;
        }
        throw move(error);
    }
}

export function directoryPage(path: string): DirectoryPage {
    return hostDirectoryPage(path);
}

export function readLink(path: string): string {
    return hostReadLink(path);
}

export function removeEntry(path: string, force: boolean, recursive: boolean): void {
    hostRemoveEntry(path, force, recursive);
}

export function truncateFile(path: string, length: int64): void {
    hostTruncateFile(path, length);
}

export function changeMode(path: string, mode: uint32): void {
    hostChangeMode(path, mode);
}

export function changeOwner(path: string, uid: int32, gid: int32, follow: boolean): void {
    hostChangeOwner(path, uid, gid, follow);
}

export function changeTimes(path: string, atime: float64, mtime: float64, follow: boolean): void {
    hostChangeTimes(path, atime, mtime, follow);
}
