import { EventSubscription } from "./events";
import { readableFromBorrowedNative, writableFromNative } from "./stream/platform";
import type { Readable, Writable } from "./stream";
import type {
    BroadcastChannelHandle,
    MessagePortHandle,
    WorkerHandle,
    WorkerStart
} from "./worker_threads/native";
import { prepareWorkerOptions, resourceLimitsFromValues, ResourceLimits, WorkerOptions } from "./worker_threads/options";

export { ResourceLimits, WorkerOptions } from "./worker_threads/options";

import {
    HostPayload, createWorker, terminateWorker, postWorkerMessage, onWorkerMessage,
    onWorkerMessageError, onWorkerError, onWorkerExit, onWorkerOnline,
    workerRef, workerUnref, workerThreadId, workerResourceLimits,
    workerThreadName, mainThread, currentThreadId, parentPortHandle,
    workerDataPayload, createMessageChannel, portPostMessage, portStart,
    portClose, portIsClosed, onPortMessage, onPortMessageError,
    onPortClose, createBroadcastChannel, channelPost, channelClose,
    channelIsClosed, channelName, onChannelMessage, onChannelMessageError
} from "./worker_threads/platform";

function startWorker(filename: string, options: WorkerOptions): WorkerStart {
    return createWorker(filename, prepareWorkerOptions(options), options.execArgv, options.argv, options.workerData);
}

export class Worker {
    private readonly handle: WorkerHandle;
    readonly stdin: Writable | null;
    readonly stdout: Readable;
    readonly stderr: Readable;

    constructor(filename: string) {
        const { handle, stdout, stderr } = startWorker(filename, new WorkerOptions());
        this.handle = move(handle);
        this.stdin = null;
        this.stdout = readableFromBorrowedNative(stdout);
        this.stderr = readableFromBorrowedNative(stderr);
    }

    constructor(filename: string, options: WorkerOptions) {
        const { handle, stdin, stdout, stderr } = startWorker(filename, options);
        this.handle = move(handle);
        this.stdin = stdin === null ? null : writableFromNative(stdin);
        this.stdout = readableFromBorrowedNative(stdout);
        this.stderr = readableFromBorrowedNative(stderr);
    }

    postMessage(data: string | uint8[]): void {
        postWorkerMessage(this.handle, data, null);
    }

    postMessage(data: string | uint8[], port: MessagePort): void {
        port.postMessage(this.handle, data);
    }

    terminate(): Task<int32> {
        return terminateWorker(this.handle);
    }

    ref(): void {
        workerRef(this.handle);
    }

    unref(): void {
        workerUnref(this.handle);
    }

    threadId(): int32 {
        return workerThreadId(this.handle);
    }

    resourceLimits(): ResourceLimits {
        return resourceLimitsFromValues(workerResourceLimits(this.handle));
    }

    threadName(): string | null {
        return workerThreadName(this.handle);
    }

    onMessage(
        listener: owned<(message: owned<string | uint8[]>, ports: owned<MessagePort[]>) => void>
    ): origins<EventSubscription, listener> {
        const sink = messageSink(move(listener));
        const remove = onWorkerMessage(this.handle, move(sink));
        return new EventSubscription(move(remove));
    }

    onMessageError(
        listener: owned<(error: Error) => void>
    ): origins<EventSubscription, listener> {
        const remove = onWorkerMessageError(this.handle, move(listener));
        return new EventSubscription(move(remove));
    }

    onError(
        listener: owned<(error: Error) => void>
    ): origins<EventSubscription, listener> {
        const remove = onWorkerError(this.handle, move(listener));
        return new EventSubscription(move(remove));
    }

    onExit(
        listener: owned<(code: int32) => void>
    ): origins<EventSubscription, listener> {
        const remove = onWorkerExit(this.handle, move(listener));
        return new EventSubscription(move(remove));
    }

    onOnline(
        listener: owned<() => void>
    ): origins<EventSubscription, listener> {
        const remove = onWorkerOnline(this.handle, move(listener));
        return new EventSubscription(move(remove));
    }
}

export class MessagePort {
    private readonly handle: MessagePortHandle;

