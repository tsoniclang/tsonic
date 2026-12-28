import type {
    BroadcastChannelHandle,
    MessagePortHandle,
    PortPair,
    WorkerCreateOptions,
    WorkerHandle,
    WorkerStart,
    WorkerLimits
} from "./native";

export declare function createWorker(filename: string, options: WorkerCreateOptions,
    execArgv: string[] | null, argv: string[] | null, workerData: string | uint8[] | null
): WorkerStart;
export declare function terminateWorker(handle: WorkerHandle): Task<int32>;
export declare function postWorkerMessage(
    handle: WorkerHandle,
    data: string | uint8[],
    transferPort: MessagePortHandle | null
): void;
export declare function onWorkerMessage(
    handle: WorkerHandle,
    listener: owned<(message: owned<string | uint8[]>, ports: MessagePortHandle[]) => void>
): origins<() => void, listener>;
export declare function onWorkerMessageError(
    handle: WorkerHandle,
    listener: owned<(error: Error) => void>
): origins<() => void, listener>;
export declare function onWorkerError(
    handle: WorkerHandle,
    listener: owned<(error: Error) => void>
): origins<() => void, listener>;
export declare function onWorkerExit(
    handle: WorkerHandle,
    listener: owned<(code: int32) => void>
): origins<() => void, listener>;
export declare function onWorkerOnline(
    handle: WorkerHandle,
    listener: owned<() => void>
): origins<() => void, listener>;
export declare function workerRef(handle: WorkerHandle): void;
export declare function workerUnref(handle: WorkerHandle): void;
export declare function workerThreadId(handle: WorkerHandle): int32;
export declare function workerResourceLimits(handle: WorkerHandle): WorkerLimits;
export declare function workerThreadName(handle: WorkerHandle): string | null;

export declare function mainThread(): boolean;
export declare function currentThreadId(): int32;
export declare function parentPortHandle(): MessagePortHandle | null;
export declare function workerDataPayload(): string | uint8[] | null;

export declare function createMessageChannel(): PortPair;
export declare function portPostMessage(
    handle: MessagePortHandle,
    data: string | uint8[],
    transferPort: MessagePortHandle | null
): void;
export declare function portStart(handle: MessagePortHandle): void;
export declare function portClose(handle: MessagePortHandle): void;
export declare function portIsClosed(handle: MessagePortHandle): boolean;
export declare function onPortMessage(
    handle: MessagePortHandle,
    listener: owned<(message: owned<string | uint8[]>, ports: MessagePortHandle[]) => void>
): origins<() => void, listener>;
export declare function onPortMessageError(
    handle: MessagePortHandle,
    listener: owned<(error: Error) => void>
): origins<() => void, listener>;
export declare function onPortClose(
    handle: MessagePortHandle,
    listener: owned<() => void>
): origins<() => void, listener>;

export declare function createBroadcastChannel(name: string): BroadcastChannelHandle;
export declare function channelPost(
    handle: BroadcastChannelHandle,
    data: string | uint8[]
): void;
export declare function channelClose(handle: BroadcastChannelHandle): void;
export declare function channelIsClosed(handle: BroadcastChannelHandle): boolean;
export declare function channelName(handle: BroadcastChannelHandle): string;
export declare function onChannelMessage(
    handle: BroadcastChannelHandle,
    listener: owned<(message: owned<string | uint8[]>) => void>
): origins<() => void, listener>;
export declare function onChannelMessageError(
    handle: BroadcastChannelHandle,
    listener: owned<(error: Error) => void>
): origins<() => void, listener>;
