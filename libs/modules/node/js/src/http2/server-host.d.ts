import type { ServerPlatform, SessionPlatform, StreamPlatform } from "./handles-host.js";

export interface HostSettingsSnapshot {
    headerTableSize: number | null;
    enablePush: boolean | null;
    maxConcurrentStreams: number | null;
    initialWindowSize: number | null;
    maxFrameSize: number | null;
    maxHeaderListSize: number | null;
}

export interface HostAddressFields {
    address: string;
    family: string;
    port: number;
}

export interface HostHeaderSnapshot {
    names: string[];
    values: string[][];
}

export declare function observeServer(
    source: ServerPlatform,
    task: Promise<void>,
    onFailure: (error: Error) => void,
): void;
export declare function createServerNode(
    settings: HostSettingsSnapshot | null,
    peerMaxConcurrentStreams: number | null,
): ServerPlatform;
export declare function connectNode(
    authority: string,
    settings: HostSettingsSnapshot | null,
    peerMaxConcurrentStreams: number | null,
): SessionPlatform;
export declare function waitConnectSession(session: SessionPlatform): Promise<void>;
export declare function listenServer(server: ServerPlatform, port: number, host: string | null): Promise<void>;
export declare function closeServer(server: ServerPlatform): Promise<void>;
export declare function serverAddressFields(server: ServerPlatform): HostAddressFields | null;
export declare function guardServer(server: ServerPlatform): void;
export declare function emitServerError(server: ServerPlatform, error: Error): void;
export declare function onSession(server: ServerPlatform, sink: (session: SessionPlatform) => void): () => void;
export declare function onServerStream(
    server: ServerPlatform,
    sink: (stream: StreamPlatform, headers: HostHeaderSnapshot) => void,
): () => void;
export declare function onServerSessionError(server: ServerPlatform, sink: (error: Error) => void): () => void;
export declare function onServerError(server: ServerPlatform, sink: (error: Error) => void): () => void;
export declare function onServerTimeout(server: ServerPlatform, sink: () => void): () => void;
export declare function onServerListening(server: ServerPlatform, sink: () => void): () => void;
export declare function onServerClose(server: ServerPlatform, sink: () => void): () => void;
