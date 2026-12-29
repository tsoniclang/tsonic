import { Worker, MessageChannel, BroadcastChannel, MessagePort, parentPort, workerData } from "worker_threads";
import { getEventListeners } from "events";
import { keep } from "../events/kept.mjs";
import { coded, holdListeners, subscribe } from "../events/transport.mjs";

// Aliases of one endpoint share its closed state, including during a transfer.
let endpointState;

function endpoint(port) {
    endpointState ??= Symbol("endpoint");
    let handle = port[endpointState];
    if (handle === undefined) {
        handle = { port, closed: false };
        port[endpointState] = handle;
        port.once("close", () => {
            handle.closed = true;
        });
    }
    return handle;
}

function checkOpen(handle) {
    if (handle.closed) {
        throw new Error("ERR_CLOSED_MESSAGE_PORT: Message port is closed");
    }
}

// Node clones the whole backing buffer, including any spare or pooled bytes.
function cloneInput(data) {
    return data instanceof Uint8Array && data.byteLength !== data.buffer.byteLength ? new Uint8Array(data) : data;
}

export class HostPayload {
    constructor(text, bytes = null) {
        this.text = text;
        this.bytes = bytes;
    }
}

function send(target, input, transfer) {
    try {
        const data = cloneInput(input.text ?? input.bytes);
        if (transfer === null) {
            target.postMessage(data);
            return;
        }
        checkOpen(transfer);
        // Worker emits just one argument. The port must be reachable from that argument.
        const port = transfer.port;
        target.postMessage(target === parentPort ? { data, port } : data, [port]);
        transfer.closed = true;
    } catch (error) {
        throw coded(error);
    }
}

function message(target, data) {
    if (typeof data === "string") {
        return new HostPayload(data);
    }
    if (!(data instanceof Uint8Array)) {
        return null;
    }
    // Node already cloned the payload. A second owner needs independent storage.
    const count =
        typeof target.listenerCount === "function"
            ? target.listenerCount("message")
            : getEventListeners(target, "message").length;
    return new HostPayload(null, count === 1 ? data : new Uint8Array(data));
}

function optionsFor(options, execArgv, argv, workerData) {
    const result = {};
    if (execArgv !== null) {
        result.execArgv = execArgv;
    }
    if (argv !== null) {
        result.argv = argv;
    }
    if (workerData !== null) {
        result.workerData = cloneInput(workerData);
    }
    if (options.env !== null) {
        result.env = Object.create(null);
        for (const { name, value } of options.env.entries) {
            result.env[name] = value;
        }
    }
    for (const name of ["stdin", "stdout", "stderr", "name"]) {
        if (options[name] !== null) {
            result[name] = options[name];
        }
    }
    for (const name of ["maxOldGenerationSizeMb", "maxYoungGenerationSizeMb", "codeRangeSizeMb", "stackSizeMb"]) {
        if (options[name] !== null) {
            result.resourceLimits ??= {};
            result.resourceLimits[name] = options[name];
        }
    }
    return result;
}

export function createWorker(filename, options, { execArgv, argv, data }) {
    try {
        const worker = new Worker(filename, optionsFor(options, execArgv, argv, data));
        const handle = { worker, terminating: false, terminated: false };
        worker.once("exit", () => {
            handle.terminated = true;
        });
        return { handle, stdin: worker.stdin, stdout: worker.stdout, stderr: worker.stderr };
    } catch (error) {
        throw coded(error);
    }
}

export async function terminateWorker(handle) {
    if (handle.terminating || handle.terminated) {
        throw new Error("ERR_WORKER_ALREADY_TERMINATED: Worker has already been terminated");
    }
    handle.terminating = true;
    try {
        return await handle.worker.terminate();
    } finally {
        handle.terminating = false;
    }
}

export function postWorkerMessage(handle, data, port) {
    if (handle.terminated || handle.terminating) {
        throw new Error("ERR_WORKER_NOT_RUNNING: Worker has stopped");
    }
    send(handle.worker, data, port);
}

export function onWorkerMessage(handle, listener) {
    return subscribe(
        handle.worker,
        "message",
        listener,
        (call, value) => {
            const port = value?.port;
            const attached = port instanceof MessagePort;
            const data = message(handle.worker, attached ? value.data : value);
            if (data !== null) {
                call(data, attached ? [endpoint(port)] : []);
            }
        },
        "exit",
    );
}

