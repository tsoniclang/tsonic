# Network modules

[Scope](../scope.md)

## node:dns

    export class AnyAaaaRecord { readonly type: string; readonly address: string; readonly ttl: uint32; constructor(address: string, ttl: uint32) }
    export class AnyARecord { readonly type: string; readonly address: string; readonly ttl: uint32; constructor(address: string, ttl: uint32) }
    export class AnyCaaRecord { readonly type: string; readonly critical: uint32; readonly tag: string; readonly value: string; constructor(critical: uint32, tag: string, value: string) }
    export class AnyCnameRecord { readonly type: string; readonly value: string; constructor(value: string) }
    export class AnyMxRecord { readonly type: string; readonly exchange: string; readonly priority: int32; constructor(exchange: string, priority: int32) }
    export class AnyNaptrRecord { readonly type: string; readonly flags: string; readonly service: string; readonly regexp: string; readonly replacement: string; readonly order: uint32; readonly preference: uint32; constructor(flags: string, service: string, regexp: string, replacement: string, order: uint32, preference: uint32) }
    export class AnyNsRecord { readonly type: string; readonly value: string; constructor(value: string) }
    export class AnyPtrRecord { readonly type: string; readonly value: string; constructor(value: string) }
    export class AnySoaRecord { readonly type: string; readonly nsname: string; readonly hostmaster: string; readonly serial: uint32; readonly refresh: uint32; readonly retry: uint32; readonly expire: uint32; readonly minttl: uint32; constructor(nsname: string, hostmaster: string, serial: uint32, refresh: uint32, retry: uint32, expire: uint32, minttl: uint32) }
    export class AnySrvRecord { readonly type: string; readonly name: string; readonly port: uint32; readonly priority: int32; readonly weight: int32; constructor(name: string, port: uint32, priority: int32, weight: int32) }
    export class AnyTlsaRecord { readonly type: string; readonly certUsage: uint32; readonly selector: uint32; readonly match: uint32; readonly data: uint8[]; constructor(certUsage: uint32, selector: uint32, match: uint32, data: owned<uint8[]>) }
    export class AnyTxtRecord { readonly type: string; readonly entries: string[]; constructor(entries: string[]) }
    export class CaaRecord { readonly critical: uint32; readonly tag: string; readonly value: string; constructor(critical: uint32, tag: string, value: string) }
    export class LookupAddress { readonly address: string; readonly family: int32; constructor(address: string, family: int32) }
    export class LookupOptions { family: int32 | null; hints: uint32 | null; order: string | null; verbatim: boolean | null; constructor() }
    export class LookupServiceResult { readonly hostname: string; readonly service: string; constructor(hostname: string, service: string) }
    export class MxRecord { readonly priority: int32; readonly exchange: string; constructor(priority: int32, exchange: string) }
    export class NaptrRecord { readonly flags: string; readonly service: string; readonly regexp: string; readonly replacement: string; readonly order: uint32; readonly preference: uint32; constructor(flags: string, service: string, regexp: string, replacement: string, order: uint32, preference: uint32) }
    export class ResolverOptions { readonly timeout: int32; readonly tries: uint32; constructor(timeout: int32, tries: uint32) }
    export class SoaRecord { readonly nsname: string; readonly hostmaster: string; readonly serial: uint32; readonly refresh: uint32; readonly retry: uint32; readonly expire: uint32; readonly minttl: uint32; constructor(nsname: string, hostmaster: string, serial: uint32, refresh: uint32, retry: uint32, expire: uint32, minttl: uint32) }
    export class SrvRecord { readonly name: string; readonly port: uint32; readonly priority: int32; readonly weight: int32; constructor(name: string, port: uint32, priority: int32, weight: int32) }
    export class TlsaRecord { readonly certUsage: uint32; readonly selector: uint32; readonly match: uint32; readonly data: uint8[]; constructor(certUsage: uint32, selector: uint32, match: uint32, data: owned<uint8[]>) }
    export type AnyRecord = AnyTlsaRecord | AnyARecord | AnyAaaaRecord | AnyCaaRecord | AnyCnameRecord | AnyMxRecord | AnyNaptrRecord | AnyNsRecord | AnyPtrRecord | AnySoaRecord | AnySrvRecord | AnyTxtRecord;
    export class Resolver { constructor(); constructor(options: ResolverOptions); setLocalAddress(ipv4: string): void; setLocalAddress(ipv4: string, ipv6: string): void; setServers(servers: string[]): void; getServers(): string[]; cancel(): void; resolveCaa(hostname: string): Task<CaaRecord[]>; resolveNaptr(hostname: string): Task<NaptrRecord[]>; resolveTlsa(hostname: string): Task<TlsaRecord[]>; resolveSoa(hostname: string): Task<SoaRecord>; resolveAny(hostname: string): Task<AnyRecord[]>; resolve4(hostname: string): Task<string[]>; resolve6(hostname: string): Task<string[]>; resolveCname(hostname: string): Task<string[]>; resolveMx(hostname: string): Task<MxRecord[]>; resolveNs(hostname: string): Task<string[]>; resolvePtr(hostname: string): Task<string[]>; resolveSrv(hostname: string): Task<SrvRecord[]>; resolveTxt(hostname: string): Task<string[][]>; reverse(ip: string): Task<string[]> }
    export function getDefaultResultOrder(): string;
    export function getServers(): string[];
    export function lookup(hostname: string): Task<LookupAddress>;
    export function lookup(hostname: string, options: LookupOptions): Task<LookupAddress>;
    export function lookupAll(hostname: string): Task<LookupAddress[]>;
    export function lookupAll(hostname: string, options: LookupOptions): Task<LookupAddress[]>;
    export function lookupService(address: string, port: uint32): Task<LookupServiceResult>;
    export function resolveCaa(hostname: string): Task<CaaRecord[]>;
    export function resolveNaptr(hostname: string): Task<NaptrRecord[]>;
    export function resolveTlsa(hostname: string): Task<TlsaRecord[]>;
    export function resolveSoa(hostname: string): Task<SoaRecord>;
    export function resolveAny(hostname: string): Task<AnyRecord[]>;
    export function resolve4(hostname: string): Task<string[]>;
    export function resolve6(hostname: string): Task<string[]>;
    export function resolveCname(hostname: string): Task<string[]>;
    export function resolveMx(hostname: string): Task<MxRecord[]>;
    export function resolveNs(hostname: string): Task<string[]>;
    export function resolvePtr(hostname: string): Task<string[]>;
    export function resolveSrv(hostname: string): Task<SrvRecord[]>;
    export function resolveTxt(hostname: string): Task<string[][]>;
    export function reverse(ip: string): Task<string[]>;
    export function setDefaultResultOrder(order: string): void;
    export function setServers(servers: string[]): void;

