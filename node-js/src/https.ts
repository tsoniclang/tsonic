import type { ClientRequest as NodeClientRequest, Server as NodeServer } from "http";
import type { TLSSocket as NodeTLSSocket } from "tls";
import {
    METHODS as httpMethods,
    STATUS_CODES as httpStatusCodes,
    IncomingMessage,
    ServerResponse,
    ClientRequest
} from "./http";
import { Server as HttpServer } from "./http/server";
import { HeaderSnapshot, snapshotOutgoingHeaders } from "./http/headers";
import { ContextFields, ServerFields, validateTicketKeys } from "./tls/handles";
import { TLSSocket } from "./tls";
import type { SecureContext } from "./tls";
import { EventSubscription } from "./events";
import type { AddressInfo } from "./net";
import type { Duplex } from "./stream";
import { observeTask } from "./events/transport";
import {
    NativeAgent,
    AgentSlot,
    ClientRequestHandle,
    ServerHandle as HttpServerHandle
} from "./http/handles";
import { ServerHandle } from "./https/handles";
import {
    AgentOptions,
    ServerOptions,
    RequestOptions,
    validateHttpsServerOptions
} from "./https/options";
import { secureConnectionSink } from "./https/server";

export { AgentOptions, ServerOptions, RequestOptions } from "./https/options";

type ServerLimits = {
    keepAliveTimeout: uint32 | null,
    headersTimeout: uint32 | null,
    requestTimeout: uint32 | null,
    maxHeadersCount: uint32 | null,
    maxRequestsPerSocket: uint32 | null
};
type AgentFields = {
    keepAlive: boolean | null,
    keepAliveMsecs: uint32 | null,
    maxSockets: uint32 | null,
    maxTotalSockets: uint32 | null,
    maxFreeSockets: uint32 | null,
    timeout: uint32 | null,
    scheduling: string | null,
    ca: string | null,
    cert: string | null,
    key: string | null,
    passphrase: string | null,
    servername: string | null,
    rejectUnauthorized: boolean | null,
    ciphers: string | null,
    sigalgs: string | null,
    ecdhCurve: string | null
};
type RequestFields = {
    host: string,
    port: uint32,
    path: string | null,
    method: string | null,
    timeout: uint32 | null,
    setHost: boolean | null,
    ca: string | null,
    cert: string | null,
    key: string | null,
    passphrase: string | null,
    ciphers: string | null,
    sigalgs: string | null,
    ecdhCurve: string | null,
    secureProtocol: string | null,
    servername: string | null,
    rejectUnauthorized: boolean | null,
    minVersion: string | null,
    maxVersion: string | null
};
declare function createAgent(fields: AgentFields, pfx: string | uint8[] | null): NativeAgent;
declare function globalAgentNode(): NativeAgent;
declare function createServerNode(
    fields: ServerFields,
    sniCallback: owned<((servername: string) => SecureContext | null) | null>,
    alpnCallback: owned<((servername: string, protocols: string[]) => string | null) | null>,
    limits: ServerLimits
): NodeServer;
declare function setSecureContextNode(server: NodeServer, fields: ContextFields, pfx: string | uint8[] | null): void;
declare function setTicketKeysNode(server: NodeServer, keys: Slice<uint8>): void;
declare function getTicketKeysNode(server: NodeServer): uint8[];
declare function getConnectionsNative(server: NodeServer): Task<uint32>;
declare function guardServer(server: NodeServer): void;
declare function onSecureConnection(
    server: NodeServer,
    sink: owned<(socket: NodeTLSSocket) => void>
): origins<() => void, sink>;
declare function requestNode(
    fields: RequestFields,
    pfx: string | uint8[] | null,
    alpnProtocols: string[] | null,
    headers: HeaderSnapshot,
    agent: NativeAgent
): NodeClientRequest;
declare function requestUrlNode(url: string, method: string | null): NodeClientRequest;

export class Agent implements Copyable {
    private readonly nativeAgent: NativeAgent;

    constructor() { this.nativeAgent = pool(new AgentOptions()); }
    constructor(options: AgentOptions) { this.nativeAgent = pool(options); }
    constructor(slot: AgentSlot) { this.nativeAgent = slot.value; }
    select(slot: mut<AgentSlot>): void { slot.value = this.nativeAgent; }

    destroy(): void {
        this.nativeAgent.destroy();
    }
}

function pool(options: AgentOptions): NativeAgent {
    return createAgent({
        keepAlive: options.keepAlive,
        keepAliveMsecs: options.keepAliveMsecs,
        maxSockets: options.maxSockets,
        maxTotalSockets: options.maxTotalSockets,
        maxFreeSockets: options.maxFreeSockets,
        timeout: options.timeout,
        scheduling: options.scheduling,
        ca: options.ca,
        cert: options.cert,
        key: options.key,
        passphrase: options.passphrase,
        servername: options.servername,
        rejectUnauthorized: options.rejectUnauthorized,
        ciphers: options.ciphers,
        sigalgs: options.sigalgs,
        ecdhCurve: options.ecdhCurve
    }, options.pfx);
}

