import assert from "node:assert/strict";
import {
    nativeReadableStreamTee,
    nativeReadableStreamFromBytes,
    nativeReadableStreamCreate,
} from "../../../src/streams/host.js";

for (const first of [0, 1]) {
    const original = Uint8Array.of(8);
    const pair = nativeReadableStreamTee(nativeReadableStreamFromBytes(original));
    const reader = pair[first].getReader();
    const fast = await reader.read();
    await reader.closed;
    fast.value[0] = 5;
    const slow = await pair[1 - first].getReader().read();
    assert.equal(slow.value[0], 8);
    assert.equal(slow.value, original);
}

const byteStream = new ReadableStream({
    type: "bytes",
    start(controller) {
        controller.enqueue(Uint8Array.of(3));
        controller.close();
    },
});
const [left, right] = nativeReadableStreamTee(byteStream);
(await left.getReader({ mode: "byob" }).read(new Uint8Array(1))).value[0] = 7;
assert.equal((await right.getReader().read()).value[0], 3);

let reason;
const [a, b] = nativeReadableStreamTee(
    new ReadableStream({
        cancel(value) {
            reason = value;
        },
    }),
);
await Promise.all([a.cancel("a"), b.cancel("b")]);
assert.deepEqual(reason, ["a", "b"]);

const failure = new Error("tee failed");
const broken = nativeReadableStreamTee(
    new ReadableStream({
        pull(controller) {
            controller.error(failure);
        },
    }),
);
await Promise.all(broken.map(branch => assert.rejects(branch.getReader().read(), error => error === failure)));

let startPull, sendChunk;
const pulling = new Promise(resolve => {
    startPull = resolve;
});
const chunks = new ReadableStream({
    pull(controller) {
        return new Promise(resolve => {
            sendChunk = () => {
                controller.enqueue(Uint8Array.of(3));
                controller.close();
                resolve();
            };
            startPull();
        });
    },
});
const [cancelled, live] = nativeReadableStreamTee(chunks);
const reading = cancelled.getReader();
const pending = reading.read();
await pulling;
const stopped = reading.cancel("cancelled");
assert.deepEqual(await pending, { value: undefined, done: true });
sendChunk();
const second = live.getReader();
assert.deepEqual((await second.read()).value, Uint8Array.of(3));
assert.equal((await second.read()).done, true);
await stopped;

let exitReason;
const early = nativeReadableStreamCreate(
    controller => controller.enqueue(Uint8Array.of(5)),
    null,
    value => {
        exitReason = value;
    },
);
for await (const data of early.values()) {
    assert.equal(data[0], 5);
    break;
}
assert.equal(exitReason, "");

let pairReason;
const combined = nativeReadableStreamCreate(null, null, value => {
    pairReason = value;
});
const split = nativeReadableStreamTee(combined);
await Promise.all([split[1].cancel("right"), split[0].cancel("left")]);
assert.equal(pairReason, "left,right");
