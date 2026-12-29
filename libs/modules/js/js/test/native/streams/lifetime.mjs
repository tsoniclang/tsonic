import assert from "node:assert/strict";
import {
    nativeReadableControllerClose,
    nativeReadableControllerError,
    nativeReadableStreamCreate,
    nativeReadableStreamCreateWithStrategy,
    nativeTransformControllerTerminate,
    nativeTransformStreamCreate,
    nativeWritableControllerError,
    nativeWritableStreamCreate,
} from "../../../src/streams/host.js";

const log = [];
function owned(name, callback = () => assert.fail("unexpected " + name)) {
    callback.release = () => log.push(name);
    return callback;
}

const done = Promise.withResolvers();
const source = nativeReadableStreamCreate(
    owned("start", async controller => {
        nativeReadableControllerClose(controller);
        await done.promise;
        log.push("after");
    }),
    owned("pull"),
    owned("cancel"),
);
assert.equal((await source.getReader().read()).done, true);
assert.deepEqual(log.splice(0), ["pull", "cancel"]);
done.resolve();
await new Promise(resolve => setImmediate(resolve));
assert.deepEqual(log.splice(0), ["after", "start"]);

const cancelled = nativeReadableStreamCreate(
    null,
    owned("unused"),
    owned("cancel", reason => log.push(reason)),
);
await cancelled.cancel("discarded");
assert.deepEqual(log.splice(0), ["discarded", "unused", "cancel"]);

const bad = nativeReadableStreamCreate(
    null,
    owned("bad", controller => {
        nativeReadableControllerError(controller, "read");
    }),
    null,
);
await assert.rejects(bad.getReader().read(), /read/);
await new Promise(resolve => setImmediate(resolve));
assert.deepEqual(log.splice(0), ["bad"]);

const write = nativeWritableStreamCreate(
    owned("write", () => {}),
    owned("close", () => {}),
    owned("abort"),
);
const first = write.getWriter();
first.releaseLock();
assert.deepEqual(log, []);
await write.close();
assert.deepEqual(log.splice(0), ["write", "close", "abort"]);

const sink = nativeWritableStreamCreate(
    owned("failure", () => {
        throw new Error("write");
    }),
    null,
    null,
);
await assert.rejects(sink.getWriter().write(Uint8Array.of(9)), /write/);
assert.deepEqual(log.splice(0), ["failure"]);

const rejected = nativeWritableStreamCreate(
    owned("error", (_, controller) => {
        nativeWritableControllerError(controller, "rejected");
    }),
    null,
    null,
).getWriter();
await rejected.write(Uint8Array.of(8));
await assert.rejects(rejected.closed, /rejected/);
assert.deepEqual(log.splice(0), ["error"]);

const aborted = nativeWritableStreamCreate(
    owned("write"),
    null,
    owned("abort", reason => log.push(reason)),
);
await aborted.abort("stop");
assert.deepEqual(log.splice(0), ["stop", "write", "abort"]);

const ended = nativeTransformStreamCreate(null, owned("transform"), null);
await ended.writable.close();
assert.deepEqual(log.splice(0), ["transform"]);

const terminate = nativeTransformStreamCreate(
    owned("start", controller => {
        nativeTransformControllerTerminate(controller);
    }),
    null,
    owned("flush"),
);
assert.equal((await terminate.readable.getReader().read()).done, true);
await new Promise(resolve => setImmediate(resolve));
assert.deepEqual(log.splice(0), ["flush", "start"]);

const stopped = nativeTransformStreamCreate(null, owned("unused"), null);
await stopped.readable.cancel();
assert.deepEqual(log.splice(0), ["unused"]);

assert.throws(() => nativeReadableStreamCreateWithStrategy(owned("first"), null, owned("last"), -1));
assert.deepEqual(log.splice(0), ["first", "last"]);
