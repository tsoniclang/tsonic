import { toBytes } from "common:text";
import { AsyncSequence } from "lang:sequences";
import type { ReadableSource, WritableSink, StreamStage, StreamCompletion } from "./stream/contracts";
import { EventSubscription } from "./events";
import { ServerHandle, SocketHandle } from "./net/handles";
import { AddressInfo, ConnectOptions, ServerOptions } from "./net/addresses";
import { socketValues } from "./net/socket";
import { defaultFamily, selectFamily, defaultTimeout, setLimit, timeout } from "common:network/settings";

export { AddressInfo, SocketAddress, ConnectOptions, ServerOptions } from "./net/addresses";
export { BlockList } from "./net/blocklist";
export { isIP, isIPv4, isIPv6 } from "common:network/ip";

export class Server {
    private readonly handle: ServerHandle;

    constructor(handle: owned<ServerHandle>) {
        this.handle = move(handle);
    }

    listen(port: uint32, host: string): Task<AddressInfo> {
        return this.handle.listen(port, host);
    }
    listen(port: uint32): Task<AddressInfo> {
        return this.handle.listen(port, "");
    }
    listenPath(path: string): Task<void> {
        return this.handle.listenPath(path);
    }
    address(): AddressInfo | null {
        return this.handle.address();
    }
    closed(): Task<void> {
        return this.handle.closed();
    }

    close(): Task<void> {
        return this.handle.close();
    }
    async getConnections(): Task<uint32> {
        return this.handle.source.value.clients.value.count.load();
    }
    maxConnections(): int32 {
        return this.handle.source.value.maximum() ?? 0;
    }
    setMaxConnections(value: int32): void {
        this.handle.setMaxConnections(value);
    }

    onConnection(handler: owned<(socket: owned<Socket>) => Task<void>>): origins<EventSubscription, handler> {
        return this.handle.source.value.connections.add(
            move((client: owned<SocketHandle>): Task<void> => {
                return handler(new Socket(move(client)));
            }),
        );
    }

    onListening(handler: owned<() => void>): origins<EventSubscription, handler> {
        return this.handle.source.value.listening.add(move(handler));
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        return this.handle.source.value.errors.add(move(handler));
    }

    onClose(handler: owned<() => void>): origins<EventSubscription, handler> {
        return this.handle.source.value.closed.add(move(handler));
    }
}

export class Socket implements ReadableSource, WritableSink, StreamStage, StreamCompletion {
    private readonly handle: SocketHandle;

    constructor(handle: owned<SocketHandle>) {
        this.handle = move(handle);
    }

    connect(options: ConnectOptions): Task<void> {
        return this.handle.connect(options, true);
    }
    async connect(port: uint32, host: string): Task<void> {
        await this.handle.connect(new ConnectOptions(host, port), true);
    }

    connectPath(path: string): Task<void> {
        return this.handle.path(path, true);
    }
    read(): Task<uint8[] | null> {
        return this.handle.read();
    }
    readText(): Task<string | null> {
        return this.handle.readText();
    }
    write(data: owned<uint8[]>): Task<void> {
        return this.handle.send(move(data), false);
    }
    write(data: string): Task<void> {
        return this.handle.send(data.toBytes(), false);
    }
    end(): Task<void> {
        return this.handle.send(null, true);
    }
    end(data: string): Task<void> {
        return this.handle.send(data.toBytes(), true);
    }
    end(data: owned<uint8[]>): Task<void> {
        return this.handle.send(move(data), true);
    }
    close(): void {
        this.handle.close();
    }

    resetAndDestroy(): void {
        this.handle.wire().value.reset();
        this.handle.close();
    }

    pause(): void {
        this.handle.wire().value.pause(true);
    }
    resume(): void {
        this.handle.wire().value.pause(false);
    }
    setNoDelay(noDelay: boolean): void {
        this.handle.noDelay(noDelay);
    }
    setKeepAlive(enable: boolean, initialDelay: uint32): void {
        this.handle.keepAlive(enable, initialDelay);
    }
    setTimeout(milliseconds: uint32): void {
        this.handle.timeout(milliseconds);
    }
    isConnected(): boolean {
        return this.handle.wire().value.online.load();
    }
    isDestroyed(): boolean {
        return this.handle.wire().value.destroyed.load();
    }
    remoteAddress(): AddressInfo | null {
        return this.handle.wire().value.address(true);
    }
    localAddress(): AddressInfo | null {
        return this.handle.wire().value.address(false);
    }
    bytesRead(): int64 {
        return int64(this.handle.wire().value.connection.bytesRead());
    }
    bytesWritten(): int64 {
        return int64(this.handle.wire().value.connection.bytesWritten());
    }
    ref(): void {}
    unref(): void {}

    onConnect(handler: owned<() => Task<void>>): origins<EventSubscription, handler> {
        return this.handle.endpoint.value.connected.add(move(handler));
    }

    onTimeout(handler: owned<() => Task<void>>): origins<EventSubscription, handler> {
        return this.handle.endpoint.value.timeout.add(move(handler));
    }

    onDrain(handler: owned<() => Task<void>>): origins<EventSubscription, handler> {
        return this.handle.endpoint.value.drain.add(move(handler));
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        return this.handle.endpoint.value.errors.add(move(handler));
    }

    onClose(handler: owned<(hadError: boolean) => void>): origins<EventSubscription, handler> {
        return this.handle.endpoint.value.closed.add(move(handler));
    }

    values(): AsyncSequence<uint8[]> {
        return socketValues(this.handle.clone());
    }
    finished(): Task<void> {
        return this.handle.finished();
    }
}

function buildServer(options: ServerOptions): Server {
    return new Server(new ServerHandle(options));
}

export function createServer(
    options: ServerOptions,
    connectionListener: owned<(socket: owned<Socket>) => Task<void>>,
): Server {
    const server = buildServer(options);
    server.onConnection(move(connectionListener));
    return move(server);
}

export function createServer(options: ServerOptions): Server {
    return buildServer(options);
}

export function createServer(connectionListener: owned<(socket: owned<Socket>) => Task<void>>): Server {
    return createServer(new ServerOptions(), move(connectionListener));
}

export function createServer(): Server {
    return buildServer(new ServerOptions());
}

export async function connect(options: ConnectOptions): Task<Socket> {
    const handle = new SocketHandle();
    await handle.connect(options, false);
    return new Socket(move(handle));
}

export async function connect(port: uint32, host: string): Task<Socket> {
    return await connect(new ConnectOptions(host, port));
}

export async function connectPath(path: string): Task<Socket> {
    const handle = new SocketHandle();
    await handle.path(path, false);
    return new Socket(move(handle));
}
export function getDefaultAutoSelectFamily(): boolean {
    return defaultFamily();
}
export function setDefaultAutoSelectFamily(value: boolean): void {
    selectFamily(value);
}
export function getDefaultAutoSelectFamilyAttemptTimeout(): uint32 {
    return defaultTimeout();
}
export function setDefaultAutoSelectFamilyAttemptTimeout(milliseconds: uint32): void {
    setLimit(timeout(milliseconds));
}