    constructor(handle: owned<MessagePortHandle>) {
        this.handle = move(handle);
    }

    postMessage(data: string | uint8[]): void {
        portPostMessage(this.handle, data, null);
    }

    postMessage(data: string | uint8[], port: MessagePort): void {
        portPostMessage(this.handle, data, port.handle);
    }

    // Only Worker can supply this private input.
    postMessage(worker: WorkerHandle, data: string | uint8[]): void {
        postWorkerMessage(worker, data, this.handle);
    }

    close(): void {
        portClose(this.handle);
    }

    isClosed(): boolean {
        return portIsClosed(this.handle);
    }

    start(): void {
        portStart(this.handle);
    }

    onMessage(
        listener: owned<(message: owned<string | uint8[]>, ports: owned<MessagePort[]>) => void>
    ): origins<EventSubscription, listener> {
        const sink = messageSink(move(listener));
        const remove = onPortMessage(this.handle, move(sink));
        return new EventSubscription(move(remove));
    }

    onMessageError(
        listener: owned<(error: Error) => void>
    ): origins<EventSubscription, listener> {
        const remove = onPortMessageError(this.handle, move(listener));
        return new EventSubscription(move(remove));
    }

    onClose(
        listener: owned<() => void>
    ): origins<EventSubscription, listener> {
        const remove = onPortClose(this.handle, move(listener));
        return new EventSubscription(move(remove));
    }
}

export class MessageChannel {
    readonly port1: MessagePort;
    readonly port2: MessagePort;

    constructor() {
        const { port1, port2 } = createMessageChannel();
        this.port1 = new MessagePort(move(port1));
        this.port2 = new MessagePort(move(port2));
    }
}

export class BroadcastChannel {
    private readonly handle: BroadcastChannelHandle;

    constructor(name: string) {
        this.handle = createBroadcastChannel(name);
    }

    name(): string {
        return channelName(this.handle);
    }

    postMessage(data: string | uint8[]): void {
        channelPost(this.handle, data);
    }

    close(): void {
        channelClose(this.handle);
    }

    isClosed(): boolean {
        return channelIsClosed(this.handle);
    }

    onMessage(
        listener: owned<(message: owned<string | uint8[]>) => void>
    ): origins<EventSubscription, listener> {
        const callback = move(listener);
        const remove = onChannelMessage(this.handle, move((value: HostPayload): void => {
            callback(ownedMessage(value));
        }));
        return new EventSubscription(move(remove));
    }

    onMessageError(
        listener: owned<(error: Error) => void>
    ): origins<EventSubscription, listener> {
        const remove = onChannelMessageError(this.handle, move(listener));
        return new EventSubscription(move(remove));
    }
}

export function isMainThread(): boolean {
    return mainThread();
}

export function threadId(): int32 {
    return currentThreadId();
}

export function parentPort(): MessagePort | null {
    const handle = parentPortHandle();
    if (handle === null) {
        return null;
    }
    return new MessagePort(move(handle));
}

export function workerData(): string | uint8[] | null {
    const payload = workerDataPayload();
    if (payload === null) return null;
    return ownedMessage(payload);
}

function portsFromHandles(handles: MessagePortHandle[]): MessagePort[] {
    let ports: MessagePort[] = [];
    ports.reserve(handles.count);
    for (let i: uint32 = 0; i < handles.count; i += 1) {
        ports.add(new MessagePort(handles[i]));
    }
    return move(ports);
}

function ownedMessage(value: HostPayload): string | uint8[] {
    const text = value.text();
    if (text !== null) return text;
    const bytes = value.bytes();
    if (bytes === null) throw new Error("ERR_INVALID_ARG_TYPE: Missing message payload");
    return move(bytes);
}

function messageSink(
    handler: owned<(message: owned<string | uint8[]>, ports: owned<MessagePort[]>) => void>
): origins<(message: HostPayload, ports: MessagePortHandle[]) => void, handler> {
    const callback = move(handler);
    return move((message: HostPayload, handles: MessagePortHandle[]): void => {
        const ports = portsFromHandles(handles);
        callback(ownedMessage(message), move(ports));
    });
}
