import { contains, startsWith } from "common:text";
import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { createServer, Headers, IncomingMessage, request, Server, RequestOptions, ServerOptions, ServerResponse } from "node:http";
import { text } from "node:stream/consumers";
import { connect } from "node:net";
import type { Duplex } from "node:stream";
import { stdout } from "node:process";

async function handle(input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> {
    const path = input.url ?? "";
    if (path === "/bytes") { await bytesRoute(move(input), move(output)); return; }
    if (path === "/head") { await headRoute(move(input), move(output)); return; }
    if (path === "/flush") { await flushRoute(move(input), move(output)); return; }
    if (path === "/values") { await valuesRoute(move(input), move(output)); return; }
    throw new Error("path");
}

async function bytesRoute(input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> {
    if ((input.method ?? "") !== "POST") throw new Error("method");
    if (input.httpVersion !== "1.1") throw new Error("version");
    if (input.statusMessage !== null) throw new Error("status message");
    if (input.aborted()) throw new Error("aborted");
    input.setTimeout(30000);
    const closed = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const markClosed = closed.clone();
    const inputClose = input.onClose(move((): void => { markClosed.value.store(true); }));
    const abort = input.onAborted((): void => { throw new Error("unexpected abort"); });
    const error = input.onError((e: Error): void => { throw new Error(e.message); });
    const timer = input.onTimeout((): void => { throw new Error("unexpected read timeout"); });
    let size: uint32 = 0;
    while (true) {
        const chunk = await input.read();
        if (chunk === null) break;
        for (const byte of chunk) {
            if (uint32(byte) !== 97 + size) throw new Error("body");
            size += 1;
        }
    }
    if (size !== 3) throw new Error("read size");
    if (!input.complete()) throw new Error("complete");
    await input.finished();
    responseHeaders(output);
    const writeFailure = output.onError((e: Error): void => { throw new Error(e.message); });
    const writeTimer = output.onTimeout((): void => { throw new Error("unexpected write timeout"); });
    const finished = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const markFinished = finished.clone();
    const onFinish = output.onFinish(move((): void => { markFinished.value.store(true); }));
    const onClose = output.onClose(move((): void => {
        if (!finished.value.load()) throw new Error("closed before finish");
    }));
    output.writeHead(201);
    if (output.statusCode() !== 201 || !output.headersSent()) throw new Error("head");
    const first: uint8[] = [104, 105];
    await output.write(move(first));
    if (output.writableEnded()) throw new Error("early end");
    const last: uint8[] = [33];
    await output.end(move(last));
    if (!output.writableEnded()) throw new Error("ended");
    await output.finished();
    input.close();
    if (!closed.value.load()) throw new Error("input not closed");
    inputClose.close();
    onFinish.close();
    onClose.close();
    abort.close();
    error.close();
    timer.close();
    writeFailure.close();
    writeTimer.close();
}

async function headRoute(input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> {
    if ((input.url ?? "") !== "/head") throw new Error("path");
    let hints = new Headers();
    hints.setValues("link", ["</a>; rel=preload"]);
    output.writeEarlyHints(hints);
    let headers = new Headers();
    headers.setValues("x-head", ["ok"]);
    output.writeHead(203, headers);
    if (output.statusCode() !== 203 || !output.headersSent()) throw new Error("head");
    await output.end("done");
    if (!output.writableEnded()) throw new Error("ended");
}

async function flushRoute(input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> {
    if ((input.url ?? "") !== "/flush") throw new Error("path");
    output.setHeader("x-flush", "1");
    if (output.headersSent()) throw new Error("pre flush");
    output.flushHeaders();
    if (!output.headersSent()) throw new Error("flush");
    await output.end("ok");
}

async function valuesRoute(input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> {
    if ((input.method ?? "") !== "POST") throw new Error("method");
    let total: uint32 = 0;
    for await (const chunk of input.values()) {
        if (chunk.len() === 0) throw new Error("empty chunk");
        total += chunk.len();
    }
    if (total !== 3) throw new Error("values size");
    if (!input.complete()) throw new Error("complete");
    await input.finished();
    await output.end("v");
}

async function checkContinue(input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> {
    if ((input.url ?? "") !== "/continue") throw new Error("path");
    output.writeContinue();
    const body = await text(move(input));
    if (body !== "hi") throw new Error("body");
    output.setStatusCode(204);
    await output.end();
}

async function checkExpectation(input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> {
    if ((input.url ?? "") !== "/expect") throw new Error("path");
    output.writeHead(417);
    await output.end("no");
}

async function upgrade(input: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>): Task<void> {
    if ((input.method ?? "") !== "GET" || (input.url ?? "") !== "/up") throw new Error("upgrade");
    if (head.len() !== 0) throw new Error("head");
    await socket.write("HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: test\r\n\r\n");
    await socket.end();
}

async function connectRoute(input: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>): Task<void> {
    if ((input.method ?? "") !== "CONNECT") throw new Error("method");
    if ((input.url ?? "") !== "127.0.0.1:80") throw new Error("target");
    if (head.len() !== 0) throw new Error("head");
    await socket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
    await socket.end();
}

async function exchange(port: uint32, path: string, method: string, body: string, expected: uint32): Task<string> {
    let options = new RequestOptions("127.0.0.1", port);
    options.path = path;
    options.method = method;
    const client = request(options);
    await client.end(body);
    const reply = await client.response();
    const code = reply.statusCode ?? 0;
    if (code !== expected) throw new Error("status");
    const status = reply.statusMessage ?? "";
    if (status === "") throw new Error("status text");
    if (expected === 201 && status !== "Created") throw new Error("created");
    if (reply.httpVersion !== "1.1") throw new Error("client version");
    return await text(move(reply));
}

async function raw(port: uint32, wire: string): Task<string> {
    const socket = await connect(port, "127.0.0.1");
    await socket.write(wire);
    return await text(move(socket));
}

function responseHeaders(output: ServerResponse): void {
    output.setStatusCode(201);
    if (output.statusCode() !== 201) throw new Error("code");
    output.setHeader("x-one", "yes");
    if ((output.getHeader("x-one") ?? "") !== "yes") throw new Error("header");
    output.setHeaderValues("x-list", ["a", "b"]);
    if (output.getHeaderValues("x-list").len() !== 2) throw new Error("values");
    output.appendHeader("x-list", "c");
    if (output.getHeaderValues("x-list").len() !== 3) throw new Error("append");
    output.removeHeader("x-one");
    if (output.getHeader("x-one") !== null) throw new Error("remove");
    output.setTimeout(30000);
    if (output.headersSent() || output.writableEnded()) throw new Error("initial");
}

function timeoutsAndLimits(server: Server): void {
    server.setKeepAliveTimeout(5000);
    if (server.keepAliveTimeout() !== 5000) throw new Error("keep alive");
    server.setHeadersTimeout(30000);
    if (server.headersTimeout() !== 30000) throw new Error("headers timeout");
    server.setRequestTimeout(30000);
    if (server.requestTimeout() !== 30000) throw new Error("request timeout");
    server.setTimeout(10000);
    if (server.timeout() !== 10000) throw new Error("timeout");
    server.setMaxHeadersCount(100);
    if (server.maxHeadersCount() !== 100) throw new Error("max headers");
    server.setMaxRequestsPerSocket(10);
    if (server.maxRequestsPerSocket() !== 10) throw new Error("max requests");
}

async function requests(port: uint32): Task<void> {
    const bytes = await exchange(port, "/bytes", "POST", "abc", 201);
    if (bytes !== "hi!") throw new Error("bytes");
    const headBody = await exchange(port, "/head", "GET", "", 203);
    if (headBody !== "done") throw new Error("head body");
    const flushBody = await exchange(port, "/flush", "GET", "", 200);
    if (flushBody !== "ok") throw new Error("flush body");
    const valuesBody = await exchange(port, "/values", "POST", "xyz", 200);
    if (valuesBody !== "v") throw new Error("values body");
}

export async function main(): Task<void> {
    const server = createServer(new ServerOptions(), handle);
    const started = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const stopped = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const start = started.clone();
    const stop = stopped.clone();
    const listening = server.onListening(move((): void => { start.value.store(true); }));
    const serverClose = server.onClose(move((): void => { stop.value.store(true); }));
    const fault = server.onError((e: Error): void => { throw new Error(e.message); });
    const clientFault = server.onClientError((e: Error, socket: Duplex): void => {
        socket.close();
        throw new Error(e.message);
    });
    const timer = server.onTimeout((socket: Duplex): void => { throw new Error("timeout"); });
    if (server.address() !== null) throw new Error("pre address");
    const checkCont = server.onCheckContinue(checkContinue);
    const checkExp = server.onCheckExpectation(checkExpectation);
    const upgradeSub = server.onUpgrade(upgrade);
    const connectSub = server.onConnect(connectRoute);
    timeoutsAndLimits(server);
    const address = await server.listen(0, "127.0.0.1");
    if (address.port === 0) throw new Error("port");
    if (!started.value.load() || server.address() === null) throw new Error("address");
    listening.close();
    await requests(address.port);
    const cont = await raw(address.port, "POST /continue HTTP/1.1\r\nHost: 127.0.0.1\r\nExpect: 100-continue\r\nContent-Length: 2\r\nConnection: close\r\n\r\nhi");
    if (!cont.startsWith("HTTP/1.1 100 Continue")) throw new Error("continue");
    const exp = await raw(address.port, "POST /expect HTTP/1.1\r\nHost: 127.0.0.1\r\nExpect: 200-ok\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
    if (!exp.startsWith("HTTP/1.1 417 Expectation Failed")) throw new Error("expectation");
    const upReply = await raw(address.port, "GET /up HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: Upgrade\r\nUpgrade: test\r\n\r\n");
    if (!upReply.startsWith("HTTP/1.1 101 Switching Protocols")) throw new Error("upgrade reply");
    const connReply = await raw(address.port, "CONNECT 127.0.0.1:80 HTTP/1.1\r\nHost: 127.0.0.1:80\r\n\r\n");
    if (!connReply.startsWith("HTTP/1.1 200 Connection Established")) throw new Error("connect reply");
    checkCont.close(); checkExp.close(); upgradeSub.close(); connectSub.close();
    if (!cont.contains("204 No Content")) throw new Error("after continue");
    const spare = createServer(new ServerOptions());
    const spareAddress = await spare.listen(0, "127.0.0.1");
    if (spareAddress.port === 0) throw new Error("spare");
    await spare.close();
    server.closeIdleConnections();
    server.closeAllConnections();
    if (server.address() === null) throw new Error("idle address");
    await server.close();
    if (server.address() !== null) throw new Error("post address");
    if (!stopped.value.load()) throw new Error("close event");
    serverClose.close();
    timer.close();
    fault.close();
    clientFault.close();
    stdout().write("net http-server ok\n");
}
