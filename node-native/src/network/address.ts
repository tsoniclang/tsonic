import { addressFamily, scopeIndex, numericAddress, resolveHost, NativeAddress } from "platform:network/address";
export {
    addressFamily, addressPort, addressText, unixAddress, resolveService, NativeAddress
} from "platform:network/address";

// A value refers to one immutable address, with its active length.

export function literal(host: string, port: uint16): NativeAddress | null {
    if (!host.contains("%")) return numericAddress(host, port, 0);
    const fields = host.split("%");
    if (fields.count !== 2 || fields[1].isEmpty || !fields[0].contains(":")) return null;
    const index = uint32.parse(fields[1]) ?? scopeIndex(fields[1]);
    return numericAddress(fields[0], port, index);
}

export async function lookup(
    host: string, port: uint16, family: int32, datagram: boolean, flags: int32
): Task<NativeAddress[]> {
    if (family !== 0 && family !== 4 && family !== 6) {
        throw new Error("ERR_INVALID_ARG_VALUE: Invalid network address family");
    }
    const known = literal(host, port);
    if (known !== null && (family === 0 || addressFamily(known) === family)) {
        return [known];
    }
    return await resolveHost(host, port, family, datagram, flags);
}
