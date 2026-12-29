import assert from "node:assert/strict";
import { createSocket } from "node:dgram";
import { once } from "node:events";
import { createServer as createHttpServer } from "node:http";
import { createServer as createH2Server, connect as connectH2 } from "node:http2";
import { createServer, Socket } from "node:net";
import { ServerHandle } from "../../src/net/handles-host.js";
import { guardConnections } from "../../src/net/host.js";
import { guardServer as guardH2, connectNode } from "../../src/http2/server-host.js";
import { remoteSettings, onSessionGoaway, sendPing } from "../../src/http2/session-host.js";
import { additionalHeaders, respond, streamId, onStreamResponse } from "../../src/http2/channel-host.js";
import {
    bindNative as bindDatagram,
    onMessageNative,
    disconnectNative,
    peerFields,
    boundFields,
    closeSocket,
} from "../../src/dgram/platform-host.js";
import { onServerSessionError, onServerTimeout, waitConnectSession } from "../../src/http2/server-host.js";
import { closeSession, guardSession, onSessionTimeout, onSessionError } from "../../src/http2/session-host.js";
import {
    closeServer,
    listenServer,
    connectSocketPathNode,
    endSocket,
    finishedSocket,
    onSocketDrain,
    waitConnect,
    waitListening,
    writeSocketString,
} from "../../src/net/host.js";
import { onStreamTimeout, onStreamError } from "../../src/http2/channel-host.js";

for (const scheme of ["https", "wss", "HTTPS"]) {
    assert.throws(
        () => connectNode(scheme + "://localhost:1", null, null),
        /^Error: ERR_TLS_UNAVAILABLE: TLS is not part of the library$/,
    );
}
assert.throws(() => connectNode("ftp://localhost", null, null), /^Error: ERR_INVALID_PROTOCOL:/);
assert.throws(() => connectNode("invalid", null, null), /^Error: ERR_INVALID_URL:/);

const premature = /^Error: ERR_STREAM_PREMATURE_CLOSE:/;
const failure = Object.assign(new Error("reset"), { code: "ECONNRESET" });
for (const event of ["error", "close"]) {
    const expected = event === "error" ? /^Error: ECONNRESET:/ : premature;
    const datagram = createSocket("udp4");
    const listening = bindDatagram(datagram, 0, "127.0.0.1");
    datagram.emit(event, failure);
    await assert.rejects(listening, event === "error" ? expected : /^Error: ERR_SOCKET_DGRAM_NOT_RUNNING:/);
    assert.equal(datagram.listenerCount("listening"), 0);
    datagram.close();

    const socket = new Socket();
    connectSocketPathNode(socket, "./absent-test-listener.sock");
    const connected = waitConnect(socket);
    socket.emit(event, failure);
    socket.destroy();
    await assert.rejects(connected, expected);

    for (const end of [false, true]) {
        const stream = new Socket();
        stream.cork();
        const pending = end ? endSocket(stream) : writeSocketString(stream, "held");
        stream.emit(event, failure);
        stream.destroy();
        await assert.rejects(pending, expected);
    }
}
const socket = new Socket();
let calls = 0;
const remove = onSocketDrain(socket, () => calls++);
socket.emit("drain");
remove();
socket.emit("drain");
assert.equal(calls, 1);
socket.destroy();

const broken = new Socket();
const completed = finishedSocket(broken);
broken.destroy(failure);
await assert.rejects(completed, /^Error: ECONNRESET: reset$/);
assert.equal(broken.listenerCount("error"), 0);

const server = createServer(socket => socket.destroy());
server.listen(0, "127.0.0.1");
await once(server, "listening");
try {
    const session = connectH2("http://127.0.0.1:" + server.address().port);
    guardSession(session);
    const handshake = waitConnectSession(session);
    session.destroy();
    await assert.rejects(handshake, premature);
    session.emit("error", failure);
} finally {
    server.close();
}

