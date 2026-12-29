import { unsafe } from "lang:unsafe";
import { File } from "std::fs";
import { OwnedFd } from "std::os::fd";
import { UnixStream } from "std::os::unix::net";
import { Error as IoError } from "std::io";
import { size_of, zeroed } from "std::mem";
import {
    msghdr,
    cmsghdr,
    iovec,
    send,
    sendmsg,
    recvmsg,
    fcntl,
    F_SETFD,
    FD_CLOEXEC,
    CMSG_FIRSTHDR,
    CMSG_NXTHDR,
    CMSG_SPACE,
    CMSG_LEN,
    CMSG_DATA,
    SOL_SOCKET,
    SCM_RIGHTS,
    MSG_CMSG_CLOEXEC,
    MSG_CTRUNC,
    MSG_TRUNC,
    MSG_NOSIGNAL,
    EINTR,
    EPIPE,
    EAGAIN,
    EWOULDBLOCK,
} from "libc";
import { linux } from "../system/host";
import { address, readAddress } from "../pointers";
import { adopt, Endpoint, Lease } from "../io";

export type Packet = { count: uint32; handles: Endpoint[] };
export type Received = { count: uint32; files: File[] };

export function channelFiles(): { left: File; right: File } {
    const { first, second } = UnixStream.pair();
    first.set_nonblocking(true);
    second.set_nonblocking(true);
    const left = File.from(OwnedFd.from(move(first)));
    const right = File.from(OwnedFd.from(move(second)));
    return { left: move(left), right: move(right) };
}

export function channelPair(): Endpoint[2] {
    const { left, right } = channelFiles();
    return [adopt(move(left)), adopt(move(right))];
}

function controlArea(size: uint32): uint64[] {
    let words: uint64[] = [];
    words.resize((size + 7) / 8, 0);
    return move(words);
}

export function sendRights(fd: int32, data: Slice<uint8>, descriptors: Slice<int32>): uint32 | null {
    if (fd < 0) {
        throw new Error("EBADF: Invalid worker channel");
    }
    if (data.len() === 0) {
        if (descriptors.len() !== 0) {
            throw new Error("EINVAL: Rights require a data byte");
        }
        return 0;
    }
    if (descriptors.len() === 0) {
        return transmit(fd, data, null);
    }
    if (descriptors.len() > 253) {
        throw new Error("EMSGSIZE: Too many worker handles");
    }
    for (const descriptor of descriptors) {
        if (descriptor < 0) {
            throw new Error("EBADF: Invalid worker handle");
        }
    }
    const bytes = descriptors.len() * uint32(size_of<int32>());
    const space = unsafe(() => CMSG_SPACE(bytes));
    let control = controlArea(space);
    let payload = unsafe(() => zeroed<iovec>());
    payload.iov_base = unsafe(() => readAddress<uint8>(data.slice(0)));
    payload.iov_len = uint64(data.len());
    let vector: iovec[1] = [move(payload)];
    let message = unsafe(() => zeroed<msghdr>());
    message.msg_iov = unsafe(() => address<iovec>(vector.slice(0)));
    message.msg_iovlen = 1;
    const words = unsafe(() => address<uint64>(control.slice(0)));
    message.msg_control = words.cast<uint8>();
    if (linux()) {
        message.msg_controllen = uint64(space);
    } else {
        message.msg_controllen = space;
    }
    const first = unsafe(() => CMSG_FIRSTHDR(message));
    if (first === null) {
        throw new Error("EINVAL: Missing control header");
    }
    let header = unsafe(() => zeroed<cmsghdr>());
    header.cmsg_level = SOL_SOCKET;
    header.cmsg_type = SCM_RIGHTS;
    if (linux()) {
        header.cmsg_len = uint64(unsafe(() => CMSG_LEN(bytes)));
    } else {
        header.cmsg_len = unsafe(() => CMSG_LEN(bytes));
    }
    unsafe(() => first.write(move(header)));
    const destination = unsafe(() => CMSG_DATA(first));
    if (destination === null) {
        throw new Error("EINVAL: Missing control data");
    }
    const target = destination.cast<int32>();
    for (let i: uint32 = 0; i < descriptors.len(); i += 1) {
        const cell = unsafe(() => target.offset(int64(i)));
        const descriptor = descriptors[i];
        unsafe(() => cell.write(descriptor));
    }
    return transmit(fd, data, message);
}

function transmit(fd: int32, data: Slice<uint8>, message: msghdr | null): uint32 | null {
    const length = uint64(data.len());
    while (true) {
        const result =
            message === null
                ? unsafe(() => send(fd, data, length, MSG_NOSIGNAL))
                : unsafe(() => sendmsg(fd, message, MSG_NOSIGNAL));
        if (result >= 0) {
            return uint32(result);
        }
        const error = IoError.last_os_error();
        const code = error.raw_os_error();
        if (code === null) {
            throw move(error);
        }
        if (code === EINTR) {
            continue;
        }
        if (code === EAGAIN || code === EWOULDBLOCK) {
            return 0;
        }
        if (code === EPIPE) {
            return null;
        }
        throw move(error);
    }
}

