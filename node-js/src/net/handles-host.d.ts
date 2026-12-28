import type { ListenerGroup } from "../events/transport-host.js";
import type { Server as NodeServer, Socket as NodeSocket } from "../../node-types/net.js";

export declare class ServerHandle {
    holdListeners(): ListenerGroup;
    constructor(server: NodeServer);
    native(): NodeServer;
    isOpen(): boolean;
    wasClosed(): boolean;
}
export declare class SocketHandle {
    holdListeners(): ListenerGroup;
    constructor(socket: NodeSocket);
    native(): NodeSocket;
    decodeWrite(data: Uint8Array): string;
    decodeEnd(): string;
}
export declare class BlockListHandle {
    constructor();
    addAddress(address: string, type: string): void;
    addSubnet(network: string, prefixLength: number, type: string): void;
    addRange(start: string, end: string, type: string): void;
    check(address: string, type: string): boolean;
}
export declare function blockRules(handle: BlockListHandle): string[];
