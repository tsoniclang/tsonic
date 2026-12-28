import { Directory, DirectoryInfo, File, FileAccess, FileInfo, FileMode, UnixFileMode } from "System.IO";
import { DateTime, DateTimeOffset } from "System";
import { validatePairs } from "common:fs/times";
import { RandomNumberGenerator } from "System.Security.Cryptography";
import { AlreadyExists, NotFound } from "common:failure";
import { hostFailure } from "common:host-failure";
import { decodeBytes } from "common:buffer";
import type { DirectoryPage } from "common:fs/types";
import {
    statNumbers as readStatus, directoryPage as readDirectory, createDirectory,
    changeOwner as setOwner, makeHardLink as linkFile, removeFile as unlink,
    removeEntry as removePath
} from "host:fs";

export function rename(source: string, target: string): void {
    if (Directory.Exists(source)) {
        Directory.Move(source, target);
        return;
    }
    if (File.Exists(target)) {
        File.Replace(source, target, null);
        return;
    }
    File.Move(source, target);
}

export function writeText(path: string, data: string, append: boolean): void {
    if (append) File.AppendAllText(path, data);
    else File.WriteAllText(path, data);
}

export function pathExists(path: string): boolean {
    return File.Exists(path) || Directory.Exists(path);
}

export function readBytes(path: string): uint8[] {
    return File.ReadAllBytes(path).toList();
}

export function readText(path: string, encoding: string): string {
    const bytes = readBytes(path);
    return decodeBytes(bytes, encoding);
}

export function writeBytes(path: string, data: Slice<uint8>, append: boolean): void {
    if (append) File.AppendAllBytes(path, data);
    else File.WriteAllBytes(path, data);
}

export function copyContents(source: string, target: string): void {
    const from = statNumbers(source, true);
    const to = statOptional(target, true, false);
    if (to !== null && from[4] === to[4] && from[5] === to[5]) {
        throw new Error("Source and destination refer to the same file");
    }
    File.Copy(source, target, true);
}

export function listFolder(path: string): string[] {
    const entries = new DirectoryInfo(path).GetFileSystemInfos();
    let names: string[] = [];
    names.reserve(uint32(entries.length()));
    for (let i: int32 = 0; i < entries.length(); i += 1) names.add(entries.get(i).Name());
    return move(names);
}

export function makeLink(target: string, path: string): void {
    File.CreateSymbolicLink(path, target);
}

export function readLink(path: string): string {
    const link = new FileInfo(path).LinkTarget();
    if (link === null) throw new Error("Expected a symbolic link");
    return link;
}

export function removeFolder(path: string): void {
    if (new FileInfo(path).LinkTarget() !== null) throw new Error("Cannot remove a link as a directory");
    Directory.Delete(path, false);
}

export function truncateFile(path: string, length: int64): void {
    const stream = File.Open(path, FileMode.Open(), FileAccess.Write());
    try { stream.SetLength(length); }
    finally { stream.Dispose(); }
}

// Expand links before interpreting the next component. In particular,
// "link/.." means the parent of the target, which can be elsewhere.
function prepend(pending: mut<string[]>, path: string): void {
    const parts = path.split("/");
    for (let i = parts.count; i !== 0; i -= 1) pending.add(parts[i - 1]);
}

function resolved(parts: string[]): string { return "/" + parts.join("/"); }

export function fullPath(path: string): string {
    if (path.isEmpty) throw new Error("Expected a nonempty path");
    let pending: string[] = [];
    let prefix: string[] = [];
    prepend(pending, path);
    if (!path.startsWith("/")) prepend(pending, Directory.GetCurrentDirectory());
    let links: uint32 = 0;
    while (pending.count !== 0) {
        const part = pending.remove(pending.count - 1);
        if (part.isEmpty || part === ".") continue;
        if (part === "..") {
            if (prefix.count !== 0) prefix.pop();
            continue;
        }
        prefix.add(part);
        const next = resolved(prefix);
        File.GetAttributes(next);
        const target = new FileInfo(next).LinkTarget();
        if (target !== null) {
            links += 1;
            if (links > 40) throw new Error("Too many symbolic links");
            if (target.startsWith("/")) prefix.clear();
            else prefix.pop();
            prepend(pending, target);
        } else if (pending.count !== 0 && !Directory.Exists(next)) {
            throw new Error("Expected a directory");
        }
    }
    return resolved(prefix);
}

