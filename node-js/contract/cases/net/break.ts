import { Rc } from "common:rc";
import { EventEmitter, once } from "node:events";
import { createServer, Socket, connect } from "node:net";
import { stdout } from "node:process";

async function hold(socket: owned<Socket>): Task<void> {
    try {
        await socket.write("x");
        await socket.read();
    } finally {
        socket.close();
    }
}

export async function main(): Task<void> {
    const server = createServer();
    const connectionSub = server.onConnection(hold);
    const address = await server.listen(0, "127.0.0.1");
    const client = await connect(address.port, "127.0.0.1");
    const events = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const signal = events.clone();
    const done = once(events.value, "close");
    const closeSub = client.onClose(move((hadError: boolean): void => {
        signal.value.emit("close", "closed");
    }));

    let sawFirst = false;
    for await (const chunk of client.values()) {
        if (chunk.len() !== 1 || chunk[0] !== 120) {
            throw new Error("unexpected first chunk");
        }
        sawFirst = true;
        break;
    }
    if (!sawFirst) {
        throw new Error("missing first chunk");
    }

    const outcome = await move(done);
    if (outcome !== "closed") {
        throw new Error("expected close event");
    }

    closeSub.close();
    connectionSub.close();
    await server.close();
    stdout().write("net-break ok\n");
}
