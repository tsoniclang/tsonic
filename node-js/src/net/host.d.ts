import type { Server as NodeServer, Socket as NodeSocket } from "../../node-types/net.js";
import type { NativeStream } from "../stream/native-host.js";

export interface HostConnectFields {
    host: string;
    port: number;
    localAddress: string | null;
    localPort: number | null;
    family: number | null;
    autoSelectFamily: boolean | null;
    autoSelectFamilyAttemptTimeout: number | null;
}

export interface HostAddressFields {
    address: string;
    family: string;
    port: number;
}

export declare function observeSocket(source: NodeSocket, task: Promise<void>, onFailure: (error: Error) => void): void;
export declare function observeServer(source: NodeServer, task: Promise<void>, onFailure: (error: Error) => void): void;
export declare function createServerNode(allowHalfOpen: boolean | null, pauseOnConnect: boolean | null, keepAlive: boolean | null, keepAliveInitialDelay: number | null): NodeServer;
export declare function connectNode(fields: HostConnectFields): NodeSocket;
export declare function connectPathNode(path: string): NodeSocket;
export declare function connectSocketNode(socket: NodeSocket, fields: HostConnectFields): void;
export declare function connectSocketPathNode(socket: NodeSocket, path: string): void;
export declare function waitConnect(socket: NodeSocket): Promise<void>;
export declare function waitListening(server: NodeServer): Promise<void>;
export declare function closeServer(server: NodeServer): Promise<void>;
export declare function getConnectionsNative(server: NodeServer): Promise<number>;
export declare function serverMaxConnections(server: NodeServer): number;
export declare function setServerMaxConnections(server: NodeServer, value: number): void;
export declare function serverAddressFields(server: NodeServer): HostAddressFields | null;
export declare function socketRemoteFields(socket: NodeSocket): HostAddressFields | null;
export declare function socketLocalFields(socket: NodeSocket): HostAddressFields | null;
export declare function socketIsConnected(socket: NodeSocket): boolean;
export declare function socketIsDestroyed(socket: NodeSocket): boolean;
export declare function socketBytesRead(socket: NodeSocket): number;
export declare function socketBytesWritten(socket: NodeSocket): number;
export declare function socketStream(socket: NodeSocket): NativeStream;
export declare function writeSocketBytes(socket: NodeSocket, data: Uint8Array): Promise<void>;
export declare function writeSocketString(socket: NodeSocket, data: string): Promise<void>;
export declare function endSocket(socket: NodeSocket): Promise<void>;
export declare function finishedSocket(socket: NodeSocket): Promise<void>;
export declare function onConnection(server: NodeServer, sink: (socket: NodeSocket) => void): () => void;
export declare function onServerListening(server: NodeServer, sink: () => void): () => void;
export declare function onServerError(server: NodeServer, sink: (error: Error) => void): () => void;
export declare function onServerClose(server: NodeServer, sink: () => void): () => void;
export declare function onSocketConnect(socket: NodeSocket, sink: () => void): () => void;
export declare function onSocketClose(socket: NodeSocket, sink: (hadError: boolean) => void): () => void;
export declare function onSocketError(socket: NodeSocket, sink: (error: Error) => void): () => void;
export declare function onSocketTimeout(socket: NodeSocket, sink: () => void): () => void;
export declare function onSocketDrain(socket: NodeSocket, sink: () => void): () => void;
export declare function guardServer(server: NodeServer): void;
export declare function guardConnections(server: NodeServer): void;
export declare function emitServerError(server: NodeServer, error: Error): void;
export declare function emitSocketError(socket: NodeSocket, error: Error): void;
export declare function destroySocket(socket: NodeSocket): void;
export declare function resetSocket(socket: NodeSocket): void;
