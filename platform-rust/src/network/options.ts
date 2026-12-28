import { Error as IoError } from "std::io";
import { size_of, zeroed } from "std::mem";
import { Ipv4Addr, Ipv6Addr } from "std::net";
import {
    getsockopt, setsockopt, getsockname, sockaddr_storage, sockaddr_in6,
    SOL_SOCKET, SO_REUSEADDR, SO_REUSEPORT, SO_BROADCAST, SO_KEEPALIVE,
    SO_SNDBUF, SO_RCVBUF, SO_LINGER, linger, AF_INET, AF_INET6,
    IPPROTO_TCP, TCP_NODELAY, TCP_KEEPIDLE, TCP_KEEPALIVE, TCP_KEEPINTVL, TCP_KEEPCNT,
    IPPROTO_IP, IP_TTL, IP_MULTICAST_TTL, IP_MULTICAST_LOOP, IP_ADD_MEMBERSHIP, IP_DROP_MEMBERSHIP,
    IPPROTO_IPV6, IPV6_V6ONLY, IPV6_UNICAST_HOPS, IPV6_MULTICAST_HOPS, IPV6_MULTICAST_LOOP,
    IPV6_ADD_MEMBERSHIP, IPV6_DROP_MEMBERSHIP, IPV6_JOIN_GROUP, IPV6_LEAVE_GROUP,
    ifaddrs, getifaddrs, freeifaddrs, if_nametoindex, memcpy, htonl, ip_mreq, ipv6_mreq
} from "libc";
import { Endpoint } from "../io";
import { linux } from "../system/host";
import { storageSize } from "./layout";
import {
    Address, Option, Reuse, IPv6Only, ResetOnClose, KeepAlive, BufferSize,
    TimeToLive, Broadcast, NoDelay, MulticastLoopback, Membership
} from "./types";

export function readOption(fd: int32, key: int32): int32 {
    let value: int32 = 0;
    const size = uint32(size_of<int32>());
    let length = size;
    if (unsafe(() => getsockopt(fd, SOL_SOCKET, key, value, length)) < 0) throw IoError.last_os_error();
    if (length !== size) throw new Error("EINVAL: Wrong size for socket option");
    return value;
}

function set<T extends int32 | uint8 | linger | ip_mreq | ipv6_mreq>(
    fd: int32, level: int32, key: int32, value: T
): void {
    const length = uint32(size_of<T>());
    if (unsafe(() => setsockopt(fd, level, key, value, length)) < 0) throw IoError.last_os_error();
}

export function integerOption(fd: int32, level: int32, key: int32, value: int32): void {
    set<int32>(fd, level, key, value);
}

export function bufferSize(port: Endpoint, sending: boolean): uint32 {
    const lease = port.acquire();
    const size = readOption(lease.descriptor(), sending ? SO_SNDBUF : SO_RCVBUF);
    if (size < 0) throw new Error("EOVERFLOW: Negative socket buffer size");
    return uint32(size);
}

function ipv6(fd: int32): boolean {
    let value = unsafe(() => zeroed<sockaddr_storage>());
    let length = storageSize();
    if (unsafe(() => getsockname(fd, value, length)) < 0) throw IoError.last_os_error();
    if (length < 2 || length > storageSize()) throw new Error("EINVAL: Invalid socket address length");
    const family = int32(value.ss_family);
    if (family === AF_INET6) return true;
    if (family === AF_INET) return false;
    throw new Error("EAFNOSUPPORT: Expected IP socket");
}

function interfaceIndex(local: Address | null): uint32 {
    if (local === null) return 0;
    if (local.scope !== 0) return local.scope;
    const target = Ipv6Addr.from_str(local.text);
    if (target.is_unspecified()) return 0;
    const bits = target.to_bits();
    return unsafe(() => {
        let first: ifaddrs | null = null;
        if (getifaddrs(first) < 0) throw IoError.last_os_error();
        if (first === null) throw new Error("ENODEV: No local interfaces");
        try {
            let current: ifaddrs | null = first;
            while (current !== null) {
                const source = current.ifa_addr;
                if (source !== null && int32(source.sa_family) === AF_INET6) {
                    let value = zeroed<sockaddr_in6>();
                    memcpy(value, source, size_of<sockaddr_in6>());
                    if (Ipv6Addr.from(value.sin6_addr.s6_addr).to_bits() === bits) {
                        const name = current.ifa_name;
                        if (name === null) throw new Error("ENODEV: Missing interface name");
                        const index = if_nametoindex(name);
                        if (index === 0) throw IoError.last_os_error();
                        return index;
                    }
                }
                current = current.ifa_next;
            }
            throw new Error("ENODEV: Unknown local IPv6 interface");
        } finally {
            freeifaddrs(first);
        }
    });
}

