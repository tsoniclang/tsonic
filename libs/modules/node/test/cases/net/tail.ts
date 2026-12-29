import { createServer, Socket, connect } from "node:net";
import { stdout } from "node:process";

async function tail(socket: owned<Socket>): Task<void> {
    const bytes: uint8[] = [0x61, 0xe2];
    await socket.end(move(bytes));
}

export async function main(): Task<void> {
    const server = createServer();
    const subscribed = server.onConnection(tail);
    const address = await server.listen(0);
    const client = await connect(address.port, "127.0.0.1");
    try {
        let body = "";
        while (true) {
            const piece = await client.readText();
            if (piece === null) break;
            body += piece;
        }
        if (body !== "a�") throw new Error("incomplete UTF-8");
        if ((await client.readText()) !== null) throw new Error("expected EOF");
    } finally {
        client.close();
        subscribed.close();
    }
    await server.close();
    stdout().write("net-tail ok\n");
}