export function onWorkerMessageError(handle, listener) {
    return subscribe(handle.worker, "messageerror", listener, (call, error) => call(coded(error)), "exit");
}

export function onWorkerError(handle, listener) {
    return subscribe(handle.worker, "error", listener, (call, error) => call(coded(error)), "exit");
}

export function onWorkerExit(handle, listener) {
    return subscribe(handle.worker, "exit", listener, undefined, "exit");
}

export function onWorkerOnline(handle, listener) {
    return subscribe(handle.worker, "online", listener, undefined, "exit");
}

export function workerThreadName(handle) {
    return handle.worker.threadName ?? null;
}

export function workerResourceLimits(handle) {
    const limits = handle.worker.resourceLimits;
    return {
        maxOldGenerationSizeMb: limits?.maxOldGenerationSizeMb ?? null,
        maxYoungGenerationSizeMb: limits?.maxYoungGenerationSizeMb ?? null,
        codeRangeSizeMb: limits?.codeRangeSizeMb ?? null,
        stackSizeMb: limits?.stackSizeMb ?? null,
    };
}

export function parentPortHandle() {
    return parentPort === null ? null : endpoint(parentPort);
}
export function workerDataPayload() {
    if (typeof workerData === "string") {
        return new HostPayload(workerData);
    }
    return workerData instanceof Uint8Array ? new HostPayload(null, new Uint8Array(workerData)) : null;
}

export function createMessageChannel() {
    const { port1, port2 } = new MessageChannel();
    return { port1: endpoint(port1), port2: endpoint(port2) };
}

export function portPostMessage(handle, data, port) {
    checkOpen(handle);
    send(handle.port, data, port);
}

export function portClose(handle) {
    if (handle.closed) {
        return;
    }
    handle.closed = true;
    handle.port.close();
}

export function onPortMessage(handle, listener) {
    if (handle.closed) {
        keep(listener).end();
        return () => {};
    }
    const remove = subscribe(handle.port, "message", listener, (call, event) => {
        if (handle.closed) {
            return;
        }
        const data = message(handle.port, event.data);
        if (data !== null) {
            call(data, event.ports.map(endpoint));
        }
    });
    if (handle.port === parentPort) {
        handle.port.start();
    }
    return remove;
}

export function onPortMessageError(handle, listener) {
    if (handle.closed) {
        keep(listener).end();
        return () => {};
    }
    return subscribe(handle.port, "messageerror", listener, (call, error) => call(coded(error)));
}

export function onPortClose(handle, listener) {
    if (handle.closed) {
        keep(listener).end();
        return () => {};
    }
    return subscribe(handle.port, "close", listener);
}

export function createBroadcastChannel(name) {
    const channel = new BroadcastChannel(name);
    return { channel, group: holdListeners(channel), closed: false };
}

export function channelPost(handle, data) {
    checkOpen(handle);
    send(handle.channel, data, null);
}

export function channelClose(handle) {
    if (handle.closed) {
        return;
    }
    handle.channel.close();
    handle.closed = true;
    handle.group.end();
}

export function onChannelMessage(handle, listener) {
    if (handle.closed) {
        keep(listener).end();
        return () => {};
    }
    return subscribe(handle.channel, "message", listener, (call, event) => {
        if (handle.closed) {
            return;
        }
        const data = message(handle.channel, event.data);
        if (data !== null) {
            call(data);
        }
    });
}

export function onChannelMessageError(handle, listener) {
    if (handle.closed) {
        keep(listener).end();
        return () => {};
    }
    return subscribe(handle.channel, "messageerror", listener, (call, event) => call(coded(event.error ?? event.data)));
}

export class HostEnvironment {
    constructor(entries) {
        this.entries = entries;
    }
}

export class HostWorkerArguments {
    execArgv = null;
    argv = null;
    data = null;
    setExecArgv(items) {
        this.execArgv = items;
    }
    setArgv(items) {
        this.argv = items;
    }
    setData(data) {
        this.data = data.text ?? data.bytes;
    }
}
