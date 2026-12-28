import {
    canonicalize, create_dir, exists, hard_link, metadata, OpenOptions, read, read_link,
    remove_dir, remove_dir_all, remove_file, rename as renamePath, set_permissions, symlink_metadata
} from "std::fs";
import { chown, lchown, symlink } from "std::os::unix::fs";
import { DirectoryPage } from "common:fs/types";
import { ignoreRemoval } from "common:fs/removal";
import { decodeBytes } from "common:buffer";
import { entries, parents as createParents, temporary } from "./fs/directories";
import { status, missing, numbers, setTimes } from "./fs/metadata";
import { contents } from "./fs/copy";

export function statNumbers(path: string, follow: boolean): int64[8] {
    return numbers(status(path, follow));
}

export function statOptional(path: string, follow: boolean, required: boolean): int64[8] | null {
    try {
        return statNumbers(path, follow);
    } catch (error) {
        if (!required && missing(error)) return null;
        throw move(error);
    }
}

export function pathExists(path: string): boolean {
    try { return exists(path); }
    catch { return false; }
}

export function readBytes(path: string): uint8[] { return read(path); }

export function readText(path: string, encoding: string): string {
    const bytes = readBytes(path);
    return decodeBytes(bytes, encoding);
}

export function writeBytes(path: string, data: Slice<uint8>, append: boolean): void {
    let options = new OpenOptions();
    options.write(true);
    options.create(true);
    options.append(append);
    options.truncate(!append);
    let file = options.open(path);
    file.write_all(data);
}

export function writeText(path: string, data: string, append: boolean): void {
    const bytes = data.toBytes();
    writeBytes(path, bytes, append);
}

export function copyContents(source: string, target: string): void {
    contents(source, target);
}

export function makeFolder(path: string, parents: boolean): string | null {
    if (parents) return createParents(path);
    create_dir(path);
    return null;
}

export function makeTemporary(prefix: string): string { return temporary(prefix); }

export function listFolder(path: string): string[] {
    let page = entries(path);
    return page.takeNames();
}

export function directoryPage(path: string): DirectoryPage { return entries(path); }

export function fullPath(path: string): string {
    const absolute = canonicalize(path);
    const result = absolute.to_str();
    if (result === null) throw new Error("Canonical path is not valid UTF-8");
    return result;
}

export function makeLink(target: string, path: string): void { symlink(target, path); }

export function removeFile(path: string): void { remove_file(path); }

export function removeEntry(path: string, force: boolean, recursive: boolean): void {
    try {
        const info = symlink_metadata(path);
        if (!info.is_dir()) remove_file(path);
        else if (recursive) remove_dir_all(path);
        else throw new Error("Recursive removal is required for a directory");
    } catch (error) {
        if (!ignoreRemoval(error, force)) throw move(error);
    }
}

export function changeMode(path: string, mode: uint32): void {
    let bits = metadata(path).permissions();
    bits.set_mode(mode);
    set_permissions(path, move(bits));
}

function owner(value: int32): uint32 | null {
    if (value < -1) throw new Error("Invalid owner or group id");
    return value === -1 ? null : uint32(value);
}

export function changeOwner(path: string, uid: int32, gid: int32, follow: boolean): void {
    const user = owner(uid);
    const group = owner(gid);
    if (follow) chown(path, user, group);
    else lchown(path, user, group);
}

export function changeTimes(path: string, atime: float64, mtime: float64, follow: boolean): void {
    if (!follow) throw new Error("Changing symbolic link timestamps is unsupported");
    setTimes(path, atime, mtime);
}

export function makeHardLink(path: string, destination: string): void { hard_link(path, destination); }

export function readLink(path: string): string {
    const target = read_link(path);
    const result = target.to_str();
    if (result === null) throw new Error("Link target is not valid UTF-8");
    return result;
}

export function removeFolder(path: string): void { remove_dir(path); }

export function truncateFile(path: string, length: int64): void {
    if (length < 0) throw new Error("Negative file length");
    let options = new OpenOptions();
    options.write(true);
    const file = options.open(path);
    file.set_len(uint64(length));
}

export function rename(source: string, target: string): void {
    renamePath(source, target);
}
