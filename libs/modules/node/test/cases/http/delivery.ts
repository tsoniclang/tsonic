import { startsWith } from "common:text";
import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { createServer, Headers, IncomingMessage, ServerResponse, request, RequestOptions, ServerOptions } from "node:http";
import { EventEmitter, once } from "node:events";
import { stdout } from "node:process";
import { text } from "node:stream/consumers";

async function serve(input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> {
    if ((input.url ?? "") === "/empty") {
        output.setStatusCode(204);
        await output.end();
        return;
    }
    let hints = new Headers();
    hints.set("link", "</font>; rel=preload");
    output.writeEarlyHints(hints);
    let fields = new Headers();
    fields.setValues("x-values", ["a", "b"]);
    output.writeHead(200, fields);
    try { output.setHeader("late", "value"); throw new Error("accepted late mutation"); }
    catch (error) { if (!error.message.startsWith("ERR_HTTP_HEADERS_SENT:")) throw move(error); }
    await output.end("ok");
}

async function unexpected(response: owned<IncomingMessage>): Task<void> {
    throw new Error("removed callback");
}

async function afterFinish(port: uint32, operation: string): Task<void> {
    let options = new RequestOptions("127.0.0.1", port);
    options.path = "/empty";
    const client = request(options);
    client.setHeader("Connection", "close");
    const events = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const closed = once(events.value, "closed");
    const post = events.clone();
    client.onClose(move((): void => { post.value.emit("closed", "ok"); }));
    await client.end();
    await move(closed);
    if (operation === "close") client.close();
    if (operation === "abort") client.abort();

    const delivered = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const called = delivered.clone();
    client.onResponse(move(async (value: owned<IncomingMessage>): Task<void> => {
        called.value.store(true);
        if ((value.statusCode ?? 0) !== 204) throw new Error("late status");
    }));
    if (delivered.value.load() !== (operation === "natural")) throw new Error("handler after " + operation);
    if (operation === "natural") {
        const response = await client.response();
        if ((response.statusCode ?? 0) !== 204) throw new Error("saved status");
    } else {
        try { await client.response(); throw new Error("reply after " + operation); }
        catch (error) { if (!error.message.startsWith("ERR_STREAM_PREMATURE_CLOSE:")) throw move(error); }
    }
}

export async function main(): Task<void> {
    let config = new ServerOptions();
    config.maxHeadersCount = 12;
    config.maxRequestsPerSocket = 8;
    const server = createServer(config, serve);
    const address = await server.listen(0, "127.0.0.1");
    try { await server.listen(0, "127.0.0.1"); throw new Error("duplicate listen"); }
    catch (error) { if (!error.message.startsWith("ERR_SERVER_ALREADY_LISTEN:")) throw move(error); }
    const client = request(new RequestOptions("127.0.0.1", address.port));
    const early = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const seen = early.clone();
    client.onInformation(move((status: uint32, headers: owned<Headers>): void => {
        seen.value.store(status === 103 && (headers.get("link") ?? "") === "</font>; rel=preload");
    }));
    const first = client.onResponse(unexpected);
    const next = client.onResponse(unexpected);
    next.close();
    first.close();
    const events = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const dispatch = events.downgrade();
    client.onResponse(move(async (input: owned<IncomingMessage>): Task<void> => {
        const live = dispatch.upgrade();
        if (live !== null) live.value.emit("remove", "second");
    }));
    const unexpectedCall = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const called = unexpectedCall.clone();
    const second = client.onResponse(move(async (input: owned<IncomingMessage>): Task<void> => {
        called.value.store(true);
    }));
    const removed = once(events.value, "removed");
    const post = events.downgrade();
    events.value.once("remove", move((label: string): void => {
        second.close();
        const live = post.upgrade();
        if (live !== null) live.value.emit("removed", label);
    }));
    const pending = client.response();
    await client.end();
    const response = await move(pending);
    if ((await move(removed)) !== "second" || unexpectedCall.value.load()) throw new Error("removed during delivery");
    if (!early.value.load()) throw new Error("missing 103");
    const delivered = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const received = delivered.clone();
    const late = client.onResponse(move(async (value: owned<IncomingMessage>): Task<void> => {
        received.value.store((value.statusCode ?? 0) === 200);
    }));
    if (!delivered.value.load()) throw new Error("late response");
    late.close();
    const values = response.headers.getValues("X-Values");
    if (values.len() !== 2 || values[0] !== "a" || values[1] !== "b") throw new Error("fields");
    if ((await text(move(response))) !== "ok") throw new Error("body");
    for (const mode of ["natural", "close", "abort"]) await afterFinish(address.port, mode);
    await server.close();
    await server.close();
    stdout().write("delivery ok\n");
}
