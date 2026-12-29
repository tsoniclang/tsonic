import { Address } from "./types";

export function scopeIndex(zone: string): uint32 {
    if (zone !== "lo") {
        throw new Error("Bad scope");
    }
    return 7;
}

export function resolveHost(host: string, port: uint16, family: int32, datagram: boolean, flags: int32): Address[] {
    if (family !== 6 || flags !== 8 || !datagram) {
        throw new Error("Bad resolver arguments");
    }
    if (host === "") {
        return [];
    }
    return [new Address(family, host, port, 4294967295), new Address(4, "127.0.0.1", port, 0)];
}

export function resolveService(address: Address): string[2] {
    if (address.scope !== 4294967295 || address.port !== 65535) {
        throw new Error("Truncated address");
    }
    return [address.text, "service"];
}
