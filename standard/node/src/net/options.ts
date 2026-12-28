import { AddressInfo, ConnectOptions, checkPort } from "./addresses";
import { NativeAddress, addressFamily, addressPort, addressText, literal, lookup, unixAddress } from "../network/address";
import { defaultAttemptLimit } from "../network/connection";

export declare function defaultFamily(): boolean;
export declare function selectFamily(automatic: boolean): void;
declare function defaultLimit(): uint32 | null;
export declare function setLimit(limit: uint32): void;

export function defaultTimeout(): uint32 {
    return defaultLimit() ?? defaultAttemptLimit;
}

export function timeout(limit: uint32): uint32 {
    if (limit === 0) throw new Error("ERR_OUT_OF_RANGE: The autoSelectFamilyAttemptTimeout must be at least 1");
    return limit < 10 ? 10 : limit;
}

export function info(address: NativeAddress): AddressInfo {
    const family = addressFamily(address);
    return new AddressInfo(addressText(address), family === 0 ? "" : family === 4 ? "IPv4" : "IPv6",
        uint32(addressPort(address)));
}

export function pathAddress(path: string): NativeAddress {
    if (path.isEmpty) throw new Error("ERR_INVALID_ARG_VALUE: A socket path must not be empty");
    return unixAddress(path);
}

async function single(address: NativeAddress): Task<NativeAddress[]> {
    return [address];
}

async function resolve(host: string, port: uint16, family: int32, automatic: boolean): Task<NativeAddress[]> {
    const addresses = await lookup(host, port, family, false, 0);
    if (!automatic && addresses.count > 1) return [addresses[0]];
    return move(addresses);
}

export class Destination {
    private readonly path: NativeAddress | null;
    private readonly host: string;
    private readonly port: uint16;
    private readonly family: int32;
    private readonly automatic: boolean;
    readonly limit: uint32;
    readonly local: NativeAddress | null;

    constructor(path: string) {
        this.local = null;
        this.limit = defaultTimeout();
        this.path = pathAddress(path);
        this.host = "";
        this.port = 0;
        this.family = 0;
        this.automatic = false;
    }

    constructor(options: ConnectOptions) {
        checkPort(options.port);
        const family = options.family ?? 0;
        if (family !== 0 && family !== 4 && family !== 6) throw new Error("ERR_INVALID_ARG_VALUE: Invalid family");
        this.limit = timeout(options.autoSelectFamilyAttemptTimeout ?? defaultTimeout());
        const localPort = options.localPort ?? 0;
        checkPort(localPort);
        const localText = options.localAddress;
        if (localText !== null || options.localPort !== null) {
            const local = literal(localText ?? (family === 6 ? "::" : "0.0.0.0"), uint16(localPort));
            if (local === null) throw new Error("ERR_INVALID_IP_ADDRESS: Invalid IP address");
            this.local = local;
        } else this.local = null;
        this.path = null;
        this.automatic = family === 0 && localText === null && (options.autoSelectFamily ?? defaultFamily());
        this.host = options.host.isEmpty ? "localhost" : options.host;
        this.port = uint16(options.port);
        this.family = family;
    }

    addresses(): Task<NativeAddress[]> {
        const path = this.path;
        if (path !== null) return single(path);
        return resolve(this.host, this.port, this.family, this.automatic);
    }
}
