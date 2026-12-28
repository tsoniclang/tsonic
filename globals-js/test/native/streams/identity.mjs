// Buffer identity is deliberately unobservable once Tsonic moves the input.
import assert from "node:assert/strict";
import {
    nativeTransformStreamCreate, nativeWriterWrite, nativeReaderRead,
    nativeReadableStreamFromBytes, nativeReadableStreamValues,
    nativeWritableStreamCreate
} from "../../../src/streams/host.js";

const bytes = Uint8Array.of(1, 2, 3);
const pass = nativeTransformStreamCreate(null, (chunk, controller) => {
    assert.equal(chunk, bytes);
    controller.enqueue(chunk);
}, null);
const write = nativeWriterWrite(pass.writable.getWriter(), bytes);
const { value } = await nativeReaderRead(pass.readable.getReader());
await write;
assert.equal(value, bytes);
assert.equal(value.buffer, bytes.buffer);
const cursor = nativeReadableStreamValues(nativeReadableStreamFromBytes(bytes));
assert.equal(await cursor.next(), bytes);
assert.equal(await cursor.next(), null);
await cursor.close();
const sink = nativeWritableStreamCreate(chunk => assert.equal(chunk, bytes), null, null);
await nativeWriterWrite(sink.getWriter(), bytes);
