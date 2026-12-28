import type { ListenerGroup } from "../events/transport";
import type { Server as NodeServer, Socket as NodeSocket } from "net";

export declare class ServerHandle implements ImplicitlyCopyable {
    holdListeners(): ListenerGroup;
    constructor(server: NodeServer);
    native(): NodeServer;
    isOpen(): boolean;
    wasClosed(): boolean;
}

export declare class SocketHandle implements ImplicitlyCopyable {
    holdListeners(): ListenerGroup;
    constructor(socket: NodeSocket);
    native(): NodeSocket;
    decodeWrite(data: Slice<uint8>): string;
    decodeEnd(): string;
}

export declare class BlockListHandle implements ImplicitlyCopyable {
    constructor();
    addAddress(address: string, type: string): void;
    addSubnet(network: string, prefixLength: int32, type: string): void;
    addRange(start: string, end: string, type: string): void;
    check(address: string, type: string): boolean;
}

export declare function blockRules(handle: BlockListHandle): string[];
