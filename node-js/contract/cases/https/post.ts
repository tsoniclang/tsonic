import { createServer, ServerOptions, request, RequestOptions } from "node:https";
import { IncomingMessage, ServerResponse } from "node:http";
import { readFileSync } from "node:fs";
import { text } from "node:stream/consumers";
import { stdout } from "node:process";

async function respond(input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> {
    if (input.method === null || input.method !== "POST") throw new Error("method");
    const size = input.headers.get("content-length");
    if (size === null || size !== "5") throw new Error("content length");
    const payload = await text(move(input));
    output.setStatusCode(201);
    output.setHeader("x-reply", "ok");
    await output.write("echo ");
    await output.end(payload);
}

export async function main(): Task<void> {
    const cert = readFileSync("loopback.crt", "utf8");
    const key = readFileSync("loopback.key", "utf8");
    const server = createServer(new ServerOptions(key, cert));
    server.setSecureContext(new ServerOptions(key, cert));
    const token = server.onRequest(respond);
    const address = await server.listen(0, "127.0.0.1");
    let options = new RequestOptions("127.0.0.1", address.port);
    options.method = "POST";
    options.ca = cert;
    options.servername = "localhost";
    const client = request(options);
    await client.end("café");
    const reply = await client.response();
    if (reply.statusCode === null || reply.statusCode !== 201) throw new Error("status");
    const name = reply.headers.get("X-REPLY");
    if (name === null || name !== "ok") throw new Error("header");
    const body = await text(move(reply));
    stdout().write(body + "\n");
    token.close();
    await server.close();
}
