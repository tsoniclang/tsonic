import { createSecureServer, connect, ClientSessionOptions, SecureServerOptions, ServerHttp2Stream, Settings } from "node:http2";
import { Headers } from "node:http";
import { readFileSync } from "node:fs";
import { text } from "node:stream/consumers";
import { stdout } from "node:process";

async function send(stream: owned<ServerHttp2Stream>, headers: owned<Headers>): Task<void> {
    const path = headers.get(":path");
    if (path === null || path !== "/secure") throw new Error("wrong path");
    let hints = new Headers();
    hints.set(":status", "103");
    stream.additionalHeaders(hints);
    let reply = new Headers();
    reply.set(":status", "200");
    stream.respond(reply);
    const bytes: uint8[] = [104, 50, 10];
    await stream.end(move(bytes));
}

export async function main(): Task<void> {
    let config = new SecureServerOptions(readFileSync("loopback.key", "utf8"), readFileSync("loopback.crt", "utf8"));
    let settings = new Settings();
    settings.maxConcurrentStreams = 17;
    config.settings = move(settings);
    const server = createSecureServer(move(config));
    const listener = server.onStream(send);
    const address = await server.listen(0, "127.0.0.1");
    let options = new ClientSessionOptions();
    options.servername = "localhost";
    const authority = `https://127.0.0.1:${address.port}`;
    try {
        const wrong = await connect(authority, options);
        wrong.destroy();
    } catch {
        stdout().write("untrusted\n");
    }
    options.ca = readFileSync("loopback.crt", "utf8");
    const session = await connect(authority, options);
    const peer = session.remoteSettings();
    if (peer.maxConcurrentStreams === null || peer.maxConcurrentStreams !== 17) throw new Error("settings");
    const payload: uint8[] = [1, 2, 3, 4, 5, 6, 7, 8];
    await session.ping(move(payload));
    let headers = new Headers();
    headers.set(":method", "GET");
    headers.set(":path", "/secure");
    const client = session.request(headers);
    const response = await client.responseHeaders();
    const status = response.get(":status");
    if (status === null || status !== "200") throw new Error("response");
    stdout().write(await text(move(client)));
    await session.close();
    try {
        await session.ping();
    } catch (error) {
        if (error.message.startsWith("ERR_HTTP2_PING_CANCEL")) stdout().write("closed\n");
    }
    listener.close();
    if (!listener.isClosed()) throw new Error("subscription");
    const done = server.closed();
    await server.close();
    await move(done);
    await server.closed();
}
