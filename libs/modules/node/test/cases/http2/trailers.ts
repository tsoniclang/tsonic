import { startsWith } from "common:text";
import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { createServer, connect, ServerHttp2Stream } from "node:http2";
import { Headers } from "node:http";
import { stdout } from "node:process";

async function respond(stream: owned<ServerHttp2Stream>, headers: owned<Headers>): Task<void> {
    const owner = new Rc<ServerHttp2Stream>(move(stream));
    const handle = owner.clone();
    let reply = new Headers();
    reply.set(":status", "200");
    owner.value.respond(reply, false, true);
    const trailers = owner.value.onWantTrailers(move((): void => {
        let tail = new Headers();
        tail.set("x-complete", "yes");
        handle.value.sendTrailers(tail);
    }));
    let early = new Headers();
    early.set("x-complete", "too early");
    try {
        owner.value.sendTrailers(early);
    } catch (error) {
        if (error.message.startsWith("ERR_HTTP2_TRAILERS_NOT_READY")) stdout().write("early\n");
    }
    for (let i: uint32 = 0; i < 40; i += 1) {
        let payload: uint8[] = [];
        for (let k: uint32 = 0; k < 4096; k += 1) payload.push(0);
        payload[0] = uint8(i);
        await owner.value.write(move(payload));
    }
    await owner.value.end();
    await owner.value.finished();
    trailers.close();
}

export async function main(): Task<void> {
    const server = createServer();
    const listener = server.onStream(respond);
    const address = await server.listen(0, "127.0.0.1");
    const session = await connect(`http://127.0.0.1:${address.port}`);
    let headers = new Headers();
    headers.set(":method", "GET");
    const client = session.request(headers);
    const sent = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const flag = sent.clone();
    const watch = client.onTrailers(move((tail: owned<Headers>): void => {
        const complete = tail.get("x-complete");
        if (complete !== null && complete === "yes") flag.value.store(true);
    }));
    const response = await client.responseHeaders();
    let received: uint32 = 0;
    for await (const piece of client.values()) {
        for (const byte of piece) {
            if (received % 4096 === 0 && uint32(byte) !== received / 4096) throw new Error("order");
            received += 1;
        }
    }
    if (!sent.value.load() || received !== 163840) throw new Error("missing data");
    stdout().write("complete\n");
    watch.close();
    await session.close();
    listener.close();
    await server.close();
}
