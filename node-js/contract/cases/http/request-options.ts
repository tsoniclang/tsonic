import { createServer, get, Headers, IncomingMessage, RequestOptions, ServerOptions, ServerResponse } from "node:http";
import { text } from "node:stream/consumers";
import { stdout } from "node:process";

async function respond(input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> {
    const unit = input.headers.get("x-unit");
    const host = input.headers.get("host");
    if ((input.url ?? "") !== "/facts"
        || unit === null || unit !== "yes"
        || host === null || host !== "localhost") {
        await output.end("wrong");
        return;
    }
    await output.end("ok");
}

export async function main(): Task<void> {
    let config = new ServerOptions();
    config.keepAliveTimeout = 1900;
    config.headersTimeout = 3000;
    config.requestTimeout = 4000;
    const server = createServer(config, respond);
    if (server.keepAliveTimeout() !== 1900) throw new Error("keepAliveTimeout");
    if (server.headersTimeout() !== 3000) throw new Error("headersTimeout");
    if (server.requestTimeout() !== 4000) throw new Error("requestTimeout");
    const address = await server.listen(0, "127.0.0.1");
    try {
        let options = new RequestOptions("127.0.0.1", address.port);
        options.protocol = "http:";
        options.path = "/facts";
        options.setHost = false;
        options.timeout = 4000;
        let headers = new Headers();
        headers.set("Host", "localhost");
        headers.set("X-Unit", "yes");
        options.headers = move(headers);
        const client = get(options);
        const response = await client.response();
        const body = await text(move(response));
        if (body !== "ok") throw new Error("wrong body");
    } catch (error) {
        await server.close();
        throw move(error);
    }
    await server.close();
    stdout().write("http-options ok\n");
}
