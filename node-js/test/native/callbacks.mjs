import { invokeLater } from "../../src/readline/platform.mjs";
import { withServerCallbacks } from "../../src/tls/context.mjs";
import { watchErrors } from "../../src/fs/watch.mjs";
import { channelClose, createBroadcastChannel, createMessageChannel, onChannelMessage, onPortMessage, portClose } from "../../src/worker_threads/platform.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { EventEmitter, once } from "node:events";
import { readFileSync } from "node:fs";
import { setImmediate as turn } from "node:timers/promises";
import { holdListeners, observeSource, observeTask, subscribe, subscribeFailure } from "../../src/events/transport.mjs";
import { clearImmediateNative, clearTimeoutNative, setImmediateNative, setTimeoutNative } from "../../src/timers.mjs";

// globals-js d0ab7b26c0e638e4f28696019a0bc42532bb388c src/subscriptions/kept.mjs
const source = readFileSync(new URL("../../src/events/kept.mjs", import.meta.url));
assert.equal(createHash("sha256").update(source).digest("hex"), "151a2d454eda07896d3eae3209d14f69845b56691ba778f9dde710725d1f8d60");

function capture(invoke) {
    const events = [];
    function listener() {
        events.push("enter");
        try { invoke?.(); }
        finally { events.push("return"); }
    }
    listener.release = () => events.push("end");
    return { events, listener };
}

const called = ["enter", "return", "end"];
for (const test of ["detach", "self", "final", "failure"]) {
    const target = new EventEmitter();
    const { events, listener } = capture(() => {
        if (test === "self") detach();
        if (test === "failure") throw new Error("listener failed");
    });
    const detach = subscribe(target, test === "final" ? "close" : "data", listener);
    if (test === "detach") detach();
    else if (test === "failure") assert.throws(() => target.emit("data"), /listener failed/);
    else target.emit("data");
    target.emit("close");
    detach();
    assert.deepEqual(events, test === "detach" ? ["end"] : called);
    assert.equal(target.listenerCount("close"), 0);
    assert.equal(target.listenerCount("data"), 0);
}

for (const failed of [false, true]) {
    const { events, listener } = capture(() => { throw new Error("observer"); });
    observeTask(failed ? Promise.reject(new Error("observed")) : Promise.resolve(), listener);
    await turn();
    assert.deepEqual(events, failed ? called : ["end"]);
}

{
    const { events, listener } = capture();
    const handle = setImmediateNative(listener);
    await turn();
    clearImmediateNative(handle);
    assert.deepEqual(events, called);
}
{
    const finished = Promise.withResolvers();
    const { events, listener } = capture(() => {
        clearTimeoutNative(handle);
        finished.resolve();
    });
    const handle = setTimeoutNative(listener, 1, true);
    await finished.promise;
    clearTimeoutNative(handle);
    assert.deepEqual(events, called);
}
for (const release of [false, true]) {
    const { events, listener } = capture(() => {
        if (!release) throw new Error("invocation");
    });
    if (release) listener.release = () => { events.push("end"); throw new Error("release"); };
    const failed = once(process, "uncaughtException");
    setTimeoutNative(listener, 1, false);
    const [error] = await failed;
    assert.equal(error.message, release ? "release" : "invocation");
    assert.deepEqual(events, called);
}

for (const reusable of [false, true]) {
    const target = new EventEmitter();
    const first = reusable && holdListeners(target);
    const last = reusable && holdListeners(target);
    const closed = capture();
    const failed = capture();
    subscribe(target, "close", closed.listener);
    subscribeFailure(target, failed.listener);
    const jobs = [Promise.withResolvers(), Promise.withResolvers()];
    for (const job of jobs) observeSource(target, job.promise, error => target.emit("error", error));
    target.emit("close");
    if (reusable) {
        first.end();
        assert.deepEqual(closed.events, ["enter", "return"]);
        target.emit("close");
        last.end();
        assert.deepEqual(closed.events, ["enter", "return", ...called]);
    } else assert.deepEqual(closed.events, called);
    jobs[0].reject(new Error("early"));
    await turn();
    assert.deepEqual(failed.events, ["enter", "return"]);
    jobs[1].reject(new Error("late"));
    await turn();
    assert.deepEqual(failed.events, ["enter", "return", ...called]);
    assert.deepEqual(target.eventNames(), []);
}

