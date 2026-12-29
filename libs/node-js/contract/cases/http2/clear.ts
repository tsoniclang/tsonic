import { createServer, connect, ServerHttp2Stream } from "node:http2";
import { Headers } from "node:http";
import { text } from "node:stream/consumers";
import { stdout } from "node:process";

async function respond(stream: owned<ServerHttp2Stream>, headers: owned<Headers>): Task<void> {
    const method = headers.get(":method");
    if (method === null || method !== "POST") throw new Error("method");
    const data = await stream.readText();
    if (data === null) throw new Error("body");
    let reply = new Headers();
    reply.set(":status", "201");
    reply.set("x-reply", "yes");
    stream.respond(reply);
    await stream.end("echo " + data);
}

export async function main(): Task<void> {
    const server = createServer();
    server.setTimeout(5000);
    const listener = server.onStream(respond);
    const address = await server.listen(0, "127.0.0.1");
    const session = await connect(`http://127.0.0.1:${address.port}`);
    session.setTimeout(5000);
    await session.ping();
    let headers = new Headers();
    headers.set(":method", "POST");
    headers.set(":path", "/hello");
    const client = session.request(headers);
    client.setTimeout(5000);
    await client.end("café");
    const response = await client.responseHeaders();
    const status = response.get(":status");
    const tag = response.get("x-reply");
    if (status === null || status !== "201" || tag === null || tag !== "yes") throw new Error("response");
    const body = await text(move(client));
    stdout().write(body + "\n");
    await session.close();
    listener.close();
    await server.close();
}
