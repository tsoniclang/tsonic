import { Agent, METHODS, RequestOptions, ServerOptions, Server, STATUS_CODES, createServer, get, globalAgent, request } from "node:https";
import { Headers, IncomingMessage, ServerResponse } from "node:http";
import { readFileSync } from "node:fs";
import { text } from "node:stream/consumers";
import { stdout } from "node:process";
import { Duplex } from "node:stream";
import { TLSSocket, ConnectOptions, connect } from "node:tls";
import { EventEmitter, once } from "node:events";

function need(ok: boolean, message: string): void {
    if (!ok) throw new Error(message);
}

function hasText(items: string[], value: string): boolean {
    let index: uint32 = 0;
    while (index < items.count) {
        if (items[index] === value) return true;
        index = index + 1;
    }
    return false;
}

async function expectReply(reply: owned<IncomingMessage>, status: uint32, body: string): Task<void> {
    const code = reply.statusCode;
    need(code !== null && code === status, "status");
    const content = await text(move(reply));
    need(content === body, "body");
}

async function okReply(reply: owned<IncomingMessage>): Task<void> {
    await expectReply(move(reply), 200, "ok");
}

async function respond(input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> {
    const method = input.method;
    need(method !== null && method === "GET", "method");
    output.setStatusCode(200);
    output.setHeader("Connection", "close");
    await output.end("ok");
}

async function handleContinue(input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> {
    const method = input.method;
    const expect = input.headers.get("expect");
    need(method !== null && method === "GET", "method");
    need(expect !== null && expect === "100-continue", "expect");
    output.setStatusCode(201);
    output.setHeader("Connection", "close");
    await output.end("continue");
}

async function handleExpectation(input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> {
    const method = input.method;
    const expect = input.headers.get("expect");
    need(method !== null && method === "GET", "method");
    need(expect !== null && expect === "custom", "expect");
    output.setStatusCode(202);
    output.setHeader("Connection", "close");
    await output.end("expected");
}

async function tunnel(input: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>): Task<void> {
    need(head.count === 0, "pending bytes");
    const method = input.method;
    if (method !== null && method === "CONNECT") await socket.write("connected".toBytes());
    else if ((input.headers.get("upgrade") ?? "") === "test") await socket.write("upgraded".toBytes());
    else throw new Error("unexpected request");
    await socket.end();
}

async function switchProtocol(port: uint32, cert: string, first: string, reply: string): Task<void> {
    let options = new ConnectOptions("127.0.0.1", port);
    options.ca = cert;
    options.servername = "localhost";
    const socket = await connect(options);
    try {
        await socket.write(first + "\r\nHost: localhost\r\n\r\n");
        let received = "";
        while (true) {
            const chunk = await socket.readText();
            if (chunk === null) break;
            received += chunk;
        }
        need(received === reply, "switched protocol");
    } finally { socket.close(); }
}

function configure(server: Server): void {
    server.setKeepAliveTimeout(5000);
    need(server.keepAliveTimeout() === 5000, "keep alive");
    server.setHeadersTimeout(30000);
    need(server.headersTimeout() === 30000, "headers timeout");
    server.setRequestTimeout(60000);
    need(server.requestTimeout() === 60000, "request timeout");
    server.setMaxHeadersCount(20);
    need(server.maxHeadersCount() === 20, "max headers");
    server.setMaxRequestsPerSocket(10);
    need(server.maxRequestsPerSocket() === 10, "max requests");
    server.setTimeout(40000);
    need(server.timeout() === 40000, "timeout");

    const methods = METHODS();
    need(methods.count > 0 && hasText(methods, "GET"), "methods");
    const codes = STATUS_CODES();
    const okStatus = codes.get(200);
    need(okStatus !== null && okStatus === "OK", "status 200");
    const missingStatus = codes.get(404);
    need(missingStatus !== null && missingStatus === "Not Found", "status 404");

}

async function notify(reply: owned<IncomingMessage>, signal: owned<Shared<EventEmitter<string>>>, tag: string): Task<void> {
    const message = copy(tag);
    await okReply(move(reply));
    signal.value.emit("reply", message);
}

async function exercise(port: uint32, cert: string): Task<void> {
    const agent = new Agent();
    let options = new RequestOptions("127.0.0.1", port);
    options.ca = cert;
    options.servername = "localhost";
    options.agent = copy(agent);
    const replies = new Shared<EventEmitter<string>>(new EventEmitter<string>());
    const first = once(replies.value, "reply");
    const one = copy(replies);
    const client = get(options, move((reply: owned<IncomingMessage>): Task<void> => {
        return notify(move(reply), copy(one), "get");
    }));
    need(await move(first) === "get", "get callback");
    agent.destroy();
    options.agent = globalAgent();
    const second = once(replies.value, "reply");
    const two = copy(replies);
    const next = request(options, move((reply: owned<IncomingMessage>): Task<void> => {
        return notify(move(reply), copy(two), "request");
    }));
    await next.end();
    need(await move(second) === "request", "request callback");

    let headers = new Headers();
    headers.set("Expect", "100-continue");
    options.headers = move(headers);
    const regular = request(options);
    await regular.end();
    await expectReply(await regular.response(), 201, "continue");
    let other = new Headers();
    other.set("Expect", "custom");
    options.headers = move(other);
    const custom = request(options);
    await custom.end();
    await expectReply(await custom.response(), 202, "expected");
}

function checkScheme(): void {
    const url = "http://127.0.0.1/";
    let count: uint32 = 0;
    try { request(url); } catch (e) { if (e.message.startsWith("ERR_INVALID_PROTOCOL:")) count += 1; }
    try { request(url, okReply); } catch (e) { if (e.message.startsWith("ERR_INVALID_PROTOCOL:")) count += 1; }
    try { get(url); } catch (e) { if (e.message.startsWith("ERR_INVALID_PROTOCOL:")) count += 1; }
    try { get(url, okReply); } catch (e) { if (e.message.startsWith("ERR_INVALID_PROTOCOL:")) count += 1; }
    need(count === 4, "HTTPS required");
}

export async function main(): Task<void> {
    checkScheme();
    const cert = readFileSync("loopback.crt", "utf8");
    const key = readFileSync("loopback.key", "utf8");
    const server = createServer(new ServerOptions(key, cert));
    const pending = server.listen(65536);
    try { await move(pending); throw new Error("invalid port accepted"); }
    catch (e) { if (!e.message.startsWith("ERR_SOCKET_BAD_PORT:")) throw move(e); }
    configure(server);
    const listening = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
    const secure = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
    const closed = new Shared<Atomic<boolean>>(new Atomic<boolean>(false));
    const start = copy(listening);
    const ready = copy(secure);
    const finish = copy(closed);
    server.onListening(move((): void => { start.value.store(true); }));
    server.onClose(move((): void => { finish.value.store(true); }));
    server.onSecureConnection(move(async (socket: owned<TLSSocket>): Task<void> => {
        ready.value.store((socket.getServername() ?? "") === "localhost");
    }));
    server.onRequest(respond);
    server.onCheckContinue(handleContinue);
    server.onCheckExpectation(handleExpectation);
    server.onConnect(tunnel);
    server.onUpgrade(tunnel);
    const timeout = server.onTimeout((socket: Duplex): void => { throw new Error("timeout"); });
    const address = await server.listen(0, "127.0.0.1");
    try {
        const current = server.address();
        need(listening.value.load() && current !== null && current.port === address.port, "address");
        await exercise(address.port, cert);
        need(secure.value.load(), "handshake");
        await switchProtocol(address.port, cert, "CONNECT localhost:443 HTTP/1.1", "connected");
        await switchProtocol(address.port, cert, "GET / HTTP/1.1\r\nConnection: Upgrade\r\nUpgrade: test", "upgraded");
    } finally {
        timeout.close();
        server.closeIdleConnections();
        server.closeAllConnections();
    }
    await server.close();
    need(closed.value.load() && server.address() === null, "close");
    stdout().write("net https-server ok\n");
}
