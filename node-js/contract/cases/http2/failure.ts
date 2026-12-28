import { startsWith } from "common:text";
import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { createServer, connect, Server, ClientHttp2Session, ServerHttp2Session, ServerHttp2Stream, ServerOptions, ClientSessionOptions, ClientSessionRequestOptions, Settings } from "node:http2";
import { Headers } from "node:http";
import { stdout } from "node:process";

async function fail(stream: owned<ServerHttp2Stream>, headers: owned<Headers>): Task<void> {
    throw new Error("handler failed");
}

function rejectCall(stream: owned<ServerHttp2Stream>, headers: owned<Headers>): Task<void> {
    throw new Error("handler failed");
}

function rejectSession(session: owned<ServerHttp2Session>): Task<void> {
    throw new Error("handler failed");
}

async function succeed(stream: owned<ServerHttp2Stream>, headers: owned<Headers>): Task<void> {
    let bad = new Headers();
    bad.set(":path", "/");
    try { stream.respond(bad, true); throw new Error("response accepted path"); }
    catch (error) { if (!error.message.startsWith("ERR_HTTP2_INVALID_PSEUDOHEADER:")) throw move(error); }
    let response = new Headers();
    response.set(":status", "204");
    stream.respond(response, true);
}

async function invalidSettings(server: Server): Task<void> {
    let clientSettings = new Settings();
    clientSettings.maxFrameSize = 12;
    let clientOptions = new ClientSessionOptions();
    clientOptions.settings = move(clientSettings);
    let rejected: uint32 = 0;
    const listen = server.listen(65536);
    try { await move(listen); }
    catch (error) { if (error.message.startsWith("ERR_SOCKET_BAD_PORT:")) rejected += 1; else throw move(error); }
    const open = connect("http://127.0.0.1:1", clientOptions);
    try { await move(open); }
    catch (error) { if (error.message.startsWith("ERR_HTTP2_INVALID_SETTING_VALUE:")) rejected += 1; else throw move(error); }
    if (rejected !== 2) throw new Error("expected validation at await");
}

async function invalidHeaders(session: ClientHttp2Session): Task<void> {
    let invalid = new Headers();
    invalid.set(":other", "x");
    try { session.request(invalid); throw new Error("accepted unknown pseudo-header"); }
    catch (error) { if (!error.message.startsWith("ERR_HTTP2_INVALID_PSEUDOHEADER:")) throw move(error); }
    let paths = new Headers();
    paths.set(":path", "/");
    paths.append(":path", "/other");
    try { session.request(paths); throw new Error("accepted duplicate paths"); }
    catch (error) { if (!error.message.startsWith("ERR_HTTP2_HEADER_SINGLE_VALUE:")) throw move(error); }
    let wrong = new Headers();
    wrong.set(":status", "200");
    const incorrect = session.request(wrong);
    try { await incorrect.responseHeaders(); throw new Error("accepted request status"); }
    catch (error) { if (!error.message.startsWith("ERR_HTTP2_STREAM_ERROR:")) throw move(error); }
}

async function streamRecovery(
    server: owned<Server>, session: owned<ClientHttp2Session>,
    headers: owned<Headers>, errors: owned<Rc<Atomic<uint32>>>
): Task<Server> {
    const early = server.onStream(rejectCall);
    const second = session.request(headers);
    let failed = false;
    try { await second.responseHeaders(); }
    catch (error) { failed = true; }
    if (!failed || errors.value.load() !== 2) throw new Error("synchronous stream failure");
    early.close();
    const reset = server.onStream(async (stream: owned<ServerHttp2Stream>, request: owned<Headers>): Task<void> => {
        stream.onError((error: Error): void => {
            if (!error.message.startsWith("ERR_HTTP2_STREAM_ERROR:")) throw new Error(error.message);
        });
        stream.closeWithCode(2);
    });
    const interrupted = session.request(headers);
    try {
        const unexpected = await interrupted.responseHeaders();
        throw new Error("missing stream reset");
    } catch (error) {
        if (!error.message.startsWith("ERR_HTTP2_STREAM_ERROR:")) throw move(error);
    }
    reset.close();
    const good = server.onStream(succeed);
    let options = new ClientSessionRequestOptions();
    options.timeout = 2000;
    options.exclusive = false;
    const next = session.request(headers, options);
    const response = await next.responseHeaders();
    const status = response.get(":status");
    if (status === null || status !== "204" || errors.value.load() !== 2) throw new Error("not recovered");
    const end = await next.read();
    if (end !== null) throw new Error("nonempty");
    await session.close();
    good.close();
    return move(server);
}

async function sessionFailures(
    server: owned<Server>, authority: string, errors: owned<Rc<Atomic<uint32>>>
): Task<Server> {
    const failure = server.onSession(async (session: owned<ServerHttp2Session>): Task<void> => {
        throw new Error("handler failed");
    });
    try {
        const aborted = await connect(authority);
        await aborted.close();
    } catch (error) {
        if (!error.message.startsWith("ERR_STREAM_PREMATURE_CLOSE:") && !error.message.startsWith("ECONNRESET:")) throw move(error);
    }
    if (errors.value.load() !== 3) throw new Error("session failure not delivered");
    failure.close();
    const synchronous = server.onSession(rejectSession);
    try {
        const aborted = await connect(authority);
        await aborted.close();
    } catch (error) {
        if (!error.message.startsWith("ERR_STREAM_PREMATURE_CLOSE:") && !error.message.startsWith("ECONNRESET:")) throw move(error);
    }
    if (errors.value.load() !== 4) throw new Error("session callback failure not delivered");
    synchronous.close();
    return move(server);
}

export async function main(): Task<void> {
    let settings = new Settings();
    settings.maxFrameSize = 12;
    let config = new ServerOptions();
    config.settings = move(settings);
    try {
        const bad = createServer(config);
    } catch (error) {
        if (error.message.startsWith("ERR_HTTP2_INVALID_SETTING_VALUE")) stdout().write("settings\n");
    }
    const server = createServer();
    await invalidSettings(server);
    const errors = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const target = errors.clone();
    const monitor = server.onError(move((error: Error): void => {
        if (error.message === "handler failed") target.value.store(target.value.load() + 1);
    }));
    const listener = server.onStream(fail);
    const address = await server.listen(0, "127.0.0.1");
    const authority = `http://127.0.0.1:${address.port}`;
    const session = await connect(authority);
    let headers = new Headers();
    headers.set(":method", "GET");
    await invalidHeaders(session);
    const first = session.request(headers);
    if (first.destroyed()) throw new Error("new stream destroyed");
    try {
        const result = await first.responseHeaders();
    } catch {
        stdout().write("closed\n");
    }
    listener.close();
    const recovered = await streamRecovery(move(server), move(session), move(headers), errors.clone());
    const checked = await sessionFailures(move(recovered), authority, move(errors));
    monitor.close();
    await checked.close();
    try {
        const refused = await connect(authority);
        refused.destroy();
    } catch (error) {
        if (error.message.startsWith("ECONNREFUSED")) stdout().write("refused\n");
    }
}
