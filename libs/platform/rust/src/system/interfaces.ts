import { decodeUtf8 } from "../text";
import { Plain } from "lang:capabilities";
import { unsafe } from "lang:unsafe";
import { Pointer, address as firstAddress, copyPrefix } from "../pointers";
import { Error as IoError } from "std::io";
import { size_of, zeroed } from "std::mem";
import { Ipv4Addr, Ipv6Addr } from "std::net";
import {
    getifaddrs,
    freeifaddrs,
    sockaddr,
    c_char,
    IF_NAMESIZE,
    ifaddrs,
    IFF_LOOPBACK,
    AF_INET,
    AF_INET6,
    AF_LINK,
    AF_PACKET,
    sockaddr_in,
    sockaddr_in6,
    sockaddr_ll,
    sockaddr_dl,
    ntohl,
} from "libc";
import { linux } from "./host";

export type InterfaceAddress = {
    owner: uint32;
    family: int32;
    address: string;
    netmask: string;
    mac: string;
    internal: boolean;
    scope: uint32 | null;
};
export type Interfaces = { names: string[]; rows: InterfaceAddress[] };

function digit(n: uint8): uint8 {
    return n < 10 ? n + 48 : n + 87;
}

function hardware(bytes: Slice<uint8>): string {
    let text: uint8[] = [];
    for (const byte of bytes) {
        if (text.len() !== 0) {
            text.push(58);
        }
        text.push(digit(byte >> 4));
        text.push(digit(byte & 15));
    }
    return decodeUtf8(text.slice(0), "Invalid hardware address");
}

function nameOf(name: Pointer<c_char> | null): string {
    if (name === null) {
        throw new Error("Missing interface name");
    }
    const start = name.cast<uint8>();
    let bytes: uint8[] = [];
    for (let i: uint32 = 0; i < uint32(IF_NAMESIZE); i += 1) {
        const cell = unsafe(() => start.offset(int64(i)));
        const byte = unsafe(() => cell.read());
        if (byte === 0) {
            return decodeUtf8(bytes.slice(0), "Invalid interface name");
        }
        bytes.push(byte);
    }
    throw new Error("Unterminated interface name");
}

function familyOf(source: Pointer<sockaddr>): int32 {
    if (linux()) {
        const family = source.cast<uint16>();
        return int32(unsafe(() => family.read()));
    }
    const bytes = source.cast<uint8>();
    if (unsafe(() => bytes.read()) < 2) {
        throw new Error("Short interface address");
    }
    const family = unsafe(() => bytes.offset(1));
    return int32(unsafe(() => family.read()));
}

function lengthOf(source: Pointer<sockaddr>): uint32 {
    const bytes = source.cast<uint8>();
    return uint32(unsafe(() => bytes.read()));
}

// A Darwin netmask may omit its trailing zero bytes.
function record<T extends Plain>(source: Pointer<sockaddr>, mask: boolean): T {
    const input = source.cast<T>();
    if (linux()) {
        return unsafe(() => input.read());
    }
    const size = uint32(size_of<T>());
    const length = lengthOf(source);
    if (length >= size) {
        return unsafe(() => input.read());
    }
    if (!mask) {
        throw new Error("Short interface address");
    }
    let row: T[1] = [unsafe(() => zeroed<T>())];
    const output = unsafe(() => firstAddress<T>(row.slice(0)));
    if (length > 0) {
        unsafe(() => copyPrefix<uint8>(output.cast<uint8>(), source.cast<uint8>(), length));
    }
    return unsafe(() => output.read());
}

function hardwareOf(source: Pointer<sockaddr>, family: int32): string | null {
    if (linux()) {
        if (family !== AF_PACKET) {
            return null;
        }
        const input = source.cast<sockaddr_ll>();
        const link = unsafe(() => input.read());
        const count = uint32(link.sll_halen);
        if (count > link.sll_addr.slice(0).len()) {
            throw new Error("Invalid packet address length");
        }
        return hardware(link.sll_addr.slice(0, count));
    } else {
        if (family !== AF_LINK) {
            return null;
        }
        let row: sockaddr_dl[1] = [unsafe(() => zeroed<sockaddr_dl>())];
        const length = lengthOf(source);
        const header = uint32(size_of<sockaddr_dl>()) - row[0].sdl_data.slice(0).len();
        if (length < header) {
            throw new Error("Short link address");
        }
        const output = unsafe(() => firstAddress<sockaddr_dl>(row.slice(0)));
        const input = source.cast<uint8>();
        unsafe(() => copyPrefix<uint8>(output.cast<uint8>(), input, header));
        const start = header + uint32(row[0].sdl_nlen);
        const count = uint32(row[0].sdl_alen);
        if (start + count > length) {
            throw new Error("Invalid hardware address length");
        }
        if (count === 0) {
            return "";
        }
        let data: uint8[] = [];
        data.resize(count, 0);
        const bytes = unsafe(() => firstAddress<uint8>(data.slice(0)));
        const first = unsafe(() => input.offset(int64(start)));
        unsafe(() => copyPrefix<uint8>(bytes, first, count));
        return hardware(data.slice(0));
    }
}

export function snapshot(index: mut<(name: string) => uint32>): InterfaceAddress[] {
    let first: Pointer<ifaddrs> | null = null;
    if (unsafe(() => getifaddrs(first)) < 0) {
        throw IoError.last_os_error();
    }
    if (first === null) {
        return [];
    }
    const head = first;
    try {
        let links: string[] = [];
        let rows: InterfaceAddress[] = [];
        let current: Pointer<ifaddrs> | null = head;
        while (current !== null) {
            const pointer = current;
            const row = unsafe(() => pointer.read());
            current = row.ifa_next;
            const owner = index(nameOf(row.ifa_name));
            if (owner === links.len()) {
                links.push("");
            }
            const source = row.ifa_addr;
            if (source === null) {
                continue;
            }
            const mac = hardwareOf(source, familyOf(source));
            if (mac !== null) {
                links[owner] = mac;
            }
        }
        current = head;
        while (current !== null) {
            const pointer = current;
            const row = unsafe(() => pointer.read());
            current = row.ifa_next;
            const source = row.ifa_addr;
            if (source === null) {
                continue;
            }
            const family = familyOf(source);
            if (family !== AF_INET && family !== AF_INET6) {
                continue;
            }
            const owner = index(nameOf(row.ifa_name));
            const mask = row.ifa_netmask;
            if (mask === null) {
                throw new Error("Missing network mask");
            }
            const internal = (uint32(row.ifa_flags) & uint32(IFF_LOOPBACK)) !== 0;
            const mac = links[owner];
            if (family === AF_INET) {
                const ip = record<sockaddr_in>(source, false);
                const net = record<sockaddr_in>(mask, true);
                const address = Ipv4Addr.from_bits(ntohl(ip.sin_addr.s_addr)).to_string();
                const netmask = Ipv4Addr.from_bits(ntohl(net.sin_addr.s_addr)).to_string();
                rows.push({ owner, family: 4, address, netmask, mac, internal, scope: null });
            } else {
                const ip = record<sockaddr_in6>(source, false);
                const net = record<sockaddr_in6>(mask, true);
                const address = Ipv6Addr.from(ip.sin6_addr.s6_addr).to_string();
                const netmask = Ipv6Addr.from(net.sin6_addr.s6_addr).to_string();
                rows.push({ owner, family: 6, address, netmask, mac, internal, scope: ip.sin6_scope_id });
            }
        }
        return move(rows);
    } finally {
        unsafe(() => freeifaddrs(head));
    }
}
