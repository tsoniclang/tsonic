import {
    metadata, symlink_metadata, Metadata, read_link, read_dir, FileType,
    remove_file, remove_dir, remove_dir_all, hard_link, rename as renamePath, DirBuilder
} from "std::fs";
import { chown, lchown, symlink } from "std::os::unix::fs";

export type Entries = { names: string[], kinds: uint8[] };

function numbers(info: Metadata): int64[8] {
    return [
        int64(info.mode()), int64(info.size()), info.mtime(), info.mtime_nsec(),
        int64(info.dev()), int64(info.ino()), info.atime(), info.atime_nsec()
    ];
}

export function statNumbers(path: string, follow: boolean): int64[8] {
    return follow ? numbers(metadata(path)) : numbers(symlink_metadata(path));
}

export function readLink(path: string): string {
    const target = read_link(path);
    const text = target.to_str();
    if (text === null) throw new Error("Link target is not valid UTF-8");
    return text;
}

export function removeFile(path: string): void { remove_file(path); }

export function removeFolder(path: string): void { remove_dir(path); }

export function removeTree(path: string): void { remove_dir_all(path); }

export function rename(source: string, target: string): void { renamePath(source, target); }

export function createLink(target: string, path: string, symbolic: boolean): void {
    if (symbolic) symlink(target, path);
    else hard_link(target, path);
}

export function createDirectory(path: string, mode: uint32): void {
    let directory = new DirBuilder();
    directory.mode(mode);
    directory.create(path);
}

export function changeOwner(path: string, uid: int32, gid: int32, follow: boolean): void {
    const user: uint32 | null = uid === -1 ? null : uint32(uid);
    const group: uint32 | null = gid === -1 ? null : uint32(gid);
    if (follow) chown(path, user, group);
    else lchown(path, user, group);
}

function kind(type: FileType): uint8 {
    if (type.is_file()) return 8;
    if (type.is_dir()) return 4;
    if (type.is_symlink()) return 10;
    if (type.is_fifo()) return 1;
    if (type.is_char_device()) return 2;
    if (type.is_block_device()) return 6;
    if (type.is_socket()) return 12;
    return 0;
}

export function directoryEntries(path: string): Entries {
    let names: string[] = [];
    let kinds: uint8[] = [];
    for (const entry of read_dir(path)) {
        const name = entry.file_name();
        const text = name.to_str();
        if (text === null) throw new Error("Directory entry is not valid UTF-8");
        names.add(text);
        kinds.add(kind(entry.file_type()));
    }
    return { names: move(names), kinds: move(kinds) };
}
