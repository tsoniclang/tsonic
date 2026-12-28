import type { ListenerGroup } from "../events/transport";
import type {
    Server as NodeServer,
    TLSSocket as NodeTLSSocket
} from "tls";

export type ContextFields = {
    key: string | null,
    cert: string | null,
    ca: string | null,
    passphrase: string | null,
    ciphers: string | null,
    sigalgs: string | null,
    ecdhCurve: string | null,
    secureProtocol: string | null,
    minVersion: string | null,
    maxVersion: string | null
};

export type ServerFields = {
    key: string | null,
    cert: string | null,
    pfx: string | uint8[] | null,
    ca: string | null,
    passphrase: string | null,
    requestCert: boolean | null,
    rejectUnauthorized: boolean | null,
    minVersion: string | null,
    maxVersion: string | null,
    ciphers: string | null,
    sigalgs: string | null,
    ecdhCurve: string | null,
    secureProtocol: string | null,
    ticketKeys: uint8[] | null,
    alpnProtocols: string[] | null
};

export declare class SecureContextHandle implements ImplicitlyCopyable {
}

export declare class ServerHandle implements ImplicitlyCopyable {
    holdListeners(): ListenerGroup;
    constructor(server: NodeServer);
    native(): NodeServer;
    isOpen(): boolean;
    wasClosed(): boolean;
}

export declare class TLSSocketHandle implements ImplicitlyCopyable {
    constructor(socket: NodeTLSSocket);
    native(): NodeTLSSocket;
    decodeWrite(data: Slice<uint8>): string;
    decodeEnd(): string;
}

export function validateTicketKeys(keys: Slice<uint8>): void {
    if (keys.count !== 48) {
        throw new Error("ERR_INVALID_ARG_VALUE: The ticket keys must be exactly 48 bytes");
    }
}
