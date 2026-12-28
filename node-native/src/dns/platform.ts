import { lookup, addressFamily, addressText, resolveService, literal } from "../network/address";
import { LookupAddress, LookupServiceResult } from "./records";
import { currentResolver, defaultOrder, resolverSetServersNative } from "./native";

export {
    ResolverRef, createResolverNative, resolverSetLocalAddressNative, resolverSetServersNative, defaultOrder, setOrder
} from "./native";
export {
    resolve4For, resolve6For, resolveCnameFor, resolveNsFor, resolvePtrFor, reverseFor, resolveMxFor,
    resolveSrvFor, resolveCaaFor, resolveNaptrFor, resolveTlsaFor, resolveTxtFor, resolveSoaFor, resolveAnyFor
} from "./answers";

export function getServersNative(): string[] {
    return currentResolver().getServers();
}

export function setServersNative(servers: string[]): void {
    resolverSetServersNative(currentResolver(), servers);
}

function preference(order: string | null, verbatim: boolean | null): int32 {
    const selected = order ?? (verbatim === null ? defaultOrder() : (verbatim ? "verbatim" : "ipv4first"));
    if (selected === "verbatim") return 0;
    if (selected === "ipv4first") return 4;
    if (selected === "ipv6first") return 6;
    throw new Error("ERR_INVALID_ARG_VALUE: Invalid lookup order");
}

export async function lookupAllTask(
    hostname: string, family: int32 | null, hints: uint32 | null, verbatim: boolean | null, order: string | null
): Task<LookupAddress[]> {
    const first = preference(order, verbatim);
    const flags = hints ?? 0;
    // The address provider maps these three lookup hints to the host values.
    if ((flags & 56) !== flags) throw new Error("ERR_INVALID_ARG_VALUE: Invalid lookup hints");
    let result: LookupAddress[] = [];
    const addresses = await lookup(hostname, 0, family ?? 0, false, int32(flags));
    for (const address of addresses) {
        const type = addressFamily(address);
        if (first === 0 || type === first) result.add(new LookupAddress(addressText(address), type));
    }
    if (first !== 0) {
        for (const address of addresses) {
            const type = addressFamily(address);
            if (type !== first) result.add(new LookupAddress(addressText(address), type));
        }
    }
    return move(result);
}

export async function lookupTask(
    hostname: string, family: int32 | null, hints: uint32 | null, verbatim: boolean | null, order: string | null
): Task<LookupAddress> {
    let results = await lookupAllTask(hostname, family, hints, verbatim, order);
    if (results.count === 0) throw new Error("ENOTFOUND: No matching address");
    return results.remove(0);
}

export async function serviceTask(address: string, port: uint32): Task<LookupServiceResult> {
    if (port > 65535) throw new Error("ERR_SOCKET_BAD_PORT: Invalid service port");
    const value = literal(address, uint16(port));
    if (value === null) throw new Error("ERR_INVALID_ARG_VALUE: Expected an IP address");
    const fields = await resolveService(value);
    return new LookupServiceResult(fields[0], fields[1]);
}
