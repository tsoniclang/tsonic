import { File } from "std::fs";
import { Error as IoError } from "std::io";
import { size_of, zeroed } from "std::mem";
import { parent_id } from "std::os::unix::process";
import { fcntl, F_GETFD, F_SETFD, FD_CLOEXEC, getsockopt, SOL_SOCKET, SO_TYPE, SOCK_STREAM, SO_PEERCRED, ucred, SOL_LOCAL, LOCAL_PEERPID, getpeername, AF_UNIX } from "libc";
import { Endpoint } from "../io";
import { emptyStorage, socketAddress, storageSize } from "../network/layout";
import { linux } from "./host";
import { current_dir, vars_os } from "std::env";

export function workingFolder(): string {
    const folder = current_dir();
    const path = folder.as_path().to_str();
    if (path === null) throw new Error("Working directory is not valid UTF-8");
    return path;
}

export function environment(): string[] {
    let entries: string[] = [];
    for (const pair of vars_os().sequence()) {
        const [key, value] = move(pair);
        const name = key.as_os_str().to_str();
        const text = value.as_os_str().to_str();
        if (name === null || text === null) throw new Error("Environment entry is not valid UTF-8");
        entries.add(name + "=" + text);
    }
    return move(entries);
}

function peer(fd: int32): int32 | null {
    let size = storageSize();
    let storage = emptyStorage(size);
    const output = socketAddress(storage);
    if (unsafe(() => getpeername(fd, output, size)) < 0 || size < 2 || size > storageSize()) return null;
    if (int32(unsafe(() => output.read()).sa_family) !== AF_UNIX) return null;
    let kind: int32 = 0;
    let length = uint32(size_of<int32>());
    if (unsafe(() => getsockopt(fd, SOL_SOCKET, SO_TYPE, kind, length)) < 0) return null;
    if (length !== uint32(size_of<int32>()) || kind !== SOCK_STREAM) return null;
    if (linux()) {
        let credentials = unsafe(() => zeroed<ucred>());
        let count = uint32(size_of<ucred>());
        if (unsafe(() => getsockopt(fd, SOL_SOCKET, SO_PEERCRED, credentials, count)) < 0) return null;
        if (count !== uint32(size_of<ucred>())) return null;
        return credentials.pid;
    } else {
        let pid: int32 = 0;
        if (unsafe(() => getsockopt(fd, SOL_LOCAL, LOCAL_PEERPID, pid, length)) < 0) return null;
        if (length !== uint32(size_of<int32>())) return null;
        return pid;
    }
}

export function adoptParent(parent: int32, fd: int32): Endpoint | null {
    if (fd < 3 || parent < 1 || int32(parent_id()) !== parent) return null;
    const flags = unsafe(() => fcntl(fd, F_GETFD));
    if (flags < 0 || (flags & FD_CLOEXEC) !== 0) return null;
    if (peer(fd) !== parent || int32(parent_id()) !== parent) return null;
    if (unsafe(() => fcntl(fd, F_SETFD, flags | FD_CLOEXEC)) < 0) throw IoError.last_os_error();
    return new Endpoint(unsafe(() => File.from_raw_fd(fd)));
}
