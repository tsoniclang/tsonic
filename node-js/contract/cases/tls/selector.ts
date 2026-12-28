import { connect, createServer, ServerOptions, ConnectOptions } from "node:tls";
import { readFileSync } from "node:fs";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const cert = readFileSync("loopback.crt", "utf8");
    const key = readFileSync("loopback.key", "utf8");
    let config = new ServerOptions(key, cert);
    config.alpnCallback = (name: string, protocols: string[]): string | null => {
        if (protocols.count === 0) return null;
        return protocols[0];
    };
    const server = createServer(move(config));
    const addr = await server.listen(0, "127.0.0.1");
    let options = new ConnectOptions("127.0.0.1", addr.port);
    options.servername = "localhost";
    options.ca = cert;
    options.alpnProtocols = ["test", "other"];
    const client = await connect(options);
    try {
        if ((client.getAlpnProtocol() ?? "") !== "test") throw new Error("wrong protocol");
    } finally {
        client.close();
    }
    await server.close();
    stdout().write("selected\n");
}
