import { guardSession } from "./session";
import { CloseWait } from "../net/closed";
import { ListenerHold } from "../events/transport";
import { EventSubscription } from "../events";
import { Headers, HeaderSnapshot } from "../http/headers";
import { AddressInfo } from "../net";
import { AddressFields, addressInfo, checkPort } from "../net/addresses";
import { ServerPlatform, ServerHandle as ServerRef, SessionPlatform, StreamPlatform, destroySession, destroyStream, setServerTimeout } from "./handles";
import {
    ClientSessionOptions,
    SecureServerOptions,
    ServerOptions,
    snapshot,
    SettingsSnapshot,
    validateClientSessionOptions
} from "./options";
import {
    ClientHttp2Session,
    ServerHttp2Session
} from "./sessions";
import {
    ServerHttp2Stream,
    headersFromNative
} from "./streams";
import type { SecureContext } from "../tls";

type ServerFields = {
    key: string,
    cert: string,
    ca: string | null,
    passphrase: string | null,
    minVersion: string | null,
    maxVersion: string | null
};
type ClientFields = {
    ca: string | null,
    cert: string | null,
    key: string | null,
    passphrase: string | null,
    rejectUnauthorized: boolean | null,
    servername: string | null,
    minVersion: string | null,
    maxVersion: string | null
};
declare function observeServer(source: ServerPlatform, task: owned<Task<void>>, onFailure: owned<(error: Error) => void>): void;
declare function createServerNode(
    settings: SettingsSnapshot | null,
    peerMaxConcurrentStreams: uint32 | null
): ServerPlatform;
declare function createSecureServerNode(
    fields: ServerFields,
    alpnProtocols: string[] | null,
    sniResolver: owned<((servername: string) => SecureContext | null) | null>,
    settings: SettingsSnapshot | null,
    peerMaxConcurrentStreams: uint32 | null
): ServerPlatform;
declare function connectNode(
    authority: string,
    fields: ClientFields,
    settings: SettingsSnapshot | null,
    peerMaxConcurrentStreams: uint32 | null
): SessionPlatform;

declare function waitConnectSession(session: SessionPlatform): Task<void>;
declare function listenServer(server: ServerPlatform, port: uint32, host: string | null): Task<void>;
declare function closeServer(server: ServerPlatform): Task<void>;
declare function serverAddressFields(server: ServerPlatform): AddressFields | null;
declare function guardServer(server: ServerPlatform): void;
declare function guardSecureServer(server: ServerPlatform): void;
declare function emitServerError(server: ServerPlatform, error: Error): void;
declare function onSession(
    server: ServerPlatform,
    sink: owned<(session: SessionPlatform) => void>
): origins<() => void, sink>;
declare function onServerStream(
    server: ServerPlatform,
    sink: owned<(stream: StreamPlatform, headers: HeaderSnapshot) => void>
): origins<() => void, sink>;
declare function onServerSessionError(server: ServerPlatform, sink: owned<(error: Error) => void>): origins<() => void, sink>;
declare function onServerError(server: ServerPlatform, sink: owned<(error: Error) => void>): origins<() => void, sink>;
declare function onServerTimeout(server: ServerPlatform, sink: owned<() => void>): origins<() => void, sink>;
declare function onServerListening(server: ServerPlatform, sink: owned<() => void>): origins<() => void, sink>;
declare function onServerClose(server: ServerPlatform, sink: owned<() => void>): origins<() => void, sink>;

async function startListening(
    server: ServerPlatform,
    port: uint32,
    host: string | null
): Task<AddressInfo> {
    await listenServer(server, port, host);
    const info = addressInfo(serverAddressFields(server));
    if (info === null) {
        throw new Error("ERR_SERVER_NOT_RUNNING: The server has no address");
    }
    return move(info);
}

function reportSessionFailure(server: ServerPlatform, session: SessionPlatform, error: Error): void {
    try {
        emitServerError(server, error);
    } finally {
        destroySession(session);
    }
}

function reportStreamFailure(server: ServerPlatform, stream: StreamPlatform, error: Error): void {
    try {
        emitServerError(server, error);
    } finally {
        destroyStream(stream);
    }
}

function serverSessionSink(
    server: ServerPlatform,
    handler: owned<(session: owned<ServerHttp2Session>) => Task<void>>
): origins<(session: SessionPlatform) => void, handler> {
    const callback = move(handler);
    return move((rawSession: SessionPlatform): void => {
        const failureSession = rawSession;
        try {
            guardSession(rawSession);
            const session = new ServerHttp2Session(rawSession);
            const task = callback(move(session));
            observeServer(server, move(task), move((error: Error) => reportSessionFailure(server, failureSession, error)));
        } catch (error) {
            reportSessionFailure(server, rawSession, error);
        }
    });
}

