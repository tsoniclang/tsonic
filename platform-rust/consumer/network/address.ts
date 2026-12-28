import { Address } from "./types";
import { describe, restore } from "../bridge/values";
import { resolveHost as lookup, resolveService as reverse } from "../bridge/address";

export { scopeIndex } from "../bridge/scope";

export function resolveHost(
    host: string, port: uint16, family: int32, datagram: boolean, flags: int32
): Address[] {
    const records = lookup(host, port, family, datagram, flags);
    let result: Address[] = [];
    result.reserve(records.count);
    for (const record of records) result.add(restore(record));
    return move(result);
}

export function resolveService(address: Address): string[2] {
    return reverse(describe(address));
}