function sendLeased(port: Lease, data: Slice<uint8>, rights: Slice<Lease>): uint32 | null {
    let descriptors: int32[] = [];
    descriptors.reserve(rights.len());
    for (const lease of rights) {
        descriptors.push(lease.descriptor());
    }
    return sendRights(port.descriptor(), data, descriptors.slice(0));
}

export function sendHandles(port: Endpoint, data: Slice<uint8>, handles: Slice<Endpoint>): uint32 | null {
    if (handles.len() > 253) {
        throw new Error("EMSGSIZE: Too many worker handles");
    }
    const lease = port.acquire();
    let rights: Lease[] = [];
    rights.reserve(handles.len());
    for (const handle of handles) {
        rights.push(handle.acquire());
    }
    return sendLeased(lease, data, rights.slice(0));
}

export function receiveFiles(fd: int32, data: mut<Slice<uint8>>): Received | null {
    if (fd < 0) {
        throw new Error("EBADF: Invalid worker channel");
    }
    const count = data.len();
    if (count === 0) {
        throw new Error("EINVAL: Empty worker receive request");
    }
    const width = uint32(size_of<int32>());
    const space = unsafe(() => CMSG_SPACE(253 * width));
    let control = controlArea(space);
    let files: File[] = [];
    files.reserve(space / width);
    let used: uint32 = 0;
    let payload = unsafe(() => zeroed<iovec>());
    payload.iov_base = unsafe(() => address<uint8>(data.slice(0)));
    payload.iov_len = uint64(count);
    let vector: iovec[1] = [move(payload)];
    let message = unsafe(() => zeroed<msghdr>());
    message.msg_iov = unsafe(() => address<iovec>(vector.slice(0)));
    message.msg_iovlen = 1;
    const words = unsafe(() => address<uint64>(control.slice(0)));
    message.msg_control = words.cast<uint8>();
    let flags: int32 = 0;
    if (linux()) {
        flags = MSG_CMSG_CLOEXEC;
    }
    while (true) {
        if (linux()) {
            message.msg_controllen = uint64(space);
        } else {
            message.msg_controllen = space;
        }
        const result = unsafe(() => recvmsg(fd, message, flags));
        if (result < 0) {
            const error = IoError.last_os_error();
            const code = error.raw_os_error();
            if (code === null) {
                throw move(error);
            }
            if (code === EINTR) {
                continue;
            }
            if (code === EAGAIN || code === EWOULDBLOCK) {
                return null;
            }
            throw move(error);
        }
        if (uint64(message.msg_controllen) > uint64(space)) {
            throw new Error("EIO: Invalid control size");
        }
        let remaining = uint32(message.msg_controllen);
        let invalid = (message.msg_flags & (MSG_CTRUNC | MSG_TRUNC)) !== 0;
        const prefix = unsafe(() => CMSG_LEN(0));
        let header = unsafe(() => CMSG_FIRSTHDR(message));
        while (header !== null) {
            const current = header;
            const record = unsafe(() => current.read());
            const length = uint64(record.cmsg_len);
            if (length < uint64(prefix) || length > uint64(remaining)) {
                invalid = true;
                break;
            }
            const bytes = uint32(length) - prefix;
            if (record.cmsg_level === SOL_SOCKET && record.cmsg_type === SCM_RIGHTS) {
                const amount = bytes / width;
                if (bytes % width !== 0) {
                    invalid = true;
                }
                if (amount > 0) {
                    const source = unsafe(() => CMSG_DATA(current));
                    if (source === null) {
                        throw new Error("EIO: Missing received control data");
                    }
                    const rights = source.cast<int32>();
                    for (let i: uint32 = 0; i < amount; i += 1) {
                        const cell = unsafe(() => rights.offset(int64(i)));
                        const descriptor = unsafe(() => cell.read());
                        if (descriptor < 0) {
                            invalid = true;
                        } else {
                            files.push(unsafe(() => File.from_raw_fd(descriptor)));
                        }
                    }
                }
            } else {
                invalid = true;
            }
            const step = unsafe(() => CMSG_SPACE(bytes));
            if (step >= remaining) {
                break;
            }
            remaining -= step;
            header = unsafe(() => CMSG_NXTHDR(message, current));
        }
        if (invalid || files.len() > 253 || uint64(result) > uint64(count) || (result === 0 && files.len() !== 0)) {
            throw new Error("EMSGSIZE: Incomplete worker control message");
        }
        used = uint32(result);
        break;
    }
    if (!linux()) {
        for (const file of files) {
            const received = file.as_raw_fd();
            if (unsafe(() => fcntl(received, F_SETFD, FD_CLOEXEC)) < 0) {
                throw IoError.last_os_error();
            }
        }
    }
    return { count: used, files: move(files) };
}

function receive(port: Lease, data: mut<Slice<uint8>>): Packet | null {
    let packet = receiveFiles(port.descriptor(), data);
    if (packet === null) {
        return null;
    }
    let handles: Endpoint[] = [];
    handles.reserve(packet.files.len());
    while (packet.files.len() !== 0) {
        const file = packet.files.remove(0);
        handles.push(adopt(move(file)));
    }
    return { count: packet.count, handles: move(handles) };
}

export function receiveHandles(port: Endpoint, data: mut<Slice<uint8>>): Packet | null {
    return receive(port.acquire(), data);
}
