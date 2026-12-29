import {
    BroadcastChannel,
    MessageChannel,
    MessagePort,
    ResourceLimits,
    Worker,
    WorkerOptions,
    isMainThread,
    parentPort,
    threadId,
    workerData,
} from "node:worker_threads";

export function main(): void {
    if (!isMainThread() || threadId() !== 0) {
        throw new Error("main");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkBroadcastChannelConstruction(name: string): void {
    new BroadcastChannel(name);
}
function checkBroadcastChannelName(subject: BroadcastChannel): void {
    subject.name();
}

function checkBroadcastChannelPostMessage(subject: BroadcastChannel, data: string | uint8[]): void {
    subject.postMessage(data);
}

function checkBroadcastChannelClose(subject: BroadcastChannel): void {
    subject.close();
}
function checkBroadcastChannelIsClosed(subject: BroadcastChannel): void {
    subject.isClosed();
}

function checkBroadcastChannelOnMessage(
    subject: BroadcastChannel,
    listener: owned<(message: owned<string | uint8[]>) => void>,
): void {
    subject.onMessage(move(listener));
}

function checkBroadcastChannelOnMessageError(subject: BroadcastChannel, listener: owned<(error: Error) => void>): void {
    subject.onMessageError(move(listener));
}

function checkMessageChannelFields(subject: MessageChannel): void {
    observe(subject.port1);
    observe(subject.port2);
}

function checkMessageChannelConstruction(): void {
    new MessageChannel();
}

function checkMessagePortPostMessage(subject: MessagePort, data: string | uint8[]): void {
    subject.postMessage(data);
}

function checkMessagePortClose(subject: MessagePort): void {
    subject.close();
}
function checkMessagePortIsClosed(subject: MessagePort): void {
    subject.isClosed();
}
function checkMessagePortStart(subject: MessagePort): void {
    subject.start();
}

function checkMessagePortOnMessage(
    subject: MessagePort,
    listener: owned<(message: owned<string | uint8[]>, ports: owned<MessagePort[]>) => void>,
): void {
    subject.onMessage(move(listener));
}

function checkMessagePortOnMessageError(subject: MessagePort, listener: owned<(error: Error) => void>): void {
    subject.onMessageError(move(listener));
}

function checkMessagePortOnClose(subject: MessagePort, listener: owned<() => void>): void {
    subject.onClose(move(listener));
}

function checkResourceLimitsFields(subject: ResourceLimits): void {
    observe(subject.maxOldGenerationSizeMb);
    observe(subject.maxYoungGenerationSizeMb);
    observe(subject.codeRangeSizeMb);
    observe(subject.stackSizeMb);
}

function checkResourceLimitsConstruction(): void {
    new ResourceLimits();
}

function checkWorkerFields(subject: Worker): void {
    observe(subject.stdin);
    observe(subject.stdout);
    observe(subject.stderr);
}

function checkWorkerConstruction(filename: string): void {
    new Worker(filename);
}
function checkWorkerPostMessage(subject: Worker, data: string | uint8[]): void {
    subject.postMessage(data);
}
function checkWorkerTerminate(subject: Worker): void {
    subject.terminate();
}
function checkWorkerRef(subject: Worker): void {
    subject.ref();
}
function checkWorkerUnref(subject: Worker): void {
    subject.unref();
}
function checkWorkerThreadId(subject: Worker): void {
    subject.threadId();
}
function checkWorkerResourceLimits(subject: Worker): void {
    subject.resourceLimits();
}
function checkWorkerThreadName(subject: Worker): void {
    subject.threadName();
}

function checkWorkerOnMessage(
    subject: Worker,
    listener: owned<(message: owned<string | uint8[]>, ports: owned<MessagePort[]>) => void>,
): void {
    subject.onMessage(move(listener));
}

function checkWorkerOnMessageError(subject: Worker, listener: owned<(error: Error) => void>): void {
    subject.onMessageError(move(listener));
}

function checkWorkerOnError(subject: Worker, listener: owned<(error: Error) => void>): void {
    subject.onError(move(listener));
}

function checkWorkerOnExit(subject: Worker, listener: owned<(code: int32) => void>): void {
    subject.onExit(move(listener));
}

function checkWorkerOnOnline(subject: Worker, listener: owned<() => void>): void {
    subject.onOnline(move(listener));
}

function checkWorkerOptionsFields(subject: WorkerOptions): void {
    observe(subject.execArgv);
    observe(subject.env);
    observe(subject.argv);
    observe(subject.resourceLimits);
    observe(subject.stdin);
    observe(subject.stdout);
    observe(subject.stderr);
    observe(subject.workerData);
    observe(subject.name);
}

function checkWorkerOptionsConstruction(): void {
    new WorkerOptions();
}
function checkIsMainThread(): void {
    isMainThread();
}
function checkParentPort(): void {
    parentPort();
}
function checkThreadId(): void {
    threadId();
}
function checkWorkerData(): void {
    workerData();
}
