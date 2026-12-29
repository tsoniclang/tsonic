import { endsWith } from "common:text";
import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { Agent, AgentOptions, get, RequestOptions } from "node:http";
import { createServer, Socket } from "node:net";
import { text } from "node:stream/consumers";
import { setTimeout as delay } from "node:timers/promises";

async function one(port: uint32): Task<void> {
    let settings = new AgentOptions();
    settings.keepAlive = true;
    settings.timeout = 500;
    let options = new RequestOptions("127.0.0.1", port);
    options.agent = new Agent(settings);
    const request = get(options);
    const response = await request.response();
    if (await text(move(response)) !== "x") throw new Error("incomplete response");
}

export async function main(): Task<void> {
    const server = createServer();
    const eof = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const seen = eof.clone();
    const token = server.onConnection(move(async (peer: owned<Socket>): Task<void> => {
        const flag = seen.clone();
        let head = "";
        while (!head.endsWith("\r\n\r\n")) {
            const part = await peer.readText();
            if (part === null) throw new Error("incomplete request");
            head += part;
        }
        await peer.write("HTTP/1.1 200 OK\r\nContent-Length: 1\r\nConnection: keep-alive\r\n\r\nx");
        if (await peer.read() === null) flag.value.store(true);
        peer.close();
    }));
    const address = await server.listen(0, "127.0.0.1");
    await one(address.port);
    for (let i = 0; i < 200 && !eof.value.load(); i += 1) await delay(10);
    token.close();
    if (!eof.value.load()) throw new Error("idle connection outlived its timeout");
    await server.close();
}
