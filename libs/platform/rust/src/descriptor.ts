import { unsafe } from "lang:unsafe";
import { Error as IoError } from "std::io";
import { zeroed } from "std::mem";
import { fstat, stat } from "libc";
import { receive, send, wait } from "./descriptor/calls";

// The caller keeps the open descriptor alive until the call returns.
export function statFile(fd: int32): int64[8] {
    // All-zero stat is valid on both targets. fstat writes at most one
    // complete record and retains no address. Only read it after success.
    let info = unsafe(() => zeroed<stat>());
    if (unsafe(() => fstat(fd, info)) !== 0) {
        throw IoError.last_os_error();
    }
    return [
        int64(info.st_mode),
        int64(info.st_size),
        int64(info.st_mtime),
        int64(info.st_mtime_nsec),
        int64(info.st_dev),
        int64(info.st_ino),
        int64(info.st_atime),
        int64(info.st_atime_nsec),
    ];
}

export function readSome(fd: int32, data: mut<Slice<uint8>>): uint32 | null {
    return receive(fd, data, null);
}

export function writeSome(fd: int32, data: Slice<uint8>): uint32 | null {
    return send(fd, data, null);
}

export function readAt(fd: int32, data: mut<Slice<uint8>>, position: int64): uint32 | null {
    return receive(fd, data, position);
}

export function writeAt(fd: int32, data: Slice<uint8>, position: int64): uint32 | null {
    return send(fd, data, position);
}

export function waitReady(fds: Slice<int32>, writing: Slice<boolean>, milliseconds: int32): uint32[] {
    if (fds.len() === 0 || writing.len() !== fds.len()) {
        throw new Error("Invalid poll set");
    }
    for (const fd of fds) {
        if (fd < 0) {
            throw new Error("Invalid descriptor");
        }
    }
    return wait(fds, writing, milliseconds);
}