export function statNumbers(path: string, follow: boolean): int64[8] {
    return readStatus(path, follow);
}

export function statOptional(path: string, follow: boolean, required: boolean): int64[8] | null {
    try {
        return statNumbers(path, follow);
    } catch (error) {
        const detail = hostFailure(error);
        if (!required && detail !== null && is<NotFound>(detail.kind)) return null;
        throw move(error);
    }
}

export function directoryPage(path: string): DirectoryPage {
    return readDirectory(path);
}

export function removeFile(path: string): void { unlink(path); }

export function removeEntry(path: string, force: boolean, recursive: boolean): void {
    removePath(path, force, recursive);
}

export function changeOwner(path: string, uid: int32, gid: int32, follow: boolean): void {
    setOwner(path, uid, gid, follow);
}

export function makeHardLink(path: string, destination: string): void {
    linkFile(path, destination);
}

export function changeMode(path: string, mode: uint32): void {
    File.SetUnixFileMode(path, new UnixFileMode(int32(mode)));
}

function utc(seconds: int64, nanos: int64, sample: int64): DateTime {
    if (nanos === -1) return DateTimeOffset.FromUnixTimeMilliseconds(sample).UtcDateTime();
    return DateTimeOffset.FromUnixTimeSeconds(seconds).UtcDateTime().AddTicks(nanos / 100);
}

export function changeTimes(path: string, times: int64[4], follow: boolean): void {
    validatePairs(times);
    if (!follow) throw new Error("Setting times without following the final link is unavailable");
    const sample: int64 = times[1] === -1 || times[3] === -1 ? DateTimeOffset.UtcNow().ToUnixTimeMilliseconds() : 0;
    const access = utc(times[0], times[1], sample);
    const write = utc(times[2], times[3], sample);
    File.SetLastAccessTimeUtc(path, access);
    File.SetLastWriteTimeUtc(path, write);
}

function ensureDirectory(path: string): boolean {
    try {
        createDirectory(path);
        return true;
    } catch (error) {
        const detail = hostFailure(error);
        if (detail !== null && is<AlreadyExists>(detail.kind) && Directory.Exists(path)) return false;
        throw move(error);
    }
}

export function makeFolder(path: string, parents: boolean): string | null {
    if (!parents || path.isEmpty) {
        createDirectory(path);
        return null;
    }
    let first: string | null = null;
    let start = path.start;
    while (true) {
        const slash = path.find("/", start);
        const end = slash ?? path.end;
        if (start !== end) {
            const folder = path.slice(path.start, end);
            if (ensureDirectory(folder) && first === null) first = folder;
        }
        if (slash === null) return first;
        start = slash.next() ?? path.end;
    }
}

function suffix(): string {
    let value = "";
    for (let i: uint32 = 0; i < 6; i += 1) {
        const digit = uint32(RandomNumberGenerator.GetInt32(62));
        const code: uint32 = digit < 10 ? digit + 48 : digit < 36 ? digit + 55 : digit + 61;
        value += string.fromCode(code) ?? "";
    }
    return value;
}

export function makeTemporary(prefix: string): string {
    while (true) {
        const path = prefix + suffix();
        try {
            createDirectory(path);
            return path;
        } catch (error) {
            const detail = hostFailure(error);
            if (detail === null || !is<AlreadyExists>(detail.kind)) throw move(error);
        }
    }
}
