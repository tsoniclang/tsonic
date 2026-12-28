import { int32From } from "common:numbers/exact";
import type { EnvironmentEntry } from "../process/environment";
import {
    HostEnvironment,
    HostEnvironmentEntry,
    HostPortPair_Object,
    HostWorkerArguments,
    HostWorkerCreateOptions,
    HostWorkerLimits_Object,
    HostWorkerStart_Object,
    channelPost as jsChannelPost,
    createMessageChannel as jsCreateMessageChannel,
    createWorker as jsCreateWorker,
    currentThreadId as jsCurrentThreadId,
    onWorkerExit as jsOnWorkerExit,
    portPostMessage as jsPortPostMessage,
    postWorkerMessage as jsPostWorkerMessage,
    terminateWorker as jsTerminateWorker,
    workerResourceLimits as jsWorkerResourceLimits,
    workerThreadId as jsWorkerThreadId
} from "./platform-host.js";
export {
    channelClose,
    channelIsClosed,
    channelName,
    createBroadcastChannel,
    mainThread,
    onChannelMessage,
    onChannelMessageError,
    onPortClose,
    onPortMessage,
    onPortMessageError,
    onWorkerError,
    onWorkerMessage,
    onWorkerMessageError,
    onWorkerOnline,
    parentPortHandle,
    portClose,
    portIsClosed,
    portStart,
    workerDataPayload,
    workerRef,
    workerThreadName,
    workerUnref
} from "./platform-host.js";
import type {
    BroadcastChannelHandle,
    MessagePortHandle,
    PortPair,
    WorkerCreateOptions,
    WorkerHandle,
    WorkerStart,
    WorkerLimits
} from "./native";

export function createWorker(filename: string, options: WorkerCreateOptions, execArgv: string[] | null, argv: string[] | null, workerData: string | uint8[] | null): WorkerStart {
    const inputs = new HostWorkerArguments();
    if (execArgv !== null) inputs.setExecArgv(execArgv);
    if (argv !== null) inputs.setArgv(argv);
    if (workerData !== null) {
        if (is<string>(workerData)) inputs.setData(workerData);
        else inputs.setData(workerData);
    }
    return readWorkerStart(jsCreateWorker(filename, sendWorkerCreateOptions(options), inputs));
}
export async function terminateWorker(handle: WorkerHandle): Task<int32> {
    const result = await jsTerminateWorker(handle);
    return int32From(result);
}
export function postWorkerMessage(handle: WorkerHandle, data: string | uint8[], transferPort: MessagePortHandle | null): void {
    if (is<string>(data)) jsPostWorkerMessage(handle, data, transferPort);
    else jsPostWorkerMessage(handle, data, transferPort);
}

export function onWorkerExit(handle: WorkerHandle, listener: owned<(code: int32) => void>): origins<() => void, listener> {
    const stored = move(listener);
    return jsOnWorkerExit(handle, move((code) => stored(int32From(code))));
}

export function workerThreadId(handle: WorkerHandle): int32 {
    return int32From(jsWorkerThreadId(handle));
}
export function workerResourceLimits(handle: WorkerHandle): WorkerLimits {
    return readWorkerLimits(jsWorkerResourceLimits(handle));
}

export function currentThreadId(): int32 {
    return int32From(jsCurrentThreadId());
}

export function createMessageChannel(): PortPair {
    return readPortPair(jsCreateMessageChannel());
}
export function portPostMessage(handle: MessagePortHandle, data: string | uint8[], transferPort: MessagePortHandle | null): void {
    if (is<string>(data)) jsPortPostMessage(handle, data, transferPort);
    else jsPortPostMessage(handle, data, transferPort);
}

export function channelPost(handle: BroadcastChannelHandle, data: string | uint8[]): void {
    if (is<string>(data)) jsChannelPost(handle, data);
    else jsChannelPost(handle, data);
}

function sendEnvironmentEntry(item: EnvironmentEntry): HostEnvironmentEntry {
    return new HostEnvironmentEntry(
        item.name,
        item.value
    );
}

function sendEnvironmentEntryList(items: EnvironmentEntry[]): HostEnvironmentEntry[] {
    let result: HostEnvironmentEntry[] = [];
    result.reserve(items.count);
    for (const item of items) result.add(sendEnvironmentEntry(item));
    return move(result);
}

function sendEnvironmentEntryListOrNull(item: EnvironmentEntry[] | null): HostEnvironment | null {
    if (item === null) return null;
    return new HostEnvironment(sendEnvironmentEntryList(item));
}

function sendUint32OrNull(item: uint32 | null): float64 | null {
    if (item === null) return null;
    return float64(item);
}

function sendWorkerCreateOptions(item: WorkerCreateOptions): HostWorkerCreateOptions {
    return new HostWorkerCreateOptions(
        sendEnvironmentEntryListOrNull(item.env),
        sendUint32OrNull(item.maxOldGenerationSizeMb),
        sendUint32OrNull(item.maxYoungGenerationSizeMb),
        sendUint32OrNull(item.codeRangeSizeMb),
        sendUint32OrNull(item.stackSizeMb),
        item.stdin,
        item.stdout,
        item.stderr,
        item.name
    );
}

function readWorkerStart(item: HostWorkerStart_Object): WorkerStart {
    return {
        handle: item.handle(),
        stdin: item.stdin(),
        stdout: item.stdout(),
        stderr: item.stderr()
    };
}

function readWorkerLimits(item: HostWorkerLimits_Object): WorkerLimits {
    return {
        maxOldGenerationSizeMb: item.maxOldGenerationSizeMb(),
        maxYoungGenerationSizeMb: item.maxYoungGenerationSizeMb(),
        codeRangeSizeMb: item.codeRangeSizeMb(),
        stackSizeMb: item.stackSizeMb()
    };
}

function readPortPair(item: HostPortPair_Object): PortPair {
    return {
        port1: item.port1(),
        port2: item.port2()
    };
}