## node:net

    export class AddressInfo { readonly address: string; readonly family: string; readonly port: uint32; constructor(address: string, family: string, port: uint32) }
    export class SocketAddress { readonly address: string; readonly family: string; readonly port: uint32; readonly flowlabel: uint32; constructor(); constructor(address: string, family: string, port: uint32, flowlabel: uint32) }
    export class ConnectOptions { host: string; port: uint32; localAddress: string | null; localPort: uint32 | null; family: int32 | null; autoSelectFamily: boolean | null; autoSelectFamilyAttemptTimeout: uint32 | null; constructor(host: string, port: uint32) }
    export class ServerOptions { allowHalfOpen: boolean | null; pauseOnConnect: boolean | null; keepAlive: boolean | null; keepAliveInitialDelay: uint32 | null; constructor() }
    export class BlockList { constructor(); addAddress(this: mut<BlockList>, address: string): void; addAddress(this: mut<BlockList>, address: string, type: string): void; addSubnet(this: mut<BlockList>, network: string, prefixLength: int32): void; addSubnet(this: mut<BlockList>, network: string, prefixLength: int32, type: string): void; addRange(this: mut<BlockList>, start: string, end: string): void; addRange(this: mut<BlockList>, start: string, end: string, type: string): void; check(address: string): boolean; check(address: string, type: string): boolean; check(address: SocketAddress): boolean; check(address: SocketAddress, type: string): boolean; rules(): string[] }
    export function isIP(input: string): int32;
    export function isIPv4(input: string): boolean;
    export function isIPv6(input: string): boolean;
    export class Server { listen(port: uint32, host: string): Task<AddressInfo>; listen(port: uint32): Task<AddressInfo>; listenPath(path: string): Task<void>; address(): AddressInfo | null; closed(): Task<void>; close(): Task<void>; getConnections(): Task<uint32>; maxConnections(): int32; setMaxConnections(value: int32): void; onConnection(handler: owned<(socket: owned<Socket>) => Task<void>>): origins<EventSubscription, handler>; onListening(handler: owned<() => void>): origins<EventSubscription, handler>; onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>; onClose(handler: owned<() => void>): origins<EventSubscription, handler> }
    export class Socket implements ReadableSource, WritableSink, StreamStage, StreamCompletion { connect(options: ConnectOptions): Task<void>; connect(port: uint32, host: string): Task<void>; connectPath(path: string): Task<void>; read(): Task<uint8[] | null>; readText(): Task<string | null>; write(data: owned<uint8[]>): Task<void>; write(data: string): Task<void>; end(): Task<void>; end(data: string): Task<void>; end(data: owned<uint8[]>): Task<void>; close(): void; resetAndDestroy(): void; pause(): void; resume(): void; setNoDelay(noDelay: boolean): void; setKeepAlive(enable: boolean, initialDelay: uint32): void; setTimeout(milliseconds: uint32): void; isConnected(): boolean; isDestroyed(): boolean; remoteAddress(): AddressInfo | null; localAddress(): AddressInfo | null; bytesRead(): int64; bytesWritten(): int64; ref(): void; unref(): void; onConnect(handler: owned<() => Task<void>>): origins<EventSubscription, handler>; onTimeout(handler: owned<() => Task<void>>): origins<EventSubscription, handler>; onDrain(handler: owned<() => Task<void>>): origins<EventSubscription, handler>; onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>; onClose(handler: owned<(hadError: boolean) => void>): origins<EventSubscription, handler>; values(): AsyncSequence<uint8[]>; finished(): Task<void> }
    export function createServer(options: ServerOptions, connectionListener: owned<(socket: owned<Socket>) => Task<void>>): Server;
    export function createServer(options: ServerOptions): Server;
    export function createServer(connectionListener: owned<(socket: owned<Socket>) => Task<void>>): Server;
    export function createServer(): Server;
    export function connect(options: ConnectOptions): Task<Socket>;
    export function connect(port: uint32, host: string): Task<Socket>;
    export function connectPath(path: string): Task<Socket>;
    export function getDefaultAutoSelectFamily(): boolean;
    export function setDefaultAutoSelectFamily(value: boolean): void;
    export function getDefaultAutoSelectFamilyAttemptTimeout(): uint32;
    export function setDefaultAutoSelectFamilyAttemptTimeout(milliseconds: uint32): void;

