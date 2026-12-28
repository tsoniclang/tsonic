import { connect, createServer, ConnectOptions, ServerOptions, TLSSocket } from "node:tls";
import { stdout } from "node:process";
import { readFileSync } from "node:fs";
import { EventEmitter, once } from "node:events";

async function acceptAndWrite(socket: owned<TLSSocket>): Task<void> {
    try {
        await socket.write("x");
        await socket.read();
    } finally {
        socket.close();
    }
}

export async function main(): Task<void> {
    const cert = readFileSync("loopback.crt", "utf8");
    const key = readFileSync("loopback.key", "utf8");
    const server = createServer(new ServerOptions(key, cert), acceptAndWrite);
    const addr = await server.listen(0, "127.0.0.1");
    let options = new ConnectOptions("127.0.0.1", addr.port);
    options.servername = "localhost";
    options.ca = cert;
    const socket = await connect(options);
    const events = new Shared<EventEmitter<string>>(new EventEmitter<string>());
    const signal = copy(events);
    const done = once(events.value, "close");
    const subscription = socket.onClose(move((hadError: boolean): void => {
        signal.value.emit("close", "closed");
    }));
    let sawChunk = false;
    for await (const chunk of socket.values()) {
        if (chunk.count !== 1) throw new Error("expected one byte");
        if (chunk[0] !== 120) throw new Error("expected x");
        sawChunk = true;
        break;
    }
    if (!sawChunk) throw new Error("no chunk received");
    const closed = await move(done);
    if (closed !== "closed") throw new Error("expected closed");
    subscription.close();
    await server.close();
    stdout().write("tls-break ok\n");
}
