import { checkServerIdentity, connect, createServer, createSecureContext, SecureContextOptions, SecureContext, ServerOptions, ConnectOptions, TLSSocket } from "node:tls";
import { stdout } from "node:process";
import { readFileSync } from "node:fs";

async function echo(socket: owned<TLSSocket>): Task<void> {
    const bytes = await socket.read();
    if (bytes === null) throw new Error("missing request");
    await socket.end(move(bytes));
}

export async function main(): Task<void> {
    const cert = readFileSync("loopback.crt", "utf8");
    const key = readFileSync("loopback.key", "utf8");
    let identity = new SecureContextOptions();
    identity.key = key;
    identity.cert = cert;
    const context = createSecureContext(identity);
    const selected = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
    const called = copy(selected);
    let config = new ServerOptions(key, cert);
    config.sniCallback = move((name: string): SecureContext | null => {
        called.value.store(name === "localhost");
        return context;
    });
    config.alpnProtocols = ["test"];
    const server = createServer(move(config), echo);
    const addr = await server.listen(0, "127.0.0.1");
    let options = new ConnectOptions("127.0.0.1", addr.port);
    options.servername = "localhost";
    options.ca = cert;
    options.alpnProtocols = ["test"];
    const client = await connect(options);
    try {
        const auth = client.authorized();
        const protocol = client.getAlpnProtocol();
        if (auth === null || !auth || client.getPeerCertificate() === null) throw new Error("authentication");
        const peer = client.getPeerCertificate();
        if (peer === null || peer.fingerprint256.isEmpty) throw new Error("snapshot");
        if (checkServerIdentity("localhost", peer) !== null) throw new Error("matching name");
        if (checkServerIdentity("wrong.example", peer) === null) throw new Error("wrong name");
        if (!selected.value.load() || protocol === null || protocol !== "test") throw new Error("negotiation");
        await client.write("hi");
        const reply = await client.read();
        if (reply === null || reply.count !== 2 || reply[0] !== 104 || reply[1] !== 105) throw new Error("echo");
        stdout().write("verified\n");
    } finally {
        client.close();
    }
    await server.close();
}