### Provider construction

Only the provider holds these handles. Applications use the public operations above.

    export Server: constructor(handle: owned<ServerHandle>);
    export Socket: constructor(handle: owned<SocketHandle>);

## node:dgram

    export class RemoteInfo { constructor(address: string, family: string, port: uint32, size: uint32); readonly address: string; readonly family: string; readonly port: uint32; readonly size: uint32 }
    export class SocketOptions { constructor(family: string); family: string; reuseAddr: boolean | null; ipv6Only: boolean | null; recvBufferSize: uint32 | null; sendBufferSize: uint32 | null }
    export class Socket { bind(port: uint32, address: string): Task<void>; bind(port: uint32): Task<void>; connect(port: uint32, address: string): Task<void>; connect(port: uint32): Task<void>; disconnect(): void; address(): AddressInfo; remoteAddress(): AddressInfo | null; send(message: owned<uint8[]>): Task<uint32>; send(message: owned<uint8[]>, port: uint32): Task<uint32>; send(message: owned<uint8[]>, port: uint32, address: string): Task<uint32>; sendText(message: string): Task<uint32>; sendText(message: string, port: uint32): Task<uint32>; sendText(message: string, port: uint32, address: string): Task<uint32>; close(): Task<void>; isClosed(): boolean; setBroadcast(flag: boolean): void; setTTL(ttl: uint32): void; setMulticastTTL(ttl: uint32): void; setMulticastLoopback(flag: boolean): void; addMembership(multicastAddress: string, multicastInterface: string): void; addMembership(multicastAddress: string): void; dropMembership(multicastAddress: string, multicastInterface: string): void; dropMembership(multicastAddress: string): void; setRecvBufferSize(size: uint32): void; getRecvBufferSize(): uint32; setSendBufferSize(size: uint32): void; getSendBufferSize(): uint32; getSendQueueSize(): int64; getSendQueueCount(): uint32; ref(): void; unref(): void; onMessage(handler: owned<(message: owned<uint8[]>, info: owned<RemoteInfo>) => Task<void>>): origins<EventSubscription, handler>; onConnect(handler: owned<() => void>): origins<EventSubscription, handler>; onListening(handler: owned<() => void>): origins<EventSubscription, handler>; onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>; onClose(handler: owned<() => void>): origins<EventSubscription, handler> }
    export function createSocket(options: SocketOptions, messageListener: owned<(message: owned<uint8[]>, info: owned<RemoteInfo>) => Task<void>>): Socket;
    export function createSocket(options: SocketOptions): Socket;
    export function createSocket(family: string, messageListener: owned<(message: owned<uint8[]>, info: owned<RemoteInfo>) => Task<void>>): Socket;
    export function createSocket(family: string): Socket;

