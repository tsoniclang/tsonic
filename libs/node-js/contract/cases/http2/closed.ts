import { createServer } from "node:http2";
import { stdout } from "node:process";

export async function main(): Task<void> {
    const server = createServer();
    await server.closed();
    await server.listen(0, "127.0.0.1");
    const first = server.closed();
    const second = server.closed();
    await server.close();
    await move(first);
    await move(second);
    await server.closed();
    stdout().write("closed\n");
}
