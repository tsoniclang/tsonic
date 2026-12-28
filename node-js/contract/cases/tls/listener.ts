import { createServer, ServerOptions } from "node:tls";
import { readFileSync } from "node:fs";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const cert = readFileSync("loopback.crt", "utf8");
    const key = readFileSync("loopback.key", "utf8");

    const initialOptions = new ServerOptions(key, cert);
    const initial = createServer(move(initialOptions));
    if (initial.address() !== null) throw new Error("unexpected address");
    try {
        await initial.close();
        throw new Error("expected ERR_SERVER_NOT_RUNNING");
    } catch (error) {
        if (!error.message.startsWith("ERR_SERVER_NOT_RUNNING:")) throw move(error);
    }

    const options = new ServerOptions(key, cert);
    const server = createServer(move(options));
    const addr = await server.listen(0, "127.0.0.1");
    if (addr.port === 0) throw new Error("zero port");
    const current = server.address();
    if (current === null || current.port !== addr.port) throw new Error("address mismatch");

    try {
        await server.listen(0, "127.0.0.1");
        throw new Error("expected ERR_SERVER_ALREADY_LISTEN");
    } catch (error) {
        if (!error.message.startsWith("ERR_SERVER_ALREADY_LISTEN:")) throw move(error);
    }

    await server.close();
    await server.close();
    if (server.address() !== null) throw new Error("address not cleared");

    stdout().write("session-state ok\n");
}
