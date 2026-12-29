import { CloseWait } from "../net/closed";
import { ListenerHold } from "../events/transport";
import type {
    Server as NodeServer,
    IncomingMessage as NodeIncomingMessage,
    ServerResponse as NodeServerResponse,
} from "http";
import type { Duplex as NodeDuplex } from "stream";
import { EventSubscription } from "../events";
import type { Duplex } from "../stream";
import { AddressInfo, addressInfo, checkPort } from "../net/addresses";
import { ServerOptions } from "./options";
import { IncomingMessage } from "./incoming";
import { ServerResponse } from "./response";
import { duplexFromNative } from "./upgrade";
import {
    ServerHandle,
    observeServer,
    IncomingMessageHandle,
    ServerResponseHandle,
    createServerNative,
    readServerFields,
    serverAddressFields,
    setServerKeepAliveTimeout,
    setServerHeadersTimeout,
    setServerRequestTimeout,
    setServerTimeout,
    setServerMaxHeadersCount,
    setServerMaxRequestsPerSocket,
    listenServer,
    closeServer,
    guardServer,
    emitServerError,
    finishFailedRequest,
    destroyDuplex,
    onRequest,
    onCheckContinue,
    onCheckExpectation,
    onUpgrade,
    onConnect,
    onClientError,
    onServerError,
    onListening,
    onServerTimeout,
    onServerClose,
} from "./handles";

export class Server {
    private readonly handle: ServerHandle;
    private readonly listeners: ListenerHold;

