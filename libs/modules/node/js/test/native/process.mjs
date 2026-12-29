import assert from "node:assert/strict";
import { once } from "node:events";
import { isMainThread, parentPort, workerData } from "node:worker_threads";
import {
    onBeforeExitNative,
    onUncaughtNative,
    onOutputResize,
    onUnhandledNative,
    onWarningNative,
} from "../../src/process/host.js";
import {
    killProcess,
    onInputError,
    onOutputDrain,
    onOutputError,
    setUserId,
    writeUmask,
} from "../../src/process/native-host.js";
import { spawnProcess } from "../../src/child_process/bindings-host.js";
import {
    HostPayload,
    createBroadcastChannel,
    channelClose,
    channelPost,
    createMessageChannel,
    createWorker,
    postWorkerMessage,
    onChannelMessage,
    onPortMessage,
    onWorkerMessage,
    parentPortHandle,
    portPostMessage,
    workerDataPayload,
    onChannelMessageError,
    onPortMessageError,
    onWorkerMessageError,
    portClose,
} from "../../src/worker_threads/platform-host.js";

const bytes = Buffer.from([0, 1, 2, 3, 0]).subarray(1, 4);
function checkBytes(data) {
    assert.deepEqual(data, new Uint8Array([1, 2, 3]));
    assert.equal(data.buffer.byteLength, data.byteLength);
}

