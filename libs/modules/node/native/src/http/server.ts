import { Rc } from "common:rc";
import { EventSubscription } from "../events";
import type { Duplex } from "../stream";
import { ServerHandle as Listener } from "../net/server";
import { ServerOptions as ListenOptions, AddressInfo } from "../net/addresses";
import { SocketHandle } from "../net/socket";
import { Registry, accept } from "./listener";
import { ServerOptions } from "./options";
import { IncomingMessage } from "./incoming";
import { ServerResponse } from "./response";

export class ServerHandle {
    readonly listener: Listener;
    readonly registry: Rc<Registry>;

    constructor(options: ServerOptions, listener: owned<Listener>) {
        const state = new Rc<Registry>(new Registry(options, listener.source.value.errors));
        const registry = state.clone();
        listener.source.value.protocol.add(
            move((socket: owned<SocketHandle>): Task<void> => {
                return accept(registry.clone(), move(socket));
            }),
        );
        this.registry = move(state);
        this.listener = move(listener);
    }
}

export class Server {
    private readonly handle: ServerHandle;

    constructor(handle: owned<ServerHandle>) {
        this.handle = move(handle);
    }

    listen(port: uint32, host: string): Task<AddressInfo> {
        this.handle.registry.value.closing.store(false);
        return this.handle.listener.listen(port, host);
    }

    listen(port: uint32): Task<AddressInfo> {
        return this.listen(port, "");
    }
    address(): AddressInfo | null {
        return this.handle.listener.address();
    }

    closed(): Task<void> {
        return this.handle.listener.closed();
    }

    async close(): Task<void> {
        this.handle.registry.value.closing.store(true);
        this.closeIdleConnections();
        await this.handle.listener.close();
    }

    closeIdleConnections(): void {
        this.handle.registry.value.disconnect(false);
    }
    closeAllConnections(): void {
        this.handle.registry.value.disconnect(true);
    }

    keepAliveTimeout(): uint32 {
        return this.handle.registry.value.keepAlive.load();
    }
    setKeepAliveTimeout(milliseconds: uint32): void {
        this.handle.registry.value.keepAlive.store(milliseconds);
    }
    headersTimeout(): uint32 {
        return this.handle.registry.value.headers.load();
    }
    setHeadersTimeout(milliseconds: uint32): void {
        this.handle.registry.value.headers.store(milliseconds);
    }
    requestTimeout(): uint32 {
        return this.handle.registry.value.request.load();
    }
    setRequestTimeout(milliseconds: uint32): void {
        this.handle.registry.value.request.store(milliseconds);
    }
    timeout(): uint32 {
        return this.handle.registry.value.timeout.load();
    }
    setTimeout(milliseconds: uint32): void {
        this.handle.registry.value.timeout.store(milliseconds);
    }
    maxHeadersCount(): uint32 {
        return this.handle.registry.value.fields.load();
    }
    setMaxHeadersCount(count: uint32): void {
        this.handle.registry.value.fields.store(count);
    }
    maxRequestsPerSocket(): uint32 {
        return this.handle.registry.value.maximum.load();
    }
    setMaxRequestsPerSocket(count: uint32): void {
        this.handle.registry.value.maximum.store(count);
    }

    onRequest(
        handler: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>,
    ): origins<EventSubscription, handler> {
        return this.handle.registry.value.requests.add(move(handler));
    }

    onCheckContinue(
        handler: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>,
    ): origins<EventSubscription, handler> {
        return this.handle.registry.value.continues.add(move(handler));
    }

    onCheckExpectation(
        handler: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>,
    ): origins<EventSubscription, handler> {
        return this.handle.registry.value.expectations.add(move(handler));
    }

    onUpgrade(
        handler: owned<(request: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>>,
    ): origins<EventSubscription, handler> {
        return this.handle.registry.value.upgrades.add(move(handler));
    }

    onConnect(
        handler: owned<(request: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>>,
    ): origins<EventSubscription, handler> {
        return this.handle.registry.value.tunnels.add(move(handler));
    }

    onClientError(handler: owned<(error: Error, socket: Duplex) => void>): origins<EventSubscription, handler> {
        return this.handle.registry.value.clientErrors.add(move(handler));
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        return this.handle.registry.value.errors.add(move(handler));
    }

    onListening(handler: owned<() => void>): origins<EventSubscription, handler> {
        return this.handle.listener.source.value.listening.add(move(handler));
    }

    onTimeout(handler: owned<(socket: Duplex) => void>): origins<EventSubscription, handler> {
        return this.handle.registry.value.timeouts.add(move(handler));
    }

    onClose(handler: owned<() => void>): origins<EventSubscription, handler> {
        return this.handle.listener.source.value.closed.add(move(handler));
    }
}

function buildServer(options: ServerOptions): Server {
    const listener = new Listener(new ListenOptions());
    return new Server(new ServerHandle(options, move(listener)));
}

export function createServer(
    options: ServerOptions,
    requestListener: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>,
): Server {
    const server = buildServer(options);
    server.onRequest(move(requestListener));
    return move(server);
}
export function createServer(options: ServerOptions): Server {
    return buildServer(options);
}
export function createServer(
    requestListener: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>,
): Server {
    const server = buildServer(new ServerOptions());
    server.onRequest(move(requestListener));
    return move(server);
}
export function createServer(): Server {
    return buildServer(new ServerOptions());
}
