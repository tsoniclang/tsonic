import { int32From } from "common:numbers/exact";
import type { EnvironmentEntry } from "../process/environment";
import {
    ChildCompletion,
    HostChildProcessHandle_Object,
    HostEnvironment,
    HostEnvironmentEntry,
    HostNativeExecFileOutcome_Object,
    HostNativeOptions,
    HostNativeSpawnSyncOutcome_Object,
    HostNativeWaitOutcome_Object,
    execFileNative as jsExecFileNative,
    onChildClose as jsOnChildClose,
    onChildExit as jsOnChildExit,
    spawnProcess as jsSpawnProcess,
    spawnSyncProcess as jsSpawnSyncProcess,
    waitChild as jsWaitChild,
} from "./bindings-host.js";
export { ChildCompletion, killChild, onChildError, onChildSpawn } from "./bindings-host.js";
import type { ChildProcess as NodeChildProcess } from "child_process";
import type { NativeStream } from "../stream/platform";
import type { NativeOptions, NativeWaitOutcome, NativeSpawnSyncOutcome, NativeExecFileOutcome } from "./native";

export type ChildProcessHandle = {
    child: NodeChildProcess;
    completion: ChildCompletion;
    stdin: NativeStream | null;
    stdout: NativeStream | null;
    stderr: NativeStream | null;
    pid: int32 | null;
};

export function spawnProcess(file: string, args: Slice<string>, options: NativeOptions): ChildProcessHandle {
    return readChildProcessHandle(jsSpawnProcess(file, args, sendNativeOptions(options)));
}
export async function execFileNative(
    file: string,
    args: owned<string[]>,
    options: NativeOptions,
): Task<NativeExecFileOutcome> {
    const result = await jsExecFileNative(file, args, sendNativeOptions(options));
    return readNativeExecFileOutcome(result);
}
export function spawnSyncProcess(
    file: string,
    args: Slice<string>,
    options: NativeOptions,
    input: uint8[] | null,
): NativeSpawnSyncOutcome {
    if (input === null) {
        return readNativeSpawnSyncOutcome(jsSpawnSyncProcess(file, args, sendNativeOptions(options)));
    }
    return readNativeSpawnSyncOutcome(jsSpawnSyncProcess(file, args, sendNativeOptions(options), input));
}
export async function waitChild(completion: ChildCompletion): Task<NativeWaitOutcome> {
    const result = await jsWaitChild(completion);
    return readNativeWaitOutcome(result);
}

export function onChildExit(
    handle: NodeChildProcess,
    listener: owned<(code: int32 | null, signal: string | null) => void>,
): origins<() => void, listener> {
    const stored = move(listener);
    return jsOnChildExit(
        handle,
        move((code, signal) => stored(readInt32OrNull(code), signal)),
    );
}
export function onChildClose(
    handle: NodeChildProcess,
    listener: owned<(code: int32 | null, signal: string | null) => void>,
): origins<() => void, listener> {
    const stored = move(listener);
    return jsOnChildClose(
        handle,
        move((code, signal) => stored(readInt32OrNull(code), signal)),
    );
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

function sendNativeOptions(item: NativeOptions): HostNativeOptions {
    return new HostNativeOptions(
        item.cwd,
        sendEnvironmentEntryListOrNull(item.env),
        item.stdin,
        item.stdout,
        item.stderr,
        item.detached,
        is<string>(item.shell) ? null : item.shell,
        is<string>(item.shell) ? item.shell : null,
        sendUint32OrNull(item.timeout),
        sendUint32OrNull(item.maxBuffer),
        item.killSignal,
        item.windowsHide,
        item.windowsVerbatimArguments,
    );
}

function readInt32OrNull(item: float64 | null): int32 | null {
    if (item === null) {
        return null;
    }
    return int32From(item);
}

function readChildProcessHandle(item: HostChildProcessHandle_Object): ChildProcessHandle {
    return {
        child: item.child(),
        completion: item.completion(),
        stdin: item.stdin(),
        stdout: item.stdout(),
        stderr: item.stderr(),
        pid: readInt32OrNull(item.pid()),
    };
}

function readNativeExecFileOutcome(item: HostNativeExecFileOutcome_Object): NativeExecFileOutcome {
    return {
        exitCode: readInt32OrNull(item.exitCode()),
        signal: item.signal(),
        stdout: item.stdout(),
        stderr: item.stderr(),
    };
}

function readNativeSpawnSyncOutcome(item: HostNativeSpawnSyncOutcome_Object): NativeSpawnSyncOutcome {
    return {
        pid: readInt32OrNull(item.pid()),
        status: readInt32OrNull(item.status()),
        signal: item.signal(),
        stdout: item.stdout(),
        stderr: item.stderr(),
        errorCode: item.errorCode(),
    };
}

function readNativeWaitOutcome(item: HostNativeWaitOutcome_Object): NativeWaitOutcome {
    return {
        exitCode: readInt32OrNull(item.exitCode()),
        signal: item.signal(),
    };
}
