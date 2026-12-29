import type { MessagePortHandle } from "common:process/ports";
import type { EnvironmentEntry } from "../process/environment";
import type { NativeStream } from "../stream/platform";

import type { NativeChild } from "../child_process/system";
import type { Waiters } from "../streams/wait";

export {
    MessagePortHandle,
    PortPair,
    pair,
    inherited,
    keyOf,
    portIsClosed,
    beginReading,
    finishPort,
    receive,
    readReady,
    nextFrame,
    message,
    readPort,
    resumeWriting,
    post,
    writeReady,
    flush,
    follow,
} from "common:process/ports";
export {
    BroadcastChannelHandle,
    joinRoom,
    channelName,
    roomReader,
    targets,
    leaveRoom,
    parentHandle,
    workerData,
} from "common:process/rooms";

export type WorkerHandle = {
    child: NativeChild;
    endpoint: MessagePortHandle;
    events: int64;
    label: string | null;
    done: Waiters;
};

export type WorkerCreateOptions = {
    env: EnvironmentEntry[] | null;
    maxOldGenerationSizeMb: uint32 | null;
    maxYoungGenerationSizeMb: uint32 | null;
    codeRangeSizeMb: uint32 | null;
    stackSizeMb: uint32 | null;
    stdin: boolean | null;
    stdout: boolean | null;
    stderr: boolean | null;
    name: string | null;
};

export type WorkerStart = {
    handle: WorkerHandle;
    stdin: NativeStream | null;
    stdout: NativeStream;
    stderr: NativeStream;
};

export type WorkerLimits = {
    maxOldGenerationSizeMb: float64 | null;
    maxYoungGenerationSizeMb: float64 | null;
    codeRangeSizeMb: float64 | null;
    stackSizeMb: float64 | null;
};