{
    const target = new EventEmitter();
    const failure = once(process, "uncaughtException");
    subscribeFailure(target, () => { throw new Error("listener"); });
    observeSource(target, Promise.reject(new Error("handler")), error => target.emit("error", error));
    target.emit("close");
    const [error] = await failure;
    assert.equal(error.message, "listener");
    assert.deepEqual(target.eventNames(), []);
}

// globals-js 61e91bc31240d22fa9f3bc2799186f063a58f0a3
for (const [name, digest] of Object.entries({
    retention: "32c47ba51e1e892e0c26fa253dd9bec7393536471dfb2e69c694b20b9d76de3b",
    structure: "f9f29e148038965b6619f989396dd48b8e0c6e21741f57290b1e35dd67649994",
    mojo: "600f04aee311a308150197b9301243fbbca27e9638b0dae1b894538b00519240"
})) {
    const folder = name === "mojo" ? "support" : "architecture";
    const checker = readFileSync(new URL(`../${folder}/${name}.mjs`, import.meta.url));
    assert.equal(createHash("sha256").update(checker).digest("hex"), digest, name);
}

for (const fails of [true, false]) {
    const sni = capture(), alpn = capture();
    if (fails) {
        assert.throws(() => withServerCallbacks(sni.listener, alpn.listener, () => { throw new Error("options"); }), /options/);
    } else {
        const server = withServerCallbacks(sni.listener, alpn.listener, (first, second) => {
            const target = new EventEmitter();
            target.on("select", first);
            target.on("negotiate", second);
            return target;
        });
        const first = holdListeners(server), second = holdListeners(server);
        server.emit("close");
        first.end();
        assert.deepEqual(sni.events, []);
        assert.deepEqual(alpn.events, []);
        server.emit("select");
        server.emit("negotiate");
        second.end();
    }
    assert.deepEqual(sni.events, fails ? ["end"] : called);
    assert.deepEqual(alpn.events, fails ? ["end"] : called);
}

for (const fails of [true, false]) {
    const answer = capture(() => { if (fails) throw new Error("answer"); });
    const pending = fails && once(process, "uncaughtException");
    invokeLater(answer.listener, "yes");
    assert.deepEqual(answer.events, []);
    if (fails) assert.equal((await pending)[0].message, "answer");
    else await turn();
    assert.deepEqual(answer.events, called);
}

for (const closed of [false, true]) {
    const watcher = new EventEmitter();
    const { events, listener } = capture();
    const stop = watchErrors({ watcher, closed }, listener);
    assert.deepEqual(events, closed ? ["end"] : []);
    watcher.emit("close");
    stop();
    assert.deepEqual(events, ["end"]);
}

{
    const { port1, port2 } = createMessageChannel();
    const port = capture();
    const closed = once(port1.port, "close");
    const stop = onPortMessage(port1, port.listener);
    portClose(port1);
    portClose(port2);
    await closed;
    assert.deepEqual(port.events, ["end"]);
    stop();
    const late = capture();
    onPortMessage(port1, late.listener);
    assert.deepEqual(late.events, ["end"]);
}
{
    const channel = createBroadcastChannel("callbacks-" + process.pid);
    const first = capture(() => channelClose(channel)), last = capture();
    onChannelMessage(channel, first.listener);
    onChannelMessage(channel, last.listener);
    channel.channel.dispatchEvent(new MessageEvent("message", { data: "stop" }));
    assert.deepEqual(first.events, called);
    assert.deepEqual(last.events, ["end"]);
    const late = capture();
    onChannelMessage(channel, late.listener);
    assert.deepEqual(late.events, ["end"]);
}
