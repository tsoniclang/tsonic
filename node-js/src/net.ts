import { uint32From } from "common:numbers/exact";
import {
    HostAddressFields_Object,
    HostConnectFields,
    closeServer,
    connectNode as jsConnectNode,
    connectPathNode,
    connectSocketNode as jsConnectSocketNode,
    connectSocketPathNode,
    createServerNode as jsCreateServerNode,
    destroySocket,
    emitServerError,
    emitSocketError,
    endSocket,
    finishedSocket,
    getConnectionsNative as jsGetConnectionsNative,
    guardConnections,
    guardServer,
    observeServer,
    observeSocket,
    onConnection,
    onServerClose,
    onServerError,
    onServerListening,
    onSocketClose,
    onSocketConnect,
    onSocketDrain,
    onSocketError,
    onSocketTimeout,
    resetSocket,
    serverAddressFields as jsServerAddressFields,
    serverMaxConnections,
    setServerMaxConnections as jsSetServerMaxConnections,
    socketBytesRead,
    socketBytesWritten,
    socketIsConnected,
    socketIsDestroyed,
    socketLocalFields as jsSocketLocalFields,
    socketRemoteFields as jsSocketRemoteFields,
    socketStream,
    waitConnect,
    waitListening,
    writeSocketBytes,
    writeSocketString
} from "./net/host.js";
import { CloseWait } from "./net/closed";
import { ListenerHold } from "./events/transport";
import {
    getDefaultAutoSelectFamily as nodeGetDefaultAutoSelectFamily,
    setDefaultAutoSelectFamily as nodeSetDefaultAutoSelectFamily,
    getDefaultAutoSelectFamilyAttemptTimeout as nodeGetDefaultAutoSelectFamilyAttemptTimeout,
    setDefaultAutoSelectFamilyAttemptTimeout as nodeSetDefaultAutoSelectFamilyAttemptTimeout
} from "net";
import type { Server as NodeServer, Socket as NodeSocket } from "net";
import { NativeStream, StreamReader, adoptNative } from "./stream/platform";
import { EventSubscription } from "./events";
import type {
    ReadableSource,
    WritableSink,
    StreamStage,
    StreamCompletion
} from "./stream/contracts";
import { ServerHandle, SocketHandle } from "./net/handles";
import { AddressInfo, ConnectOptions, ServerOptions, checkPort, AddressFields, addressInfo } from "./net/addresses";

export { AddressInfo, SocketAddress, ConnectOptions, ServerOptions } from "./net/addresses";
export { BlockList } from "./net/blocklist";
export { isIP, isIPv4, isIPv6 } from "./net/ip";

type ConnectFields = {
    host: string,
    port: uint32,
    localAddress: string | null,
    localPort: uint32 | null,
    family: int32 | null,
    autoSelectFamily: boolean | null,
    autoSelectFamilyAttemptTimeout: uint32 | null
};

function createServerNode(allowHalfOpen: boolean | null, pauseOnConnect: boolean | null, keepAlive: boolean | null, keepAliveInitialDelay: uint32 | null): NodeServer {
    return jsCreateServerNode(allowHalfOpen, pauseOnConnect, keepAlive, sendUint32OrNull(keepAliveInitialDelay));
}
function connectNode(fields: ConnectFields): NodeSocket {
    return jsConnectNode(sendConnectFields(fields));
}

function connectSocketNode(socket: NodeSocket, fields: ConnectFields): void {
    jsConnectSocketNode(socket, sendConnectFields(fields));
}

async function getConnectionsNative(server: NodeServer): Task<uint32> {
    const result = await jsGetConnectionsNative(server);
    return uint32From(result);
}

function setServerMaxConnections(server: NodeServer, value: int32): void {
    jsSetServerMaxConnections(server, float64(value));
}
function serverAddressFields(server: NodeServer): AddressFields | null {
    return readAddressFieldsOrNull(jsServerAddressFields(server));
}
function socketRemoteFields(socket: NodeSocket): AddressFields | null {
    return readAddressFieldsOrNull(jsSocketRemoteFields(socket));
}
function socketLocalFields(socket: NodeSocket): AddressFields | null {
    return readAddressFieldsOrNull(jsSocketLocalFields(socket));
}

