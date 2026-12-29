import { uint32From } from "common:numbers/exact";
import {
    HostAddressFields_Object,
    HostHeaderSnapshot_Object,
    HostSettingsSnapshot,
    closeServer,
    connectNode as jsConnectNode,
    createServerNode as jsCreateServerNode,
    emitServerError,
    guardServer,
    listenServer as jsListenServer,
    observeServer,
    onServerClose,
    onServerError,
    onServerListening,
    onServerSessionError,
    onServerStream as jsOnServerStream,
    onServerTimeout,
    onSession,
    serverAddressFields as jsServerAddressFields,
    waitConnectSession,
} from "./server-host.js";
import { guardSession } from "./session";
import { CloseWait } from "../net/closed";
import { ListenerHold } from "../events/transport";
import { EventSubscription } from "../events";
import { Headers, HeaderSnapshot } from "../http/headers";
import { AddressInfo } from "../net";
import { AddressFields, addressInfo, checkPort } from "../net/addresses";
import {
    ServerPlatform,
    ServerHandle as ServerRef,
    SessionPlatform,
    StreamPlatform,
    destroySession,
    destroyStream,
    setServerTimeout,
} from "./handles";
import {
    ClientSessionOptions,
    ServerOptions,
    snapshot,
    SettingsSnapshot,
    validateClientSessionOptions,
} from "./options";
import { ClientHttp2Session, ServerHttp2Session } from "./sessions";
import { ServerHttp2Stream, headersFromNative } from "./streams";

function createServerNode(settings: SettingsSnapshot | null, peerMaxConcurrentStreams: uint32 | null): ServerPlatform {
    return jsCreateServerNode(sendSettingsSnapshotOrNull(settings), sendUint32OrNull(peerMaxConcurrentStreams));
}
function connectNode(
    authority: string,
    settings: SettingsSnapshot | null,
    peerMaxConcurrentStreams: uint32 | null,
): SessionPlatform {
    return jsConnectNode(authority, sendSettingsSnapshotOrNull(settings), sendUint32OrNull(peerMaxConcurrentStreams));
}

function listenServer(server: ServerPlatform, port: uint32, host: string | null): Task<void> {
    return jsListenServer(server, float64(port), host);
}

function serverAddressFields(server: ServerPlatform): AddressFields | null {
    return readAddressFieldsOrNull(jsServerAddressFields(server));
}

function onServerStream(
    server: ServerPlatform,
    sink: owned<(stream: StreamPlatform, headers: HeaderSnapshot) => void>,
): origins<() => void, sink> {
    const stored = move(sink);
    return jsOnServerStream(
        server,
        move((stream, headers) => stored(stream, readHeaderSnapshot(headers))),
    );
}

async function startListening(server: ServerPlatform, port: uint32, host: string | null): Task<AddressInfo> {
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
    handler: owned<(session: owned<ServerHttp2Session>) => Task<void>>,
): origins<(session: SessionPlatform) => void, handler> {
    const callback = move(handler);
    return move((rawSession: SessionPlatform): void => {
        const failureSession = rawSession;
        try {
            guardSession(rawSession);
            const session = new ServerHttp2Session(rawSession);
            const task = callback(move(session));
            observeServer(
                server,
                move(task),
                move((error: Error) => reportSessionFailure(server, failureSession, error)),
            );
        } catch (error) {
            reportSessionFailure(server, rawSession, error);
        }
    });
}

function serverStreamSink(
    server: ServerPlatform,
    handler: owned<(stream: owned<ServerHttp2Stream>, headers: owned<Headers>) => Task<void>>,
): origins<(stream: StreamPlatform, headers: HeaderSnapshot) => void, handler> {
    const callback = move(handler);
    return move((rawStream: StreamPlatform, nativeHeaders: HeaderSnapshot): void => {
        const failureStream = rawStream;
        try {
            const stream = new ServerHttp2Stream(rawStream);
            const headers = headersFromNative(nativeHeaders);
            const task = callback(move(stream), move(headers));
            observeServer(
                server,
                move(task),
                move((error: Error) => reportStreamFailure(server, failureStream, error)),
            );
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

    address(): AddressInfo | null {
        return addressInfo(serverAddressFields(this.handle.native()));
    }
    async closed(): Task<void> {
        if (!this.handle.isOpen()) {
            return;
        }
        const wait = new CloseWait();
        const signal = wait.ready.clone();
        await wait.wait(
            this.onClose(
                move((): void => {
                    signal.wake();
                }),
            ),
        );
    }

    close(): Task<void> {
        return this.closeTask();
    }
    setTimeout(milliseconds: uint32): void {
        setServerTimeout(this.handle.native(), milliseconds);
    }

    onSession(handler: owned<(session: owned<ServerHttp2Session>) => Task<void>>): origins<EventSubscription, handler> {
        const native = this.handle.native();
        const sink = serverSessionSink(native, move(handler));
        const remove = onSession(native, move(sink));
        return new EventSubscription(move(remove));
    }

    onStream(
        handler: owned<(stream: owned<ServerHttp2Stream>, headers: owned<Headers>) => Task<void>>,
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
    const native = createServerNode(snapshot(options.settings), options.peerMaxConcurrentStreams);
    return new ServerHandle(new ServerRef(native));
}

export async function connectTask(authority: string, options: ClientSessionOptions): Task<ClientHttp2Session> {
    validateClientSessionOptions(options);
    const native = connectNode(authority, snapshot(options.settings), options.peerMaxConcurrentStreams);
    try {
        await waitConnectSession(native);
    } catch (error) {
        destroySession(native);
        throw move(error);
    }
    guardSession(native);
    return new ClientHttp2Session(native);
}

function sendUint32OrNull(item: uint32 | null): float64 | null {
    if (item === null) {
        return null;
    }
    return float64(item);
}

function sendSettingsSnapshot(item: SettingsSnapshot): HostSettingsSnapshot {
    return new HostSettingsSnapshot(
        sendUint32OrNull(item.headerTableSize),
        item.enablePush,
        sendUint32OrNull(item.maxConcurrentStreams),
        sendUint32OrNull(item.initialWindowSize),
        sendUint32OrNull(item.maxFrameSize),
        sendUint32OrNull(item.maxHeaderListSize),
    );
}

function sendSettingsSnapshotOrNull(item: SettingsSnapshot | null): HostSettingsSnapshot | null {
    if (item === null) {
        return null;
    }
    return sendSettingsSnapshot(item);
}

function readAddressFields(item: HostAddressFields_Object): AddressFields {
    return {
        address: item.address(),
        family: item.family(),
        port: uint32From(item.port()),
    };
}

function readAddressFieldsOrNull(item: HostAddressFields_Object | null): AddressFields | null {
    if (item === null) {
        return null;
    }
    return readAddressFields(item);
}

function readHeaderSnapshot(item: HostHeaderSnapshot_Object): HeaderSnapshot {
    return {
        names: item.names(),
        values: item.values(),
    };
}
