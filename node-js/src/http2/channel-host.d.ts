import type { NativeStream } from "../stream/native-host.js";
import type { StreamPlatform } from "./handles-host.js";

export interface HostHeaderSnapshot {
    names: string[];
    values: string[][];
}

export declare function http2Stream(stream: StreamPlatform): NativeStream;
export declare function respond(stream: StreamPlatform, names: string[], values: string[][], endStream: boolean, waitForTrailers: boolean | null): void;
export declare function additionalHeaders(stream: StreamPlatform, names: string[], values: string[][]): void;
export declare function sendTrailers(stream: StreamPlatform, names: string[], values: string[][]): void;
export declare function closeStreamWithCode(stream: StreamPlatform, code: number): void;
export declare function setStreamTimeout(stream: StreamPlatform, milliseconds: number): void;
export declare function streamId(stream: StreamPlatform): number;
export declare function streamClosed(stream: StreamPlatform): boolean;
export declare function streamDestroyed(stream: StreamPlatform): boolean;
export declare function finishedStream(stream: StreamPlatform): Promise<void>;
export declare function onStreamResponse(stream: StreamPlatform, sink: (headers: HostHeaderSnapshot) => void): () => void;
export declare function onStreamTrailers(stream: StreamPlatform, sink: (headers: HostHeaderSnapshot) => void): () => void;
export declare function onStreamWantTrailers(stream: StreamPlatform, sink: () => void): () => void;
export declare function onStreamTimeout(stream: StreamPlatform, sink: () => void): () => void;
export declare function onStreamError(stream: StreamPlatform, sink: (error: Error) => void): () => void;
export declare function onStreamClose(stream: StreamPlatform, sink: () => void): () => void;