export class Server {
    private readonly handle: ServerHandle;
    private readonly listeners: ListenerHold;

    constructor(handle: owned<ServerHandle>) {
        this.handle = move(handle);
        this.listeners = new ListenerHold(this.handle.holdListeners());
        const native = this.handle.native();
        guardServer(native);
        guardConnections(native);
    }

    listen(port: uint32, host: string): Task<AddressInfo> {
        return this.listenTcp(port, host);
    }

    listen(port: uint32): Task<AddressInfo> {
        return this.listenTcp(port, null);
    }

    listenPath(path: string): Task<void> {
        return this.listenPathTask(path);
    }

    address(): AddressInfo | null { return addressInfo(serverAddressFields(this.handle.native())); }
    async closed(): Task<void> {
        if (!this.handle.isOpen()) return;
        const wait = new CloseWait();
        const signal = copy(wait.ready);
        await wait.wait(this.onClose(move((): void => { signal.wake(); })));
    }

    close(): Task<void> { return this.closeTask(); }

    async getConnections(): Task<uint32> {
        const native = this.handle.native();
        const count = await getConnectionsNative(native);
        return count;
    }

    maxConnections(): int32 { return int32(serverMaxConnections(this.handle.native())); }

    setMaxConnections(value: int32): void {
        setServerMaxConnections(this.handle.native(), value);
    }

    onConnection(handler: owned<(socket: owned<Socket>) => Task<void>>): origins<EventSubscription, handler> {
        const sink = connectionSink(this.handle.native(), move(handler));
        const remove = onConnection(this.handle.native(), move(sink));
        return new EventSubscription(move(remove));
    }

