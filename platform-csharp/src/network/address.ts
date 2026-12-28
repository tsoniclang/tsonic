import { Dns, EndPoint, IPAddress, IPEndPoint } from "System.Net";
import { NetworkInterface } from "System.Net.NetworkInformation";
import { AddressFamily, UnixDomainSocketEndPoint } from "System.Net.Sockets";
import { Address } from "./types";
import { resolveHost as hostLookup } from "service:network/address";

export function scopeIndex(zone: string): uint32 {
    const interfaces = NetworkInterface.GetAllNetworkInterfaces();
    for (let i: int32 = 0; i < interfaces.length(); i += 1) {
        const item = interfaces.get(i);
        if (item.Name() !== zone) continue;
        const properties = item.GetIPProperties().GetIPv6Properties();
        if (properties !== null) return uint32(properties.Index());
    }
    throw new Error("ENODEV: No such IPv6 interface");
}

export function ip(value: Address): IPAddress {
    const address = IPAddress.Parse(value.text);
    if (value.family === 6 && value.scope !== 0) address.ScopeId(int64(value.scope));
    return address;
}

export function endpoint(value: Address): EndPoint {
    if (value.family === 0) return new UnixDomainSocketEndPoint(value.text).asBase();
    return new IPEndPoint(ip(value), int32(value.port)).asBase();
}

function unixPath(value: EndPoint): string {
    const address = value.Serialize();
    let path: uint8[] = [];
    const abstractName = address.Size() > 2 && address.get(2) === 0;
    for (let i: int32 = 2; i < address.Size(); i += 1) {
        const byte = address.get(i);
        if (byte === 0 && !abstractName) break;
        path.add(byte);
    }
    const text = string.fromBytes(path);
    if (text === null) throw new Error("EINVAL: Unix socket path is not UTF-8");
    return text;
}

export function addressOf(value: EndPoint): Address {
    if (is<UnixDomainSocketEndPoint>(value)) return new Address(0, unixPath(value), 0, 0);
    if (!is<IPEndPoint>(value)) throw new Error("EAFNOSUPPORT: Unsupported endpoint");
    const address = value.Address();
    const port = uint16(value.Port());
    if (address.AddressFamily() === AddressFamily.InterNetwork()) {
        return new Address(4, address.ToString(), port, 0);
    }
    const scope = uint32(address.ScopeId());
    const text = address.ToString().split("%")[0];
    return new Address(6, text, port, scope);
}

export { resolveService } from "service:network/address";

export function resolveHost(host: string, port: uint16, family: int32, datagram: boolean, flags: int32): Address[] {
    if (flags !== 0 || host.isEmpty) return hostLookup(host, port, family, datagram, flags);
    const kind = family === 4 ? AddressFamily.InterNetwork() :
        (family === 6 ? AddressFamily.InterNetworkV6() : AddressFamily.Unspecified());
    const values = Dns.GetHostAddresses(host, kind);
    let result: Address[] = [];
    result.reserve(uint32(values.length()));
    for (let i: int32 = 0; i < values.length(); i += 1) {
        result.add(addressOf(new IPEndPoint(values.get(i), int32(port)).asBase()));
    }
    return move(result);
}