function serverStreamSink(
    server: ServerPlatform,
    handler: owned<(stream: owned<ServerHttp2Stream>, headers: owned<Headers>) => Task<void>>
): origins<(stream: StreamPlatform, headers: HeaderSnapshot) => void, handler> {
    const callback = move(handler);
    return move((rawStream: StreamPlatform, nativeHeaders: HeaderSnapshot): void => {
        const failureStream = rawStream;
        try {
            const stream = new ServerHttp2Stream(rawStream);
            const headers = headersFromNative(nativeHeaders);
            const task = callback(move(stream), move(headers));
            observeServer(server, move(task), move((error: Error) => reportStreamFailure(server, failureStream, error)));
        } catch (error) {
            reportStreamFailure(server, rawStream, error);
        }
    });
}

export class ServerHandle {
    private readonly handle: ServerRef;
    private readonly listeners: ListenerHold;

    constructor(handle: owned<ServerRef>) {
        this.handle = move(handle);
        this.listeners = new ListenerHold(this.handle.holdListeners());
        guardServer(this.handle.native());
    }

    listen(port: uint32, host: string): Task<AddressInfo> {
        return this.listenTask(port, host);
    }

    listen(port: uint32): Task<AddressInfo> {
        return this.listenTask(port, null);
    }

    address(): AddressInfo | null { return addressInfo(serverAddressFields(this.handle.native())); }
    async closed(): Task<void> {
        if (!this.handle.isOpen()) return;
        const wait = new CloseWait();
        const signal = copy(wait.ready);
        await wait.wait(this.onClose(move((): void => { signal.wake(); })));
    }

    close(): Task<void> { return this.closeTask(); }
    setTimeout(milliseconds: uint32): void { setServerTimeout(this.handle.native(), milliseconds); }

    onSession(
        handler: owned<(session: owned<ServerHttp2Session>) => Task<void>>
    ): origins<EventSubscription, handler> {
        const native = this.handle.native();
        const sink = serverSessionSink(native, move(handler));
        const remove = onSession(native, move(sink));
        return new EventSubscription(move(remove));
    }

    onStream(
        handler: owned<(stream: owned<ServerHttp2Stream>, headers: owned<Headers>) => Task<void>>
    ): origins<EventSubscription, handler> {
        const native = this.handle.native();
        const sink = serverStreamSink(native, move(handler));
        const remove = onServerStream(native, move(sink));
        return new EventSubscription(move(remove));
    }

    onSessionError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onServerSessionError(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onServerError(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    onTimeout(handler: owned<() => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onServerTimeout(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    onListening(handler: owned<() => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onServerListening(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    onClose(handler: owned<() => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onServerClose(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    private async listenTask(port: uint32, host: string | null): Task<AddressInfo> {
        checkPort(port);
        const handle = this.handle;
        if (handle.isOpen()) {
            throw new Error("ERR_SERVER_ALREADY_LISTEN: Listen method has been called more than once without closing");
        }
        const info = await startListening(handle.native(), port, host);
        return move(info);
    }

    private async closeTask(): Task<void> {
        const handle = this.handle;
        if (handle.wasClosed()) {
            return;
        }
        if (!handle.isOpen()) {
            throw new Error("ERR_SERVER_NOT_RUNNING: Server is not running");
        }
        await closeServer(handle.native());
    }
}

export function buildServer(options: ServerOptions): ServerHandle {
    const native = createServerNode(
        snapshot(options.settings),
        options.peerMaxConcurrentStreams
    );
    return new ServerHandle(new ServerRef(native));
}

export function buildSecureServer(options: owned<SecureServerOptions>): ServerHandle {
    const select = replace(options.sniCallback, null);
    const native = createSecureServerNode({
        key: options.key,
        cert: options.cert,
        ca: options.ca,
        passphrase: options.passphrase,
        minVersion: options.minVersion,
        maxVersion: options.maxVersion
    }, options.alpnProtocols, move(select), snapshot(options.settings), options.peerMaxConcurrentStreams);
    guardSecureServer(native);
    return new ServerHandle(new ServerRef(native));
}

export async function connectTask(authority: string, options: ClientSessionOptions): Task<ClientHttp2Session> {
    validateClientSessionOptions(options);
    const native = connectNode(authority, {
        ca: options.ca,
        cert: options.cert,
        key: options.key,
        passphrase: options.passphrase,
        rejectUnauthorized: options.rejectUnauthorized,
        servername: options.servername,
        minVersion: options.minVersion,
        maxVersion: options.maxVersion
    }, snapshot(options.settings), options.peerMaxConcurrentStreams);
    try {
        await waitConnectSession(native);
    } catch (error) {
        destroySession(native);
        throw move(error);
    }
    guardSession(native);
    return new ClientHttp2Session(native);
}
