import { isEmpty } from "common:text";
import { AddressInfo, ConnectOptions, checkPort } from "./addresses";
import { Address, unixAddress, literal, lookup } from "common:network/address";
import { defaultFamily, defaultTimeout, timeout } from "common:network/settings";

export function info(address: Address): AddressInfo {
    const family = address.family;
    return new AddressInfo(address.text, family === 0 ? "" : family === 4 ? "IPv4" : "IPv6", uint32(address.port));
}

async function single(address: Address): Task<Address[]> {
    return [address];
}

async function resolve(host: string, port: uint16, family: int32, automatic: boolean): Task<Address[]> {
    const addresses = await lookup(host, port, family, false, 0);
    if (!automatic && addresses.len() > 1) {
        return [addresses[0]];
    }
    return move(addresses);
}

export class Destination {
    private readonly path: Address | null;
    private readonly host: string;
    private readonly port: uint16;
    private readonly family: int32;
    private readonly automatic: boolean;
    readonly limit: uint32;
    readonly local: Address | null;

    constructor(path: string) {
        this.local = null;
        this.limit = defaultTimeout();
        this.path = unixAddress(path);
        this.host = "";
        this.port = 0;
        this.family = 0;
        this.automatic = false;
    }

    constructor(options: ConnectOptions) {
        checkPort(options.port);
        const family = options.family ?? 0;
        if (family !== 0 && family !== 4 && family !== 6) {
            throw new Error("ERR_INVALID_ARG_VALUE: Invalid family");
        }
        this.limit = timeout(options.autoSelectFamilyAttemptTimeout ?? defaultTimeout());
        const localPort = options.localPort ?? 0;
        checkPort(localPort);
        const localText = options.localAddress;
        if (localText !== null || options.localPort !== null) {
            const local = literal(localText ?? (family === 6 ? "::" : "0.0.0.0"), uint16(localPort));
            if (local === null) {
                throw new Error("ERR_INVALID_IP_ADDRESS: Invalid IP address");
            }
            this.local = local;
        } else {
            this.local = null;
        }
        this.path = null;
        this.automatic = family === 0 && localText === null && (options.autoSelectFamily ?? defaultFamily());
        this.host = options.host.isEmpty() ? "localhost" : options.host;
        this.port = uint16(options.port);
        this.family = family;
    }

    addresses(): Task<Address[]> {
        const path = this.path;
        if (path !== null) {
            return single(path);
        }
        return resolve(this.host, this.port, this.family, this.automatic);
    }
}
