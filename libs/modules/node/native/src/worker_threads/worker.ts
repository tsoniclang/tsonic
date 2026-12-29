import { startsWith } from "common:text";
import { onExit } from "../process";
import { privateKey, privateListener, dispatchPrivate, endPrivate, removal } from "../events/registry";
import { setImmediate } from "../timers/promises";
import { Waiters } from "../streams/wait";
import { workerIdentity } from "../system/context";
import {
    NativeChild,
    NativePlan,
    prepare,
    configure,
    useEnvironment,
    startChild,
    childPipe,
    processId,
    status,
    problem,
    sendSignal,
    childReady,
    waitStatus,
    referenceChild,
    streamFor,
} from "../child_process/system";
import { MessagePortHandle, WorkerHandle, WorkerCreateOptions, WorkerStart, WorkerLimits, inherited } from "./native";
import {
    createMessageChannel,
    endReader,
    portClose,
    sendInitial,
    portPostMessage,
    onPortMessage,
    onPortMessageError,
} from "./ports";

function workerEnvironment(plan: mut<NativePlan>, options: WorkerCreateOptions): void {
    if (options.env === null) {
        return;
    }
    let entries: string[] = [];
    for (const pair of options.env) {
        entries.push(pair.name + "=" + pair.value);
    }
    useEnvironment(plan, move(entries));
}

function checked(filename: string, options: WorkerCreateOptions, execArgv: string[] | null): void {
    if (!filename.startsWith("/") && !filename.startsWith("./") && !filename.startsWith("../")) {
        throw new Error("ERR_WORKER_PATH: Expected an absolute or relative path");
    }
    if (
        (execArgv !== null && execArgv.len() !== 0) ||
        options.maxOldGenerationSizeMb !== null ||
        options.maxYoungGenerationSizeMb !== null ||
        options.codeRangeSizeMb !== null ||
        options.stackSizeMb !== null
    ) {
        throw new Error("ERR_WORKER_UNSUPPORTED_OPERATION: VM options and limits require an isolate");
    }
}

function exitCode(child: NativeChild): int32 {
    const result = status(child);
    return result === null || result < 0 ? 1 : result;
}

async function monitor(
    child: owned<NativeChild>,
    port: owned<MessagePortHandle>,
    key: int64,
    done: owned<Waiters>,
): Task<void> {
    const target = child.clone();
    const shutdown = onExit(
        move((code: int32): void => {
            sendSignal(target, 9);
        }),
    );
    try {
        await setImmediate();
        if (problem(child) === null) {
            dispatchPrivate(key, 1);
            await childReady(child);
            try {
                endReader(port);
            } finally {
                waitStatus(child);
            }
        } else {
            dispatchPrivate(key, 2);
            portClose(port);
        }
        dispatchPrivate(key, 3);
    } finally {
        shutdown.close();
        done.wake();
        endPrivate(key);
    }
}

function activate(child: NativeChild, port: MessagePortHandle, options: WorkerCreateOptions): WorkerHandle {
    const done = new Waiters();
    const events = privateKey();
    monitor(child.clone(), port.clone(), events, done.clone());
    return { child: child.clone(), endpoint: port.clone(), events, label: options.name, done: move(done) };
}

export function createWorker(
    filename: string,
    options: WorkerCreateOptions,
    execArgv: string[] | null,
    argv: string[] | null,
    workerData: string | uint8[] | null,
): WorkerStart {
    workerIdentity();
    checked(filename, options, execArgv);
    let plan = argv === null ? prepare(filename, [], null) : prepare(filename, argv, null);
    const input = options.stdin ?? false;
    configure(
        plan,
        input ? "pipe" : "ignore",
        (options.stdout ?? false) ? "pipe" : "inherit",
        (options.stderr ?? false) ? "pipe" : "inherit",
        false,
    );
    workerEnvironment(plan, options);
    const pair = createMessageChannel();
    let child: NativeChild;
    try {
        inherited(plan, pair.port2);
        child = startChild(move(plan), 0, 9);
    } finally {
        portClose(pair.port2);
    }
    const handle = activate(child, pair.port1, options);
    if (processId(child) !== null) {
        sendInitial(pair.port1, workerData);
    }
    return {
        handle: move(handle),
        stdin: childPipe(child, 0),
        stdout: streamFor(child, 1),
        stderr: streamFor(child, 2),
    };
}

export async function terminateWorker(handle: WorkerHandle): Task<int32> {
    const child = handle.child.clone();
    const done = handle.done.clone();
    if (status(child) !== null || processId(child) === null || !sendSignal(child, 9)) {
        throw new Error("ERR_WORKER_ALREADY_TERMINATED: Worker has already been terminated");
    }
    await done.next();
    return exitCode(child);
}

export function postWorkerMessage(
    handle: WorkerHandle,
    data: string | uint8[],
    transferPort: MessagePortHandle | null,
): void {
    if (status(handle.child) !== null || processId(handle.child) === null) {
        throw new Error("ERR_WORKER_NOT_RUNNING: Worker has stopped");
    }
    portPostMessage(handle.endpoint, data, transferPort);
}

export function onWorkerMessage(
    handle: WorkerHandle,
    listener: owned<(message: owned<string | uint8[]>, ports: MessagePortHandle[]) => void>,
): origins<() => void, listener> {
    return onPortMessage(handle.endpoint, move(listener));
}

export function onWorkerMessageError(
    handle: WorkerHandle,
    listener: owned<(error: Error) => void>,
): origins<() => void, listener> {
    return onPortMessageError(handle.endpoint, move(listener));
}

export function onWorkerError(
    handle: WorkerHandle,
    listener: owned<(error: Error) => void>,
): origins<() => void, listener> {
    const child = handle.child.clone();
    return removal(
        privateListener(
            handle.events,
            move((kind: int32): void => {
                if (kind !== 2) {
                    return;
                }
                const code = problem(child) ?? "EIO";
                const name = code === "ENOENT" ? "ERR_MODULE_NOT_FOUND" : code;
                listener(new Error(name + ": Worker cannot start"));
            }),
        ),
    );
}

export function onWorkerExit(
    handle: WorkerHandle,
    listener: owned<(code: int32) => void>,
): origins<() => void, listener> {
    const child = handle.child.clone();
    return removal(
        privateListener(
            handle.events,
            move((kind: int32): void => {
                if (kind === 3) {
                    listener(exitCode(child));
                }
            }),
        ),
    );
}

export function onWorkerOnline(handle: WorkerHandle, listener: owned<() => void>): origins<() => void, listener> {
    return removal(
        privateListener(
            handle.events,
            move((kind: int32): void => {
                if (kind === 1) {
                    listener();
                }
            }),
        ),
    );
}

export function workerRef(handle: WorkerHandle): void {
    referenceChild(handle.child, true);
}
export function workerUnref(handle: WorkerHandle): void {
    referenceChild(handle.child, false);
}

export function workerThreadId(handle: WorkerHandle): int32 {
    if (status(handle.child) !== null) {
        return -1;
    }
    return processId(handle.child) ?? -1;
}

export function workerThreadName(handle: WorkerHandle): string | null {
    if (status(handle.child) !== null) {
        return null;
    }
    return handle.label;
}

export function workerResourceLimits(handle: WorkerHandle): WorkerLimits {
    return { maxOldGenerationSizeMb: null, maxYoungGenerationSizeMb: null, codeRangeSizeMb: null, stackSizeMb: null };
}
