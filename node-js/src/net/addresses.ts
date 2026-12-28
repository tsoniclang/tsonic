import { uint32From } from "common:numbers/exact";
import { HostAddressFields_Object, HostConnectFields } from "./host.js";
import { formatIPv6, parseIPv4, parseIPv6 } from "./ip";

export function checkPort(port: uint32): void {
    if (port > 65535) {
        throw new Error("ERR_SOCKET_BAD_PORT: Port should be >= 0 and < 65536");
    }
}

export class AddressInfo {
    readonly address: string;
    readonly family: string;
    readonly port: uint32;

    constructor(address: string, family: string, port: uint32) {
        checkPort(port);
        this.address = address;
        this.family = family;
        this.port = port;
    }
}

export type AddressFields = { address: string, family: string, port: uint32 };

export function addressInfo(fields: AddressFields | null): AddressInfo | null {
    if (fields === null) return null;
    return new AddressInfo(fields.address, fields.family, fields.port);
}

export class SocketAddress {
    readonly address: string;
    readonly family: string;
    readonly port: uint32;
    readonly flowlabel: uint32;

    constructor() {
        this.address = "127.0.0.1";
        this.family = "ipv4";
        this.port = 0;
        this.flowlabel = 0;
    }

    constructor(address: string, family: string, port: uint32, flowlabel: uint32) {
        const kind = family.lower();
        if (kind !== "ipv4" && kind !== "ipv6") {
            throw new Error(`ERR_INVALID_ARG_VALUE: The property 'options.family' is invalid. Received '${family}'`);
        }
        checkPort(port);
        if (kind === "ipv4") {
            if (parseIPv4(address) === null) throw new Error("ERR_INVALID_ADDRESS: Invalid socket address");
            this.address = address;
            this.flowlabel = 0;
        } else {
            const parsed = parseIPv6(address);
            if (parsed === null) throw new Error("ERR_INVALID_ADDRESS: Invalid socket address");
            if (flowlabel > 1048575) throw new Error("ERR_OUT_OF_RANGE: The flowlabel must be at most 1048575");
            this.address = formatIPv6(parsed);
            this.flowlabel = flowlabel;
        }
        this.family = kind;
        this.port = port;
    }
}

export class ConnectOptions {
    host: string;
    port: uint32;
    localAddress: string | null;
    localPort: uint32 | null;
    family: int32 | null;
    autoSelectFamily: boolean | null;
    autoSelectFamilyAttemptTimeout: uint32 | null;

    constructor(host: string, port: uint32) {
        checkPort(port);
        this.host = host;
        this.port = port;
        this.localAddress = null;
        this.localPort = null;
        this.family = null;
        this.autoSelectFamily = null;
        this.autoSelectFamilyAttemptTimeout = null;
    }
}

export class ServerOptions {
    allowHalfOpen: boolean | null;
    pauseOnConnect: boolean | null;
    keepAlive: boolean | null;
    keepAliveInitialDelay: uint32 | null;

    constructor() {
        this.allowHalfOpen = null;
        this.pauseOnConnect = null;
        this.keepAlive = null;
        this.keepAliveInitialDelay = null;
    }
}

export type ConnectFields = {
    host: string,
    port: uint32,
    localAddress: string | null,
    localPort: uint32 | null,
    family: int32 | null,
    autoSelectFamily: boolean | null,
    autoSelectFamilyAttemptTimeout: uint32 | null
};

export function sendUint32OrNull(item: uint32 | null): float64 | null {
    if (item === null) return null;
    return float64(item);
}

function sendInt32OrNull(item: int32 | null): float64 | null {
    if (item === null) return null;
    return float64(item);
}

export function sendConnectFields(item: ConnectFields): HostConnectFields {
    return new HostConnectFields(
        item.host,
        float64(item.port),
        item.localAddress,
        sendUint32OrNull(item.localPort),
        sendInt32OrNull(item.family),
        item.autoSelectFamily,
        sendUint32OrNull(item.autoSelectFamilyAttemptTimeout)
    );
}

export function readAddressFields(item: HostAddressFields_Object): AddressFields {
    return {
        address: item.address(),
        family: item.family(),
        port: uint32From(item.port())
    };
}

export function readAddressFieldsOrNull(item: HostAddressFields_Object | null): AddressFields | null {
    if (item === null) return null;
    return readAddressFields(item);
}
