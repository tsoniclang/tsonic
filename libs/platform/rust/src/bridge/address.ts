import { resolveHost as lookup, resolveService as reverse } from "../network/address";
import { AddressData, describe, restore } from "./values";
export type { AddressData } from "./values";

export function resolveHost(host: string, port: uint16, family: int32, datagram: boolean, flags: int32): AddressData[] {
    const addresses = lookup(host, port, family, datagram, flags);
    let result: AddressData[] = [];
    result.reserve(addresses.len());
    for (const address of addresses) {
        result.push(describe(address));
    }
    return move(result);
}

export function resolveService(address: AddressData): string[2] {
    return reverse(restore(address));
}
