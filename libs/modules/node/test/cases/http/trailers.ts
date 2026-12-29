import { createServer, get, IncomingMessage, ServerResponse, RequestOptions, Headers } from "node:http";
import { stdout } from "node:process";

async function respond(input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> {
    output.setHeader("Trailer", "X-Done");
    await output.write("body");
    let trailers = new Headers();
    trailers.set("X-Done", "yes");
    output.addTrailers(trailers);
    await output.end();
    await output.finished();
}

export async function main(): Task<void> {
    const server = createServer(respond);
    const address = await server.listen(0, "127.0.0.1");
    const options = new RequestOptions("127.0.0.1", address.port);
    const client = get(options);
    const reply = await client.response();
    let body = "";
    while (true) {
        const part = await reply.readText();
        if (part === null) break;
        body += part;
    }
    const done = reply.trailers().get("x-done");
    if (done === null || done !== "yes") throw new Error("trailer");
    stdout().write(body + "\n");
    await server.close();
}
