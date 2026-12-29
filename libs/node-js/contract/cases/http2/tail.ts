import { startsWith } from "common:text";
import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { createServer, connect, ClientHttp2Session, ClientHttp2Stream, ServerHttp2Stream } from "node:http2";
import { once, EventEmitter } from "node:events";
import { Headers } from "node:http";
import { stdout } from "node:process";

async function respond(stream: owned<ServerHttp2Stream>, headers: owned<Headers>): Task<void> {
    const method = headers.get(":method");
    const path = headers.get(":path");
    if (method === null || method !== "GET" || path === null || (path !== "/" && path !== "/large")) throw new Error("request");
    let reply = new Headers();
    reply.set(":status", "200");
    stream.respond(reply);
    if (path === "/large") {
        let payload: uint8[] = [];
        for (let i: uint32 = 0; i < 200000; i += 1) payload.push(0x61);
        await stream.end(move(payload));
        return;
    }
    const bytes: uint8[] = [0x61, 0xe2];
    await stream.end(move(bytes));
}

async function recovered(session: owned<Rc<ClientHttp2Session>>): Task<ClientHttp2Stream> {
    let bad = new Headers();
    bad.set(":path", "");
    const refused = session.value.request(bad);
    const events = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const wait = once(events.value, "ready");
    const next = new Rc<Mutex<ClientHttp2Stream[]>>(new Mutex<ClientHttp2Stream[]>([]));
    const target = next.clone();
    const notify = events.clone();
    const watch = refused.onClose(move((): void => {
        let headers = new Headers();
        headers.set(":path", "/large");
        const opened = session.value.request(headers);
        {
            let guard = target.value.lock();
            guard.value.push(move(opened));
        }
        notify.value.emit("ready", "ok");
    }));
    try { await refused.responseHeaders(); throw new Error("accepted empty path"); }
    catch (error) { if (!error.message.startsWith("ERR_HTTP2_STREAM_ERROR:")) throw move(error); }
    const ready = await move(wait);
    if (ready !== "ok") throw new Error("close handler");
    watch.close();
    let guard = next.value.lock();
    return guard.value.remove(0);
}

export async function main(): Task<void> {
    const server = createServer();
    server.setTimeout(5000);
    const listener = server.onStream(respond);
    const address = await server.listen(0, "127.0.0.1");
    const session = new Rc<ClientHttp2Session>(await connect(`http://127.0.0.1:${address.port}`));
    const large = await recovered(session.clone());
    const first = await large.responseHeaders();
    if ((first.get(":status") ?? "") !== "200") throw new Error("large response");
    let headers = new Headers();
    headers.set(":method", "GET");
    headers.set(":path", "/");
    const client = session.value.request(headers);
    client.setTimeout(5000);
    await client.end();
    const response = await client.responseHeaders();
    const status = response.get(":status");
    if (status === null || status !== "200") throw new Error("response status");

    let body = "";
    let piece = await client.readText();
    while (piece !== null) {
        body += piece;
        piece = await client.readText();
    }
    if (body !== "a�") throw new Error("incomplete utf8 text");
    const after = await client.readText();
    if (after !== null) throw new Error("expected eof");

    let count: uint32 = 0;
    for await (const chunk of large.values()) {
        for (const value of chunk) {
            if (value !== 0x61) throw new Error("large response corrupt");
            count += 1;
        }
    }
    if (count !== 200000) throw new Error("incomplete large response");
    await session.value.close();
    listener.close();
    await server.close();
    stdout().write("http2-tail ok\n");
}
