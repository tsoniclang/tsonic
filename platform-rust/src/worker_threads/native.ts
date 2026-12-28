import { File } from "std::fs";
import { Error as IoError } from "std::io";
import { size_of, zeroed } from "std::mem";
import {
    socketpair, AF_UNIX, SOCK_STREAM, SOCK_CLOEXEC, SOCK_NONBLOCK, F_GETFL, F_SETFL, O_NONBLOCK,
    msghdr, iovec, sendmsg, recvmsg, memcpy, fcntl, F_SETFD, FD_CLOEXEC,
    CMSG_FIRSTHDR, CMSG_NXTHDR, CMSG_SPACE, CMSG_LEN, CMSG_DATA,
    SOL_SOCKET, SCM_RIGHTS, MSG_CMSG_CLOEXEC, MSG_CTRUNC, MSG_TRUNC, MSG_NOSIGNAL,
    EINTR, EPIPE, EAGAIN, EWOULDBLOCK
} from "libc";
import { linux } from "../system/host";
import { Endpoint, Lease } from "../io";

export type Packet = { count: uint32, handles: Endpoint[] };

function configure(file: File): void {
    const fd = file.as_raw_fd();
    if (unsafe(() => fcntl(fd, F_SETFD, FD_CLOEXEC)) < 0) throw IoError.last_os_error();
    const flags = unsafe(() => fcntl(fd, F_GETFL));
    if (flags < 0) throw IoError.last_os_error();
    if (unsafe(() => fcntl(fd, F_SETFL, flags | O_NONBLOCK)) < 0) throw IoError.last_os_error();
}

export function channelPair(): Endpoint[2] {
    let descriptors: int32[2] = [-1, -1];
    let kind = SOCK_STREAM;
    if (linux()) kind |= SOCK_CLOEXEC | SOCK_NONBLOCK;
    if (unsafe(() => socketpair(AF_UNIX, kind, 0, descriptors)) < 0) throw IoError.last_os_error();
    const first = unsafe(() => File.from_raw_fd(descriptors[0]));
    const second = unsafe(() => File.from_raw_fd(descriptors[1]));
    if (!linux()) {
        configure(first);
        configure(second);
    }
    return [new Endpoint(move(first)), new Endpoint(move(second))];
}

function controlArea(size: uint32): uint64[] {
    let words: uint64[] = [];
    words.resize((size + 7) / 8, 0);
    return move(words);
}

function sendRights(port: Lease, data: Slice<uint8>, rights: Slice<Lease>): uint32 | null {
    if (data.count === 0) {
        if (rights.count !== 0) throw new Error("EINVAL: Rights require a data byte");
        return 0;
    }
    if (rights.count > 1073741800) throw new Error("EMSGSIZE: Too many worker handles");
    const fd = port.descriptor();
    let descriptors: int32[] = [];
    descriptors.reserve(rights.count);
    for (const lease of rights) descriptors.add(lease.descriptor());
    const bytes = descriptors.count * uint32(size_of<int32>());
    const space: uint32 = bytes === 0 ? 0 : unsafe(() => CMSG_SPACE(bytes));
    let control = controlArea(space);
    let payload = unsafe(() => zeroed<iovec>());
    payload.iov_base = data;
    payload.iov_len = uint64(data.count);
    let message = unsafe(() => zeroed<msghdr>());
    message.msg_iov = payload;
    message.msg_iovlen = 1;
    if (bytes !== 0) {
        message.msg_control = control.slice(0);
        if (linux()) message.msg_controllen = uint64(space);
        else message.msg_controllen = space;
        let header = unsafe(() => CMSG_FIRSTHDR(message));
        if (header === null) throw new Error("EINVAL: Missing control header");
        header.cmsg_level = SOL_SOCKET;
        header.cmsg_type = SCM_RIGHTS;
        if (linux()) header.cmsg_len = uint64(unsafe(() => CMSG_LEN(bytes)));
        else header.cmsg_len = unsafe(() => CMSG_LEN(bytes));
        unsafe(() => memcpy(unsafe(() => CMSG_DATA(header)), descriptors.slice(), uint64(bytes)));
    }
    while (true) {
        const result = unsafe(() => sendmsg(fd, message, MSG_NOSIGNAL));
        if (result >= 0) return uint32(result);
        const error = IoError.last_os_error();
        const code = error.raw_os_error();
        if (code === null) throw move(error);
        if (code === EINTR) continue;
        if (code === EAGAIN || code === EWOULDBLOCK) return 0;
        if (code === EPIPE) return null;
        throw move(error);
    }
}

