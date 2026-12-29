import { unsafe } from "lang:unsafe";
import { Error as IoError } from "std::io";
import { File } from "std::fs";
import { size_of, zeroed } from "std::mem";
import {
    socket,
    accept as takeSocket,
    accept4,
    bind as bindFd,
    listen as listenFd,
    connect as connectFd,
    getpeername,
    getsockname,
    shutdown,
    recvmsg,
    msghdr,
    iovec,
    MSG_TRUNC,
    sendto,
    send as sendFd,
    fcntl,
    sockaddr,
    AF_UNSPEC,
    SOCK_STREAM,
    SOCK_DGRAM,
    SOCK_NONBLOCK,
    SOCK_CLOEXEC,
    F_SETFD,
    FD_CLOEXEC,
    F_GETFL,
    F_SETFL,
    O_NONBLOCK,
    SO_NOSIGPIPE,
    SHUT_WR,
    EAGAIN,
    EWOULDBLOCK,
    EINPROGRESS,
    EALREADY,
    SOL_SOCKET,
    SO_SNDBUF,
    SO_RCVBUF,
    SO_ERROR,
    MSG_NOSIGNAL,
} from "libc";
import { address } from "../pointers";
import { adopt, Endpoint, Lease } from "../io";
import { linux } from "../system/host";
import { Address, Packet, Option } from "./types";
import { nativeAddress, addressFrom, domain, storageSize, socketAddress, emptyStorage } from "./layout";
import { readOption, integerOption, applyOption } from "./options";

export function bufferSize(port: Endpoint, sending: boolean): uint32 {
    const lease = port.acquire();
    const size = readOption(lease.descriptor(), sending ? SO_SNDBUF : SO_RCVBUF);
    if (size < 0) {
        throw new Error("EOVERFLOW: Negative socket buffer size");
    }
    return uint32(size);
}

export function setOption(port: Endpoint, request: Option): void {
    const lease = port.acquire();
    applyOption(lease.descriptor(), request);
}

// The descriptor comes exclusively from successful socket or accept here.
function publish(fd: int32): Endpoint {
    const file = unsafe(() => File.from_raw_fd(fd));
    if (!linux()) {
        if (unsafe(() => fcntl(fd, F_SETFD, FD_CLOEXEC)) < 0) {
            throw IoError.last_os_error();
        }
        const flags = unsafe(() => fcntl(fd, F_GETFL));
        if (flags < 0) {
            throw IoError.last_os_error();
        }
        if (unsafe(() => fcntl(fd, F_SETFL, flags | O_NONBLOCK)) < 0) {
            throw IoError.last_os_error();
        }
        integerOption(fd, SOL_SOCKET, SO_NOSIGPIPE, 1);
    }
    return adopt(move(file));
}

export function open(family: int32, datagram: boolean): Endpoint {
    const af = domain(family, false);
    let kind = datagram ? SOCK_DGRAM : SOCK_STREAM;
    if (linux()) {
        kind |= SOCK_NONBLOCK | SOCK_CLOEXEC;
    }
    const fd = unsafe(() => socket(af, kind, 0));
    if (fd < 0) {
        throw IoError.last_os_error();
    }
    return publish(fd);
}

export function bind(port: Endpoint, address: Address): void {
    let native = nativeAddress(address);
    const input = socketAddress(native.storage);
    const lease = port.acquire();
    const fd = lease.descriptor();
    if (unsafe(() => bindFd(fd, input, native.length)) < 0) {
        throw IoError.last_os_error();
    }
}

export function listen(port: Endpoint, backlog: int32): void {
    const lease = port.acquire();
    const fd = lease.descriptor();
    if (unsafe(() => listenFd(fd, backlog)) < 0) {
        throw IoError.last_os_error();
    }
}

function blocked(error: IoError): boolean {
    const code = error.raw_os_error();
    if (code === null) {
        return false;
    }
    return code === EAGAIN || code === EWOULDBLOCK;
}

function take(lease: Lease): Endpoint | null {
    const fd = lease.descriptor();
    let storage = emptyStorage(storageSize());
    const output = socketAddress(storage);
    let length: uint32[1] = [storageSize()];
    let accepted: int32;
    if (linux()) {
        accepted = unsafe(() => accept4(fd, output, length.slice(0), SOCK_NONBLOCK | SOCK_CLOEXEC));
    } else {
        accepted = unsafe(() => takeSocket(fd, output, length.slice(0)));
    }
    if (accepted >= 0) {
        return publish(accepted);
    }
    const error = IoError.last_os_error();
    if (blocked(error)) {
        return null;
    }
    throw move(error);
}

export function accept(port: Endpoint): Endpoint | null {
    return take(port.acquire());
}

