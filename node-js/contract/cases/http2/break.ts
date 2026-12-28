import { createServer, connect, ServerHttp2Stream } from "node:http2";
import { Headers } from "node:http";
import { stdout } from "node:process";

async function respond(stream: owned<ServerHttp2Stream>, headers: owned<Headers>): Task<void> {
    const method = headers.get(":method");
    const path = headers.get(":path");
    if (method === null || method !== "GET" || path === null || path !== "/") throw new Error("request");
    let reply = new Headers();
    reply.set(":status", "200");
    stream.respond(reply);
    await stream.end("x");
}

export async function main(): Task<void> {
    const server = createServer();
    server.setTimeout(5000);
    const listener = server.onStream(respond);
    const address = await server.listen(0, "127.0.0.1");
    const session = await connect(`http://127.0.0.1:${address.port}`);

    let headers = new Headers();
    headers.set(":method", "GET");
    headers.set(":path", "/");
    const client = session.request(headers);
    client.setTimeout(5000);
    await client.end();

    let sawFirst = false;
    for await (const chunk of client.values()) {
        if (chunk.count !== 1) throw new Error("chunk size");
        if (chunk[0] !== 120) throw new Error("chunk byte");
        sawFirst = true;
        break;
    }
    if (!sawFirst) throw new Error("missing first chunk");
    if (!client.destroyed() && !client.closed()) throw new Error("client not closed");

    await session.ping();
    await session.close();
    listener.close();
    await server.close();
    stdout().write("http2-break ok\n");
}
