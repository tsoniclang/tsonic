import type { SessionPlatform, StreamPlatform } from "./handles-host.js";

export interface HostSettingsSnapshot {
    headerTableSize: number | null;
    enablePush: boolean | null;
    maxConcurrentStreams: number | null;
    initialWindowSize: number | null;
    maxFrameSize: number | null;
    maxHeaderListSize: number | null;
}

export interface HostRequestFlags {
    endStream: boolean | null;
    exclusive: boolean | null;
    waitForTrailers: boolean | null;
}

export declare function guardSession(session: SessionPlatform): void;
export declare function closeSession(session: SessionPlatform): Promise<void>;
export declare function sendPing(session: SessionPlatform, payload?: Uint8Array): Promise<void>;
export declare function localSettings(session: SessionPlatform): HostSettingsSnapshot;
export declare function remoteSettings(session: SessionPlatform): HostSettingsSnapshot;
export declare function requestStream(
    session: SessionPlatform,
    names: string[],
    values: string[][],
    fields: HostRequestFlags,
): StreamPlatform;
export declare function onSessionSettings(
    session: SessionPlatform,
    sink: (settings: HostSettingsSnapshot) => void,
): () => void;
export declare function onSessionGoaway(
    session: SessionPlatform,
    sink: (errorCode: number, lastStreamID: number, opaqueData: Uint8Array) => void,
): () => void;
export declare function onSessionTimeout(session: SessionPlatform, sink: () => void): () => void;
export declare function onSessionError(session: SessionPlatform, sink: (error: Error) => void): () => void;
export declare function onSessionClose(session: SessionPlatform, sink: () => void): () => void;
