import { align_of, size_of, zeroed } from "std::mem";
import { Ipv4Addr, Ipv6Addr } from "std::net";
import {
    AF_INET, AF_INET6, AF_UNIX, AF_UNSPEC, htons, ntohs, htonl, ntohl, memcpy,
    sockaddr, sockaddr_in, sockaddr_in6, sockaddr_un, sockaddr_storage
} from "libc";
import { linux } from "../system/host";
import { address as firstAddress, Pointer } from "../pointers";
import { Address } from "./types";

export function domain(family: int32, lookup: boolean): int32 {
    if (family === 4) return AF_INET;
    if (family === 6) return AF_INET6;
    if (family === 0) return lookup ? AF_UNSPEC : AF_UNIX;
    throw new Error("EAFNOSUPPORT: Invalid address family");
}

export type NativeAddress = {
    storage: uint64[16],
    length: uint32
};

export function emptyStorage(length: uint32): uint64[16] {
    if (length > storageSize() || size_of<sockaddr_storage>() !== 128 ||
        align_of<sockaddr_storage>() > align_of<uint64>()) return badLength();
    return new uint64[16]();
}

// The caller keeps the words stationary until the call returns.
export function socketAddress(storage: mut<uint64[16]>): Pointer<sockaddr> {
    const start = unsafe(() => firstAddress<uint64>(storage.slice(0)));
    return start.cast<sockaddr>();
}

function unixName(text: string): NativeAddress {
    const bytes = text.toBytes();
    const abstractName = text.startsWith("\x00");
    if (bytes.count === 0 || (!abstractName && text.contains("\x00"))) {
        throw new Error("EINVAL: Invalid Unix socket name");
    }
    if (abstractName && !linux()) throw new Error("EAFNOSUPPORT: Abstract socket name");
    let value = unsafe(() => zeroed<sockaddr_un>());
    const capacity = value.sun_path.slice(0).count;
    if (bytes.count > capacity || (!abstractName && bytes.count === capacity)) {
        throw new Error("ENAMETOOLONG: Unix socket name");
    }
    const header = uint32(size_of<sockaddr_un>()) - capacity;
    const length = header + bytes.count + (abstractName ? 0 : 1);
    if (linux()) value.sun_family = uint16(AF_UNIX);
    else value.sun_family = uint8(AF_UNIX);
    if (!linux()) value.sun_len = uint8(length);
    unsafe(() => memcpy(value.sun_path.slice(0), bytes.slice(), uint64(bytes.count)));
    let storage = emptyStorage(length);
    const destination = socketAddress(storage).cast<uint8>();
    unsafe(() => memcpy(destination, value, uint64(length)));
    return { storage: move(storage), length };
}

export function nativeAddress(address: Address): NativeAddress {
    if (address.family === 0) return unixName(address.text);
    if (address.family === 4) {
        let value = unsafe(() => zeroed<sockaddr_in>());
        const length = uint32(size_of<sockaddr_in>());
        if (linux()) value.sin_family = uint16(AF_INET);
        else value.sin_family = uint8(AF_INET);
        if (!linux()) value.sin_len = uint8(length);
        value.sin_port = htons(address.port);
        value.sin_addr.s_addr = htonl(Ipv4Addr.from_str(address.text).to_bits());
        let storage = emptyStorage(length);
        const destination = socketAddress(storage).cast<uint8>();
        unsafe(() => memcpy(destination, value, uint64(length)));
        return { storage: move(storage), length };
    }
    if (address.family !== 6) throw new Error("EAFNOSUPPORT: Invalid IP family");
    let value = unsafe(() => zeroed<sockaddr_in6>());
    const length = uint32(size_of<sockaddr_in6>());
    if (linux()) value.sin6_family = uint16(AF_INET6);
    else value.sin6_family = uint8(AF_INET6);
    if (!linux()) value.sin6_len = uint8(length);
    value.sin6_port = htons(address.port);
    value.sin6_addr.s6_addr = Ipv6Addr.from_str(address.text).octets();
    value.sin6_scope_id = address.scope;
    let storage = emptyStorage(length);
    const destination = socketAddress(storage).cast<uint8>();
    unsafe(() => memcpy(destination, value, uint64(length)));
    return { storage: move(storage), length };
}

export function storageSize(): uint32 { return uint32(size_of<sockaddr_storage>()); }

function badLength(): never { throw new Error("EINVAL: Invalid socket address length"); }

export function addressFrom(storage: mut<uint64[16]>, length: uint32): Address {
    if (length < 2 || length > storageSize()) return badLength();
    const raw = socketAddress(storage);
    const family = int32(unsafe(() => raw.read()).sa_family);
    const source = raw.cast<uint8>();
    if (family === AF_INET) {
        const size = size_of<sockaddr_in>();
        if (uint64(length) < size) return badLength();
        let ip = unsafe(() => zeroed<sockaddr_in>());
        unsafe(() => memcpy(ip, source, size));
        const text = Ipv4Addr.from_bits(ntohl(ip.sin_addr.s_addr)).to_string();
        return new Address(4, text, ntohs(ip.sin_port), 0);
    }
    if (family === AF_INET6) {
        const size = size_of<sockaddr_in6>();
        if (uint64(length) < size) return badLength();
        let ip = unsafe(() => zeroed<sockaddr_in6>());
        unsafe(() => memcpy(ip, source, size));
        const text = Ipv6Addr.from(ip.sin6_addr.s6_addr).to_string();
        return new Address(6, text, ntohs(ip.sin6_port), ip.sin6_scope_id);
    }
    if (family !== AF_UNIX) throw new Error("EAFNOSUPPORT: Unknown socket family");
    let local = unsafe(() => zeroed<sockaddr_un>());
    const size = uint32(size_of<sockaddr_un>());
    const header = size - local.sun_path.slice(0).count;
    // Linux may append a zero just past a full pathname on output.
    if (length < header || length > size + 1) return badLength();
    const used = length > size ? size : length;
    unsafe(() => memcpy(local, source, uint64(used)));
    const abstractName = linux() && used > header && local.sun_path[0] === 0;
    let bytes: uint8[] = [];
    for (let i: uint32 = 0; i < used - header; i += 1) {
        const byte = uint8(local.sun_path[i]);
        if (byte === 0 && !abstractName) break;
        bytes.add(byte);
    }
    const text = string.fromBytes(bytes);
    if (text === null) throw new Error("EINVAL: Unix socket name is not UTF-8");
    return new Address(0, text, 0, 0);
}
