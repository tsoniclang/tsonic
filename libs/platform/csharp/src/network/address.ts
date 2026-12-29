import { attr, native } from "lang:attributes";
import { UTF8Encoding } from "System.Text";
import { SocketCalls } from "../native/SocketCalls.cs";
import { BitConverter } from "System";
import { Dns, EndPoint, IPAddress, SocketAddress } from "System.Net";
import { NetworkInterface } from "System.Net.NetworkInformation";
import { AddressFamily } from "System.Net.Sockets";
import { Address } from "./types";
import { resolveHost as hostLookup } from "service:network/address";

attr(native({ binds: SocketCalls.UnixAddress, thread: "any", requires: "nothing", fails: true, reenters: false }));
declare function unixAddress(path: string): EndPoint;

attr(native({ binds: SocketCalls.InternetAddress, thread: "any", requires: "nothing", fails: true, reenters: false }), {
    ip: native({ keeps: true }),
});
declare function internetAddress(ip: owned<IPAddress>, port: int32): EndPoint;

export function scopeIndex(zone: string): uint32 {
    const interfaces = NetworkInterface.GetAllNetworkInterfaces();
    for (let i: int32 = 0; i < interfaces.length(); i += 1) {
        const item = interfaces.get(i);
        if (item.Name() !== zone) {
            continue;
        }
        const properties = item.GetIPProperties().GetIPv6Properties();
        if (properties !== null) {
            return uint32(properties.Index());
        }
    }
    throw new Error("ENODEV: No such IPv6 interface");
}

export function ip(value: Address): IPAddress {
    const address = IPAddress.Parse(value.text);
    if (value.family === 6 && value.scope !== 0) {
        address.ScopeId(int64(value.scope));
    }
    return address;
}

export function endpoint(value: Address): EndPoint {
    if (value.family === 0) {
        return unixAddress(value.text);
    }
    return internetAddress(ip(value), int32(value.port));
}

function unixPath(address: SocketAddress): string {
    let path: uint8[] = [];
    const abstractName = address.Size() > 2 && address.get(2) === 0;
    for (let i: int32 = 2; i < address.Size(); i += 1) {
        const byte = address.get(i);
        if (byte === 0 && !abstractName) {
            break;
        }
        path.push(byte);
    }
    try {
        return new UTF8Encoding(false, true).GetString(path.slice(0));
    } catch {
        throw new Error("EINVAL: Unix socket path is not UTF-8");
    }
}

function numeric(ip: IPAddress, port: uint16): Address {
    if (ip.AddressFamily() === AddressFamily.InterNetwork) {
        return new Address(4, ip.ToString(), port, 0);
    }
    const scope = uint32(ip.ScopeId());
    return new Address(6, new IPAddress(ip.GetAddressBytes()).ToString(), port, scope);
}

function scopeOf(value: SocketAddress): uint32 {
    const little = BitConverter.IsLittleEndian();
    let scope: uint32 = 0;
    for (let i: int32 = 0; i < 4; i += 1) {
        scope = (scope << 8) | uint32(value.get(little ? 27 - i : 24 + i));
    }
    return scope;
}

export function unpack(value: SocketAddress): Address {
    const family = value.Family();
    if (family === AddressFamily.Unix) {
        return new Address(0, unixPath(value), 0, 0);
    }
    const v6 = family === AddressFamily.InterNetworkV6;
    if (!v6 && family !== AddressFamily.InterNetwork) {
        throw new Error("EAFNOSUPPORT: Unsupported endpoint");
    }
    if (value.Size() < (v6 ? 28 : 8)) {
        throw new Error("EINVAL: Short socket address");
    }
    const port = (uint16(value.get(2)) << 8) | uint16(value.get(3));
    let bytes: uint8[] = [];
    for (let i: int32 = v6 ? 8 : 4; i < (v6 ? 24 : 8); i += 1) {
        bytes.push(value.get(i));
    }
    const address = new IPAddress(move(bytes));
    return new Address(v6 ? 6 : 4, address.ToString(), port, v6 ? scopeOf(value) : 0);
}

export function addressOf(value: EndPoint): Address {
    return unpack(value.Serialize());
}

export { resolveService } from "service:network/address";

export function resolveHost(host: string, port: uint16, family: int32, datagram: boolean, flags: int32): Address[] {
    if (flags !== 0 || host === "") {
        return hostLookup(host, port, family, datagram, flags);
    }
    const kind =
        family === 4
            ? AddressFamily.InterNetwork
            : family === 6
              ? AddressFamily.InterNetworkV6
              : AddressFamily.Unspecified;
    const values = Dns.GetHostAddresses(host, kind);
    let result: Address[] = [];
    result.reserve(uint32(values.length()));
    for (let i: int32 = 0; i < values.length(); i += 1) {
        result.push(numeric(values.get(i), port));
    }
    return move(result);
}
