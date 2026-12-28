import { createServer, Socket, connect } from "node:net";
import { stdout } from "node:process";

async function echo(socket: owned<Socket>): Task<void> {
    const request = await socket.read();
    if (request === null) throw new Error("empty request");
    await socket.end(move(request));
}

export async function main(): Task<void> {
    const server = createServer();
    const subscribed = server.onConnection(echo);
    const address = await server.listen(0, "127.0.0.1");
    try {
        const client = await connect(address.port, "127.0.0.1");
        try {
            await client.write("ok");
            const reply = await client.read();
            if (reply === null || reply.count !== 2 || reply[0] !== 111 || reply[1] !== 107) throw new Error("wrong data");
            stdout().write("echo\n");
            await client.end();
        } finally {
            client.close();
        }
    } finally {
        subscribed.close();
    }
    await server.close();
}
