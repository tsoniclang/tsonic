// A value refers to one immutable address, with its active length.
export declare class NativeAddress implements ImplicitlyCopyable {
    private constructor();
}

export declare function addressFamily(address: NativeAddress): int32;
export declare function addressPort(address: NativeAddress): uint16;
export declare function addressText(address: NativeAddress): string;
export declare function unixAddress(path: string): NativeAddress;
declare function scopeIndex(zone: string): uint32;
declare function numericAddress(host: string, port: uint16, scope: uint32): NativeAddress | null;
declare function resolveHost(
    host: owned<string>, port: uint16, family: int32, datagram: boolean, flags: int32
): Task<NativeAddress[]>;
export declare function resolveService(address: NativeAddress): Task<string[]>;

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
