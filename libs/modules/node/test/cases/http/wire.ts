import { byteCount, contains, endsWith, fromBytes, isEmpty, startsWith, toBytes, toLowercase } from "common:text";
import { IncomingMessage, ServerResponse, createServer } from "node:http";
import { connect } from "node:net";
import { stdout } from "node:process";
import { setTimeout as delay } from "node:timers/promises";
import { text } from "node:stream/consumers";

async function serve(input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> {
    if ((input.url ?? "") === "/s") {
        await output.write("a");
        await delay(20);
        await output.end("b");
        return;
    }
    if ((input.url ?? "") === "/fail") throw new Error("no answer");
    if ((input.url ?? "") === "/empty") output.setStatusCode(204);
    if ((input.url ?? "") === "/cached") output.setStatusCode(304);
    output.setHeader("Content-Length", "5");
    await output.end("hello");
}

async function raw(port: uint32, request: string): Task<string> {
    const peer = await connect(port, "127.0.0.1");
    await peer.write(request);
    return await text(move(peer));
}

async function bodyless(port: uint32): Task<void> {
    for (const first of ["HEAD /", "GET /empty", "GET /cached"]) {
        const wire = await raw(port, first + " HTTP/1.1\r\nHost: a\r\nConnection: close\r\n\r\n");
        const code = first === "HEAD /" ? "200" : first === "GET /empty" ? "204" : "304";
        if (!wire.startsWith("HTTP/1.1 " + code + " ") || !wire.endsWith("\r\n\r\n")) throw new Error(first);
        const fields = wire.toLowercase();
        if (!fields.contains("\r\ncontent-length: 5\r\n") || !fields.contains("\r\ndate: ") ||
            !fields.contains(" gmt\r\n") || !fields.contains("\r\nconnection: close\r\n")) throw new Error("fields");
    }
    for (const expect of ["", "Expect: 100-continue\r\n"]) {
        const wire = await raw(port, "GET /s HTTP/1.0\r\n" + expect + "\r\n");
        if (!wire.startsWith("HTTP/1.1 200 ") || !wire.endsWith("\r\n\r\nab") ||
            wire.toLowercase().contains("chunked")) throw new Error("legacy framing");
    }
}

async function rejected(port: uint32, data: string, code: string): Task<void> {
    const wire = await raw(port, data);
    if (!wire.startsWith("HTTP/1.1 " + code + " ") ||
        !wire.toLowercase().contains("\r\nconnection: close\r\n")) throw new Error("expected " + code);
}

async function requests(port: uint32): Task<void> {
    await rejected(port, "GET / HTTP/1.1\r\n\r\n", "400");
    await rejected(port, "BAD\r\n\r\n", "400");
    let block = "xxxxxxxxxx";
    while (block.byteCount() < 10000) block += block;
    block = fromBytes(block.toBytes().slice(0, 10000)) ?? "";
    await rejected(port, "GET / HTTP/1.1\r\nHost: a\r\nX: " + block + block + "\r\n\r\n", "431");
    await rejected(port, "POST /fail HTTP/1.1\r\nHost: a\r\nContent-Length: 1000000\r\n\r\n" + block, "500");
    const connectReply = await raw(port, "CONNECT a:80 HTTP/1.1\r\nHost: a\r\n\r\n");
    if (!connectReply.isEmpty()) throw new Error("unexpected tunnel");
    const peer = await connect(port, "127.0.0.1");
    await peer.write("GET / HTTP/1.1\r\nHost: a\r\nUpgrade: h2c\r\nConnection: Upgrade\r\n\r\n");
    let answer = "";
    while (!answer.endsWith("\r\n\r\nhello")) {
        const part = await peer.readText();
        if (part === null) throw new Error("unhandled upgrade");
        answer += part;
    }
    peer.close();
    const fields = answer.toLowercase();
    if (!answer.startsWith("HTTP/1.1 200 ") || !fields.contains("\r\nconnection: keep-alive\r\n") ||
        !fields.contains("\r\nkeep-alive: timeout=5\r\n")) throw new Error("keep-alive");
}

export async function main(): Task<void> {
    const server = createServer(serve);
    const address = await server.listen(0, "127.0.0.1");
    await bodyless(address.port);
    await requests(address.port);
    await server.close();
    stdout().write("HTTP wire responses\n");
}
