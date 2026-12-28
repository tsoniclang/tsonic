import { createServer, Socket, connect, ServerOptions, ConnectOptions } from "node:net";
import { stdout } from "node:process";

async function echo(socket: owned<Socket>): Task<void> {
    const request = await socket.read();
    if (request === null) throw new Error("empty request");
    await socket.end(move(request));
}

export async function main(): Task<void> {
    let config = new ServerOptions();
    config.allowHalfOpen = false;
    config.pauseOnConnect = false;
    config.keepAlive = true;
    config.keepAliveInitialDelay = 1000;
    const server = createServer(config);
    const subscribed = server.onConnection(echo);
    const address = await server.listen(0, "127.0.0.1");
    try {
        let options = new ConnectOptions("127.0.0.1", address.port);
        options.localAddress = "127.0.0.1";
        options.localPort = 0;
        options.family = 4;
        options.autoSelectFamily = false;
        options.autoSelectFamilyAttemptTimeout = 250;
        const client = await connect(options);
        try {
            await client.write("ok");
            const reply = await client.read();
            if (reply === null || reply.count !== 2 || reply[0] !== 111 || reply[1] !== 107) throw new Error("wrong data");
            stdout().write("net-options ok\n");
            await client.end();
        } finally {
            client.close();
        }
    } finally {
        subscribed.close();
    }
    await server.close();
}
