import type { EnvironmentEntry } from "../process/environment";
import type { NativeStream } from "../stream/platform";

export declare class WorkerHandle implements ImplicitlyCopyable {
}

export declare class MessagePortHandle implements ImplicitlyCopyable {
}

export declare class BroadcastChannelHandle implements ImplicitlyCopyable {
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