if (isMainThread) {
    const calls = [];
    const remove = [
        onInputError(error => calls.push(error.message)),
        onOutputError(false, error => calls.push(error.message)),
        onOutputResize(false, () => calls.push("resize")),
        onOutputDrain(false, () => calls.push("drain")),
        onUnhandledNative(reason => calls.push(reason)),
        onUncaughtNative((message, code) => calls.push([message, code])),
        onBeforeExitNative(() => assert.fail("beforeExit after removal")),
        onWarningNative(() => assert.fail("warning after removal")),
    ];
    process.stdin.emit("error", new Error("read error"));
    process.stdout.emit("error", new Error("write error"));
    process.stdout.emit("resize");
    process.stdout.emit("drain");
    process.emit("unhandledRejection", new Error("rejected"), Promise.resolve());
    for (const value of ["text", { message: "reason" }, null, 5]) {
        process.emit("unhandledRejection", value, Promise.resolve());
    }
    process.stdin.emit("error", "read text");
    process.stdout.emit("error", "write text");
    process.emit("uncaughtException", new Error("ordinary"));
    process.emit("uncaughtException", { code: "EPIPE", message: "closed" });
    remove.forEach(close => close());
    assert.deepEqual(calls, [
        "read error",
        "write error",
        "resize",
        "drain",
        "rejected",
        "text",
        "reason",
        "null",
        "5",
        "read text",
        "write text",
        ["ordinary", ""],
        ["closed", "EPIPE"],
    ]);

    const warnings = [];
    const stopWarnings = onWarningNative((error, name) => warnings.push([error.message, name]));
    process.emit("warning", "plain text");
    const anonymous = new Error("unnamed");
    anonymous.name = "";
    process.emit("warning", anonymous);
    stopWarnings();
    assert.deepEqual(warnings, [
        ["plain text", "Error"],
        ["unnamed", "Warning"],
    ]);

    const child = spawnProcess(process.execPath, ["--version"], {
        cwd: null,
        env: null,
        stdin: "ignore",
        stdout: "ignore",
        stderr: "ignore",
        shell: null,
        shellPath: null,
        timeout: null,
        maxBuffer: null,
        killSignal: null,
        windowsHide: null,
        windowsVerbatimArguments: null,
        detached: null,
    });
    await once(child.child, "spawn");
    child.child.emit("error", new Error("after spawn"));
    assert.deepEqual(await child.completion, { exitCode: 0, signal: null });

    const { handle } = createWorker(
        new URL(import.meta.url),
        {
            env: null,
            stdin: null,
            stdout: null,
            stderr: null,
            name: null,
            maxOldGenerationSizeMb: null,
            maxYoungGenerationSizeMb: null,
            codeRangeSizeMb: null,
            stackSizeMb: null,
        },
        { execArgv: null, argv: null, data: bytes },
    );
    const received = [];
    const stop = onWorkerMessage(handle, (payload, ports) => {
        const data = payload.text ?? payload.bytes;
        if (typeof data === "string") {
            received.push(data);
        } else {
            checkBytes(data);
            received.push("bytes");
        }
        assert.equal(ports.length, 1);
        portClose(ports[0]);
    });
    postWorkerMessage(handle, new HostPayload(null, bytes), null);
    handle.worker.postMessage("start");
    const exited = once(handle.worker, "exit");
    const { port1, port2 } = createMessageChannel();
    const broadcast = createBroadcastChannel("message-errors-" + process.pid);
    const subscriber = createBroadcastChannel(broadcast.channel.name);
    const delivery = once(subscriber.channel, "message");
    channelPost(broadcast, new HostPayload(null, bytes));
    const [event] = await delivery;
    checkBytes(event.data);
    channelClose(subscriber);
    const messages = [];
    const report = error => messages.push(error.message);
    const detach = [
        onWorkerMessageError(handle, report),
        onPortMessageError(port1, report),
        onChannelMessageError(broadcast, report),
    ];
    handle.worker.emit("messageerror", new Error("worker"));
    port1.port.emit("messageerror", new Error("port"));
    broadcast.channel.dispatchEvent(new MessageEvent("messageerror", { data: new Error("broadcast") }));
    detach.forEach(close => close());
    assert.throws(() => portPostMessage(port1, new HostPayload("self"), port1), /transfer|clone/i);
    const input = [];
    const observers = [
        onPortMessage(port1, data => {
            input.push(data.text);
            portClose(port1);
        }),
        onPortMessage(port1, () => assert.fail("closed port")),
        onChannelMessage(broadcast, data => {
            input.push(data.text);
            channelClose(broadcast);
        }),
        onChannelMessage(broadcast, () => assert.fail("closed channel")),
    ];
    for (const target of [port1.port, broadcast.channel]) {
        target.dispatchEvent(new MessageEvent("message", { data: 42 }));
        target.dispatchEvent(new MessageEvent("message", { data: "accepted" }));
    }
    assert.deepEqual(input, ["accepted", "accepted"]);
    observers.forEach(close => close());
    portClose(port2);
    assert.deepEqual(messages, ["worker", "port", "broadcast"]);
    assert.deepEqual(await exited, [0]);
    stop();
    assert.deepEqual(received, ["bytes", "connected"]);
} else {
    assert.throws(() => writeUmask(0), /^Error: ERR_WORKER_UNSUPPORTED_OPERATION:/);
    checkBytes(workerData);
    const copy = workerDataPayload().bytes;
    copy[0] = 99;
    assert.deepEqual(workerDataPayload().bytes, new Uint8Array([1, 2, 3]));
    const port = parentPortHandle();
    const remove = onPortMessage(port, payload => {
        const value = payload.text ?? payload.bytes;
        if (typeof value !== "string") {
            checkBytes(value);
            const pair = createMessageChannel();
            portPostMessage(port, new HostPayload(null, bytes), pair.port1);
            portClose(pair.port2);
            return;
        }
        assert.equal(value, "start");
        parentPort.postMessage(42);
        const { port1, port2 } = createMessageChannel();
        portPostMessage(port, new HostPayload("connected"), port1);
        assert.equal(port1.closed, true);
        portClose(port2);
        remove();
        portClose(port);
    });
    assert.throws(() => process.setuid(process.getuid()), { code: "ERR_WORKER_UNSUPPORTED_OPERATION" });
    assert.throws(() => setUserId(0, false, process.getuid(), ""), /^Error: ERR_WORKER_UNSUPPORTED_OPERATION:/);
}

if (process.platform === "linux") {
    assert.throws(() => killProcess(2147483647, 0), /^Error: ESRCH:/);
}