export function globalAgent(): Agent {
    return new Agent(new AgentSlot(globalAgentNode()));
}

export function METHODS(): string[] {
    return httpMethods();
}

export function STATUS_CODES(): Map<uint32, string> {
    return httpStatusCodes();
}

export class Server {
    private readonly handle: ServerHandle;
    private readonly delegate: HttpServer;

    constructor(handle: owned<ServerHandle>) {
        this.handle = move(handle);
        const native = this.handle.native();
        this.delegate = new HttpServer(new HttpServerHandle(native));
        guardServer(native);
    }

    listen(port: uint32, host: string): Task<AddressInfo> { return this.delegate.listen(port, host); }
    listen(port: uint32): Task<AddressInfo> { return this.delegate.listen(port); }
    address(): AddressInfo | null { return this.delegate.address(); }
    close(): Task<void> { return this.delegate.close(); }
    closed(): Task<void> { return this.delegate.closed(); }

    async getConnections(): Task<uint32> {
        const native = this.handle.native();
        return await getConnectionsNative(native);
    }

    closeIdleConnections(): void { this.delegate.closeIdleConnections(); }
    closeAllConnections(): void { this.delegate.closeAllConnections(); }

    setSecureContext(options: ServerOptions): void {
        validateHttpsServerOptions(options);
        if (options.ticketKeys !== null) validateTicketKeys(options.ticketKeys);
        const native = this.handle.native();
        setSecureContextNode(native, {
            key: options.key,
            cert: options.cert,
            ca: options.ca,
            passphrase: options.passphrase,
            ciphers: options.ciphers,
            sigalgs: options.sigalgs,
            ecdhCurve: options.ecdhCurve,
            secureProtocol: options.secureProtocol,
            minVersion: options.minVersion,
            maxVersion: options.maxVersion
        }, options.pfx);
        if (options.ticketKeys !== null) setTicketKeysNode(native, options.ticketKeys);
    }

    setTicketKeys(keys: Slice<uint8>): void {
        validateTicketKeys(keys);
        setTicketKeysNode(this.handle.native(), keys);
    }

    getTicketKeys(): uint8[] { return getTicketKeysNode(this.handle.native()); }

    keepAliveTimeout(): uint32 { return this.delegate.keepAliveTimeout(); }
    setKeepAliveTimeout(milliseconds: uint32): void { this.delegate.setKeepAliveTimeout(milliseconds); }
    headersTimeout(): uint32 { return this.delegate.headersTimeout(); }
    setHeadersTimeout(milliseconds: uint32): void { this.delegate.setHeadersTimeout(milliseconds); }
    requestTimeout(): uint32 { return this.delegate.requestTimeout(); }
    setRequestTimeout(milliseconds: uint32): void { this.delegate.setRequestTimeout(milliseconds); }
    timeout(): uint32 { return this.delegate.timeout(); }
    setTimeout(milliseconds: uint32): void { this.delegate.setTimeout(milliseconds); }
    maxHeadersCount(): uint32 { return this.delegate.maxHeadersCount(); }
    setMaxHeadersCount(count: uint32): void { this.delegate.setMaxHeadersCount(count); }
    maxRequestsPerSocket(): uint32 { return this.delegate.maxRequestsPerSocket(); }
    setMaxRequestsPerSocket(count: uint32): void { this.delegate.setMaxRequestsPerSocket(count); }

    onRequest(handler: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>): origins<EventSubscription, handler> {
        return this.delegate.onRequest(move(handler));
    }

    onCheckContinue(handler: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>): origins<EventSubscription, handler> {
        return this.delegate.onCheckContinue(move(handler));
    }

    onCheckExpectation(handler: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>): origins<EventSubscription, handler> {
        return this.delegate.onCheckExpectation(move(handler));
    }

    onSecureConnection(handler: owned<(socket: owned<TLSSocket>) => Task<void>>): origins<EventSubscription, handler> {
        const native = this.handle.native();
        const sink = secureConnectionSink(native, move(handler));
        const remove = onSecureConnection(native, move(sink));
        return new EventSubscription(move(remove));
    }