function membership(fd: int32, request: Membership): void {
    const local = request.local;
    if (request.group.family === 4) {
        const address = local === null ? 0 : htonl(Ipv4Addr.from_str(local.text).to_bits());
        const value: ip_mreq = {
            imr_multiaddr: { s_addr: htonl(Ipv4Addr.from_str(request.group.text).to_bits()) },
            imr_interface: { s_addr: address }
        };
        set<ip_mreq>(fd, IPPROTO_IP, request.add ? IP_ADD_MEMBERSHIP : IP_DROP_MEMBERSHIP, value);
        return;
    }
    if (request.group.family !== 6) throw new Error("EAFNOSUPPORT: Expected multicast address");
    const value: ipv6_mreq = {
        ipv6mr_multiaddr: { s6_addr: Ipv6Addr.from_str(request.group.text).octets() },
        ipv6mr_interface: local === null ? request.group.scope : interfaceIndex(local)
    };
    if (linux()) set<ipv6_mreq>(fd, IPPROTO_IPV6, request.add ? IPV6_ADD_MEMBERSHIP : IPV6_DROP_MEMBERSHIP, value);
    else set<ipv6_mreq>(fd, IPPROTO_IPV6, request.add ? IPV6_JOIN_GROUP : IPV6_LEAVE_GROUP, value);
}

function keepAlive(fd: int32, request: KeepAlive): void {
    integerOption(fd, SOL_SOCKET, SO_KEEPALIVE, request.enabled ? 1 : 0);
    if (!request.enabled || request.milliseconds < 1000) return;
    const seconds = int32(request.milliseconds / 1000);
    if (linux()) integerOption(fd, IPPROTO_TCP, TCP_KEEPIDLE, seconds);
    else integerOption(fd, IPPROTO_TCP, TCP_KEEPALIVE, seconds);
    integerOption(fd, IPPROTO_TCP, TCP_KEEPINTVL, 1);
    integerOption(fd, IPPROTO_TCP, TCP_KEEPCNT, 10);
}

function lifetime(fd: int32, request: TimeToLive): void {
    if (ipv6(fd)) {
        const key = request.multicast ? IPV6_MULTICAST_HOPS : IPV6_UNICAST_HOPS;
        integerOption(fd, IPPROTO_IPV6, key, int32(request.hops));
    } else if (request.multicast) set<uint8>(fd, IPPROTO_IP, IP_MULTICAST_TTL, uint8(request.hops));
    else integerOption(fd, IPPROTO_IP, IP_TTL, int32(request.hops));
}

export function setOption(port: Endpoint, request: Option): void {
    const lease = port.acquire();
    const fd = lease.descriptor();
    if (is<Reuse>(request)) {
        integerOption(fd, SOL_SOCKET, SO_REUSEADDR, 1);
        if (request.port) integerOption(fd, SOL_SOCKET, SO_REUSEPORT, 1);
    } else if (is<IPv6Only>(request)) integerOption(fd, IPPROTO_IPV6, IPV6_V6ONLY, 1);
    else if (is<ResetOnClose>(request)) set<linger>(fd, SOL_SOCKET, SO_LINGER, { l_onoff: 1, l_linger: 0 });
    else if (is<NoDelay>(request)) integerOption(fd, IPPROTO_TCP, TCP_NODELAY, request.enabled ? 1 : 0);
    else if (is<KeepAlive>(request)) keepAlive(fd, request);
    else if (is<BufferSize>(request)) {
        if (request.bytes > 2147483647) throw new Error("EINVAL: Socket buffer size out of range");
        integerOption(fd, SOL_SOCKET, request.send ? SO_SNDBUF : SO_RCVBUF, int32(request.bytes));
    } else if (is<TimeToLive>(request)) lifetime(fd, request);
    else if (is<Broadcast>(request)) integerOption(fd, SOL_SOCKET, SO_BROADCAST, request.enabled ? 1 : 0);
    else if (is<MulticastLoopback>(request)) {
        if (ipv6(fd)) integerOption(fd, IPPROTO_IPV6, IPV6_MULTICAST_LOOP, request.enabled ? 1 : 0);
        else set<uint8>(fd, IPPROTO_IP, IP_MULTICAST_LOOP, request.enabled ? 1 : 0);
    } else membership(fd, request);
}
