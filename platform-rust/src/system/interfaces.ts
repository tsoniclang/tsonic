import { HashMap } from "std::collections";
import { CStr } from "std::ffi";
import { Error as IoError } from "std::io";
import { size_of, zeroed } from "std::mem";
import { Ipv4Addr, Ipv6Addr } from "std::net";
import {
    ifaddrs, getifaddrs, freeifaddrs, IFF_LOOPBACK, AF_INET, AF_INET6, AF_LINK, AF_PACKET,
    sockaddr_in, sockaddr_in6, sockaddr_ll, sockaddr_dl, ntohl, memcpy
} from "libc";
import { linux } from "./host";

export type InterfaceAddress = {
    owner: uint32, family: int32, address: string, netmask: string, mac: string,
    internal: boolean, scope: uint32 | null
};
export type Interfaces = { names: string[], rows: InterfaceAddress[] };

function digit(n: uint8): uint8 { return n < 10 ? n + 48 : n + 87; }

function hardware(bytes: Slice<uint8>): string {
    let text: uint8[] = [];
    for (const byte of bytes) {
        if (text.count !== 0) text.add(58);
        text.add(digit(byte >> 4));
        text.add(digit(byte & 15));
    }
    return string.fromBytes(text) ?? "";
}

export function snapshot(): Interfaces {
    return unsafe(() => {
        let first: ifaddrs | null = null;
        if (getifaddrs(first) < 0) throw IoError.last_os_error();
        if (first === null) return { names: [], rows: [] };
        try {
            let names: string[] = [];
            let indices = new HashMap<string, uint32>();
            let links: string[] = [];
            let rows: InterfaceAddress[] = [];
            let current: ifaddrs | null = first;
            while (current !== null) {
                const key = current.ifa_name;
                if (key === null) throw new Error("Missing interface name");
                const name = CStr.from_ptr(key).to_str();
                if (!indices.contains_key(name)) {
                    indices.insert(name, names.count);
                    names.add(name);
                    links.add("");
                }
                const owner = indices.get(name);
                if (owner === null) throw new Error("Missing interface index");
                const source = current.ifa_addr;
                if (source !== null) {
                    if (linux()) {
                        if (int32(source.sa_family) === AF_PACKET) {
                            let link = zeroed<sockaddr_ll>();
                            memcpy(link, source, size_of<sockaddr_ll>());
                            const count = uint32(link.sll_halen);
                            if (count > link.sll_addr.count) throw new Error("Invalid packet address length");
                            links[owner] = hardware(link.sll_addr.slice(0, count));
                        }
                    } else if (int32(source.sa_family) === AF_LINK) {
                        let link = zeroed<sockaddr_dl>();
                        const length = uint32(source.sa_len);
                        const header = uint32(size_of<sockaddr_dl>()) - link.sdl_data.count;
                        if (length < header) throw new Error("Short link address");
                        memcpy(link, source, uint64(header));
                        const start = header + uint32(link.sdl_nlen);
                        const end = start + uint32(link.sdl_alen);
                        if (end > length) throw new Error("Invalid hardware address length");
                        let data: uint8[] = [];
                        data.resize(length, 0);
                        memcpy(data.slice(0), source, uint64(length));
                        links[owner] = hardware(data.slice(start, end));
                    }
                }
                current = current.ifa_next;
            }
            current = first;
            while (current !== null) {
                const source = current.ifa_addr;
                if (source !== null && (int32(source.sa_family) === AF_INET || int32(source.sa_family) === AF_INET6)) {
                    const key = current.ifa_name;
                    if (key === null) throw new Error("Missing interface name");
                    const owner = indices.get(CStr.from_ptr(key).to_str());
                    if (owner === null) throw new Error("Missing interface index");
                    const mask = current.ifa_netmask;
                    if (mask === null) throw new Error("Missing network mask");
                    const internal = (uint32(current.ifa_flags) & uint32(IFF_LOOPBACK)) !== 0;
                    const mac = links[owner];
                    if (int32(source.sa_family) === AF_INET) {
                        let ip = zeroed<sockaddr_in>();
                        let net = zeroed<sockaddr_in>();
                        const size = size_of<sockaddr_in>();
                        let length = size;
                        if (!linux()) {
                            if (uint64(source.sa_len) < size) throw new Error("Short IPv4 address");
                            if (uint64(mask.sa_len) < length) length = uint64(mask.sa_len);
                        }
                        memcpy(ip, source, size);
                        memcpy(net, mask, length);
                        const address = Ipv4Addr.from_bits(ntohl(ip.sin_addr.s_addr)).to_string();
                        const netmask = Ipv4Addr.from_bits(ntohl(net.sin_addr.s_addr)).to_string();
                        rows.add({ owner, family: 4, address, netmask, mac, internal, scope: null });
                    } else {
                        let ip = zeroed<sockaddr_in6>();
                        let net = zeroed<sockaddr_in6>();
                        const size = size_of<sockaddr_in6>();
                        let length = size;
                        if (!linux()) {
                            if (uint64(source.sa_len) < size) throw new Error("Short IPv6 address");
                            if (uint64(mask.sa_len) < length) length = uint64(mask.sa_len);
                        }
                        memcpy(ip, source, size);
                        memcpy(net, mask, length);
                        const address = Ipv6Addr.from(ip.sin6_addr.s6_addr).to_string();
                        const netmask = Ipv6Addr.from(net.sin6_addr.s6_addr).to_string();
                        rows.add({ owner, family: 6, address, netmask, mac, internal, scope: ip.sin6_scope_id });
                    }
                }
                current = current.ifa_next;
            }
            return { names: move(names), rows: move(rows) };
        } finally {
            freeifaddrs(first);
        }
    });
}
