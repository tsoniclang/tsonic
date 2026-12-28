import { createServer, ServerOptions, RequestOptions, get } from "node:https";
import { Duplex } from "node:stream";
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
    const clientErrors = new Shared<Atomic<uint32>>(new Atomic<uint32>(0));
    const serverErrors = new Shared<Atomic<uint32>>(new Atomic<uint32>(0));
    const a = copy(clientErrors);
    const b = copy(serverErrors);
    const token = server.onError(move((error: Error): void => { b.value.store(b.value.load() + 1); }));
    const token2 = server.onClientError(move((error: Error, socket: Duplex): void => { a.value.store(a.value.load() + 1); }));
    const addr = await server.listen(0, "127.0.0.1");
    let options = new RequestOptions("127.0.0.1", addr.port);
    options.servername = "localhost";
    options.ca = cert;
    options.alpnProtocols = ["http/1.1"];
    const client = get(options);
    try {
        const unexpected = await client.response();
    } catch (error) {
        stdout().write("rejected\n");
    }
    await server.close();
    token.close();
    token2.close();
    if (serverErrors.value.load() !== 1) throw new Error("server error count");
    if (clientErrors.value.load() !== 1) throw new Error("client error count");
}