export function sendHandles(port: Endpoint, data: Slice<uint8>, handles: Slice<Endpoint>): uint32 | null {
    const lease = port.acquire();
    let rights: Lease[] = [];
    rights.reserve(handles.count);
    for (const handle of handles) rights.add(handle.acquire());
    return sendRights(lease, data, rights.slice());
}

function receive(port: Lease, data: mut<Slice<uint8>>): Packet | null {
    const count = data.count;
    if (count === 0) throw new Error("EINVAL: Empty worker receive request");
    const fd = port.descriptor();
    const width = uint32(size_of<int32>());
    let space: uint32 = 65536;
    if (linux()) space = unsafe(() => CMSG_SPACE(253 * width));
    let control = controlArea(space);
    let descriptors: int32[] = [];
    descriptors.resize(space / width, 0);
    let files: File[] = [];
    files.reserve(descriptors.count);
    let used: uint32 = 0;
    let payload = unsafe(() => zeroed<iovec>());
    payload.iov_base = data;
    payload.iov_len = uint64(count);
    let message = unsafe(() => zeroed<msghdr>());
    message.msg_iov = payload;
    message.msg_iovlen = 1;
    message.msg_control = control.slice(0);
    let flags: int32 = 0;
    if (linux()) flags = MSG_CMSG_CLOEXEC;
    while (true) {
        if (linux()) message.msg_controllen = uint64(space);
        else message.msg_controllen = space;
        const result = unsafe(() => recvmsg(fd, message, flags));
        if (result < 0) {
            const error = IoError.last_os_error();
            const code = error.raw_os_error();
            if (code === null) throw move(error);
            if (code === EINTR) continue;
            if (code === EAGAIN || code === EWOULDBLOCK) return null;
            throw move(error);
        }
        if (uint64(message.msg_controllen) > uint64(space)) throw new Error("EIO: Invalid control size");
        let remaining = uint32(message.msg_controllen);
        let invalid = (message.msg_flags & (MSG_CTRUNC | MSG_TRUNC)) !== 0;
        const prefix = unsafe(() => CMSG_LEN(0));
        let header = unsafe(() => CMSG_FIRSTHDR(message));
        while (header !== null) {
            const length = uint64(header.cmsg_len);
            if (length < uint64(prefix) || length > uint64(remaining)) {
                invalid = true;
                break;
            }
            const bytes = uint32(length) - prefix;
            if (header.cmsg_level === SOL_SOCKET && header.cmsg_type === SCM_RIGHTS) {
                const amount = bytes / width;
                if (bytes % width !== 0) invalid = true;
                if (amount > 0) {
                    unsafe(() => memcpy(descriptors.slice(0, amount), unsafe(() => CMSG_DATA(header)), uint64(amount * width)));
                    for (let i: uint32 = 0; i < amount; i += 1) {
                        const descriptor = descriptors[i];
                        if (descriptor < 0) invalid = true;
                        else files.add(unsafe(() => File.from_raw_fd(descriptor)));
                    }
                }
            } else invalid = true;
            const step = unsafe(() => CMSG_SPACE(bytes));
            if (step >= remaining) break;
            remaining -= step;
            header = unsafe(() => CMSG_NXTHDR(message, header));
        }
        if (invalid || uint64(result) > uint64(count) || (result === 0 && files.count !== 0)) {
            throw new Error("EMSGSIZE: Incomplete worker control message");
        }
        used = uint32(result);
        break;
    }
    if (!linux()) {
        for (const file of files) {
            const received = file.as_raw_fd();
            if (unsafe(() => fcntl(received, F_SETFD, FD_CLOEXEC)) < 0) throw IoError.last_os_error();
        }
    }
    let handles: Endpoint[] = [];
    handles.reserve(files.count);
    while (files.count !== 0) {
        const file = files.pop();
        if (file === null) throw new Error("EIO: Missing received file");
        handles.add(new Endpoint(move(file)));
    }
    handles.reverse();
    return { count: used, handles: move(handles) };
}

export function receiveHandles(port: Endpoint, data: mut<Slice<uint8>>): Packet | null {
    return receive(port.acquire(), data);
}
