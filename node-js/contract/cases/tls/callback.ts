import { connect, createServer, ServerOptions, ConnectOptions } from "node:tls";
import { stdout } from "node:process";
import { readFileSync } from "node:fs";

export async function main(): Task<void> {
    const cert = readFileSync("loopback.crt", "utf8");
    const key = readFileSync("loopback.key", "utf8");
    let config = new ServerOptions(key, cert);
    config.alpnCallback = (name: string, protocols: string[]): string | null => {
        throw new Error("negotiation failed");
    };
    const server = createServer(move(config));
    const seen = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
    const called = copy(seen);
    const token = server.onError(move((error: Error): void => { called.value.store(true); }));
    const addr = await server.listen(0, "127.0.0.1");
    let options = new ConnectOptions("127.0.0.1", addr.port);
    options.servername = "localhost";
    options.ca = cert;
    options.alpnProtocols = ["test"];
    try {
        const unexpected = await connect(options);
        unexpected.close();
    } catch (error) {
        stdout().write("rejected\n");
    }
    await server.close();
    token.close();
    if (!seen.value.load()) throw new Error("no server error");
}
