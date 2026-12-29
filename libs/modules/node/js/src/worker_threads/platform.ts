import { isMainThread as main, threadId as current } from "worker_threads";
import { int32From } from "common:numbers/exact";
import type { EnvironmentEntry } from "../process/environment";
import {
    HostEnvironment,
    HostEnvironmentEntry,
    HostPortPair_Object,
    HostWorkerArguments,
    HostPayload,
    HostWorkerCreateOptions,
    HostWorkerLimits_Object,
    HostWorkerStart_Object,
    channelPost as jsChannelPost,
    createMessageChannel as jsCreateMessageChannel,
    createWorker as jsCreateWorker,
    onWorkerExit as jsOnWorkerExit,
    portPostMessage as jsPortPostMessage,
    postWorkerMessage as jsPostWorkerMessage,
    terminateWorker as jsTerminateWorker,
    workerResourceLimits as jsWorkerResourceLimits,
} from "./platform-host.js";
export {
    HostPayload,
    channelClose,
    createBroadcastChannel,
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
    workerDataPayload,
    workerThreadName,
} from "./platform-host.js";
import type {
    BroadcastChannelHandle,
    MessagePortHandle,
    PortPair,
    WorkerCreateOptions,
    WorkerHandle,
    WorkerStart,
    WorkerLimits,
} from "./native";

export function createWorker(
    filename: string,
    options: WorkerCreateOptions,
    execArgv: string[] | null,
    argv: string[] | null,
    workerData: string | uint8[] | null,
): WorkerStart {
    const inputs = new HostWorkerArguments();
    if (execArgv !== null) {
        inputs.setExecArgv(execArgv);
    }
    if (argv !== null) {
        inputs.setArgv(argv);
    }
    if (workerData !== null) {
        inputs.setData(payload(workerData));
    }
    return readWorkerStart(jsCreateWorker(filename, sendWorkerCreateOptions(options), inputs));
}
export async function terminateWorker(handle: WorkerHandle): Task<int32> {
    const result = await jsTerminateWorker(handle);
    return int32From(result);
}
export function postWorkerMessage(
    handle: WorkerHandle,
    data: string | uint8[],
    transferPort: MessagePortHandle | null,
): void {
    jsPostWorkerMessage(handle, payload(data), transferPort);
}

export function onWorkerExit(
    handle: WorkerHandle,
    listener: owned<(code: int32) => void>,
): origins<() => void, listener> {
    const stored = move(listener);
    return jsOnWorkerExit(
        handle,
        move(code => stored(int32From(code))),
    );
}

export function workerThreadId(handle: WorkerHandle): int32 {
    return int32From(handle.worker().threadId());
}
export function workerResourceLimits(handle: WorkerHandle): WorkerLimits {
    return readWorkerLimits(jsWorkerResourceLimits(handle));
}

export function mainThread(): boolean {
    return main();
}

export function currentThreadId(): int32 {
    return int32From(current());
}

export function createMessageChannel(): PortPair {
    return readPortPair(jsCreateMessageChannel());
}
export function portPostMessage(
    handle: MessagePortHandle,
    data: string | uint8[],
    transferPort: MessagePortHandle | null,
): void {
    jsPortPostMessage(handle, payload(data), transferPort);
}

export function channelPost(handle: BroadcastChannelHandle, data: string | uint8[]): void {
    jsChannelPost(handle, payload(data));
}

function sendEnvironmentEntry(item: EnvironmentEntry): HostEnvironmentEntry {
    return new HostEnvironmentEntry(item.name, item.value);
}

function sendEnvironmentEntryList(items: EnvironmentEntry[]): HostEnvironmentEntry[] {
    let result: HostEnvironmentEntry[] = [];
    result.reserve(items.len());
    for (const item of items) {
        result.push(sendEnvironmentEntry(item));
    }
    return move(result);
}

function sendEnvironmentEntryListOrNull(item: EnvironmentEntry[] | null): HostEnvironment | null {
    if (item === null) {
        return null;
    }
    return new HostEnvironment(sendEnvironmentEntryList(item));
}

function sendUint32OrNull(item: uint32 | null): float64 | null {
    if (item === null) {
        return null;
    }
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
        item.name,
    );
}

function readWorkerStart(item: HostWorkerStart_Object): WorkerStart {
    return {
        handle: item.handle(),
        stdin: item.stdin(),
        stdout: item.stdout(),
        stderr: item.stderr(),
    };
}

function readWorkerLimits(item: HostWorkerLimits_Object): WorkerLimits {
    return {
        maxOldGenerationSizeMb: item.maxOldGenerationSizeMb(),
        maxYoungGenerationSizeMb: item.maxYoungGenerationSizeMb(),
        codeRangeSizeMb: item.codeRangeSizeMb(),
        stackSizeMb: item.stackSizeMb(),
    };
}

function readPortPair(item: HostPortPair_Object): PortPair {
    return {
        port1: item.port1(),
        port2: item.port2(),
    };
}

function payload(value: string | uint8[]): HostPayload {
    if (is<string>(value)) {
        return new HostPayload(value);
    }
    return new HostPayload(null, value);
}
