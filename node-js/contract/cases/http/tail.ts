import { createServer, request, IncomingMessage, ServerResponse, RequestOptions } from "node:http";
import { stdout } from "node:process";

async function respond(input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> {
    const bytes: uint8[] = [0x61, 0xe2];
    await output.end(move(bytes));
}

export async function main(): Task<void> {
    const server = createServer();
    const token = server.onRequest(respond);
    const addr = await server.listen(0, "127.0.0.1");
    const client = request(new RequestOptions("127.0.0.1", addr.port));
    await client.end();
    const reply = await client.response();
    if (reply.statusCode === null || reply.statusCode !== 200) throw new Error("status");
    let body = "";
    while (true) {
        const piece = await reply.readText();
        if (piece === null) break;
        body = body + piece;
    }
    if (body !== "a�") throw new Error("text");
    const again = await reply.readText();
    if (again !== null) throw new Error("eof");
    token.close();
    await server.close();
    stdout().write("http-tail ok\n");
}
