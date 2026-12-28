import type { EnvironmentEntry } from "../process/environment";
import type { NativeStream } from "../stream/platform";

import type { NativeChild, NativePlan } from "../child_process/system";
import type { Waiters } from "../streams/wait";

export type WorkerHandle = {
    child: NativeChild,
    endpoint: MessagePortHandle,
    events: int64,
    label: string | null,
    done: Waiters
};

export declare class MessagePortHandle implements ImplicitlyCopyable {
    private constructor();
}

export declare class BroadcastChannelHandle implements ImplicitlyCopyable {
    private constructor();
}

export type WorkerCreateOptions = {
    env: EnvironmentEntry[] | null,
    maxOldGenerationSizeMb: uint32 | null,
    maxYoungGenerationSizeMb: uint32 | null,
    codeRangeSizeMb: uint32 | null,
    stackSizeMb: uint32 | null,
    stdin: boolean | null,
    stdout: boolean | null,
    stderr: boolean | null,
    name: string | null
};

export type PortPair = {
    port1: MessagePortHandle,
    port2: MessagePortHandle
};

export type WorkerStart = {
    handle: WorkerHandle,
    stdin: NativeStream | null,
    stdout: NativeStream,
    stderr: NativeStream
};

export type WorkerLimits = {
    maxOldGenerationSizeMb: float64 | null,
    maxYoungGenerationSizeMb: float64 | null,
    codeRangeSizeMb: float64 | null,
    stackSizeMb: float64 | null
};

export declare function parentHandle(fd: int32, key: int64): MessagePortHandle | null;
export declare function dataKind(): int32;
export declare function dataText(): string;
export declare function dataBytes(): uint8[];
export declare function pair(left: int64, right: int64): MessagePortHandle;
export declare function partner(first: MessagePortHandle): MessagePortHandle;
export declare function inherited(plan: NativePlan, sender: MessagePortHandle): void;
export declare function streamFor(child: NativeChild, index: int32): NativeStream;
export declare function endWorker(child: NativeChild): void;
export declare function keyOf(handle: MessagePortHandle): int64;
export declare function portIsClosed(handle: MessagePortHandle): boolean;
export declare function beginReading(handle: MessagePortHandle): boolean;
export declare function finishPort(handle: MessagePortHandle): void;
export declare function receive(handle: MessagePortHandle): int32;
export declare function readReady(handle: MessagePortHandle): Task<void>;
export declare function nextFrame(handle: MessagePortHandle): void;
export declare function byteMessage(handle: MessagePortHandle): boolean;
export declare function readText(handle: MessagePortHandle): string;
export declare function readBytes(handle: MessagePortHandle): uint8[];
export declare function readPort(handle: MessagePortHandle, key: int64): MessagePortHandle | null;
export declare function resumeWriting(handle: MessagePortHandle): boolean;
export declare function postBytes(handle: MessagePortHandle, data: Slice<uint8>, port: MessagePortHandle | null): boolean;
export declare function postText(handle: MessagePortHandle, data: string, port: MessagePortHandle | null): boolean;
export declare function postEmpty(handle: MessagePortHandle): boolean;
export declare function writeReady(handle: MessagePortHandle): Task<void>;
export declare function flush(handle: MessagePortHandle): boolean;
export declare function joinRoom(name: string, first: int64, second: int64): BroadcastChannelHandle;
export declare function channelName(handle: BroadcastChannelHandle): string;
export declare function roomReader(handle: BroadcastChannelHandle): MessagePortHandle;
export declare function roomCount(): uint32;
export declare function roomTarget(source: BroadcastChannelHandle, index: uint32): MessagePortHandle | null;
export declare function leaveRoom(room: BroadcastChannelHandle): void;
