// Minimal loopback peer for the installed WebSocket client. No external service.
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { once } from "node:events";

export async function withFrames(check) {
    const server = createServer();
    const peers = new Set(),
        messages = new Map();
    server.on("upgrade", (request, socket) => {
        peers.add(socket);
        socket.once("close", () => peers.delete(socket));
        socket.on("error", () => socket.destroy());
        if (request.url === "/refused") {
            messages.set(request.url, []);
            socket.end("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n");
            return;
        }
        const accept = createHash("sha1")
            .update(request.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
            .digest("base64");
        socket.write(
            [
                "HTTP/1.1 101 Switching Protocols",
                "Upgrade: websocket",
                "Connection: Upgrade",
                "Sec-WebSocket-Accept: " + accept,
                "",
                "",
            ].join("\r\n"),
        );
        if (request.url !== "/") {
            const frames = [];
            messages.set(request.url, frames);
            replies(socket, frames);
            return;
        }
        // Text "ok", binary 01 02 ff, normal close (1000).
        socket.write(Buffer.from([0x81, 2, 111, 107, 0x82, 3, 1, 2, 255, 0x88, 2, 3, 232]));
        socket.once("data", () => socket.end());
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
        const failure = await check("ws://127.0.0.1:" + server.address().port);
        if (failure === null && messages.size) {
            const sent = [
                [1, "73656e74"],
                [2, "0108ff"],
            ];
            assert.deepEqual(messages.get("/plain"), [...sent, [8, ""]]);
            assert.deepEqual(messages.get("/coded"), [...sent, [8, "0bb9646f6e65"]]);
            assert.deepEqual(messages.get("/refused"), []);
        }
        return failure;
    } finally {
        for (const socket of peers) {
            socket.destroy();
        }
        server.close();
    }
}

// These clients send three masked, complete frames with short payloads.
// A TCP read can contain a prefix of a frame or several frames together.
function replies(socket, frames) {
    let pending = Buffer.alloc(0);
    socket.on("data", data => {
        pending = Buffer.concat([pending, data]);
        while (pending.length >= 6) {
            const length = pending[1] & 127;
            if (!(pending[0] & 128) || !(pending[1] & 128) || length > 125) {
                return socket.destroy();
            }
            if (pending.length < 6 + length) {
                return;
            }
            const tag = pending[0] & 15;
            const body = pending.subarray(6, 6 + length);
            for (let i = 0; i < length; i++) {
                body[i] ^= pending[2 + (i % 4)];
            }
            frames.push([tag, body.toString("hex")]);
            pending = pending.subarray(6 + length);
            if (tag === 8) {
                const reply = length === 0 ? Buffer.from([3, 232]) : body;
                socket.end(Buffer.concat([Buffer.from([0x88, reply.length]), reply]));
                return;
            }
        }
    });
}
