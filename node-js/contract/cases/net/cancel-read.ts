import { startsWith } from "common:text";
import { createServer, Socket, connect } from "node:net";
import { stdout } from "node:process";

async function drain(socket: owned<Socket>): Task<void> {
    if ((await socket.read()) !== null) throw new Error("unexpected client data");
}

export async function main(): Task<void> {
    const server = createServer();
    const subscribed = server.onConnection(drain);
    const address = await server.listen(0, "127.0.0.1");
    try {
        const client = await connect(address.port, "127.0.0.1");
        const pending = client.read();
        client.close();
        try {
            await move(pending);
            throw new Error("read succeeded");
        } catch (error) {
            if (!error.message.startsWith("ERR_STREAM_PREMATURE_CLOSE:")) throw move(error);
        }
    } finally {
        subscribed.close();
    }
    await server.close();
    stdout().write("read closed\n");
}
