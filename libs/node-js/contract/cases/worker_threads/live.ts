import { startsWith } from "common:text";
import { Map } from "common:collections";
import { Rc } from "common:rc";
import { Worker, WorkerOptions, MessageChannel, MessagePort, isMainThread, parentPort, threadId, workerData } from "node:worker_threads";
import { stdout, argv, environment } from "node:process";
import { EventEmitter, once } from "node:events";

async function child(): Task<void> {
    if (threadId() <= 0) throw new Error("child thread id");
    const args = argv();
    const label = environment().get("TSONIC_THREAD_TEST");
    if (label === null || label !== "yes") throw new Error("worker env");
    environment().set("TSONIC_THREAD_TEST", "worker");
    if ((environment().get("TSONIC_THREAD_TEST") ?? "") !== "worker") throw new Error("worker env mutation");
    if (args[args.len() - 1] !== "roundtrip") throw new Error("argv");
    const data = workerData();
    if (!is<uint8[]>(data) || data.len() !== 2 || data[0] !== 13 || data[1] !== 255) {
        throw new Error("initial data");
    }
    const parent = parentPort();
    if (parent === null) throw new Error("missing parent");
    const closing = new Rc<EventEmitter<boolean>>(new EventEmitter<boolean>());
    const signal = closing.clone();
    const untilClosed = once(closing.value, "close");
    const onClose = parent.onClose(move((): void => { signal.value.emit("close", true); }));
    const onMessage = parent.onMessage((message: owned<string | uint8[]>, ports: owned<MessagePort[]>): void => {
        if (!is<uint8[]>(message) || message[0] !== 23 || ports.len() !== 1) throw new Error("request");
        const sender = parentPort();
        if (sender === null) throw new Error("parent port lost");
        sender.postMessage(message, ports[0]);
        if (!ports[0].isClosed()) throw new Error("port not transferred");
    });
    await move(untilClosed);
    onClose.close();
    onMessage.close();
}

function echoOptions(): WorkerOptions {
    let options = new WorkerOptions();
    let vars = new Map<string, string>();
    vars.set("TSONIC_THREAD_TEST", "yes");
    options.env = move(vars);
    options.name = "echo";
    options.argv = ["roundtrip"];
    let initial: uint8[] = [13, 255];
    options.workerData = move(initial);
    return move(options);
}

export async function main(): Task<void> {
    if (!isMainThread()) {
        await child();
        return;
    }
    if (parentPort() !== null || threadId() !== 0 || workerData() !== null) throw new Error("main");
    const before = environment().get("TSONIC_THREAD_TEST");
    const worker = new Worker(argv()[1], echoOptions());
    const channel = new MessageChannel();
    const signal = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const link = signal.downgrade();
    const errorLink = signal.downgrade();
    const failed = worker.onError(move((error: Error): void => {
        const live = errorLink.upgrade();
        if (live !== null) live.value.emit("done", error.message);
    }));
    const response = worker.onMessage((message: owned<string | uint8[]>, ports: owned<MessagePort[]>): void => {
        if (!is<uint8[]>(message) || message[0] !== 23 || ports.len() !== 1) throw new Error("response");
        ports[0].postMessage("returned");
        ports[0].close();
    });
    const received = channel.port2.onMessage(move((message: owned<string | uint8[]>, ports: owned<MessagePort[]>): void => {
        if (!is<string>(message) || ports.len() !== 0) throw new Error("wrong echo");
        const live = link.upgrade();
        if (live !== null) live.value.emit("done", message);
    }));
    channel.port2.start();
    const name = worker.threadName();
    if (worker.stdin !== null || worker.threadId() <= 0 || name === null || name !== "echo") throw new Error("worker handles");
    const waiting = once(signal.value, "done");
    let request: uint8[] = [23];
    worker.postMessage(request, channel.port1);
    request[0] = 24;
    if (!channel.port1.isClosed()) throw new Error("sender open");
    const result = await move(waiting);
    if (result !== "returned") throw new Error(result);
    const after = environment().get("TSONIC_THREAD_TEST");
    if (before === null ? after !== null : after === null || after !== before) throw new Error("worker changed parent env");
    stdout().write("port returned\n");
    failed.close();
    response.close();
    received.close();
    channel.port2.close();
    const code = await worker.terminate();
    if (code !== 1) throw new Error("worker exit code");
    try {
        await worker.terminate();
        throw new Error("terminated twice");
    } catch (error) {
        if (!error.message.startsWith("ERR_WORKER_ALREADY_TERMINATED")) throw move(error);
    }
    stdout().write("terminated\n");
}