    constructor(handle: owned<ServerHandle>) {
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
    closeIdleConnections(): void {
        this.handle.native().closeIdleConnections();
    }
    closeAllConnections(): void {
        this.handle.native().closeAllConnections();
    }
    keepAliveTimeout(): uint32 {
        return readServerFields(this.handle.native()).keepAliveTimeout;
    }
    setKeepAliveTimeout(milliseconds: uint32): void {
        setServerKeepAliveTimeout(this.handle.native(), milliseconds);
    }
    headersTimeout(): uint32 {
        return readServerFields(this.handle.native()).headersTimeout;
    }
    setHeadersTimeout(milliseconds: uint32): void {
        setServerHeadersTimeout(this.handle.native(), milliseconds);
    }
    requestTimeout(): uint32 {
        return readServerFields(this.handle.native()).requestTimeout;
    }
    setRequestTimeout(milliseconds: uint32): void {
        setServerRequestTimeout(this.handle.native(), milliseconds);
    }
    timeout(): uint32 {
        return readServerFields(this.handle.native()).timeout;
    }
    setTimeout(milliseconds: uint32): void {
        setServerTimeout(this.handle.native(), milliseconds);
    }
    maxHeadersCount(): uint32 {
        return readServerFields(this.handle.native()).maxHeadersCount;
    }
    setMaxHeadersCount(count: uint32): void {
        setServerMaxHeadersCount(this.handle.native(), count);
    }
    maxRequestsPerSocket(): uint32 {
        return readServerFields(this.handle.native()).maxRequestsPerSocket;
    }
    setMaxRequestsPerSocket(count: uint32): void {
        setServerMaxRequestsPerSocket(this.handle.native(), count);
    }

    onRequest(
        handler: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>,
    ): origins<EventSubscription, handler> {
        const native = this.handle.native();
        const sink = serverRequestSink(native, move(handler));
        const remove = onRequest(native, move(sink));
        return new EventSubscription(move(remove));
    }

    onCheckContinue(
        handler: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>,
    ): origins<EventSubscription, handler> {
        const native = this.handle.native();
        const sink = serverRequestSink(native, move(handler));
        const remove = onCheckContinue(native, move(sink));
        return new EventSubscription(move(remove));
    }

    onCheckExpectation(
        handler: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>,
    ): origins<EventSubscription, handler> {
        const native = this.handle.native();
        const sink = serverRequestSink(native, move(handler));
        const remove = onCheckExpectation(native, move(sink));
        return new EventSubscription(move(remove));
    }

    onUpgrade(
        handler: owned<(request: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>>,
    ): origins<EventSubscription, handler> {
        const native = this.handle.native();
        const sink = serverUpgradeSink(native, move(handler));
        const remove = onUpgrade(native, move(sink));
        return new EventSubscription(move(remove));
    }

    onConnect(
        handler: owned<(request: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>>,
    ): origins<EventSubscription, handler> {
        const native = this.handle.native();
        const sink = serverUpgradeSink(native, move(handler));
        const remove = onConnect(native, move(sink));
        return new EventSubscription(move(remove));
    }

    onClientError(handler: owned<(error: Error, socket: Duplex) => void>): origins<EventSubscription, handler> {
        const native = this.handle.native();
        const sink = serverClientErrorSink(move(handler));
        const remove = onClientError(native, move(sink));
        return new EventSubscription(move(remove));
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onServerError(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    onListening(handler: owned<() => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onListening(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    onTimeout(handler: owned<(socket: Duplex) => void>): origins<EventSubscription, handler> {
        const native = this.handle.native();
        const sink = serverTimeoutSink(move(handler));
        const remove = onServerTimeout(native, move(sink));
        return new EventSubscription(move(remove));
    }

    onClose(handler: owned<() => void>): origins<EventSubscription, handler> {
        const callback = move(handler);
        const remove = onServerClose(this.handle.native(), move(callback));
        return new EventSubscription(move(remove));
    }

    private async listenTask(port: uint32, host: string | null): Task<AddressInfo> {
        const handle = this.handle;
        checkPort(port);
        if (handle.isOpen()) {
            throw new Error("ERR_SERVER_ALREADY_LISTEN: Listen method has been called more than once without closing");
        }
        const native = handle.native();
        await listenServer(native, port, host);
        const fields = serverAddressFields(native);
        if (fields === null) {
            throw new Error("ERR_SERVER_NOT_RUNNING: The server has no address");
        }
        return new AddressInfo(fields.address, fields.family, fields.port);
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

function reportServerRequestFailure(server: NodeServer, response: NodeServerResponse, error: Error): void {
    try {
        emitServerError(server, error);
    } finally {
        finishFailedRequest(response);
    }
}

function reportServerSocketFailure(server: NodeServer, socket: NodeDuplex, error: Error): void {
    try {
        emitServerError(server, error);
    } finally {
        destroyDuplex(socket);
    }
}

function serverRequestSink(
    server: NodeServer,
    handler: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>,
): origins<(request: NodeIncomingMessage, response: NodeServerResponse) => void, handler> {
    const callback = move(handler);
    return move((rawRequest: NodeIncomingMessage, rawResponse: NodeServerResponse) => {
        const request = new IncomingMessage(new IncomingMessageHandle(rawRequest));
        const response = new ServerResponse(new ServerResponseHandle(rawResponse));
        const failureResponse = rawResponse;
        try {
            const task = callback(move(request), move(response));
            observeServer(
                server,
                move(task),
                move((error: Error) => reportServerRequestFailure(server, failureResponse, error)),
            );
        } catch (error) {
            reportServerRequestFailure(server, rawResponse, error);
        }
    });
}

function serverUpgradeSink(
    server: NodeServer,
    handler: owned<(request: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>>,
): origins<(request: NodeIncomingMessage, socket: NodeDuplex, head: uint8[]) => void, handler> {
    const callback = move(handler);
    return move((rawRequest: NodeIncomingMessage, rawSocket: NodeDuplex, head: uint8[]) => {
        const request = new IncomingMessage(new IncomingMessageHandle(rawRequest));
        const socket = duplexFromNative(rawSocket);
        const failureSocket = rawSocket;
        try {
            const task = callback(move(request), move(socket), [...head]);
            observeServer(
                server,
                move(task),
                move((error: Error) => reportServerSocketFailure(server, failureSocket, error)),
            );
        } catch (error) {
            reportServerSocketFailure(server, rawSocket, error);
        }
    });
}

function serverClientErrorSink(
    handler: owned<(error: Error, socket: Duplex) => void>,
): origins<(error: Error, socket: NodeDuplex) => void, handler> {
    const callback = move(handler);
    return move((error: Error, rawSocket: NodeDuplex) => {
        const socket = duplexFromNative(rawSocket);
        try {
            callback(error, socket);
        } catch (failure) {
            destroyDuplex(rawSocket);
            throw move(failure);
        }
    });
}

function serverTimeoutSink(handler: owned<(socket: Duplex) => void>): origins<(socket: NodeDuplex) => void, handler> {
    const callback = move(handler);
    return move((rawSocket: NodeDuplex) => {
        const socket = duplexFromNative(rawSocket);
        callback(socket);
    });
}

function buildServer(options: ServerOptions): Server {
    const native = createServerNative(options.keepAliveTimeout, options.headersTimeout, options.requestTimeout);
    const server = new Server(new ServerHandle(native));
    if (options.maxHeadersCount !== null) {
        server.setMaxHeadersCount(options.maxHeadersCount);
    }
    if (options.maxRequestsPerSocket !== null) {
        server.setMaxRequestsPerSocket(options.maxRequestsPerSocket);
    }
    return move(server);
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