    onUpgrade(handler: owned<(request: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>>): origins<EventSubscription, handler> {
        return this.delegate.onUpgrade(move(handler));
    }

    onConnect(handler: owned<(request: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>>): origins<EventSubscription, handler> {
        return this.delegate.onConnect(move(handler));
    }

    onClientError(handler: owned<(error: Error, socket: Duplex) => void>): origins<EventSubscription, handler> {
        return this.delegate.onClientError(move(handler));
    }

    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler> {
        return this.delegate.onError(move(handler));
    }

    onListening(handler: owned<() => void>): origins<EventSubscription, handler> {
        return this.delegate.onListening(move(handler));
    }

    onTimeout(handler: owned<(socket: Duplex) => void>): origins<EventSubscription, handler> {
        return this.delegate.onTimeout(move(handler));
    }

    onClose(handler: owned<() => void>): origins<EventSubscription, handler> {
        return this.delegate.onClose(move(handler));
    }
}

function buildServer(options: owned<ServerOptions>): Server {
    validateHttpsServerOptions(options);
    if (options.ticketKeys !== null) validateTicketKeys(options.ticketKeys);
    const select = replace(options.sniCallback, null);
    const negotiate = replace(options.alpnCallback, null);
    const native = createServerNode({
        key: options.key,
        cert: options.cert,
        pfx: replace(options.pfx, null),
        ca: options.ca,
        passphrase: options.passphrase,
        requestCert: options.requestCert,
        rejectUnauthorized: options.rejectUnauthorized,
        minVersion: options.minVersion,
        maxVersion: options.maxVersion,
        ciphers: options.ciphers,
        sigalgs: options.sigalgs,
        ecdhCurve: options.ecdhCurve,
        secureProtocol: options.secureProtocol,
        ticketKeys: replace(options.ticketKeys, null),
        alpnProtocols: replace(options.alpnProtocols, null)
    }, move(select), move(negotiate), {
        keepAliveTimeout: options.keepAliveTimeout,
        headersTimeout: options.headersTimeout,
        requestTimeout: options.requestTimeout,
        maxHeadersCount: options.maxHeadersCount,
        maxRequestsPerSocket: options.maxRequestsPerSocket
    });
    return new Server(new ServerHandle(native));
}

export function createServer(
    options: owned<ServerOptions>,
    requestListener: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>
): Server {
    const server = buildServer(move(options));
    server.onRequest(move(requestListener));
    return move(server);
}
export function createServer(options: owned<ServerOptions>): Server {
    return buildServer(move(options));
}

function buildRequest(options: RequestOptions, forceGet: boolean): ClientRequest {
    let headers: HeaderSnapshot = { names: [], values: [] };
    if (options.headers !== null) headers = snapshotOutgoingHeaders(options.headers);
    let method = options.method;
    if (forceGet) {
        method = "GET";
    }
    let slot = new AgentSlot(globalAgentNode());
    if (options.agent !== null) options.agent.select(slot);
    const native = requestNode({
        host: options.hostname,
        port: options.port,
        path: options.path,
        method: method,
        timeout: options.timeout,
        setHost: options.setHost,
        ca: options.ca,
        cert: options.cert,
        key: options.key,
        passphrase: options.passphrase,
        ciphers: options.ciphers,
        sigalgs: options.sigalgs,
        ecdhCurve: options.ecdhCurve,
        secureProtocol: options.secureProtocol,
        servername: options.servername,
        rejectUnauthorized: options.rejectUnauthorized,
        minVersion: options.minVersion,
        maxVersion: options.maxVersion
    }, options.pfx, options.alpnProtocols, headers, slot.value);
    return new ClientRequest(new ClientRequestHandle(native));
}

function buildUrlRequest(url: string, method: string | null): ClientRequest {
    const native = requestUrlNode(url, method);
    return new ClientRequest(new ClientRequestHandle(native));
}

function startGetEnd(client: ClientRequest): void {
    const task = client.end();
    observeTask(move(task), move((error: Error) => {}));
}

export function request(
    options: RequestOptions,
    callback: owned<(response: owned<IncomingMessage>) => Task<void>>
): ClientRequest {
    const client = buildRequest(options, false);
    client.onResponse(move(callback));
    return move(client);
}
export function request(options: RequestOptions): ClientRequest {
    return buildRequest(options, false);
}
export function request(
    url: string,
    callback: owned<(response: owned<IncomingMessage>) => Task<void>>
): ClientRequest {
    const client = buildUrlRequest(url, null);
    client.onResponse(move(callback));
    return move(client);
}
export function request(url: string): ClientRequest {
    return buildUrlRequest(url, null);
}

export function get(
    options: RequestOptions,
    callback: owned<(response: owned<IncomingMessage>) => Task<void>>
): ClientRequest {
    const client = buildRequest(options, true);
    client.onResponse(move(callback));
    startGetEnd(client);
    return move(client);
}
export function get(options: RequestOptions): ClientRequest {
    const client = buildRequest(options, true);
    startGetEnd(client);
    return move(client);
}
export function get(
    url: string,
    callback: owned<(response: owned<IncomingMessage>) => Task<void>>
): ClientRequest {
    const client = buildUrlRequest(url, "GET");
    client.onResponse(move(callback));
    startGetEnd(client);
    return move(client);
}
export function get(url: string): ClientRequest {
    const client = buildUrlRequest(url, "GET");
    startGetEnd(client);
    return move(client);
}
