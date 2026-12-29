import { unsafe } from "lang:unsafe";
import { File } from "std::fs";
import { Error as IoError } from "std::io";
import { size_of, zeroed } from "std::mem";
import { parent_id } from "std::os::unix::process";
import {
    fcntl,
    F_GETFD,
    F_SETFD,
    FD_CLOEXEC,
    getsockopt,
    SOL_SOCKET,
    SO_TYPE,
    SOCK_STREAM,
    SO_PEERCRED,
    ucred,
    SOL_LOCAL,
    LOCAL_PEERPID,
    getpeername,
    AF_UNIX,
} from "libc";
import { address } from "../pointers";
import { adopt, Endpoint } from "../io";
import { emptyStorage, socketAddress, storageSize } from "../network/layout";
import { linux } from "./host";
import { current_dir, vars_os } from "std::env";

export function workingFolder(): string {
    const folder = current_dir();
    const path = folder.as_path().to_str();
    if (path === null) {
        throw new Error("Working directory is not valid UTF-8");
    }
    return path;
}

export function environment(): string[] {
    let entries: string[] = [];
    for (const pair of vars_os().sequence()) {
        const name = pair.first.as_os_str().to_str();
        const text = pair.second.as_os_str().to_str();
        if (name === null || text === null) {
            throw new Error("Environment entry is not valid UTF-8");
        }
        entries.push(name + "=" + text);
    }
    return move(entries);
}

function peer(fd: int32): int32 | null {
    let size: uint32[1] = [storageSize()];
    let storage = emptyStorage(size[0]);
    const output = socketAddress(storage);
    if (unsafe(() => getpeername(fd, output, size.slice(0))) < 0 || size[0] < 2 || size[0] > storageSize()) {
        return null;
    }
    if (int32(unsafe(() => output.read()).sa_family) !== AF_UNIX) {
        return null;
    }
    let word: int32[1] = [0];
    let length: uint32[1] = [uint32(size_of<int32>())];
    const field = unsafe(() => address<int32>(word.slice(0)));
    if (unsafe(() => getsockopt(fd, SOL_SOCKET, SO_TYPE, field.cast<uint8>(), length.slice(0))) < 0) {
        return null;
    }
    if (length[0] !== uint32(size_of<int32>()) || word[0] !== SOCK_STREAM) {
        return null;
    }
    if (linux()) {
        let credentials: ucred[1] = [unsafe(() => zeroed<ucred>())];
        let count: uint32[1] = [uint32(size_of<ucred>())];
        const record = unsafe(() => address<ucred>(credentials.slice(0)));
        if (unsafe(() => getsockopt(fd, SOL_SOCKET, SO_PEERCRED, record.cast<uint8>(), count.slice(0))) < 0) {
            return null;
        }
        if (count[0] !== uint32(size_of<ucred>())) {
            return null;
        }
        return credentials[0].pid;
    } else {
        if (unsafe(() => getsockopt(fd, SOL_LOCAL, LOCAL_PEERPID, field.cast<uint8>(), length.slice(0))) < 0) {
            return null;
        }
        if (length[0] !== uint32(size_of<int32>())) {
            return null;
        }
        return word[0];
    }
}

export function acceptParent(parent: int32, fd: int32): int32 | null {
    if (fd < 3 || parent < 1 || int32(parent_id()) !== parent) {
        return null;
    }
    const flags = unsafe(() => fcntl(fd, F_GETFD));
    if (flags < 0 || (flags & FD_CLOEXEC) !== 0) {
        return null;
    }
    const pid = peer(fd);
    if (pid === null || pid !== parent || int32(parent_id()) !== parent) {
        return null;
    }
    if (unsafe(() => fcntl(fd, F_SETFD, flags | FD_CLOEXEC)) < 0) {
        throw IoError.last_os_error();
    }
    return fd;
}

export function adoptParent(parent: int32, fd: int32): Endpoint | null {
    if (acceptParent(parent, fd) === null) {
        return null;
    }
    return adopt(unsafe(() => File.from_raw_fd(fd)));
}
