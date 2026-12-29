import { cString } from "./text";
import { unsafe } from "lang:unsafe";
import {
    metadata,
    symlink_metadata,
    Metadata,
    read_link,
    read_dir,
    FileType,
    remove_file,
    remove_dir,
    remove_dir_all,
    hard_link,
    rename as renamePath,
    DirBuilder,
    File,
    OpenOptions,
    Permissions,
    set_permissions,
} from "std::fs";
import { chown, lchown, symlink } from "std::os::unix::fs";
import { Error as IoError } from "std::io";
import { zeroed } from "std::mem";
import { access, statfs_, utimensat, statfs, timespec, AT_FDCWD, AT_SYMLINK_NOFOLLOW, O_SYNC } from "libc";
import { adopt, file as leasedFile, Endpoint } from "./io";
import { now } from "./clock";

export type Entries = { names: string[]; kinds: uint8[] };

function numbers(info: Metadata): int64[8] {
    return [
        int64(info.mode()),
        int64(info.size()),
        info.mtime(),
        info.mtime_nsec(),
        int64(info.dev()),
        int64(info.ino()),
        info.atime(),
        info.atime_nsec(),
    ];
}

export function statNumbers(path: string, follow: boolean): int64[8] {
    return follow ? numbers(metadata(path)) : numbers(symlink_metadata(path));
}

export function readLink(path: string): string {
    const target = read_link(path);
    const text = target.as_path().to_str();
    if (text === null) {
        throw new Error("Link target is not valid UTF-8");
    }
    return text;
}

export function removeFile(path: string): void {
    remove_file(path);
}

export function removeFolder(path: string): void {
    remove_dir(path);
}

export function removeTree(path: string): void {
    remove_dir_all(path);
}

export function rename(source: string, target: string): void {
    renamePath(source, target);
}

export function createLink(target: string, path: string, symbolic: boolean): void {
    if (symbolic) {
        symlink(target, path);
    } else {
        hard_link(target, path);
    }
}

export function createDirectory(path: string, mode: uint32): void {
    let directory = new DirBuilder();
    directory.mode(mode);
    directory.create(path);
}

export function changeOwner(path: string, uid: int32, gid: int32, follow: boolean): void {
    const user: uint32 | null = uid === -1 ? null : uint32(uid);
    const group: uint32 | null = gid === -1 ? null : uint32(gid);
    if (follow) {
        chown(path, user, group);
    } else {
        lchown(path, user, group);
    }
}

function kind(type: FileType): uint8 {
    if (type.is_file()) {
        return 8;
    }
    if (type.is_dir()) {
        return 4;
    }
    if (type.is_symlink()) {
        return 10;
    }
    if (type.is_fifo()) {
        return 1;
    }
    if (type.is_char_device()) {
        return 2;
    }
    if (type.is_block_device()) {
        return 6;
    }
    if (type.is_socket()) {
        return 12;
    }
    return 0;
}

export function directoryEntries(path: string): Entries {
    let names: string[] = [];
    let kinds: uint8[] = [];
    for (const entry of read_dir(path).sequence()) {
        const name = entry.file_name();
        const text = name.as_os_str().to_str();
        if (text === null) {
            throw new Error("Directory entry is not valid UTF-8");
        }
        names.push(text);
        kinds.push(kind(entry.file_type()));
    }
    return { names: move(names), kinds: move(kinds) };
}

export function openFile(path: string, flags: uint32, mode: uint32): File {
    let options = new OpenOptions();
    options.read((flags & 1) !== 0);
    options.write((flags & 2) !== 0);
    options.create((flags & 4) !== 0);
    options.truncate((flags & 8) !== 0);
    options.append((flags & 16) !== 0);
    options.create_new((flags & 32) !== 0);
    if ((flags & 64) !== 0) {
        options.custom_flags(O_SYNC);
    }
    options.mode(mode);
    return options.open(path);
}

export function open(path: string, flags: uint32, mode: uint32): Endpoint {
    return adopt(openFile(path, flags, mode));
}

export function statFile(port: Endpoint): int64[8] {
    const lease = port.acquire();
    return numbers(leasedFile(lease).metadata());
}

export function truncateOpen(port: Endpoint, length: int64): void {
    if (length < 0) {
        throw new Error("EINVAL: Negative file length");
    }
    const lease = port.acquire();
    leasedFile(lease).set_len(uint64(length));
}

export function syncFile(port: Endpoint): void {
    const lease = port.acquire();
    leasedFile(lease).sync_all();
}

export function changeMode(file: string | Endpoint, mode: uint32): void {
    const permissions = Permissions.from_mode(mode);
    if (is<string>(file)) {
        set_permissions(file, move(permissions));
        return;
    }
    const lease = file.acquire();
    leasedFile(lease).set_permissions(move(permissions));
}

export function accessPath(path: string, mode: uint32): void {
    const name = cString(path);
    if (unsafe(() => access(name, int32(mode))) < 0) {
        throw IoError.last_os_error();
    }
}

function fileTime(seconds: int64, nanos: int64, sample: int64): timespec {
    let result = unsafe(() => zeroed<timespec>());
    if (seconds === 0 && nanos === -1) {
        const rest = sample % int64(1000000000);
        const part = rest < 0 ? rest + int64(1000000000) : rest;
        const whole = sample / int64(1000000000);
        result.tv_sec = rest < 0 ? whole - int64(1) : whole;
        result.tv_nsec = part - (part % int64(1000000));
        return move(result);
    }
    if (nanos < 0 || nanos >= 1000000000) {
        throw new Error("EINVAL: Invalid nanoseconds");
    }
    result.tv_sec = seconds;
    result.tv_nsec = nanos;
    return move(result);
}

export function changeTimes(path: string, times: int64[4], follow: boolean): void {
    const name = cString(path);
    const sampled = (times[0] === 0 && times[1] === -1) || (times[2] === 0 && times[3] === -1);
    const sample: int64 = sampled ? now(true) : 0;
    const pair: timespec[2] = [fileTime(times[0], times[1], sample), fileTime(times[2], times[3], sample)];
    const flags = follow ? 0 : AT_SYMLINK_NOFOLLOW;
    if (unsafe(() => utimensat(AT_FDCWD, name, pair.slice(0), flags)) < 0) {
        throw IoError.last_os_error();
    }
}

export function fileSystemNumbers(path: string): int64[7] {
    const name = cString(path);
    // The statfs output contains only integer fields and fixed buffers.
    let value = unsafe(() => zeroed<statfs>());
    if (unsafe(() => statfs_(name, value)) < 0) {
        throw IoError.last_os_error();
    }
    return [
        int64(value.f_type),
        int64(value.f_bsize),
        int64(value.f_blocks),
        int64(value.f_bfree),
        int64(value.f_bavail),
        int64(value.f_files),
        int64(value.f_ffree),
    ];
}
