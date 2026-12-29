import { startsWith } from "common:text";
import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { createServer, connect, Socket } from "node:net";
import { EventEmitter, once } from "node:events";
import { text } from "node:stream/consumers";
import { createServer as httpServer, IncomingMessage, ServerResponse, RequestOptions, get } from "node:http";
import { setImmediate as turn, setTimeout as wait } from "node:timers/promises";
import { stdout } from "node:process";

async function observe(task: owned<Task<void>>, done: owned<Rc<Atomic<boolean>>>): Task<void> {
    await move(task);
    done.value.store(true);
}

async function drainTcp(): Task<void> {
    const server = createServer();
    server.onConnection(async (socket: owned<Socket>): Task<void> => {
        await socket.write("a");
        if ((await socket.read()) === null) throw new Error("missing request");
        await socket.end("b");
    });
    const address = await server.listen(0, "127.0.0.1");
    const client = await connect(address.port, "127.0.0.1");
    if (((await client.readText()) ?? "") !== "a") throw new Error("first byte");
    const closing = server.close();
    const done = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const waiting = observe(server.closed(), done.clone());
    await wait(5);
    const early = done.value.load();
    await client.write("resume");
    if (((await client.readText()) ?? "") !== "b") throw new Error("last byte");
    await client.end();
    await move(waiting);
    await move(closing);
    if (early) throw new Error("TCP close before drain");
}

async function drainHttp(): Task<void> {
    const gate = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const resume = gate.clone();
    const server = httpServer(move(async (input: owned<IncomingMessage>, output: owned<ServerResponse>): Task<void> => {
        const paused = once(resume.value, "resume");
        await output.write("first");
        await move(paused);
        await output.end("last");
    }));
    const address = await server.listen(0, "127.0.0.1");
    const client = get(new RequestOptions("127.0.0.1", address.port));
    const response = await client.response();
    const closing = server.close();
    const done = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const waiting = observe(server.closed(), done.clone());
    await wait(5);
    const early = done.value.load();
    gate.value.emit("resume", "finish");
    if ((await text(move(response))) !== "firstlast") throw new Error("incomplete reply");
    await move(waiting);
    await move(closing);
    if (early) throw new Error("HTTP close before drain");
}

async function reopen(named: boolean): Task<void> {
    const tcp = createServer();
    const http = httpServer();
    for (let i = 0; i < 2; i += 1) {
        await turn();
        if (named) await tcp.listen(0, "127.0.0.1");
        else await tcp.listen(0);
        const stopped = tcp.closed();
        await tcp.close();
        await move(stopped);
        if (tcp.address() !== null) throw new Error("TCP listener still open");

        await turn();
        if (named) await http.listen(0, "127.0.0.1");
        else await http.listen(0);
        const finished = http.closed();
        await http.close();
        await move(finished);
        if (http.address() !== null) throw new Error("HTTP listener still open");
    }
}

async function checkBusyPort(port: uint32): Task<void> {
    const other = createServer();
    const count = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const seen = count.clone();
    const listener = other.onError(move((error: Error): void => {
        if (error.message.startsWith("EADDRINUSE:")) seen.value.store(seen.value.load() + 1);
    }));
    try {
        await other.listen(port, "127.0.0.1");
        throw new Error("duplicate bind succeeded");
    } catch (error) {
        if (!error.message.startsWith("EADDRINUSE:")) throw move(error);
    }
    listener.close();
    if (count.value.load() !== 1) throw new Error("bind listener count");
}

export async function main(): Task<void> {
    await reopen(false);
    await reopen(true);
    await drainTcp();
    await drainHttp();
    const server = createServer();
    await server.closed();
    const address = await server.listen(0, "127.0.0.1");
    await checkBusyPort(address.port);
    const done = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const first = observe(server.closed(), done.clone());
    const second = server.closed();
    await wait(5);
    if (done.value.load() || server.address() === null) throw new Error("wait ended early");
    await server.close();
    await move(second);
    await move(first);
    await server.closed();
    if (!done.value.load()) throw new Error("independent waits");

    const http = httpServer();
    await http.closed();
    await http.listen(0, "127.0.0.1");
    const closed = http.closed();
    const other = http.closed();
    await http.close();
    await move(other);
    await move(closed);
    await http.closed();
    stdout().write("closed\n");
}
