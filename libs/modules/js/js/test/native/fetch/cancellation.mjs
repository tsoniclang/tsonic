import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import {
    beginBody,
    bodyIterable,
    cancelWrapper,
    readChunkFrom,
    wrapRequest,
    wrapResponse,
} from "../../../src/fetch/platform.mjs";

import { nativeFetch, nativeFetchGuardCancel, nativeFetchGuardCreate } from "../../../src/fetch/host.js";

for (const takeReader of [false, true]) {
    let cancelled = 0;
    const source = new ReadableStream({
        start(controller) {
            controller.enqueue(Uint8Array.of(7));
        },
        cancel() {
            cancelled++;
            throw new Error("late host cancellation error");
        },
    });
    const body = wrapResponse(new Response(source));
    if (takeReader) {
        assert.equal((await readChunkFrom(body)).value[0], 7);
    }
    assert.equal(source.locked, takeReader);
    cancelWrapper(body, "first cancellation");
    cancelWrapper(body, "repeated cancellation");
    await setImmediate();
    assert.equal(cancelled, 1);
    assert.equal(body.reader, null);
    await assert.rejects(readChunkFrom(body), /^Error: first cancellation$/);
}

{
    const wrapper = wrapResponse(new Response(null));
    assert.deepEqual(await readChunkFrom(wrapper), { done: true, value: null });
    assert.deepEqual(await readChunkFrom(wrapper), { done: true, value: null });
    const it = bodyIterable(wrapper)[Symbol.asyncIterator]();
    assert.equal((await it.next()).done, true);
    assert.equal((await it.return()).done, true);
    assert.equal((await it.next()).done, true);
}

{
    const wrapper = wrapResponse(new Response("unused"));
    const unused = bodyIterable(wrapper);
    assert.equal((await unused.return()).done, true);
    assert.equal(wrapper.reader, null);
    assert.equal(wrapper.canceled, false);
}

for (const result of ["ready", "error"]) {
    let source;
    const wrapper = wrapResponse(
        new Response(
            new ReadableStream({
                start(c) {
                    source = c;
                },
            }),
        ),
    );
    beginBody(wrapper, "stream");
    const iterator = bodyIterable(wrapper);
    const pending = iterator.next();
    const second = iterator.next();
    const ending = iterator.return();
    source.enqueue(Uint8Array.of(1));
    assert.deepEqual(await pending, { done: false, value: Uint8Array.of(1) });
    if (result === "ready") {
        source.enqueue(Uint8Array.of(2));
        assert.deepEqual(await second, { done: false, value: Uint8Array.of(2) });
    } else {
        source.error(new Error("late failure"));
        await assert.rejects(second, /late failure/);
    }
    assert.equal((await ending).done, true);
    assert.equal(wrapper.canceled, true);
    assert.equal((await iterator.next()).done, true);
    assert.throws(() => beginBody(wrapper, "bytes"), /ERR_BODY_USED/);
}

for (const canceled of [false, true]) {
    let source;
    const wrapper = wrapResponse(
        new Response(
            new ReadableStream({
                start(c) {
                    source = c;
                },
            }),
        ),
    );
    const reading = readChunkFrom(wrapper);
    source.error(canceled ? "read error" : null);
    if (canceled) {
        cancelWrapper(wrapper, "abort requested");
    }
    await assert.rejects(reading, canceled ? /^Error: abort requested$/ : /^Error: Body read failed$/);
}

{
    const guard = nativeFetchGuardCreate();
    const operation = nativeFetch(wrapRequest(new Request("data:,ok")), guard);
    nativeFetchGuardCancel(guard, "");
    nativeFetchGuardCancel(guard, "second");
    await assert.rejects(operation, /^Error: AbortError$/);
    const controller = nativeFetchGuardCreate();
    await assert.rejects(nativeFetch(wrapRequest(new Request("bad-scheme:opaque")), controller), /fetch failed/);
}
