import { toBytes } from "common:text";
import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import {
    Agent,
    AgentOptions,
    Headers,
    IncomingMessage,
    RequestOptions,
    ServerResponse,
    createServer,
    get,
    request
} from "node:http";
import { Duplex } from "node:stream";
import { EventEmitter, once } from "node:events";
import { text } from "node:stream/consumers";
import { stdout } from "node:process";

async function respond(input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> {
    let body = "";
    while (true) {
        const part = await input.readText();
        if (part === null) break;
        body += part;
    }
    const path = input.url ?? "";
    if (path === "/post") {
        if (body !== "hihi") throw new Error("request bytes");
        if ((input.trailers().get("x-trailer") ?? "") !== "done") throw new Error("request trailers");
        if ((input.headers.get("x-replace") ?? "") !== "alpha, beta") throw new Error("request header");
    }
    if (path === "/info" && body !== "hi") throw new Error("100-continue bytes");
    await output.end("ok");
}

async function okBody(response: owned<IncomingMessage>): Task<void> {
    const body = await text(move(response));
    if (body !== "ok") throw new Error("response body");
}

async function switched(input: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>): Task<void> {
    if ((input.headers.get("upgrade") ?? "") !== "test" || head.len() !== 0) throw new Error("upgrade request");
    await socket.write("HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: test\r\n\r\n");
    await socket.end();
}

async function upgrade(port: uint32): Task<void> {
    const options = new RequestOptions("127.0.0.1", port);
    const client = request(options);
    client.setHeader("Connection", "Upgrade");
    client.setHeader("Upgrade", "test");
    const seen = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const signal = seen.clone();
    const done = once(seen.value, "up");
    client.onUpgrade(move(async (reply: owned<IncomingMessage>, socket: owned<Duplex>, data: owned<uint8[]>): Task<void> => {
        if ((reply.statusCode ?? 0) !== 101 || data.len() !== 0) throw new Error("upgrade response");
        socket.close();
        signal.value.emit("up", "done");
    }));
    await client.end();
    if (await move(done) !== "done") throw new Error("upgrade");
}

async function abort(port: uint32): Task<void> {
    const client = request(new RequestOptions("127.0.0.1", port));
    const closed = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const signal = closed.clone();
    const done = once(closed.value, "closed");
    const aborted = once(closed.value, "aborted");
    const mark = closed.clone();
    client.onAbort(move((): void => { mark.value.emit("aborted", "ok"); }));
    client.onClose(move((): void => { signal.value.emit("closed", "ok"); }));
    const response = client.response();
    client.abort();
    try {
        await move(response);
        throw new Error("aborted request produced response");
    } catch (error) {
        if (error.message !== "ECONNRESET: The request was aborted") throw move(error);
    }
    if (await move(done) !== "ok") throw new Error("missing close");
    if (await move(aborted) !== "ok") throw new Error("missing abort");
}

export async function main(): Task<void> {
    let agentOptions = new AgentOptions();
    agentOptions.keepAlive = true;
    agentOptions.keepAliveMsecs = uint32(1000);
    agentOptions.maxSockets = uint32(4);
    agentOptions.maxTotalSockets = uint32(4);
    agentOptions.maxFreeSockets = uint32(2);
    agentOptions.timeout = uint32(10000);
    if ((agentOptions.keepAliveMsecs ?? 0) !== 1000) throw new Error("keepAliveMsecs");
    if ((agentOptions.maxTotalSockets ?? 0) !== 4) throw new Error("maxTotalSockets");
    if ((agentOptions.maxFreeSockets ?? 0) !== 2) throw new Error("maxFreeSockets");
    if ((agentOptions.timeout ?? 0) !== 10000) throw new Error("agent timeout");
    const agent = new Agent(agentOptions);

    const server = createServer(respond);
    const address = await server.listen(0, "127.0.0.1");
    server.onUpgrade(switched);
    try {
        await withHeaders(address.port, agent);
        await callbacks(address.port);
        await upgrade(address.port);
        await abort(address.port);
    } finally {
        agent.destroy();
    }
    await server.close();
    stdout().write("net http-client ok\n");
}

async function withHeaders(port: uint32, agent: Agent): Task<void> {

    let headerSet = new Headers();
    const headerValues: string[] = ["alpha", "beta"];
    headerSet.setValues("x-multi", headerValues);
    if ((headerSet.get("x-multi") ?? "") !== "alpha, beta") throw new Error("headers setValues get");
    const stored = headerSet.getValues("x-multi");
    if (stored.len() !== 2 || stored[0] !== "alpha" || stored[1] !== "beta") throw new Error("headers values");

    let postOptions = new RequestOptions("127.0.0.1", port);
    postOptions.method = "POST";
    postOptions.path = "/post";
    postOptions.agent = agent.clone();
    const post = request(postOptions);
    post.setHeader("x-single", "one");
    if ((post.getHeader("x-single") ?? "") !== "one") throw new Error("getHeader");
    post.appendHeader("x-single", "two");
    const single = post.getHeaderValues("x-single");
    if (single.len() !== 2 || single[0] !== "one" || single[1] !== "two") throw new Error("getHeaderValues");
    post.setHeaderValues("x-replace", headerValues);
    const replace = post.getHeaderValues("x-replace");
    if (replace.len() !== 2 || replace[0] !== "alpha" || replace[1] !== "beta") throw new Error("setHeaderValues");
    post.setHeader("x-remove", "gone");
    post.removeHeader("x-remove");
    if (post.getHeader("x-remove") !== null) throw new Error("removeHeader");
    post.setNoDelay(true);
    post.setSocketKeepAlive(true, uint32(1000));
    post.setTimeout(uint32(10000));
    post.onTimeout(async (): Task<void> => { throw new Error("timeout"); });
    post.setHeader("Trailer", "X-Trailer");
    post.flushHeaders();
    let first = "hi".toBytes();
    await post.write(move(first));
    let trailers = new Headers();
    trailers.set("x-trailer", "done");
    post.addTrailers(trailers);
    let second = "hi".toBytes();
    await post.end(move(second));
    await post.finished();
    const postResponse = await post.response();
    await okBody(move(postResponse));

    let infoOptions = new RequestOptions("127.0.0.1", port);
    infoOptions.method = "POST";
    infoOptions.path = "/info";
    const infoReq = request(infoOptions);
    infoReq.setHeader("Expect", "100-continue");
    infoReq.setHeader("Content-Type", "text/plain");
    const informed = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const mark = informed.clone();
    infoReq.onInformation(move((code: uint32, headers: owned<Headers>): void => {
        mark.value.store(code === 100 && !headers.has("x-none"));
    }));
    let infoBody = "hi".toBytes();
    await infoReq.end(move(infoBody));
    const infoResponse = await infoReq.response();
    await okBody(move(infoResponse));

    if (!informed.value.load()) throw new Error("100-continue");
}

async function deliver(reply: owned<IncomingMessage>, signal: owned<Rc<EventEmitter<string>>>, tag: owned<string>): Task<void> {
    await okBody(move(reply));
    signal.value.emit("ready", tag);
}

function observe(signal: owned<Rc<EventEmitter<string>>>, tag: owned<string>): (reply: owned<IncomingMessage>) => Task<void> {
    return move((reply: owned<IncomingMessage>): Task<void> => {
        return deliver(move(reply), signal.clone(), tag.clone());
    });
}

async function callbacks(port: uint32): Task<void> {
    const options = new RequestOptions("127.0.0.1", port);
    const url = `http://127.0.0.1:${port}/`;
    const plain = request(url);
    await plain.end();
    await okBody(await plain.response());
    const simple = get(url);
    await okBody(await simple.response());

    const events = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const first = once(events.value, "ready");
    const fromOptions = request(options, observe(events.clone(), "options"));
    await fromOptions.end();
    if (await move(first) !== "options") throw new Error("request options");
    const second = once(events.value, "ready");
    const fromUrl = request(url, observe(events.clone(), "url"));
    await fromUrl.end();
    if (await move(second) !== "url") throw new Error("request url");
    const third = once(events.value, "ready");
    const getOptions = get(options, observe(events.clone(), "get options"));
    if (await move(third) !== "get options") throw new Error("get options");
    const fourth = once(events.value, "ready");
    const getUrl = get(url, observe(events.clone(), "get url"));
    if (await move(fourth) !== "get url") throw new Error("get url");
    const fifth = once(events.value, "ready");
    const direct = request(options);
    direct.onResponse(observe(events.clone(), "listener"));
    await direct.end();
    if (await move(fifth) !== "listener") throw new Error("response listener");
}
