import { connect, createServer, ConnectOptions, ServerOptions, Server, TLSSocket, DEFAULT_MAX_VERSION, DEFAULT_MIN_VERSION } from "node:tls";
import { readFileSync } from "node:fs";
import { stdout } from "node:process";

async function serve(socket: owned<TLSSocket>): Task<void> {
    const name = socket.getServername();
    if ((name ?? "") !== "localhost") throw new Error("SNI");
    const request = await socket.readText();
    if (request === null) await socket.end();
    else await socket.end(request);
}

async function checkSocket(
    client: owned<TLSSocket>, server: Server, port: uint32,
    clientClosed: owned<Shared<Atomic<boolean>>>, clientBadClose: owned<Shared<Atomic<boolean>>>
): Task<void> {
    const drain = client.onDrain(async (): Task<void> => { throw new Error("drain on short write"); });
    const errorLink = client.onError((error: Error): void => { throw new Error(error.message); });
    const timeout = client.onTimeout(async (): Task<void> => { throw new Error("timeout"); });
    const clientCloseSet = copy(clientClosed);
    const clientBadSet = copy(clientBadClose);
    client.onClose(move((hadError: boolean): void => {
        clientCloseSet.value.store(true);
        if (hadError) clientBadSet.value.store(true);
    }));
    try {
        if (!client.isConnected() || client.isDestroyed()) throw new Error("connected state");
        client.setNoDelay(true);
        client.setKeepAlive(true, 1000);
        client.setTimeout(30000);
        client.pause();
        client.resume();
        const cipher = client.getCipherName();
        const protocol = client.getProtocol();
        if (cipher === null || cipher.isEmpty || protocol === null || protocol.isEmpty) throw new Error("tls info");
        const local = client.localAddress();
        const remote = client.remoteAddress();
        if (local === null || local.port === 0 || remote === null || remote.port !== port) throw new Error("addresses");
        const connections = await server.getConnections();
        if (connections < 1) throw new Error("connections");
        const request: uint8[] = [104, 101, 108, 108, 111];
        await client.write(move(request));
        const reply = await client.readText();
        if (reply === null || reply !== "hello") throw new Error("echo");
        if (client.bytesRead() <= 0 || client.bytesWritten() <= 0) throw new Error("bytes");
        const tail = await client.readText();
        if (tail !== null) throw new Error("end of input");
        await client.finished();
    } finally {
        drain.close();
        errorLink.close();
        timeout.close();
        client.close();
    }
}

async function readValues(cert: string, port: uint32): Task<void> {
    let optsB = new ConnectOptions("127.0.0.1", port);
    optsB.servername = "localhost";
    optsB.ca = cert;
    const reader = await connect(optsB);
    try {
        const command: uint8[] = [118, 97, 108, 117, 101, 115];
        await reader.write(move(command));
        let total: uint32 = 0;
        for await (const chunk of reader.values()) {
            const expected: uint8[] = [118, 97, 108, 117, 101, 115];
            for (const byte of chunk) {
                if (total >= expected.count || byte !== expected[total]) throw new Error("values bytes");
                total += 1;
            }
        }
        if (total !== 6) throw new Error("values");
        await reader.finished();
    } finally {
        reader.close();
    }
}

export async function main(): Task<void> {
    const cert = readFileSync("loopback.crt", "utf8");
    const key = readFileSync("loopback.key", "utf8");
    const listening = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
    const listenSet = copy(listening);
    const secured = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
    const secureSet = copy(secured);
    const serverClosed = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
    const serverCloseSet = copy(serverClosed);
    let config = new ServerOptions(key, cert);
    const server = createServer(move(config));
    server.onListening(move((): void => { listenSet.value.store(true); }));
    server.onClose(move((): void => { serverCloseSet.value.store(true); }));
    server.onSecureConnection(move((socket: owned<TLSSocket>): Task<void> => {
        secureSet.value.store(true);
        return serve(move(socket));
    }));
    if (server.address() !== null) throw new Error("address before listen");
    const addr = await server.listen(0, "127.0.0.1");
    const bound = server.address();
    if (!listening.value.load() || bound === null || bound.port === 0 || bound.address !== "127.0.0.1") throw new Error("listen");
    if (DEFAULT_MIN_VERSION().isEmpty || DEFAULT_MAX_VERSION().isEmpty) throw new Error("defaults");
    let opts = new ConnectOptions("127.0.0.1", addr.port);
    opts.servername = "localhost";
    opts.ca = cert;
    const client = await connect(opts);
    const clientClosed = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
    const clientBadClose = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
    await checkSocket(move(client), server, addr.port, copy(clientClosed), copy(clientBadClose));
    await readValues(cert, addr.port);

    await server.close();
    if (!serverClosed.value.load() || !secured.value.load() || !clientClosed.value.load() || clientBadClose.value.load()) throw new Error("events");
    stdout().write("net tls-sockets ok\n");
}
