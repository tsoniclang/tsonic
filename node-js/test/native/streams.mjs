import assert from "node:assert/strict";
import { errorMonitor, once } from "node:events";
import { Readable, Writable, getDefaultHighWaterMark, setDefaultHighWaterMark } from "node:stream";
import { fileURLToPath } from "node:url";
import { hostGetDefaultHighWaterMark, hostSetDefaultHighWaterMark } from "../../src/stream.mjs";
import { hostAdopt, hostClose, hostEnd, hostWrite, hostTake, hostWait, hostPause, hostEnded } from "../../src/stream/native-host.js";
import { closeSync, openSync } from "node:fs";
import { FileHandleHandle } from "../../src/fs/handles-host.js";
import { watchIterableNative, startWatchNative, watchChanges, watchErrors, closedWatchNative } from "../../src/fs/watch-host.js";
import { coded, observeTask, writeFailure } from "../../src/events/transport.mjs";
import { compress } from "../../src/zlib/native-host.js";

for (const mode of [false, true]) {
    const saved = getDefaultHighWaterMark(mode);
    try {
        hostSetDefaultHighWaterMark(mode, 4294967295);
        assert.equal(hostGetDefaultHighWaterMark(mode), 4294967295);
        setDefaultHighWaterMark(mode, 4294967296);
        assert.throws(() => hostGetDefaultHighWaterMark(mode), /ERR_OUT_OF_RANGE/);
    } finally {
        setDefaultHighWaterMark(mode, saved);
    }
}

// Hold the native callback until after the error, close or wrapper cancellation.
for (const end of [false, true]) {
    for (const event of ["error", "close", "cancel"]) {
        let done;
        const target = new Writable({
            write(chunk, encoding, callback) { done = callback; },
            final(callback) { done = callback; },
        });
        const port = hostAdopt(target, false);
        const pending = end ? hostEnd(port) : hostWrite(port, Uint8Array.of(7));
        assert.equal(typeof done, "function");
        if (event === "cancel") hostClose(port);
        else target.emit(event, Object.assign(new Error("write failed"), { code: "EPIPE" }));
        await assert.rejects(pending, event === "error" ? /^Error: EPIPE:/ : /^Error: ERR_STREAM_PREMATURE_CLOSE:/);
        assert.equal(target.listenerCount("close"), 0);
        hostClose(port);
        assert.equal(target.listenerCount("error"), 0);
        done();
        target.destroy();
    }
}

for (const owns of [false, true]) {
    const failure = Object.assign(new Error("pipe closed"), { code: "EPIPE" });
    const output = new Writable({
        emitClose: false,
        write(chunk, encoding, callback) { callback(failure); },
        destroy(error, callback) { setImmediate(callback, error); }
    });
    const reported = [];
    output.on(errorMonitor, error => reported.push(error));
    const port = hostAdopt(output, owns);
    await assert.rejects(hostWrite(port, Uint8Array.of(1)), /^Error: EPIPE: pipe closed/);
    assert.equal(output.errored, failure);
    assert.equal(reported.length, 0);
    hostClose(port);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(reported, [failure]);
}

const path = fileURLToPath(import.meta.url);
await assert.rejects(FileHandleHandle.openAsync(path + ".absent", "r", false, 0), /^Error: ENOENT:/);
await assert.rejects(FileHandleHandle.openAsync(path, "bad flags", true, 0), /^Error: ERR_INVALID_ARG_VALUE:/);

const dropped = await FileHandleHandle.openAsync(path, "r", true, 0o600);
dropped.closeQuietly();
assert(dropped.isClosed());
await dropped.closeAsync();

const file = await FileHandleHandle.openAsync(path, "r", false, 0);
const read = file.readAsync(null, 6);
file.closeSync();
assert(file.isClosed());
assert.equal(Buffer.from(await read).toString(), "import");
await file.closeAsync();

const handle = startWatchNative(path, false, false);
let message;
watchErrors(handle, error => { message = error.message; });
handle.watcher.emit("error", Object.assign(new Error("watch failed"), { code: "EIO" }));
assert.equal(message, "EIO: watch failed");
await Promise.resolve();
assert(closedWatchNative(handle));
const remove = watchErrors(handle, () => assert.fail("closed watcher"));
remove();
const stop = watchChanges(handle, () => assert.fail("closed watcher"));
stop();