const http2 = createH2Server();
http2.listen(0, "127.0.0.1");
await once(http2, "listening");
const connection = connectH2("http://127.0.0.1:" + http2.address().port);
try {
    await waitConnectSession(connection);
    const pings = await Promise.allSettled(Array.from({ length: 12 }, () => sendPing(connection, null)));
    assert.equal(pings.filter(ping => ping.status === "fulfilled").length, 10);
    for (const ping of pings.slice(10)) {
        assert.equal(ping.status, "rejected");
        assert.match(ping.reason.message, /^ERR_HTTP2_PING_CANCEL:/);
    }
    const stream = connection.request({ ":path": "/" });
    const events = [];
    for (const [target, timeout, error, name] of [
        [http2, onServerTimeout, onServerSessionError, "sessionError"],
        [connection, onSessionTimeout, onSessionError, "error"],
        [stream, onStreamTimeout, onStreamError, "error"],
    ]) {
        const removeTimeout = timeout(target, () => events.push("timeout"));
        const removeError = error(target, reason => events.push(reason.message));
        target.emit("timeout");
        target.emit(name, failure);
        removeTimeout();
        removeError();
        assert.deepEqual(events.splice(0), ["timeout", "ECONNRESET: reset"]);
    }
    stream.close();
} finally {
    connection.destroy();
    http2.close();
}

// The events can precede registration. The saved socket state gives the
// same result to a late caller without leaving a second set of listeners.
for (const error of [null, failure]) {
    const target = new Socket();
    target.on("error", () => {});
    target.destroy(error);
    const expected = error ? /^Error: ECONNRESET:/ : premature;
    await assert.rejects(waitConnect(target), expected);
    await assert.rejects(writeSocketString(target, "late"), expected);
    await assert.rejects(endSocket(target), expected);
    assert.equal(target.listenerCount("connect"), 0);
    assert.equal(target.listenerCount("finish"), 0);
}

// Node saves the stream error before dispatching either event. A close
// during teardown must preserve that error and clean up the registration.
for (const operation of [waitConnect, endSocket, writeSocketString]) {
    const target = new Socket();
    target.on("error", () => {});
    if (operation === waitConnect) {
        connectSocketPathNode(target, "./absent-test-listener.sock");
    } else {
        target.cork();
    }
    const result = operation(target, "held");
    target.destroy(failure);
    target.emit("close");
    await assert.rejects(result, /^Error: ECONNRESET: reset$/);
    assert.equal(target.listenerCount("finish"), 0);
}

const listener = createServer(peer => peer.resume());
listener.listen(0, "127.0.0.1");
await once(listener, "listening");
const open = new Socket();
try {
    open.connect(listener.address().port, "127.0.0.1");
    await once(open, "connect");
    await waitConnect(open);
    open.cork();
    open.write("x");
    open.prependOnceListener("finish", () => open.emit("close"));
    const pending = endSocket(open);
    const again = endSocket(open);
    await Promise.all([pending, again]);
    assert(open.writableFinished);
    await endSocket(open);
    assert.equal(open.listenerCount("finish"), 0);
} finally {
    open.destroy();
    listener.close();
}

{
    const udp = createSocket("udp4");
    assert.throws(() => boundFields(udp), /^Error: EBADF:/);
    assert.throws(() => peerFields(udp), /^Error: ERR_SOCKET_DGRAM_NOT_CONNECTED:/);
    assert.throws(() => disconnectNative(udp), /^Error: ERR_SOCKET_DGRAM_NOT_CONNECTED:/);
    await closeSocket(udp);
}

function listenCounts(server) {
    return ["listening", "error", "close"].map(name => server.listenerCount(name));
}

for (const create of [createServer, createHttpServer, createH2Server]) {
    for (const event of ["error", "close"]) {
        const server = create();
        const counts = listenCounts(server);
        const ready = waitListening(server);
        server.emit(event, failure);
        assert.deepEqual(listenCounts(server), counts);
        server.emit("listening");
        await assert.rejects(ready, event === "error" ? /^Error: ECONNRESET:/ : premature);
    }

    const server = create();
    const handle = new ServerHandle(server);
    for (const host of [null, null, "127.0.0.1"]) {
        // With no host, Node sets server.listening before the event on the next tick.
        await Promise.resolve();
        const counts = listenCounts(server);
        await listenServer(server, 0, host);
        try {
            assert(handle.isOpen());
            assert(!handle.wasClosed());
            assert(server.address().port > 0);
            assert.deepEqual(listenCounts(server), counts);
        } finally {
            await Promise.all([closeServer(server), closeServer(server)]);
        }
        assert(handle.wasClosed());
        assert.equal(server.address(), null);
    }
}

