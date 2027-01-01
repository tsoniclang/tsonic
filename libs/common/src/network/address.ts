import { next, contains, end, find, isEmpty, parseUint32, slice, startsWith } from "../text";
import { pooled } from "../threads";
import { parseIPv4, parseIPv6, formatIPv6 } from "./ip";

import { Address } from "platform:network/types";
import { resolveHost, resolveService, scopeIndex } from "platform:network/address";

export { Address } from "platform:network/types";

export function unixAddress(path: string): Address {
    if (path.isEmpty()) {
        throw new Error("ERR_INVALID_ARG_VALUE: A socket path must not be empty");
    }
    if (!path.startsWith("\x00") && path.contains("\x00")) {
        throw new Error("ERR_INVALID_ARG_VALUE: NUL in socket path");
    }
    return new Address(0, path, 0, 0);
}

export function literal(host: string, port: uint16): Address | null {
    if (host.contains("\x00")) {
        throw new Error("ERR_INVALID_ARG_VALUE: NUL in network name");
    }
    if (parseIPv4(host) !== null) {
        return new Address(4, host, port, 0);
    }
    const value = parseIPv6(host);
    if (value === null) {
        return null;
    }
    const zone = host.find("%");
    let scope: uint32 = 0;
    if (zone !== null) {
        const name = host.slice(host.next(zone) ?? host.end());
        scope = parseUint32(name) ?? scopeIndex(name);
    }
    return new Address(6, formatIPv6(value), port, scope);
}

type Query = { host: string; port: uint16; family: int32; datagram: boolean; flags: int32 };

function resolve(query: owned<Query>): Address[] {
    return resolveHost(query.host, query.port, query.family, query.datagram, query.flags);
}

function reverse(address: owned<Address>): string[2] {
    return resolveService(address);
}

export async function lookup(
    host: string,
    port: uint16,
    family: int32,
    datagram: boolean,
    flags: int32,
): Task<Address[]> {
    if (family !== 0 && family !== 4 && family !== 6) {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid network address family");
    }
    const known = literal(host, port);
    if (known !== null && (family === 0 || known.family === family)) {
        return [known];
    }
    const query: Query = { host, port, family, datagram, flags };
    const answers = await pooled<Address[]>(() => resolve(move(query)));
    if (answers.len() === 0) {
        throw new Error("ENOTFOUND: No matching address");
    }
    return move(answers);
}

export function service(host: string, port: uint32): Task<string[2]> {
    if (port > 65535) {
        throw new Error("ERR_SOCKET_BAD_PORT: Invalid service port");
    }
    const value = literal(host, uint16(port));
    if (value === null) {
        throw new Error("ERR_INVALID_ARG_VALUE: Expected an IP address");
    }
    const address: Address = value;
    return pooled<string[2]>(() => reverse(address));
}
