import {
    next,
    characterCount,
    contains,
    end as textEnd,
    find,
    fromCode,
    isEmpty,
    slice,
    start as textStart,
    toBytes,
} from "../text";
import { AlreadyExists, NotFound } from "../failure";
import { hostFailure } from "../host-failure";
import { decodeBytes } from "../buffer";
import { DirectoryPage } from "./types";
import { ignoreRemoval } from "./removal";
import { statNumbers, readBytes, writeBytes, removeFile } from "./files";
import { checkPath } from "./validate";
import { directoryEntries, createDirectory, rename, removeTree, createLink } from "platform:fs";
import { fillRandom } from "../random";

export function renameEntry(source: string, target: string): void {
    checkPath(source);
    checkPath(target);
    rename(source, target);
}

export function readText(path: string, encoding: string): string {
    const data = readBytes(path);
    return decodeBytes(data, encoding);
}

export function writeText(path: string, data: string, append: boolean): void {
    const bytes = data.toBytes();
    writeBytes(path, bytes, append);
}

export function statOptional(path: string, follow: boolean, required: boolean): int64[8] | null {
    if (!required && path.isEmpty()) {
        return null;
    }
    try {
        return statNumbers(path, follow);
    } catch (error) {
        const failure = hostFailure(error);
        if (!required && failure !== null && is<NotFound>(failure.kind)) {
            return null;
        }
        throw move(error);
    }
}

export function pathExists(path: string): boolean {
    if (path.isEmpty() || path.contains("\x00")) {
        return false;
    }
    try {
        statNumbers(path, true);
        return true;
    } catch (error) {
        if (hostFailure(error) !== null) {
            return false;
        }
        throw move(error);
    }
}

export function directoryPage(path: string): DirectoryPage {
    checkPath(path);
    const page = directoryEntries(path);
    const { names, kinds } = move(page);
    for (const name of names) {
        if (name.isEmpty() || name === "." || name === ".." || name.contains("/") || name.contains("\x00")) {
            throw new Error("Invalid directory entry");
        }
    }
    return new DirectoryPage(move(names), move(kinds));
}

export function listFolder(path: string): string[] {
    let page = directoryPage(path);
    return page.takeNames();
}

function collision(error: Error): boolean {
    const detail = hostFailure(error);
    return detail !== null && is<AlreadyExists>(detail.kind);
}

function ensureDirectory(path: string): boolean {
    try {
        createDirectory(path, 511);
        return true;
    } catch (error) {
        if (!collision(error)) {
            throw move(error);
        }
        const info = statNumbers(path, true);
        if ((info[0] & 61440) !== 16384) {
            throw move(error);
        }
        return false;
    }
}

export function makeFolder(path: string, parents: boolean): string | null {
    checkPath(path);
    if (!parents) {
        createDirectory(path, 511);
        return null;
    }
    let first: string | null = null;
    let start = path.textStart();
    while (true) {
        const slash = path.find("/", start);
        const end = slash ?? path.textEnd();
        if (start.compare(end) !== 0) {
            const folder = path.slice(path.textStart(), end);
            if (ensureDirectory(folder) && first === null) {
                first = folder;
            }
        }
        if (slash === null) {
            return first;
        }
        start = path.next(slash) ?? path.textEnd();
    }
}

function suffix(): string {
    let result = "";
    let bytes: uint8[8] = [0, 0, 0, 0, 0, 0, 0, 0];
    while (result.characterCount() < 6) {
        fillRandom(bytes);
        for (const byte of bytes) {
            if (byte >= 248) {
                continue;
            }
            const digit = uint32(byte) % 62;
            const code = digit < 10 ? digit + 48 : digit < 36 ? digit + 55 : digit + 61;
            result += fromCode(code) ?? "";
            if (result.characterCount() === 6) {
                break;
            }
        }
    }
    return result;
}

export function makeTemporary(prefix: string): string {
    if (prefix.contains("\x00")) {
        throw new Error("ERR_INVALID_ARG_VALUE: NUL in path");
    }
    while (true) {
        const path = prefix + suffix();
        try {
            createDirectory(path, 448);
            return path;
        } catch (error) {
            if (!collision(error)) {
                throw move(error);
            }
        }
    }
}

export function makeLink(target: string, path: string): void {
    checkPath(target);
    checkPath(path);
    createLink(target, path, true);
}

export function makeHardLink(path: string, destination: string): void {
    checkPath(path);
    checkPath(destination);
    createLink(path, destination, false);
}

export function removeEntry(path: string, force: boolean, recursive: boolean): void {
    if (force && path.isEmpty()) {
        return;
    }
    try {
        const info = statNumbers(path, false);
        if ((info[0] & 61440) !== 16384) {
            removeFile(path);
        } else if (recursive) {
            removeTree(path);
        } else {
            throw new Error("ERR_FS_EISDIR: Recursive removal is required for a directory");
        }
    } catch (error) {
        if (!ignoreRemoval(error, force)) {
            throw move(error);
        }
    }
}