### Provider construction

Only the provider holds these handles. Applications use the public operations above.

    export Socket: constructor(handle: owned<SocketHandle>);

## node:http

    export class AgentOptions implements ImplicitlyCopyable { constructor(); keepAlive: boolean | null; keepAliveMsecs: uint32 | null; maxSockets: uint32 | null; maxTotalSockets: uint32 | null; maxFreeSockets: uint32 | null; timeout: uint32 | null; scheduling: string | null }
    export class Agent implements Copyable { constructor(); constructor(options: AgentOptions); constructor(slot: AgentSlot); select(slot: mut<AgentSlot>): void; destroy(): void }
    export function globalAgent(): Agent;
    export function METHODS(): string[];
    export function STATUS_CODES(): Map<uint32, string>;
    export class Headers { constructor(); get(name: string): string | null; getValues(name: string): string[]; set(this: mut<Headers>, name: string, value: string): void; setValues(this: mut<Headers>, name: string, values: string[]): void; append(this: mut<Headers>, name: string, value: string): void; has(name: string): boolean; names(): string[]; remove(this: mut<Headers>, name: string): void }
    export class ServerOptions { constructor(); keepAliveTimeout: uint32 | null; headersTimeout: uint32 | null; requestTimeout: uint32 | null; maxHeadersCount: uint32 | null; maxRequestsPerSocket: uint32 | null }
    export class RequestOptions { agent: Agent | null; constructor(hostname: string, port: uint32); hostname: string; port: uint32; protocol: string | null; path: string | null; method: string | null; headers: Headers | null; timeout: uint32 | null; setHost: boolean | null }
    export class IncomingMessage implements ReadableSource, StreamCompletion { readonly method: string | null; readonly url: string | null; readonly statusCode: uint32 | null; readonly statusMessage: string | null; readonly httpVersion: string; readonly headers: Headers; trailers(): Headers; complete(): boolean; aborted(): boolean; read(): Task<uint8[] | null>; readText(): Task<string | null>; close(): void; setTimeout(milliseconds: uint32): void; onAborted(handler: owned<() => void>): origins<EventSubscription, handler>; onTimeout(handler: owned<() => void>): origins<EventSubscription, handler>; onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>; onClose(handler: owned<() => void>): origins<EventSubscription, handler>; values(): AsyncSequence<uint8[]>; finished(): Task<void> }
    export class ServerResponse implements WritableSink, StreamCompletion { setStatusCode(code: uint32): void; statusCode(): uint32; setHeader(name: string, value: string): void; setHeaderValues(name: string, values: string[]): void; appendHeader(name: string, value: string): void; getHeader(name: string): string | null; getHeaderValues(name: string): string[]; removeHeader(name: string): void; headersSent(): boolean; writableEnded(): boolean; writeHead(statusCode: uint32, headers: Headers): void; writeHead(statusCode: uint32): void; writeContinue(): void; writeEarlyHints(headers: Headers): void; flushHeaders(): void; addTrailers(headers: Headers): void; write(data: owned<uint8[]>): Task<void>; write(data: string): Task<void>; end(): Task<void>; end(data: string): Task<void>; end(data: owned<uint8[]>): Task<void>; close(): void; setTimeout(milliseconds: uint32): void; onFinish(handler: owned<() => void>): origins<EventSubscription, handler>; onTimeout(handler: owned<() => void>): origins<EventSubscription, handler>; onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>; onClose(handler: owned<() => void>): origins<EventSubscription, handler>; finished(): Task<void> }
    export class ClientRequest implements WritableSink, StreamCompletion { setHeader(name: string, value: string): void; setHeaderValues(name: string, values: string[]): void; appendHeader(name: string, value: string): void; getHeader(name: string): string | null; getHeaderValues(name: string): string[]; removeHeader(name: string): void; flushHeaders(): void; addTrailers(headers: Headers): void; setNoDelay(noDelay: boolean): void; setSocketKeepAlive(enable: boolean, initialDelay: uint32): void; write(data: owned<uint8[]>): Task<void>; write(data: string): Task<void>; end(): Task<void>; end(data: string): Task<void>; end(data: owned<uint8[]>): Task<void>; abort(): void; close(): void; setTimeout(milliseconds: uint32): void; response(): Task<IncomingMessage>; onResponse(handler: owned<(response: owned<IncomingMessage>) => Task<void>>): origins<EventSubscription, handler>; onInformation(handler: owned<(statusCode: uint32, headers: owned<Headers>) => void>): origins<EventSubscription, handler>; onUpgrade(handler: owned<(response: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>>): origins<EventSubscription, handler>; onTimeout(handler: owned<() => Task<void>>): origins<EventSubscription, handler>; onAbort(handler: owned<() => void>): origins<EventSubscription, handler>; onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>; onClose(handler: owned<() => void>): origins<EventSubscription, handler>; finished(): Task<void> }
    export class Server { listen(port: uint32, host: string): Task<AddressInfo>; listen(port: uint32): Task<AddressInfo>; address(): AddressInfo | null; close(): Task<void>; closed(): Task<void>; closeIdleConnections(): void; closeAllConnections(): void; keepAliveTimeout(): uint32; setKeepAliveTimeout(milliseconds: uint32): void; headersTimeout(): uint32; setHeadersTimeout(milliseconds: uint32): void; requestTimeout(): uint32; setRequestTimeout(milliseconds: uint32): void; timeout(): uint32; setTimeout(milliseconds: uint32): void; maxHeadersCount(): uint32; setMaxHeadersCount(count: uint32): void; maxRequestsPerSocket(): uint32; setMaxRequestsPerSocket(count: uint32): void; onRequest(handler: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>): origins<EventSubscription, handler>; onCheckContinue(handler: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>): origins<EventSubscription, handler>; onCheckExpectation(handler: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>): origins<EventSubscription, handler>; onUpgrade(handler: owned<(request: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>>): origins<EventSubscription, handler>; onConnect(handler: owned<(request: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>>): origins<EventSubscription, handler>; onClientError(handler: owned<(error: Error, socket: Duplex) => void>): origins<EventSubscription, handler>; onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>; onListening(handler: owned<() => void>): origins<EventSubscription, handler>; onTimeout(handler: owned<(socket: Duplex) => void>): origins<EventSubscription, handler>; onClose(handler: owned<() => void>): origins<EventSubscription, handler> }
    export function createServer(options: ServerOptions, requestListener: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>): Server;
    export function createServer(options: ServerOptions): Server;
    export function createServer(requestListener: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>): Server;
    export function createServer(): Server;
    export function request(options: RequestOptions, callback: owned<(response: owned<IncomingMessage>) => Task<void>>): ClientRequest;
    export function request(options: RequestOptions): ClientRequest;
    export function get(url: string): ClientRequest;
    export function get(url: string, callback: owned<(response: owned<IncomingMessage>) => Task<void>>): ClientRequest;
    export function request(url: string): ClientRequest;
    export function request(url: string, callback: owned<(response: owned<IncomingMessage>) => Task<void>>): ClientRequest;
    export function get(options: RequestOptions, callback: owned<(response: owned<IncomingMessage>) => Task<void>>): ClientRequest;
    export function get(options: RequestOptions): ClientRequest;
    export function validateHeaderName(name: string): void;
    export function validateHeaderValue(name: string, value: string): void;

### Provider construction

Only the provider holds these handles. Applications use the public operations above.

    export IncomingMessage: constructor(handle: owned<IncomingMessageHandle>);
    export ServerResponse: constructor(handle: owned<ServerResponseHandle>);
    export ClientRequest: constructor(handle: owned<ClientRequestHandle>);
    export Server: constructor(handle: owned<ServerHandle>);

## node:http2

On JavaScript, Node can report the same completion for a half-close and a fully closed HTTP/2 stream. Programs cannot distinguish them with `finished()`.

    export class Settings { constructor(); headerTableSize: uint32 | null; enablePush: boolean | null; maxConcurrentStreams: uint32 | null; initialWindowSize: uint32 | null; maxFrameSize: uint32 | null; maxHeaderListSize: uint32 | null }
    export class ServerOptions { constructor(); settings: Settings | null; peerMaxConcurrentStreams: uint32 | null }
    export class ClientSessionOptions { constructor(); settings: Settings | null; peerMaxConcurrentStreams: uint32 | null }
    export class ClientSessionRequestOptions { constructor(); endStream: boolean | null; exclusive: boolean | null; waitForTrailers: boolean | null; timeout: uint32 | null }
    export class Server { listen(port: uint32, host: string): Task<AddressInfo>; listen(port: uint32): Task<AddressInfo>; address(): AddressInfo | null; close(): Task<void>; closed(): Task<void>; setTimeout(milliseconds: uint32): void; onSession(handler: owned<(session: owned<ServerHttp2Session>) => Task<void>>): origins<EventSubscription, handler>; onStream(handler: owned<(stream: owned<ServerHttp2Stream>, headers: owned<Headers>) => Task<void>>): origins<EventSubscription, handler>; onSessionError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>; onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>; onTimeout(handler: owned<() => void>): origins<EventSubscription, handler>; onListening(handler: owned<() => void>): origins<EventSubscription, handler>; onClose(handler: owned<() => void>): origins<EventSubscription, handler> }
    export class ClientHttp2Session { constructor(handle: owned<SessionPlatform>); request(headers: Headers, options: ClientSessionRequestOptions): ClientHttp2Stream; request(headers: Headers): ClientHttp2Stream; ping(): Task<void>; ping(data: owned<uint8[]>): Task<void>; settings(): Settings; remoteSettings(): Settings; close(): Task<void>; destroy(): void; setTimeout(milliseconds: uint32): void; onSettings(handler: owned<(settings: owned<Settings>) => void>): origins<EventSubscription, handler>; onGoaway(handler: owned<(errorCode: uint32, lastStreamID: uint32, opaqueData: owned<uint8[]>) => void>): origins<EventSubscription, handler>; onTimeout(handler: owned<() => void>): origins<EventSubscription, handler>; onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>; onClose(handler: owned<() => void>): origins<EventSubscription, handler> }
    export class ServerHttp2Session { constructor(handle: owned<SessionPlatform>); ping(): Task<void>; ping(data: owned<uint8[]>): Task<void>; settings(): Settings; remoteSettings(): Settings; close(): Task<void>; destroy(): void; setTimeout(milliseconds: uint32): void; onSettings(handler: owned<(settings: owned<Settings>) => void>): origins<EventSubscription, handler>; onGoaway(handler: owned<(errorCode: uint32, lastStreamID: uint32, opaqueData: owned<uint8[]>) => void>): origins<EventSubscription, handler>; onTimeout(handler: owned<() => void>): origins<EventSubscription, handler>; onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>; onClose(handler: owned<() => void>): origins<EventSubscription, handler> }
    export class ServerHttp2Stream implements ReadableSource, WritableSink, StreamStage, StreamCompletion { constructor(handle: owned<StreamPlatform>); respond(headers: Headers, endStream: boolean, waitForTrailers: boolean): void; respond(headers: Headers, endStream: boolean): void; respond(headers: Headers): void; additionalHeaders(headers: Headers): void; sendTrailers(headers: Headers): void; onWantTrailers(handler: owned<() => void>): origins<EventSubscription, handler>; read(): Task<uint8[] | null>; readText(): Task<string | null>; write(data: owned<uint8[]>): Task<void>; write(data: string): Task<void>; end(): Task<void>; end(data: string): Task<void>; end(data: owned<uint8[]>): Task<void>; close(): void; closeWithCode(code: uint32): void; id(): uint32; closed(): boolean; destroyed(): boolean; setTimeout(milliseconds: uint32): void; onTrailers(handler: owned<(headers: owned<Headers>) => void>): origins<EventSubscription, handler>; onTimeout(handler: owned<() => void>): origins<EventSubscription, handler>; onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>; onClose(handler: owned<() => void>): origins<EventSubscription, handler>; values(): AsyncSequence<uint8[]>; finished(): Task<void> }
    export class ClientHttp2Stream implements ReadableSource, WritableSink, StreamStage, StreamCompletion { constructor(handle: owned<StreamPlatform>); responseHeaders(): Task<Headers>; sendTrailers(headers: Headers): void; onWantTrailers(handler: owned<() => void>): origins<EventSubscription, handler>; read(): Task<uint8[] | null>; readText(): Task<string | null>; write(data: owned<uint8[]>): Task<void>; write(data: string): Task<void>; end(): Task<void>; end(data: string): Task<void>; end(data: owned<uint8[]>): Task<void>; close(): void; closeWithCode(code: uint32): void; id(): uint32; closed(): boolean; destroyed(): boolean; setTimeout(milliseconds: uint32): void; onTrailers(handler: owned<(headers: owned<Headers>) => void>): origins<EventSubscription, handler>; onTimeout(handler: owned<() => void>): origins<EventSubscription, handler>; onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>; onClose(handler: owned<() => void>): origins<EventSubscription, handler>; values(): AsyncSequence<uint8[]>; finished(): Task<void> }
    export function createServer(options: ServerOptions, onSession: owned<(session: owned<ServerHttp2Session>) => Task<void>>): Server;
    export function createServer(options: ServerOptions): Server;
    export function createServer(onSession: owned<(session: owned<ServerHttp2Session>) => Task<void>>): Server;
    export function createServer(): Server;
    export function connect(authority: string, options: ClientSessionOptions): Task<ClientHttp2Session>;
    export function connect(authority: string): Task<ClientHttp2Session>;

### Provider construction

Only the provider holds these handles. Applications use the public operations above.

    export Server: constructor(handle: owned<ServerHandle>);
