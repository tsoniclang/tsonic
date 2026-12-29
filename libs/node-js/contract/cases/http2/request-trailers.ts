import { startsWith, toBytes } from "common:text";
import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { createServer, connect, ClientHttp2Stream, ServerHttp2Stream, ClientSessionRequestOptions } from "node:http2";
import { Headers } from "node:http";
import { stdout } from "node:process";

function timeout(): void { throw new Error("stream timeout"); }
function failure(error: Error): void { throw new Error(error.message); }

async function respond(stream: owned<ServerHttp2Stream>, request: owned<Headers>): Task<void> {
    if (stream.closed() || stream.destroyed()) throw new Error("server stream closed");
    const id = stream.id();
    if (id === 0 || id % 2 === 0) throw new Error("server stream id");
    stream.setTimeout(30000);
    const timer = stream.onTimeout(timeout);
    const fault = stream.onError(failure);
    stream.onClose((): void => { stdout().write("server stream closed\n"); });
    const received = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const mark = received.clone();
    const trailer = stream.onTrailers(move((fields: owned<Headers>): void => {
        mark.value.store((fields.get("x-done") ?? "") === "finished");
    }));
    let total: uint32 = 0;
    if ((request.get(":path") ?? "") === "/bytes") {
        while (true) {
            const chunk = await stream.read();
            if (chunk === null) break;
            for (const value of chunk) {
                if (uint32(value) !== 97 + total) throw new Error("bytes out of order");
                total += 1;
            }
        }
        if (received.value.load()) throw new Error("unexpected trailer");
    } else {
        for await (const chunk of stream.values()) {
            for (const value of chunk) {
                if (uint32(value) !== 97 + total) throw new Error("values out of order");
                total += 1;
            }
        }
        if (!received.value.load()) throw new Error("missing trailer");
    }
    if (total !== 4) throw new Error("request length");
    let reply = new Headers();
    reply.set(":status", "200");
    reply.set("x-id", `${id}`);
    stream.respond(reply);
    await stream.write("done");
    await stream.end();
    await stream.finished();
    trailer.close();
    timer.close();
    fault.close();
}

async function consume(stream: owned<Rc<ClientHttp2Stream>>): Task<void> {
    const headers = await stream.value.responseHeaders();
    if ((headers.get(":status") ?? "") !== "200") throw new Error("status");
    if ((headers.get("x-id") ?? "") !== `${stream.value.id()}`) throw new Error("stream id");
    let text = "";
    while (true) {
        const part = await stream.value.readText();
        if (part === null) break;
        text += part;
    }
    if (text !== "done") throw new Error("reply body");
    await stream.value.finished();
}

export async function main(): Task<void> {
    const server = createServer();
    const listener = server.onStream(respond);
    const address = await server.listen(0, "127.0.0.1");
    const session = await connect(`http://127.0.0.1:${address.port}`);
    const closed = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    {
        let headers = new Headers();
        headers.set(":method", "POST");
        headers.set(":path", "/bytes");
        const first = session.request(headers);
        await first.end("abcd".toBytes());
        await consume(new Rc<ClientHttp2Stream>(move(first)));

        headers.set(":path", "/values");
        let options = new ClientSessionRequestOptions();
        options.waitForTrailers = true;
        options.endStream = false;
        const stream = new Rc<ClientHttp2Stream>(session.request(headers, options));
        const mark = closed.clone();
        stream.value.onClose(move((): void => { mark.value.store(true); }));
        stream.value.onError(failure);
        stream.value.onTimeout(timeout);
        const link = stream.downgrade();
        const send = stream.value.onWantTrailers(move((): void => {
            const live = link.upgrade();
            if (live === null) throw new Error("lost client");
            let fields = new Headers();
            fields.set("x-done", "finished");
            let bad = new Headers();
            bad.set(":path", "/");
            try { live.value.sendTrailers(bad); throw new Error("pseudo-header in trailer"); }
            catch (error) { if (!error.message.startsWith("ERR_HTTP2_INVALID_PSEUDOHEADER:")) throw move(error); }
            live.value.sendTrailers(fields);
        }));
        await stream.value.write("ab");
        await stream.value.write("cd".toBytes());
        await stream.value.end();
        await consume(stream.clone());
        send.close();
    }
    await session.close();
    listener.close();
    await server.close();
    if (!closed.value.load()) throw new Error("client close");
    stdout().write("request trailers received\n");
}
