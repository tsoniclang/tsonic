import { createServer } from "node:http2";

export function main(): void {
    const server = createServer();
    if (server.address() !== null) throw new Error("unbound");
}
