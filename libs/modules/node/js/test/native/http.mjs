import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, IncomingMessage, ServerResponse, request as createRequest } from "node:http";
import { Socket } from "node:net";
import { abortRequest, emitServerError, writeEarlyHints } from "../../src/http/messages-native.mjs";
import { guardResponse, guardServer, listenServer, writeHead } from "../../src/http/messages-native.mjs";
import {
    onMessageAborted,
    onMessageError,
    onMessageTimeout,
    onResponseError,
    onResponseTimeout,
} from "../../src/http/events-native.mjs";
import { sendText, finishedOutgoing, finishedMessage } from "../../src/http/stream-native.mjs";

// globals-mojo 89ab0a3d34cd00bf26b6c683014146e2b6d96c90 src/network/token.ts
const token = readFileSync(new URL("../../src/network/token.ts", import.meta.url));
assert.equal(
    createHash("sha256").update(token).digest("hex"),
    "4f08cec1bae0bdc6fd3a161bf9931eff76575ca47b31f12fcff92cbb635a9142",
);

const failure = Object.assign(new Error("port busy"), { code: "EADDRINUSE" });
for (const event of ["error", "close"]) {
    const server = createServer();
    guardServer(server);
    const ready = listenServer(server, 0, "127.0.0.1");
    server.emit(event, failure);
    await assert.rejects(ready, event === "error" ? /^Error: EADDRINUSE:/ : /^Error: ERR_STREAM_PREMATURE_CLOSE:/);
    server.close();
}
const socket = new Socket();
const message = new IncomingMessage(socket);
const response = new ServerResponse(message);
guardResponse(response);
const callbacks = [];
const abort = onMessageAborted(message, () => callbacks.push("aborted"));
const inputTimeout = onMessageTimeout(message, () => callbacks.push("read"));
const outputTimeout = onResponseTimeout(response, () => callbacks.push("write"));
const inputError = onMessageError(message, error => callbacks.push(error.message));
const outputError = onResponseError(response, error => callbacks.push(error.message));
message.emit("timeout");
response.emit("timeout");
message.emit("aborted");
message.emit("error", new Error("read failed"));
response.emit("error", new Error("write failed"));
assert.deepEqual(callbacks, ["read", "write", "aborted", "read failed", "write failed"]);
for (const remove of [abort, inputTimeout, outputTimeout, inputError, outputError]) {
    remove();
}
for (const event of ["close", "abort"]) {
    const pending = sendText(response, "pending", false);
    response.emit(event);
    await assert.rejects(pending, event === "abort" ? /^Error: ECONNRESET:/ : /^Error: ERR_STREAM_PREMATURE_CLOSE:/);
}
socket.destroy();

{
    const idle = new Socket();
    const request = new IncomingMessage(idle);
    const out = new ServerResponse(request);
    guardResponse(out);
    await assert.rejects(async () => writeHead(out, 22, [], []), /^Error: ERR_HTTP_INVALID_STATUS_CODE:/);
    out.end("done");
    await assert.rejects(sendText(out, "late", false), /^Error: ERR_STREAM_WRITE_AFTER_END:/);
    await assert.rejects(sendText(out, "twice", true), /^Error: ERR_STREAM_ALREADY_FINISHED:/);
    idle.destroy();
}

{
    const failed = new Socket();
    const closed = finishedOutgoing(failed);
    failed.destroy(failure);
    await assert.rejects(closed, /^Error: EADDRINUSE:/);
    await assert.rejects(sendText(failed, "late", false), /^Error: EADDRINUSE:/);
    const input = new IncomingMessage(new Socket());
    const joined = finishedMessage(input);
    input.destroy(failure);
    await assert.rejects(joined, /^Error: EADDRINUSE:/);
}

{
    const target = createServer();
    target.on("error", () => {
        throw new Error("listener failed");
    });
    emitServerError(target, failure);
    await listenServer(target, 0, "127.0.0.1");
    try {
        const outgoing = createRequest({ host: "127.0.0.1", port: target.address().port });
        let count = 0;
        outgoing.on("abort", () => count++);
        abortRequest(outgoing);
        abortRequest(outgoing);
        await new Promise(resolve => outgoing.once("close", resolve));
        assert.equal(count, 1);
        assert(outgoing.destroyed);
    } finally {
        target.close();
    }
}
{
    const link = new Socket();
    const reply = new ServerResponse(new IncomingMessage(link));
    assert.throws(() => writeEarlyHints(reply, ["link"], [["not valid"]]), /^Error: ERR_INVALID_ARG_VALUE:/);
    const ending = sendText(reply, "tail", true);
    reply.emit("close");
    await assert.rejects(ending, /^Error: ERR_STREAM_PREMATURE_CLOSE:/);
    link.destroy();
}

{
    const target = createServer((request, reply) => reply.end("ok"));
    await listenServer(target, 0, "127.0.0.1");
    try {
        const client = createRequest({ host: "127.0.0.1", port: target.address().port });
        const done = new Promise(resolve =>
            client.once("response", reply => {
                reply.resume();
                reply.once("end", () => resolve(reply.statusCode));
            }),
        );
        client.prependOnceListener("finish", () => {
            assert.equal(client.listenerCount("close"), 0);
            client.emit("close");
        });
        await sendText(client, "", true);
        assert(client.writableFinished);
        assert.equal(await done, 200);
    } finally {
        target.close();
    }
}
