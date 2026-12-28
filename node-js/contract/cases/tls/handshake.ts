import { connect, ConnectOptions } from "node:tls";
import { createServer, Socket } from "node:net";
import { EventEmitter, once } from "node:events";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const events = new Shared<EventEmitter<string>>(new EventEmitter<string>());
    const notify = copy(events);
    const server = createServer();
    const listener = server.onConnection(move(async (socket: owned<Socket>): Task<void> => {
        const signal = copy(notify);
        const chunk = await socket.read();
        if (chunk === null || chunk.count === 0) throw new Error("missing handshake");
        socket.close();
        signal.value.emit("ended", "closed");
    }));
    const addr = await server.listen(0, "127.0.0.1");
    const ended = once(events.value, "ended");
    try {
        await connect(new ConnectOptions("127.0.0.1", addr.port));
        throw new Error("handshake succeeded");
    } catch (error) {
        if (!error.message.startsWith("ECONNRESET:")) throw move(error);
    }
    if ((await move(ended)) !== "closed") throw new Error("expected closed");
    listener.close();
    await server.close();
    stdout().write("tls-handshake ok\n");
}
