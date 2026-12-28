import { MessagePortHandle } from "platform:worker_threads/native";
import type { EnvironmentEntry } from "../process/environment";
import type { NativeStream } from "../stream/platform";

import type { NativeChild } from "../child_process/system";
import type { Waiters } from "../streams/wait";

export {
    parentHandle, dataKind, dataText, dataBytes, pair, partner, inherited, streamFor, endWorker, keyOf,
    portIsClosed, beginReading, finishPort, receive, readReady, nextFrame, byteMessage, readText, readBytes,
    readPort, resumeWriting, postBytes, postText, postEmpty, writeReady, flush, joinRoom, channelName, roomReader,
    roomCount, roomTarget, leaveRoom, MessagePortHandle, BroadcastChannelHandle
} from "platform:worker_threads/native";

export type WorkerHandle = {
    child: NativeChild,
    endpoint: MessagePortHandle,
    events: int64,
    label: string | null,
    done: Waiters
};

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
