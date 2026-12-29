import { Rc } from "common:rc";
import { Worker, WorkerOptions, ResourceLimits, MessageChannel, MessagePort, BroadcastChannel, isMainThread, parentPort, threadId } from "node:worker_threads";
import { stdout, argv } from "node:process";
import { EventEmitter, once } from "node:events";
import { stderr } from "node:process";

async function child(): Task<void> {
    if (threadId() <= 0) throw new Error("child thread");
    const parent = parentPort();
    if (parent === null) throw new Error("child parent");
    const closing = new Rc<EventEmitter<boolean>>(new EventEmitter<boolean>());
    const signal = closing.clone();
    const untilClosed = once(closing.value, "close");
    const onClose = parent.onClose(move((): void => { signal.value.emit("close", true); }));
    const onMessage = parent.onMessage((message: owned<string | uint8[]>, ports: owned<MessagePort[]>): void => {
        if (!is<string>(message)) throw new Error("child message");
        if (ports.len() === 0) {
            if (message !== "ping") throw new Error("direct request");
            stderr().write("seen");
            const sender = parentPort();
            if (sender === null) throw new Error("sender");
            sender.postMessage("pong");
            return;
        }
        if (message !== "port" || ports.len() !== 1) throw new Error("child request");
        ports[0].postMessage("returned");
    });
    await move(untilClosed);
    onClose.close();
    onMessage.close();
}

function emptyExecArgv(value: string[] | null): boolean {
    if (value === null) return false;
    return value.len() === 0;
}

function limitsPresent(limits: ResourceLimits): boolean {
    return (limits.maxOldGenerationSizeMb ?? 0) === 128 &&
        (limits.maxYoungGenerationSizeMb ?? 0) === 32 &&
        (limits.codeRangeSizeMb ?? 0) === 32 &&
        (limits.stackSizeMb ?? 0) === 4;
}

export async function main(): Task<void> {
    if (!isMainThread()) {
        await child();
        return;
    }
    let limits = new ResourceLimits();
    if (limits.maxOldGenerationSizeMb !== null || limits.maxYoungGenerationSizeMb !== null ||
        limits.codeRangeSizeMb !== null || limits.stackSizeMb !== null) {
        throw new Error("limit defaults");
    }
    limits.maxOldGenerationSizeMb = 128;
    limits.maxYoungGenerationSizeMb = 32;
    limits.codeRangeSizeMb = 32;
    limits.stackSizeMb = 4;
    if ((limits.maxOldGenerationSizeMb ?? 0) !== 128 || (limits.maxYoungGenerationSizeMb ?? 0) !== 32 ||
        (limits.codeRangeSizeMb ?? 0) !== 32 || (limits.stackSizeMb ?? 0) !== 4) {
        throw new Error("limit values");
    }
    let options = new WorkerOptions();
    if (options.execArgv !== null || options.resourceLimits !== null ||
        options.stderr !== null || options.stdin !== null) {
        throw new Error("option defaults");
    }
    let execArgs: string[] = [];
    options.execArgv = move(execArgs);
    options.resourceLimits = new ResourceLimits();
    options.stdin = false;
    options.stderr = true;
    if (!emptyExecArgv(options.execArgv) || options.resourceLimits === null ||
        (options.stdin ?? true) !== false || (options.stderr ?? false) !== true) {
        throw new Error("option values");
    }
    if (options.resourceLimits === null || !limitsPresent(limits)) throw new Error("limit fields");
    const worker = new Worker(argv()[1], options);
    worker.ref();
    if (worker.threadId() <= 0 || worker.stderr.isClosed()) throw new Error("worker fields");
    worker.unref();
    if (worker.threadId() <= 0) throw new Error("worker unref");
    worker.ref();
    if (worker.stdin !== null) throw new Error("worker setup");
    worker.resourceLimits();

    await exchange(move(worker));
    stdout().write("threads limits ok\n");
}

async function exchange(worker: owned<Worker>): Task<void> {
    const onlineSignal = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const onlineLink = onlineSignal.downgrade();
    const onlineSub = worker.onOnline(move((): void => {
        const live = onlineLink.upgrade();
        if (live !== null) live.value.emit("online", "ok");
    }));
    const workerErrorSub = worker.onMessageError(move((error: Error): void => {
        throw new Error(error.message);
    }));
    const onlineWaiting = once(onlineSignal.value, "online");
    const online = await move(onlineWaiting);
    if (online !== "ok") throw new Error("online");
    onlineSub.close();

    const messageSignal = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const messageLink = messageSignal.downgrade();
    const messageSub = worker.onMessage(move((message: owned<string | uint8[]>, ports: owned<MessagePort[]>): void => {
        if (!is<string>(message) || message !== "pong" || ports.len() !== 0) throw new Error("pong");
        const live = messageLink.upgrade();
        if (live !== null) live.value.emit("message", message);
    }));
    const messageWaiting = once(messageSignal.value, "message");
    worker.postMessage("ping");
    const pong = await move(messageWaiting);
    if (pong !== "pong") throw new Error("direct message");
    messageSub.close();
    const notice = await worker.stderr.read();
    if (notice === null || notice.len() !== 4 || notice[0] !== 115 || notice[1] !== 101 ||
        notice[2] !== 101 || notice[3] !== 110) throw new Error("child stderr");

    await transfer(worker);
    workerErrorSub.close();
    const code = await worker.terminate();
    if (code !== 1) throw new Error("worker exit");
}

async function transfer(worker: Worker): Task<void> {
    const channel = new MessageChannel();
    const portSignal = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const portLink = portSignal.downgrade();
    const portSub = channel.port2.onMessage(move((message: owned<string | uint8[]>, ports: owned<MessagePort[]>): void => {
        if (!is<string>(message) || message !== "returned" || ports.len() !== 0) throw new Error("returned");
        const live = portLink.upgrade();
        if (live !== null) live.value.emit("port", message);
    }));
    const portErrorSub = channel.port2.onMessageError(move((error: Error): void => {
        throw new Error(error.message);
    }));
    channel.port2.start();
    const portWaiting = once(portSignal.value, "port");
    worker.postMessage("port", channel.port1);
    const returned = await move(portWaiting);
    if (returned !== "returned" || !channel.port1.isClosed()) throw new Error("port transfer");
    portSub.close();
    portErrorSub.close();
    channel.port2.close();

    await channelClose();
}

async function channelClose(): Task<void> {
    const closePair = new MessageChannel();
    const closeSignal = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const closeLink = closeSignal.downgrade();
    const closeSub = closePair.port1.onClose(move((): void => {
        const live = closeLink.upgrade();
        if (live !== null) live.value.emit("closed", "ok");
    }));
    const closeWaiting = once(closeSignal.value, "closed");
    closePair.port1.close();
    const closed = await move(closeWaiting);
    if (closed !== "ok") throw new Error("port close");
    closeSub.close();
    closePair.port2.close();

    const broadcast = new BroadcastChannel("tsonic-worker-limits");
    if (broadcast.name() !== "tsonic-worker-limits" || broadcast.isClosed()) throw new Error("broadcast");
    const broadcastErrorSub = broadcast.onMessageError(move((error: Error): void => {
        throw new Error(error.message);
    }));
    broadcast.close();
    broadcastErrorSub.close();
    if (!broadcast.isClosed()) throw new Error("broadcast close");
}