export function connect(port: Endpoint, address: Address): boolean {
    let native = nativeAddress(address);
    const input = socketAddress(native.storage);
    const lease = port.acquire();
    const fd = lease.descriptor();
    if (unsafe(() => connectFd(fd, input, native.length)) === 0) {
        return true;
    }
    const error = IoError.last_os_error();
    const code = error.raw_os_error();
    if (code === null) {
        throw move(error);
    }
    if (code === EINPROGRESS || code === EALREADY) {
        return false;
    }
    throw move(error);
}

export function finishConnect(port: Endpoint): void {
    const lease = port.acquire();
    const error = readOption(lease.descriptor(), SO_ERROR);
    if (error !== 0) {
        throw IoError.from_raw_os_error(error);
    }
}

export function datagramPeer(port: Endpoint, address: Address | null): void {
    const lease = port.acquire();
    const fd = lease.descriptor();
    if (address !== null) {
        let native = nativeAddress(address);
        const input = socketAddress(native.storage);
        if (unsafe(() => connectFd(fd, input, native.length)) < 0) {
            throw IoError.last_os_error();
        }
        return;
    }
    let empty = unsafe(() => zeroed<sockaddr>());
    if (linux()) {
        empty.sa_family = uint16(AF_UNSPEC);
    } else {
        empty.sa_family = uint8(AF_UNSPEC);
    }
    const length = uint32(size_of<sockaddr>());
    if (!linux()) {
        empty.sa_len = uint8(length);
    }
    let storage = emptyStorage(length);
    const input = socketAddress(storage);
    unsafe(() => input.write(move(empty)));
    if (unsafe(() => connectFd(fd, input, length)) < 0) {
        throw IoError.last_os_error();
    }
}

export function name(port: Endpoint, peer: boolean): Address {
    const lease = port.acquire();
    const fd = lease.descriptor();
    let storage = emptyStorage(storageSize());
    const output = socketAddress(storage);
    let length: uint32[1] = [storageSize()];
    const status = peer
        ? unsafe(() => getpeername(fd, output, length.slice(0)))
        : unsafe(() => getsockname(fd, output, length.slice(0)));
    if (status < 0) {
        throw IoError.last_os_error();
    }
    return addressFrom(storage, length[0]);
}

export function halfClose(port: Endpoint): void {
    const lease = port.acquire();
    const fd = lease.descriptor();
    if (unsafe(() => shutdown(fd, SHUT_WR)) < 0) {
        throw IoError.last_os_error();
    }
}

export function receive(port: Endpoint, data: mut<Slice<uint8>>): Packet | null {
    const capacity = data.len();
    if (capacity === 0) {
        throw new Error("EINVAL: Empty datagram receive buffer");
    }
    const lease = port.acquire();
    const fd = lease.descriptor();
    let storage = emptyStorage(storageSize());
    const output = socketAddress(storage);
    let payload = unsafe(() => zeroed<iovec>());
    payload.iov_base = unsafe(() => address<uint8>(data.slice(0)));
    payload.iov_len = uint64(capacity);
    let vector: iovec[1] = [move(payload)];
    let message = unsafe(() => zeroed<msghdr>());
    message.msg_name = output.cast<uint8>();
    message.msg_namelen = storageSize();
    message.msg_iov = unsafe(() => address<iovec>(vector.slice(0)));
    message.msg_iovlen = 1;
    const count = unsafe(() => recvmsg(fd, message, 0));
    if (count < 0) {
        const error = IoError.last_os_error();
        if (blocked(error)) {
            return null;
        }
        throw move(error);
    }
    if ((message.msg_flags & MSG_TRUNC) !== 0 || count > int64(capacity)) {
        throw new Error("EMSGSIZE: Datagram exceeds the receive buffer");
    }
    return new Packet(addressFrom(storage, message.msg_namelen), uint32(count));
}

export function send(port: Endpoint, data: Slice<uint8>, destination: Address | null): boolean {
    const lease = port.acquire();
    const fd = lease.descriptor();
    const length = uint64(data.len());
    let count: int64;
    if (destination === null) {
        count = unsafe(() => sendFd(fd, data, length, MSG_NOSIGNAL));
    } else {
        let native = nativeAddress(destination);
        const input = socketAddress(native.storage);
        count = unsafe(() => sendto(fd, data, length, MSG_NOSIGNAL, input, native.length));
    }
    if (count < 0) {
        const error = IoError.last_os_error();
        if (blocked(error)) {
            return false;
        }
        throw move(error);
    }
    if (uint64(count) !== length) {
        throw new Error("EMSGSIZE: Incomplete datagram");
    }
    return true;
}