{
    const server = createH2Server();
    await listenServer(server, 0, "127.0.0.1");
    const session = connectH2("http://127.0.0.1:" + server.address().port);
    guardSession(session);
    await waitConnectSession(session);
    await Promise.all([closeSession(session), closeSession(session)]);
    assert(session.destroyed);
    assert.deepEqual(remoteSettings(session), {
        headerTableSize: null,
        enablePush: null,
        maxConcurrentStreams: null,
        initialWindowSize: null,
        maxFrameSize: null,
        maxHeaderListSize: null,
    });
    await closeSession(session);
    await assert.rejects(waitConnectSession(session), premature);
    await closeServer(server);
}

{
    const tcp = createServer();
    guardConnections(tcp);
    await listenServer(tcp, 0, "127.0.0.1");
    const client = new Socket();
    try {
        client.connect(tcp.address().port, "127.0.0.1");
        client.resume();
        await once(client, "end");
        assert.equal(client.bytesRead, 0);
    } finally {
        client.destroy();
        await closeServer(tcp);
    }
}

{
    const target = createH2Server();
    guardH2(target);
    await listenServer(target, 0, "127.0.0.1");
    const session = connectH2("http://127.0.0.1:" + target.address().port);
    guardSession(session);
    try {
        const pending = session.request({ ":path": "/unhandled" });
        assert.equal(streamId(pending), 0);
        pending.resume();
        await once(pending, "close");
        assert(pending.closed);
        assert.equal(pending.destroyed, true);
        target.once("stream", stream => {
            respond(stream, [":status", "set-cookie"], [["200"], ["a=1", "b=2"]], false, null);
            assert.throws(() => respond(stream, [], [], true, null), /^Error: ERR_HTTP2_HEADERS_SENT:/);
            assert.throws(
                () => additionalHeaders(stream, [":status"], [["103"]]),
                /^Error: ERR_HTTP2_HEADERS_AFTER_RESPOND:/,
            );
            stream.end();
        });
        const client = session.request({ ":path": "/" });
        let cookies;
        const unsubscribe = onStreamResponse(client, headers => {
            cookies = headers.values[headers.names.indexOf("set-cookie")];
        });
        client.resume();
        await once(client, "end");
        unsubscribe();
        assert.deepEqual(cookies, ["a=1", "b=2"]);
        let reason;
        const stop = onSessionGoaway(session, (code, last, data) => {
            reason = [code, last, data];
        });
        const bytes = Buffer.from([5, 6]);
        session.emit("goaway", 0, 3, bytes);
        bytes.fill(0);
        stop();
        assert.deepEqual(reason, [0, 3, Uint8Array.of(5, 6)]);
        await assert.rejects(sendPing(session, Uint8Array.of(2)), /^Error: ERR_HTTP2_PING_LENGTH:/);
        const closing = closeSession(session);
        session.emit("error", failure);
        await assert.rejects(closing, /^Error: ECONNRESET:/);
    } finally {
        session.destroy();
        await closeServer(target);
    }
}

{
    const emitter = createSocket("udp4");
    const heard = [];
    const first = onMessageNative(emitter, data => {
        heard.push("first " + data[0]);
        second();
    });
    const second = onMessageNative(emitter, data => heard.push("second " + data[0]));
    const info = { address: "127.0.0.1", family: "IPv4", port: 1, size: 1 };
    emitter.emit("message", Uint8Array.of(1), info);
    emitter.emit("message", Uint8Array.of(2), info);
    first();
    assert.deepEqual(heard, ["first 1", "first 2"]);
    assert.equal(emitter.listenerCount("message"), 0);
    emitter.close();
}
