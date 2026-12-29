import { startsWith } from "common:text";
import { Rc } from "common:rc";
import { EventEmitter, once } from "node:events";
import { stdout } from "node:process";
import {
    BlockList,
    ConnectOptions,
    ServerOptions,
    Socket,
    SocketAddress,
    connectPath,
    createServer,
    getDefaultAutoSelectFamily,
    getDefaultAutoSelectFamilyAttemptTimeout,
    setDefaultAutoSelectFamily,
    setDefaultAutoSelectFamilyAttemptTimeout,
    connect
} from "node:net";

function check(ok: boolean, what: string): void {
    if (!ok) throw new Error(what);
}

async function echo(socket: owned<Socket>): Task<void> {
    const data = await socket.read();
    if (data === null) throw new Error("empty request");
    await socket.end(move(data));
}
function defaults(): void {
    let list = new BlockList();
    list.addAddress("127.0.0.10", "ipv4");
    list.addRange("127.0.0.20", "127.0.0.30");
    let inside = new SocketAddress("127.0.0.25", "ipv4", 0, 0); let outside = new SocketAddress("127.0.0.40", "ipv4", 0, 0); let exact = new SocketAddress("127.0.0.10", "ipv4", 80, 0);
    check(list.check(inside, "ipv4"), "block range"); check(!list.check(outside, "ipv4"), "block outside"); check(list.check(exact, "ipv4"), "block address");

    const oldFamily = getDefaultAutoSelectFamily();
    const oldAttempt = getDefaultAutoSelectFamilyAttemptTimeout();
    try {
        setDefaultAutoSelectFamily(!oldFamily);
        check(getDefaultAutoSelectFamily() === !oldFamily, "auto family");
        setDefaultAutoSelectFamilyAttemptTimeout(250);
        check(getDefaultAutoSelectFamilyAttemptTimeout() === 250, "auto timeout");
    } finally {
        setDefaultAutoSelectFamily(oldFamily); setDefaultAutoSelectFamilyAttemptTimeout(oldAttempt);
    }
    check(getDefaultAutoSelectFamily() === oldFamily, "restored family"); check(getDefaultAutoSelectFamilyAttemptTimeout() === oldAttempt, "restored timeout");
}

async function exchange(port: uint32): Task<void> {
    const client = await connect(port, "127.0.0.1");
    const connected = client.onConnect(async (): Task<void> => { throw new Error("second connection"); });
    const drain = client.onDrain(async (): Task<void> => { throw new Error("drain on short write"); });
    const timeout = client.onTimeout(async (): Task<void> => { throw new Error("unexpected timeout"); });
    const failure = client.onError((error: Error): void => { throw new Error(error.message); });
    client.setTimeout(0);
    check(client.isConnected() && !client.isDestroyed(), "connected");
    const remote = client.remoteAddress();
    if (remote === null || remote.port !== port) throw new Error("peer address");
    const local = client.localAddress();
    if (local === null || local.address !== "127.0.0.1") throw new Error("local address");
    client.unref();
    client.ref();
    client.setNoDelay(true);
    client.setKeepAlive(true, 1);
    client.pause();
    client.resume();
    await client.write("hello");
    const hello = await client.readText();
    check((hello ?? "") === "hello", "readText");
    check(client.bytesRead() === 5 && client.bytesWritten() === 5, "traffic");
    connected.close();
    drain.close();
    timeout.close();
    failure.close();
    client.close();
    check(client.isDestroyed() && !client.isConnected(), "disconnected");
}

async function halfClose(port: uint32): Task<void> {
    const closer = await connect(new ConnectOptions("127.0.0.1", port));
    const closed = new Rc<EventEmitter<boolean>>(new EventEmitter<boolean>());
    const done = once(closed.value, "close");
    const mark = closed.clone();
    const subscription = closer.onClose(move((hadError: boolean): void => {
        mark.value.emit("close", hadError);
    }));
    await closer.end("bye");
    const reply = await closer.readText();
    check((reply ?? "") === "bye", "end text");
    const tail = await closer.readText();
    check(tail === null, "end of input");
    await closer.finished();
    check(!await move(done), "socket close");
    await closer.finished();
    subscription.close();
    closer.close();
}

async function binary(port: uint32): Task<void> {
    const client = await connect(port, "127.0.0.1");
    const bytes: uint8[] = [65, 66];
    await client.write(move(bytes));
    let count: uint32 = 0;
    for await (const chunk of client.values()) {
        for (const byte of chunk) {
            check(uint32(byte) === 65 + count, "binary byte");
            count += 1;
        }
    }
    check(count === 2, "binary length");
    client.close();
}

async function reset(): Task<void> {
    const server = createServer(new ServerOptions());
    const accepted = new Rc<EventEmitter<boolean>>(new EventEmitter<boolean>());
    const mark = accepted.clone();
    const ready = once(accepted.value, "ready");
    const accept = server.onConnection(move(async (socket: owned<Socket>): Task<void> => {
        try {
            const pending = socket.read();
            mark.value.emit("ready", true);
            if (await move(pending) !== null) throw new Error("unexpected data");
        }
        catch (error) { if (!error.message.startsWith("ECONNRESET")) throw move(error); }
        socket.close();
    }));
    const address = await server.listen(0, "127.0.0.1");
    const client = await connect(address.port, "127.0.0.1");
    check(await move(ready), "connection missing");
    client.resetAndDestroy();
    check(client.isDestroyed(), "reset");
    await server.close();
    accept.close();
}

async function localPath(): Task<void> {
    const server = createServer(echo);
    await server.listenPath("echo.sock");
    const endpoint = server.address();
    if (endpoint === null || endpoint.address !== "echo.sock" || endpoint.family !== "" || endpoint.port !== 0) {
        throw new Error("local socket address");
    }
    const first = await connectPath("echo.sock");
    if (first.remoteAddress() !== null || first.localAddress() !== null) throw new Error("unexpected TCP fields");
    try { first.resetAndDestroy(); throw new Error("socket path accepted reset"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_HANDLE_TYPE:")) throw move(error); }
    check(!first.isDestroyed(), "reset destroyed local socket");
    await first.write("path");
    const text = await first.readText();
    check((text ?? "") === "path", "local path");
    first.close();
    const second = await connectPath("echo.sock");
    await second.write("alias");
    const back = await second.readText();
    check((back ?? "") === "alias", "connection path");
    second.close();
    await server.close();
}

export async function main(): Task<void> {
    defaults();
    const server = createServer(new ServerOptions(), echo);
    const listening = server.onListening((): void => { stdout().write("listening\n"); });
    const closing = server.onClose((): void => { stdout().write("closed\n"); });
    const failed = server.onError((error: Error): void => { throw new Error(error.message); });
    const addr = await server.listen(0, "127.0.0.1");
    check(server.address() !== null && addr.port !== 0, "address");
    server.setMaxConnections(7);
    check(server.maxConnections() === 7, "max connections");
    const idle = await server.getConnections();
    check(idle === 0, "idle connections");
    await exchange(addr.port);
    await halfClose(addr.port);
    await binary(addr.port);
    await server.close();
    closing.close();
    listening.close();
    failed.close();
    await reset();
    await localPath();
    stdout().write("net connections ok\n");
}