// A native rejection can carry any value. Preserve a structured code and
// do not turn an exception in the failure listener into a second rejection.
assert.equal(coded("failed").message, "failed");
assert.equal(coded({ code: "EIO" }).message, "EIO: ");
assert.equal(coded({}).message, "[object Object]");
const delivery = [];
observeTask(Promise.reject("original"), error => {
    delivery.push(error.message);
    throw new Error("handler failed");
});
await new Promise(resolve => setImmediate(resolve));
assert.deepEqual(delivery, ["original"]);
const rejected = new Writable({
    write(chunk, encoding, callback) { callback(new Error("underlying write")); }
});
const failedWrite = once(rejected, "error");
rejected.write("data");
await failedWrite;
assert.equal(writeFailure(rejected, new Error("late close")).message, "underlying write");

const unattended = startWatchNative(path, false, false);
const fileEvents = [];
const stopWatching = watchChanges(unattended, (type, file) => fileEvents.push([type, file]));
unattended.watcher.emit("change", "rename");
assert.deepEqual(fileEvents, [["rename", null]]);
assert.throws(() => unattended.watcher.emit("error", Object.assign(new Error("lost"), { code: "EIO" })),
    /^Error: EIO: lost$/);
await Promise.resolve();
assert(closedWatchNative(unattended));
unattended.watcher.emit("change", "change", "late");
assert.equal(fileEvents.length, 1);
stopWatching();

// A misspelled codec name must fail before a dynamic property lookup.
await assert.rejects(compress("unknown", Uint8Array.of(0), {}, false, null), /^Error: ERR_INVALID_ARG_VALUE:/);

{
    const input = new Readable({ read() {} });
    const port = hostAdopt(input, true);
    const bytes = Buffer.of(1, 2, 3);
    input.push(bytes);
    hostPause(port, false);
    hostPause(port, true);
    assert.equal(hostTake(port), null);
    const ready = hostWait(port);
    assert.equal(input.listenerCount("readable"), 0);
    hostPause(port, false);
    await ready;
    await hostWait(port);
    const received = hostTake(port);
    bytes.fill(0);
    assert.deepEqual(received, Uint8Array.of(1, 2, 3));
    input.push(null);
    assert.equal(hostTake(port), null);
    await hostWait(port);
    assert(hostEnded(port));
    input.destroy();
    assert.equal(hostTake(port), null);
    hostClose(port);
    hostClose(port);
    assert(input.destroyed);
    assert.throws(() => hostTake(port), /ERR_STREAM_PREMATURE_CLOSE/);
}

{
    const input = new Readable({ read() {} });
    const port = hostAdopt(input, true);
    const pending = hostWait(port);
    hostClose(port);
    await pending;
    for (const event of ["end", "close", "readable"]) assert.equal(input.listenerCount(event), 0);
    assert.deepEqual(input.listeners("error"), [port.onError]);
}

{
    const input = new Readable({ read() {} });
    const before = hostAdopt(input, false);
    const error = Object.assign(new Error("failed"), { code: "EIO" });
    const event = once(input, "error");
    input.destroy(error);
    assert.throws(() => hostTake(before), /EIO: failed/);
    await event;
    const after = hostAdopt(input, false);
    for (const port of [before, after]) {
        assert.throws(() => hostTake(port), /EIO: failed/);
        hostClose(port);
    }
}

{
    const writer = new Writable({ write(chunk, enc, cb) { cb(); } });
    const port = hostAdopt(writer, false);
    await hostEnd(port);
    await hostEnd(port);
    hostClose(port);
    await assert.rejects(hostEnd(port), /ERR_STREAM_PREMATURE_CLOSE/);
}

{
    const writer = new Writable({ autoDestroy: false, write(chunk, enc, cb) { cb(); } });
    const port = hostAdopt(writer, false);
    await hostEnd(port);
    await assert.rejects(hostWrite(port, Uint8Array.of(13)), /ERR_STREAM_WRITE_AFTER_END/);
    writer.emit("error", new Error("first failure"));
    writer.emit("error", new Error("second failure"));
    await assert.rejects(hostEnd(port), /first failure/);
    hostClose(port);
}

{
    const writer = new Writable({ write(chunk, enc, cb) { throw new Error("write failed"); } });
    const port = hostAdopt(writer, true);
    await assert.rejects(hostWrite(port, Uint8Array.of(9)), /write failed/);
    writer.destroy();
    await assert.rejects(hostEnd(port), /ERR_STREAM_PREMATURE_CLOSE/);
    hostClose(port);
}

{
    const iterator = watchIterableNative(path, true, false);
    const pending = iterator.next();
    await iterator.return();
    assert.equal((await pending).done, true);
    assert.equal((await iterator.next()).done, true);
}

// No operation allocates a descriptor between close and the second close.
for (const quiet of [true, false]) {
    const fd = openSync(path, "r");
    const handle = new FileHandleHandle(fd);
    closeSync(fd);
    if (quiet) handle.closeQuietly();
    else await assert.rejects(handle.closeAsync(), /^Error: EBADF:/);
    assert(handle.isClosed());
}
