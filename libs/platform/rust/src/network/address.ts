import { cString, decodeUtf8 } from "../text";
import { unsafe } from "lang:unsafe";
import { Error as IoError } from "std::io";
import { zeroed } from "std::mem";
import {
    getaddrinfo,
    freeaddrinfo,
    getnameinfo,
    if_nametoindex,
    addrinfo,
    SOCK_DGRAM,
    SOCK_STREAM,
    AI_NUMERICSERV,
    AI_V4MAPPED,
    AI_ALL,
    AI_ADDRCONFIG,
    EAI_SYSTEM,
    EAI_NONAME,
    EAI_AGAIN,
    NI_NAMEREQD,
    NI_MAXHOST,
} from "libc";
import { Address } from "./types";
import { Pointer, copyPrefix } from "../pointers";
import { addressFrom, domain, nativeAddress, storageSize, socketAddress, emptyStorage } from "./layout";

export function scopeIndex(zone: string): uint32 {
    const name = cString(zone);
    const index = unsafe(() => if_nametoindex(name));
    if (index === 0) {
        throw IoError.last_os_error();
    }
    return index;
}

function resolverError(code: int32): never {
    if (code === EAI_SYSTEM) {
        throw IoError.last_os_error();
    }
    if (code === EAI_NONAME) {
        throw new Error("ENOTFOUND: Name not found");
    }
    if (code === EAI_AGAIN) {
        throw new Error("EAI_AGAIN: Temporary name service failure");
    }
    throw new Error(`Name service failed (${code})`);
}

function hints(flags: int32): int32 {
    if ((flags & 56) !== flags) {
        throw new Error("EINVAL: Invalid address hints");
    }
    let bits = AI_NUMERICSERV;
    if ((flags & 8) !== 0) {
        bits |= AI_V4MAPPED;
    }
    if ((flags & 16) !== 0) {
        bits |= AI_ALL;
    }
    if ((flags & 32) !== 0) {
        bits |= AI_ADDRCONFIG;
    }
    return bits;
}

export function resolveHost(host: string, port: uint16, family: int32, datagram: boolean, flags: int32): Address[] {
    const name = cString(host);
    const service = cString(`${port}`);
    let query = unsafe(() => zeroed<addrinfo>());
    query.ai_family = domain(family, true);
    query.ai_socktype = datagram ? SOCK_DGRAM : SOCK_STREAM;
    query.ai_flags = hints(flags);
    let first: Pointer<addrinfo> | null = null;
    const code = unsafe(() => getaddrinfo(name, service, query, first));
    if (code !== 0) {
        return resolverError(code);
    }
    if (first === null) {
        return [];
    }
    try {
        let results: Address[] = [];
        let current: Pointer<addrinfo> | null = first;
        while (current !== null) {
            const cursor = current;
            const row = unsafe(() => cursor.read());
            const source = row.ai_addr;
            const count = row.ai_addrlen;
            if (source === null || count < 2 || count > storageSize()) {
                throw new Error("EINVAL: Invalid name service address");
            }
            let storage = emptyStorage(count);
            const output = socketAddress(storage).cast<uint8>();
            const input = source.cast<uint8>();
            unsafe(() => copyPrefix<uint8>(output, input, count));
            results.push(addressFrom(storage, count));
            current = row.ai_next;
        }
        return move(results);
    } finally {
        unsafe(() => freeaddrinfo(first));
    }
}

function decoded(bytes: uint8[]): string {
    let count: uint32 = 0;
    while (count < bytes.len() && bytes[count] !== 0) {
        count += 1;
    }
    if (count === bytes.len()) {
        throw new Error("EOVERFLOW: Unterminated name service result");
    }
    return decodeUtf8(bytes.slice(0, count), "EINVAL: Name service result is not UTF-8");
}

export function resolveService(address: Address): string[2] {
    if (address.family === 0) {
        throw new Error("EAFNOSUPPORT: Expected IP address");
    }
    let source = nativeAddress(address);
    let host: uint8[] = [];
    let service: uint8[] = [];
    const hostCount = uint32(NI_MAXHOST);
    const serviceCount: uint32 = 32;
    host.resize(hostCount, 0);
    service.resize(serviceCount, 0);
    const input = socketAddress(source.storage);
    const code = unsafe(() =>
        getnameinfo(input, source.length, host.slice(0), hostCount, service.slice(0), serviceCount, NI_NAMEREQD),
    );
    if (code !== 0) {
        return resolverError(code);
    }
    return [decoded(host), decoded(service)];
}
