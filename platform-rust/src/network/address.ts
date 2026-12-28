import { CString } from "std::ffi";
import { Error as IoError } from "std::io";
import { zeroed } from "std::mem";
import {
    if_nametoindex, addrinfo, getaddrinfo, freeaddrinfo, getnameinfo, memcpy, sockaddr_storage,
    SOCK_DGRAM, SOCK_STREAM, AI_NUMERICSERV, AI_V4MAPPED, AI_ALL, AI_ADDRCONFIG,
    EAI_SYSTEM, EAI_NONAME, EAI_AGAIN, NI_NAMEREQD, NI_MAXHOST, NI_MAXSERV
} from "libc";
import { Address } from "./types";
import { addressFrom, domain, nativeAddress, storageSize } from "./layout";

export function scopeIndex(zone: string): uint32 {
    const name = new CString(zone);
    const index = unsafe(() => if_nametoindex(name));
    if (index === 0) throw IoError.last_os_error();
    return index;
}

function resolverError(code: int32): never {
    if (code === EAI_SYSTEM) throw IoError.last_os_error();
    if (code === EAI_NONAME) throw new Error("ENOTFOUND: Name not found");
    if (code === EAI_AGAIN) throw new Error("EAI_AGAIN: Temporary name service failure");
    throw new Error(`Name service failed (${code})`);
}

function hints(flags: int32): int32 {
    if ((flags & 56) !== flags) throw new Error("EINVAL: Invalid address hints");
    let bits = AI_NUMERICSERV;
    if ((flags & 8) !== 0) bits |= AI_V4MAPPED;
    if ((flags & 16) !== 0) bits |= AI_ALL;
    if ((flags & 32) !== 0) bits |= AI_ADDRCONFIG;
    return bits;
}

export function resolveHost(
    host: string, port: uint16, family: int32, datagram: boolean, flags: int32
): Address[] {
    const name = new CString(host);
    const service = new CString(`${port}`);
    let query = unsafe(() => zeroed<addrinfo>());
    query.ai_family = domain(family, true);
    query.ai_socktype = datagram ? SOCK_DGRAM : SOCK_STREAM;
    query.ai_flags = hints(flags);
    return unsafe(() => {
        let first: addrinfo | null = null;
        const code = getaddrinfo(name, service, query, first);
        if (code !== 0) return resolverError(code);
        if (first === null) return [];
        try {
            let results: Address[] = [];
            let current: addrinfo | null = first;
            while (current !== null) {
                const source = current.ai_addr;
                const count = current.ai_addrlen;
                if (source === null || count < 2 || count > storageSize()) {
                    throw new Error("EINVAL: Invalid name service address");
                }
                let storage = zeroed<sockaddr_storage>();
                memcpy(storage, source, uint64(count));
                results.add(addressFrom(storage, count));
                current = current.ai_next;
            }
            return move(results);
        } finally {
            freeaddrinfo(first);
        }
    });
}

function decoded(bytes: uint8[]): string {
    let count: uint32 = 0;
    while (count < bytes.count && bytes[count] !== 0) count += 1;
    if (count === bytes.count) throw new Error("EOVERFLOW: Unterminated name service result");
    const text = string.fromBytes(bytes.slice(0, count));
    if (text === null) throw new Error("EINVAL: Name service result is not UTF-8");
    return text;
}

export function resolveService(address: Address): string[2] {
    if (address.family === 0) throw new Error("EAFNOSUPPORT: Expected IP address");
    const source = nativeAddress(address);
    let host: uint8[] = [];
    let service: uint8[] = [];
    const hostCount = uint32(NI_MAXHOST);
    const serviceCount = uint32(NI_MAXSERV);
    host.resize(hostCount, 0);
    service.resize(serviceCount, 0);
    const code = unsafe(() => getnameinfo(
        source.value, source.length, host.slice(0), hostCount, service.slice(0), serviceCount, NI_NAMEREQD
    ));
    if (code !== 0) return resolverError(code);
    return [decoded(host), decoded(service)];
}
