import type { NativeStream } from "../stream/native-host.js";

export declare class HostPayload {
    constructor(text: string | null, bytes?: Uint8Array);
    readonly text: string | null;
    readonly bytes: Uint8Array | null;
}

export declare class HostWorkerArguments {
    constructor();
    setExecArgv(items: string[]): void;
    setArgv(items: string[]): void;
    setData(data: HostPayload): void;
}

export interface HostWorkerCreateOptions {
    env: HostEnvironment | null;
    maxOldGenerationSizeMb: number | null;
    maxYoungGenerationSizeMb: number | null;
    codeRangeSizeMb: number | null;
    stackSizeMb: number | null;
    stdin: boolean | null;
    stdout: boolean | null;
    stderr: boolean | null;
    name: string | null;
}

export interface HostEnvironmentEntry {
    name: string;
    value: string;
}

export interface HostWorkerStart {
    handle: WorkerHandle;
    stdin: NativeStream | null;
    stdout: NativeStream;
    stderr: NativeStream;
}

export interface HostWorkerLimits {
    maxOldGenerationSizeMb: number | null;
    maxYoungGenerationSizeMb: number | null;
    codeRangeSizeMb: number | null;
    stackSizeMb: number | null;
}

export interface HostPortPair {
    port1: MessagePortHandle;
    port2: MessagePortHandle;
}

declare class NativeWorker {
    private constructor();
    readonly threadId: number;
    ref(): void;
    unref(): void;
}
declare class NativePort {
    private constructor();
    start(): void;
}
declare class NativeChannel {
    private constructor();
    readonly name: string;
}

export declare class WorkerHandle {
    readonly worker: NativeWorker;
    private constructor();
    private readonly identity: never;
}
export declare class MessagePortHandle {
    readonly port: NativePort;
    readonly closed: boolean;
    private constructor();
    private readonly identity: never;
}
export declare class BroadcastChannelHandle {
    readonly channel: NativeChannel;
    readonly closed: boolean;
    private constructor();
    private readonly identity: never;
}
export declare function createWorker(
    filename: string,
    options: HostWorkerCreateOptions,
    inputs: HostWorkerArguments,
): HostWorkerStart;
export declare function terminateWorker(handle: WorkerHandle): Promise<number>;
export declare function postWorkerMessage(
    handle: WorkerHandle,
    data: HostPayload,
    transferPort: MessagePortHandle | null,
): void;
export declare function onWorkerMessage(
    handle: WorkerHandle,
    listener: (message: HostPayload, ports: MessagePortHandle[]) => void,
): () => void;
export declare function onWorkerMessageError(handle: WorkerHandle, listener: (error: Error) => void): () => void;
export declare function onWorkerError(handle: WorkerHandle, listener: (error: Error) => void): () => void;
export declare function onWorkerExit(handle: WorkerHandle, listener: (code: number) => void): () => void;
export declare function onWorkerOnline(handle: WorkerHandle, listener: () => void): () => void;
export declare function workerResourceLimits(handle: WorkerHandle): HostWorkerLimits;
export declare function workerThreadName(handle: WorkerHandle): string | null;
export declare function parentPortHandle(): MessagePortHandle | null;
export declare function workerDataPayload(): HostPayload | null;
export declare function createMessageChannel(): HostPortPair;
export declare function portPostMessage(
    handle: MessagePortHandle,
    data: HostPayload,
    transferPort: MessagePortHandle | null,
): void;
export declare function portClose(handle: MessagePortHandle): void;
export declare function onPortMessage(
    handle: MessagePortHandle,
    listener: (message: HostPayload, ports: MessagePortHandle[]) => void,
): () => void;
export declare function onPortMessageError(handle: MessagePortHandle, listener: (error: Error) => void): () => void;
export declare function onPortClose(handle: MessagePortHandle, listener: () => void): () => void;
export declare function createBroadcastChannel(name: string): BroadcastChannelHandle;
export declare function channelPost(handle: BroadcastChannelHandle, data: HostPayload): void;
export declare function channelClose(handle: BroadcastChannelHandle): void;
export declare function onChannelMessage(
    handle: BroadcastChannelHandle,
    listener: (message: HostPayload) => void,
): () => void;
export declare function onChannelMessageError(
    handle: BroadcastChannelHandle,
    listener: (error: Error) => void,
): () => void;

export declare class HostEnvironment {
    constructor(entries: HostEnvironmentEntry[]);
    private readonly entries: HostEnvironmentEntry[];
}