    onListening(handler: owned<() => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onServerListening(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onServerError(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    onClose(handler: owned<() => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onServerClose(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    private async listenTcp(port: uint32, host: string | null): Task<AddressInfo> {
        checkPort(port);
        const handle = this.handle;
        if (handle.isOpen()) {
            throw new Error("ERR_SERVER_ALREADY_LISTEN: Listen method has been called more than once without closing");
        }
        const native = handle.native();
        if (host === null) {
            native.listen(float64(port));
        } else {
            native.listen(float64(port), host);
        }
        await waitListening(native);
        const info = addressInfo(serverAddressFields(native));
        if (info === null) {
            throw new Error("ERR_SERVER_NOT_RUNNING: The server has no address");
        }
        return move(info);
    }

    private async listenPathTask(path: string): Task<void> {
        checkPath(path);
        const handle = this.handle;
        if (handle.isOpen()) {
            throw new Error("ERR_SERVER_ALREADY_LISTEN: Listen method has been called more than once without closing");
        }
        const native = handle.native();
        native.listen(path);
        await waitListening(native);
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

export class Socket implements ReadableSource, WritableSink, StreamStage, StreamCompletion {
    private readonly handle: SocketHandle;
    private readonly listeners: ListenerHold;
    private readonly reader: StreamReader;

    constructor(handle: owned<SocketHandle>) {
        this.handle = move(handle);
        this.listeners = new ListenerHold(this.handle.holdListeners());
        this.reader = new StreamReader(adoptNative(socketStream(this.handle.native()), false));
    }

    connect(options: ConnectOptions): Task<void> {
        return this.connectOptionsTask(options);
    }

    connect(port: uint32, host: string): Task<void> {
        return this.connectHostTask(port, host);
    }

    connectPath(path: string): Task<void> {
        return this.connectPathTask(path);
    }

    read(): Task<uint8[] | null> {
        return this.reader.read();
    }

    async readText(): Task<string | null> {
        const handle = this.handle;
        const chunk = await this.reader.read();
        if (chunk === null) {
            const tail = handle.decodeEnd();
            if (tail.isEmpty) {
                return null;
            }
            return tail;
        }
        return handle.decodeWrite(chunk);
    }

    async write(data: owned<uint8[]>): Task<void> {
        const native = this.handle.native();
        await writeSocketBytes(native, move(data));
    }

    async write(data: string): Task<void> {
        const native = this.handle.native();
        await writeSocketString(native, data);
    }

    async end(): Task<void> {
        const native = this.handle.native();
        await endSocket(native);
    }

    async end(data: string): Task<void> {
        const native = this.handle.native();
        await writeSocketString(native, data);
        await endSocket(native);
    }

    async end(data: owned<uint8[]>): Task<void> {
        const native = this.handle.native();
        await writeSocketBytes(native, move(data));
        await endSocket(native);
    }

    close(): void {
        destroySocket(this.handle.native());
    }

    resetAndDestroy(): void {
        const native = this.handle.native();
        if (socketIsDestroyed(native)) {
            return;
        }
        resetSocket(native);
    }

    pause(): void { this.reader.pause(); }
    resume(): void { this.reader.resume(); }

    setNoDelay(noDelay: boolean): void {
        const native = this.handle.native();
        native.setNoDelay(noDelay);
    }

    setKeepAlive(enable: boolean, initialDelay: uint32): void {
        const native = this.handle.native();
        native.setKeepAlive(enable, float64(initialDelay));
    }

    setTimeout(milliseconds: uint32): void {
        const native = this.handle.native();
        native.setTimeout(float64(milliseconds));
    }

    isConnected(): boolean { return socketIsConnected(this.handle.native()); }
    isDestroyed(): boolean { return socketIsDestroyed(this.handle.native()); }
    remoteAddress(): AddressInfo | null { return addressInfo(socketRemoteFields(this.handle.native())); }
    localAddress(): AddressInfo | null { return addressInfo(socketLocalFields(this.handle.native())); }
    bytesRead(): int64 { return int64(socketBytesRead(this.handle.native())); }
    bytesWritten(): int64 { return int64(socketBytesWritten(this.handle.native())); }
    ref(): void {
        const native = this.handle.native();
        native.ref();
    }
    unref(): void {
        const native = this.handle.native();
        native.unref();
    }

    onConnect(handler: owned<() => Task<void>>): origins<EventSubscription, handler> {
        const sink = taskSink(this.handle.native(), move(handler));
        const remove = onSocketConnect(this.handle.native(), move(sink));
        return new EventSubscription(move(remove));
    }

    onTimeout(handler: owned<() => Task<void>>): origins<EventSubscription, handler> {
        const sink = taskSink(this.handle.native(), move(handler));
        const remove = onSocketTimeout(this.handle.native(), move(sink));
        return new EventSubscription(move(remove));
    }

    onDrain(handler: owned<() => Task<void>>): origins<EventSubscription, handler> {
        const sink = taskSink(this.handle.native(), move(handler));
        const remove = onSocketDrain(this.handle.native(), move(sink));
        return new EventSubscription(move(remove));
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onSocketError(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    onClose(handler: owned<(hadError: boolean) => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onSocketClose(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    values(): AsyncSequence<uint8[]> {
        const handle = this.handle;
        return socketValues(move(handle), copy(this.reader));
    }

    async finished(): Task<void> {
        const native = this.handle.native();
        await finishedSocket(native);
    }

    private async connectOptionsTask(options: ConnectOptions): Task<void> {
        validateConnect(options);
        const native = this.handle.native();
        connectSocketNode(native, {
            host: options.host,
            port: options.port,
            localAddress: options.localAddress,
            localPort: options.localPort,
            family: options.family,
            autoSelectFamily: options.autoSelectFamily,
            autoSelectFamilyAttemptTimeout: options.autoSelectFamilyAttemptTimeout
        });
        try {
            await waitConnect(native);
        } catch (error) {
            destroySocket(native);
            throw move(error);
        }
    }

    private async connectHostTask(port: uint32, host: string): Task<void> {
        checkPort(port);
        const native = this.handle.native();
        connectSocketNode(native, {
            host: host,
            port: port,
            localAddress: null,
            localPort: null,
            family: null,
            autoSelectFamily: null,
            autoSelectFamilyAttemptTimeout: null
        });
        try {
            await waitConnect(native);
        } catch (error) {
            destroySocket(native);
            throw move(error);
        }
    }

    private async connectPathTask(path: string): Task<void> {
        checkPath(path);
        const native = this.handle.native();
        connectSocketPathNode(native, path);
        try {
            await waitConnect(native);
        } catch (error) {
            destroySocket(native);
            throw move(error);
        }
    }
}

function reportServerFailure(server: NodeServer, socket: NodeSocket, error: Error): void {
    try {
        emitServerError(server, error);
    } finally {
        destroySocket(socket);
    }
}

function reportSocketFailure(socket: NodeSocket, error: Error): void {
    try {
        emitSocketError(socket, error);
    } finally {
        destroySocket(socket);
    }
}

function connectionSink(
    server: NodeServer,
    handler: owned<(socket: owned<Socket>) => Task<void>>
): origins<(socket: NodeSocket) => void, handler> {
    const capturedServer = server;
    const callback = move(handler);
    return move((raw: NodeSocket) => {
        const accepted = new Socket(new SocketHandle(raw));
        const failureServer = capturedServer;
        const failureSocket = raw;
        try {
            const task = callback(move(accepted));
            observeServer(failureServer, move(task), move((error: Error) => reportServerFailure(failureServer, failureSocket, error)));
        } catch (error) {
            reportServerFailure(capturedServer, raw, error);
        }
    });
}

function taskSink(native: NodeSocket, handler: owned<() => Task<void>>): origins<() => void, handler> {
    const captured = native;
    const callback = move(handler);
    return move(() => {
        const failureSocket = captured;
        try {
            const task = callback();
            observeSocket(failureSocket, move(task), move((error: Error) => reportSocketFailure(failureSocket, error)));
        } catch (error) {
            reportSocketFailure(captured, error);
        }
    });
}

function checkPath(path: string): void {
    if (path.isEmpty) throw new Error("ERR_INVALID_ARG_VALUE: The path must not be empty");
}

function validateConnect(options: ConnectOptions): void {
    checkPort(options.port);
    const localPort = options.localPort;
    if (localPort !== null) {
        checkPort(localPort);
    }
    const family = options.family;
    if (family !== null && family !== 0 && family !== 4 && family !== 6) {
        throw new Error("ERR_INVALID_ARG_VALUE: The family must be 4, 6 or 0");
    }
    const timeout = options.autoSelectFamilyAttemptTimeout;
    if (timeout !== null && timeout < 1) {
        throw new Error("ERR_OUT_OF_RANGE: The autoSelectFamilyAttemptTimeout must be at least 1");
    }
}

async function* socketValues(handle: owned<SocketHandle>, reader: owned<StreamReader>): AsyncSequence<uint8[]> {
    let complete = false;
    try {
        while (true) {
            const chunk = await reader.read();
            if (chunk === null) {
                complete = true;
                return;
            }
            yield move(chunk);
        }
    } finally {
        if (!complete) {
            destroySocket(handle.native());
        }
    }
}

function buildServer(options: ServerOptions): Server {
    const native = createServerNode(
        options.allowHalfOpen,
        options.pauseOnConnect,
        options.keepAlive,
        options.keepAliveInitialDelay
    );
    return new Server(new ServerHandle(native));
}

async function connectOptionsTask(options: ConnectOptions): Task<Socket> {
    validateConnect(options);
    const native = connectNode({
        host: options.host,
        port: options.port,
        localAddress: options.localAddress,
        localPort: options.localPort,
        family: options.family,
        autoSelectFamily: options.autoSelectFamily,
        autoSelectFamilyAttemptTimeout: options.autoSelectFamilyAttemptTimeout
    });
    const socket = new Socket(new SocketHandle(native));
    try {
        await waitConnect(native);
    } catch (error) {
        destroySocket(native);
        throw move(error);
    }
    return move(socket);
}

async function connectHostTask(port: uint32, host: string): Task<Socket> {
    checkPort(port);
    const native = connectNode({
        host: host,
        port: port,
        localAddress: null,
        localPort: null,
        family: null,
        autoSelectFamily: null,
        autoSelectFamilyAttemptTimeout: null
    });
    const socket = new Socket(new SocketHandle(native));
    try {
        await waitConnect(native);
    } catch (error) {
        destroySocket(native);
        throw move(error);
    }
    return move(socket);
}

async function connectPathTask(path: string): Task<Socket> {
    checkPath(path);
    const native = connectPathNode(path);
    const socket = new Socket(new SocketHandle(native));
    try {
        await waitConnect(native);
    } catch (error) {
        destroySocket(native);
        throw move(error);
    }
    return move(socket);
}

export function createServer(options: ServerOptions, connectionListener: owned<(socket: owned<Socket>) => Task<void>>): Server {
    const server = buildServer(options);
    server.onConnection(move(connectionListener));
    return move(server);
}

export function createServer(options: ServerOptions): Server {
    return buildServer(options);
}

export function createServer(connectionListener: owned<(socket: owned<Socket>) => Task<void>>): Server {
    const server = buildServer(new ServerOptions());
    server.onConnection(move(connectionListener));
    return move(server);
}

export function createServer(): Server {
    return buildServer(new ServerOptions());
}

export function connect(options: ConnectOptions): Task<Socket> {
    return connectOptionsTask(options);
}

export function connect(port: uint32, host: string): Task<Socket> {
    return connectHostTask(port, host);
}

export function connectPath(path: string): Task<Socket> {
    return connectPathTask(path);
}

export function createConnection(options: ConnectOptions): Task<Socket> { return connect(options); }
export function createConnection(port: uint32, host: string): Task<Socket> { return connect(port, host); }
export function createConnection(path: string): Task<Socket> { return connectPath(path); }
export function getDefaultAutoSelectFamily(): boolean { return nodeGetDefaultAutoSelectFamily(); }
export function setDefaultAutoSelectFamily(value: boolean): void { nodeSetDefaultAutoSelectFamily(value); }
export function getDefaultAutoSelectFamilyAttemptTimeout(): uint32 {
    return uint32(nodeGetDefaultAutoSelectFamilyAttemptTimeout());
}
export function setDefaultAutoSelectFamilyAttemptTimeout(milliseconds: uint32): void {
    if (milliseconds < 1) throw new Error("ERR_OUT_OF_RANGE: The autoSelectFamilyAttemptTimeout must be at least 1");
    nodeSetDefaultAutoSelectFamilyAttemptTimeout(float64(milliseconds));
}

function sendUint32OrNull(item: uint32 | null): float64 | null {
    if (item === null) return null;
    return float64(item);
}

function sendInt32OrNull(item: int32 | null): float64 | null {
    if (item === null) return null;
    return float64(item);
}

function sendConnectFields(item: ConnectFields): HostConnectFields {
    return new HostConnectFields(
        item.host,
        float64(item.port),
        item.localAddress,
        sendUint32OrNull(item.localPort),
        sendInt32OrNull(item.family),
        item.autoSelectFamily,
        sendUint32OrNull(item.autoSelectFamilyAttemptTimeout)
    );
}

function readAddressFields(item: HostAddressFields_Object): AddressFields {
    return {
        address: item.address(),
        family: item.family(),
        port: uint32From(item.port())
    };
}

function readAddressFieldsOrNull(item: HostAddressFields_Object | null): AddressFields | null {
    if (item === null) return null;
    return readAddressFields(item);
}
