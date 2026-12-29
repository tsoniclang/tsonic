import type { Socket as NodeDgramSocket } from "../../node-types/dgram.js";

export interface HostAddressFields {
    address: string;
    family: string;
    port: number;
}

export declare function observeSocket(
    source: NodeDgramSocket,
    task: Promise<void>,
    onFailure: (error: Error) => void,
): void;
export declare function createSocketNative(
    family: string,
    reuseAddr: boolean | null,
    ipv6Only: boolean | null,
    recvBufferSize: number | null,
    sendBufferSize: number | null,
): NodeDgramSocket;
export declare function bindNative(socket: NodeDgramSocket, port: number, address: string | null): Promise<void>;
export declare function setTTLNative(socket: NodeDgramSocket, ttl: number, multicast: boolean): void;
export declare function setFlagNative(socket: NodeDgramSocket, enabled: boolean, broadcast: boolean): void;
export declare function membershipNative(
    socket: NodeDgramSocket,
    group: string,
    local: string | null,
    add: boolean,
): void;
export declare function closeSocket(socket: NodeDgramSocket): Promise<void>;
export declare function sendNative(
    socket: NodeDgramSocket,
    message: Uint8Array,
    port: number | null,
    address: string | null,
): Promise<number>;
export declare function connectNative(socket: NodeDgramSocket, port: number, address: string | null): Promise<void>;
export declare function disconnectNative(socket: NodeDgramSocket): void;
export declare function boundFields(socket: NodeDgramSocket): HostAddressFields;
export declare function peerFields(socket: NodeDgramSocket): HostAddressFields;
export declare function onMessageNative(
    socket: NodeDgramSocket,
    sink: (message: Uint8Array, address: string, family: string, port: number, size: number) => void,
): () => void;
export declare function onConnectNative(socket: NodeDgramSocket, sink: () => void): () => void;
export declare function onListeningNative(socket: NodeDgramSocket, sink: () => void): () => void;
export declare function onErrorNative(socket: NodeDgramSocket, sink: (error: Error) => void): () => void;
export declare function onCloseNative(socket: NodeDgramSocket, sink: () => void): () => void;
export declare function emitSocketError(socket: NodeDgramSocket, error: Error): void;
