import { startsWith } from "common:text";
import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { createServer, connect, ServerHttp2Session, ClientSessionOptions, ServerOptions, Settings } from "node:http2";
import { EventEmitter, once } from "node:events";
import { stdout } from "node:process";

function fault(error: Error): void { throw new Error(error.message); }
function timeout(): void { throw new Error("unexpected timeout"); }
function notice(): void { stdout().write("session\n"); }
function listening(): void { stdout().write("listening\n"); }
function closed(): void { stdout().write("closed\n"); }

async function serve(session: owned<ServerHttp2Session>): Task<void> {
    const changed = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const received = changed.clone();
    session.onSettings(move((settings: owned<Settings>): void => {
        if ((settings.maxConcurrentStreams ?? 0) !== 9) throw new Error("settings event");
        received.value.store(true);
    }));
    session.setTimeout(0);
    session.onError(fault);
    session.onTimeout(timeout);
    const gone = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const mark = gone.clone();
    session.onClose(move((): void => { mark.value.store(true); }));
    const removed = session.onGoaway((code: uint32, last: uint32, data: owned<uint8[]>): void => {
        throw new Error("removed goaway");
    });
    removed.close();
    await session.ping();
    const payload: uint8[] = [1, 2, 3, 4, 5, 6, 7, 8];
    await session.ping(move(payload));
    if (!changed.value.load() || !removed.isClosed()) throw new Error("settings subscription");
    if ((session.settings().maxConcurrentStreams ?? 0) !== 17) throw new Error("server local");
    if ((session.remoteSettings().maxConcurrentStreams ?? 0) !== 9) throw new Error("server peer");
    await session.close();
    if (!gone.value.load()) throw new Error("session close");
}

async function exchange(authority: string): Task<void> {
    let options = new ClientSessionOptions();
    let settings = new Settings();
    settings.maxConcurrentStreams = 9;
    options.settings = move(settings);
    const client = await connect(authority, options);
    const signal = new Rc<EventEmitter<string>>(new EventEmitter<string>());
    const link = signal.downgrade();
    client.setTimeout(0);
    client.onError(fault);
    client.onTimeout(timeout);
    client.onSettings((update: owned<Settings>): void => { throw new Error("second settings"); });
    const goaway = new Rc<Atomic<boolean>>(new Atomic<boolean>(false));
    const seen = goaway.clone();
    client.onGoaway(move((code: uint32, last: uint32, bytes: owned<uint8[]>): void => {
        if (code !== 0 || last !== 0 || bytes.len() !== 0) throw new Error("goaway");
        seen.value.store(true);
    }));
    client.onClose(move((): void => {
        const live = link.upgrade();
        if (live !== null) live.value.emit("end", "closed");
    }));
    if ((client.remoteSettings().maxConcurrentStreams ?? 0) !== 17) throw new Error("client peer");
    const stopped = once(signal.value, "end");
    await client.ping();
    if ((client.settings().maxConcurrentStreams ?? 0) !== 9) throw new Error("client local");
    const state = await move(stopped);
    if (state !== "closed" || !goaway.value.load()) throw new Error("client close");
}

async function observe(session: owned<ServerHttp2Session>): Task<void> {
    notice();
}

async function plain(): Task<void> {
    let config = new ServerOptions();
    let settings = new Settings();
    settings.maxConcurrentStreams = 17;
    config.settings = move(settings);
    const server = createServer(config, serve);
    server.onListening(listening);
    server.onSessionError(fault);
    server.onError(fault);
    server.onTimeout(timeout);
    server.onClose(closed);
    server.onSession(observe);
    server.setTimeout(0);
    const bound = await server.listen(0, "127.0.0.1");
    const address = server.address();
    if (address === null || address.port !== bound.port || address.address !== "127.0.0.1") throw new Error("address");
    await exchange(`http://127.0.0.1:${bound.port}`);
    await server.close();
}

export async function main(): Task<void> {
    const excluded = connect("https://127.0.0.1:1");
    try { await move(excluded); throw new Error("secure transport accepted"); }
    catch (error) { if (!error.message.startsWith("ERR_TLS_UNAVAILABLE:")) throw move(error); }
    const invalid = connect("invalid");
    try { await move(invalid); throw new Error("malformed authority"); }
    catch (error) { if (!error.message.startsWith("ERR_INVALID_URL:")) throw move(error); }
    await plain();
    const signal = new Rc<EventEmitter<boolean>>(new EventEmitter<boolean>());
    const done = once(signal.value, "destroyed");
    const post = signal.clone();
    const server = createServer(move(async (session: owned<ServerHttp2Session>): Task<void> => {
        const complete = post.clone();
        await session.ping();
        stdout().write("destroy\n");
        session.destroy();
        complete.value.emit("destroyed", true);
    }));
    const bound = await server.listen(0, "127.0.0.1");
    const client = await connect(`http://127.0.0.1:${bound.port}`);
    await move(done);
    await server.close();
    client.destroy();
    stdout().write("done\n");
}
