import { createServer, request, IncomingMessage, ServerResponse, RequestOptions } from "node:http";
import { stdout } from "node:process";

async function respond(input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> {
    await output.write("x");
}

export async function main(): Task<void> {
    const server = createServer();
    const token = server.onRequest(respond);
    const addr = await server.listen(0, "127.0.0.1");
    const client = request(new RequestOptions("127.0.0.1", addr.port));
    await client.end();
    const reply = await client.response();

    let sawFirst = false;
    for await (const chunk of reply.values()) {
        if (chunk.count !== 1 || chunk[0] !== 120) throw new Error("chunk");
        sawFirst = true;
        break;
    }
    if (!sawFirst) throw new Error("missing chunk");
    if (!reply.aborted()) throw new Error("not aborted");

    token.close();
    await server.close();
    stdout().write("http-break ok\n");
}
