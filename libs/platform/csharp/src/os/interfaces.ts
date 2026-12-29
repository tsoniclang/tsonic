import { UTF8Encoding } from "System.Text";
import { IPAddress } from "System.Net";
import { NetworkInterface, NetworkInterfaceType, UnicastIPAddressInformation } from "System.Net.NetworkInformation";
import { AddressFamily } from "System.Net.Sockets";
import type { InterfaceAddress, Interfaces } from "../os";

function digit(n: uint8): uint8 {
    if (n < 10) {
        return n + 48;
    }
    return n + 87;
}

function physicalAddress(item: NetworkInterface): string {
    const bytes = item.GetPhysicalAddress().GetAddressBytes();
    let hex: uint8[] = [];
    for (let i: int32 = 0; i < bytes.length(); i += 1) {
        const byte = bytes.get(i);
        if (i !== 0) {
            hex.push(58);
        }
        hex.push(digit(byte / 16));
        hex.push(digit(byte % 16));
    }
    return new UTF8Encoding(false, true).GetString(hex.slice(0));
}

function mask(prefix: int32): string {
    if (prefix < 0 || prefix > 128) {
        throw new Error("Invalid IPv6 prefix length");
    }
    let bytes: uint8[] = [];
    for (let start: int32 = 0; start < 128; start += 8) {
        const left = prefix - start;
        if (left >= 8) {
            bytes.push(255);
        } else if (left <= 0) {
            bytes.push(0);
        } else {
            bytes.push(uint8(256 - (1 << uint32(8 - left))));
        }
    }
    return new IPAddress(move(bytes)).ToString();
}

function describe(info: UnicastIPAddressInformation, owner: uint32, mac: string, internal: boolean): InterfaceAddress {
    const ip = info.Address();
    if (ip.AddressFamily() === AddressFamily.InterNetwork) {
        return {
            owner,
            family: 4,
            address: ip.ToString(),
            netmask: info.IPv4Mask().ToString(),
            mac,
            internal,
            scope: null,
        };
    }
    if (ip.AddressFamily() !== AddressFamily.InterNetworkV6) {
        throw new Error("Unknown address family");
    }
    const address = new IPAddress(ip.GetAddressBytes()).ToString();
    const netmask = mask(info.PrefixLength());
    return { owner, family: 6, address, netmask, mac, internal, scope: uint32(ip.ScopeId()) };
}

export function networkSnapshot(): Interfaces {
    const devices = NetworkInterface.GetAllNetworkInterfaces();
    let names: string[] = [];
    let rows: InterfaceAddress[] = [];
    for (let i: int32 = 0; i < devices.length(); i += 1) {
        const item = devices.get(i);
        names.push(item.Name());
        const mac = physicalAddress(item);
        const internal = item.NetworkInterfaceType() === NetworkInterfaceType.Loopback;
        const entries = item.GetIPProperties().UnicastAddresses();
        for (let j: int32 = 0; j < entries.Count(); j += 1) {
            rows.push(describe(entries.get(j), uint32(i), mac, internal));
        }
    }
    return { names: move(names), rows: move(rows) };
}
