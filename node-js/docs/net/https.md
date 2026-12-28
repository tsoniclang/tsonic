# node:https

HTTP/1.1 over TLS. `Headers`, `IncomingMessage`, `ServerResponse`, `ClientRequest` and `ServerOptions` fields shared in meaning are owned by `node:http`; this module imports those four types from `node:http` and does not redeclare them. `Agent`, `AgentOptions`, `Server`, `ServerOptions` and `RequestOptions` here are owned by `node:https`. `EventSubscription` is from `node:events`, `Duplex` from `node:stream`, `AddressInfo` from `node:net`, `TLSSocket` and `SecureContext` from `node:tls`.

## node:https

Agent and AgentOptions use the node:http contract with a TLS connection pool.
The pool tests check zero values for per-origin, free and total socket
limits. Server construction also accepts an empty initial context.

```ts
export class AgentOptions {
    constructor();
    keepAlive: boolean | null;
    keepAliveMsecs: uint32 | null;
    maxSockets: uint32 | null;
    maxTotalSockets: uint32 | null;
    maxFreeSockets: uint32 | null;
    timeout: uint32 | null;
    scheduling: string | null;
    ca: string | null;
    cert: string | null;
    key: string | null;
    passphrase: string | null;
    servername: string | null;
    rejectUnauthorized: boolean | null;
    pfx: string | uint8[] | null;
    ciphers: string | null;
    sigalgs: string | null;
    ecdhCurve: string | null;
}
export class Agent implements Copyable {
    constructor();
    constructor(options: AgentOptions);
    constructor(slot: AgentSlot);
    select(slot: mut<AgentSlot>): void;
    destroy(): void;
}
export function globalAgent(): Agent;

export class ServerOptions {
    constructor();
    constructor(key: owned<string>, cert: owned<string>);
    key: string | null;
    cert: string | null;
    pfx: string | uint8[] | null;
    ca: string | null;
    passphrase: string | null;
    requestCert: boolean | null;
    rejectUnauthorized: boolean | null;
    minVersion: string | null;
    maxVersion: string | null;
    ciphers: string | null;
    sigalgs: string | null;
    ecdhCurve: string | null;
    secureProtocol: string | null;
    alpnProtocols: string[] | null;
    ticketKeys: uint8[] | null;
    sniCallback: ((servername: string) => SecureContext | null) | null;
    alpnCallback: ((servername: string, protocols: string[]) => string | null) | null;
    keepAliveTimeout: uint32 | null;
    headersTimeout: uint32 | null;
    requestTimeout: uint32 | null;
    maxHeadersCount: uint32 | null;
    maxRequestsPerSocket: uint32 | null;
}

export class RequestOptions {
    agent: Agent | null;
    constructor(hostname: string, port: uint32);
    hostname: string;
    port: uint32;
    path: string | null;
    method: string | null;
    headers: Headers | null;
    timeout: uint32 | null;
    setHost: boolean | null;
    ca: string | null;
    cert: string | null;
    key: string | null;
    pfx: string | uint8[] | null;
    passphrase: string | null;
    ciphers: string | null;
    sigalgs: string | null;
    ecdhCurve: string | null;
    secureProtocol: string | null;
    servername: string | null;
    rejectUnauthorized: boolean | null;
    minVersion: string | null;
    maxVersion: string | null;
    alpnProtocols: string[] | null;
}

export class Server {
    constructor(handle: owned<ServerHandle>);
    listen(port: uint32, host: string): Task<AddressInfo>;
    listen(port: uint32): Task<AddressInfo>;
    address(): AddressInfo | null;
    close(): Task<void>;
    closed(): Task<void>;
    getConnections(): Task<uint32>;
    closeIdleConnections(): void;
    closeAllConnections(): void;
    setSecureContext(options: ServerOptions): void;
    setTicketKeys(keys: Slice<uint8>): void;
    getTicketKeys(): uint8[];
    keepAliveTimeout(): uint32;
    setKeepAliveTimeout(milliseconds: uint32): void;
    headersTimeout(): uint32;
    setHeadersTimeout(milliseconds: uint32): void;
    requestTimeout(): uint32;
    setRequestTimeout(milliseconds: uint32): void;
    timeout(): uint32;
    setTimeout(milliseconds: uint32): void;
    maxHeadersCount(): uint32;
    setMaxHeadersCount(count: uint32): void;
    maxRequestsPerSocket(): uint32;
    setMaxRequestsPerSocket(count: uint32): void;
    onRequest(handler: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>): origins<EventSubscription, handler>;
    onCheckContinue(handler: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>): origins<EventSubscription, handler>;
    onCheckExpectation(handler: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>): origins<EventSubscription, handler>;
    onSecureConnection(handler: owned<(socket: owned<TLSSocket>) => Task<void>>): origins<EventSubscription, handler>;
    onUpgrade(handler: owned<(request: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>>): origins<EventSubscription, handler>;
    onConnect(handler: owned<(request: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>>): origins<EventSubscription, handler>;
    onClientError(handler: owned<(error: Error, socket: Duplex) => void>): origins<EventSubscription, handler>;
    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>;
    onListening(handler: owned<() => void>): origins<EventSubscription, handler>;
    onTimeout(handler: owned<(socket: Duplex) => void>): origins<EventSubscription, handler>;
    onClose(handler: owned<() => void>): origins<EventSubscription, handler>;
}

export function METHODS(): string[];
export function STATUS_CODES(): Map<uint32, string>;
export function createServer(options: owned<ServerOptions>, requestListener: owned<(request: owned<IncomingMessage>, response: owned<ServerResponse>) => Task<void>>): Server;
export function createServer(options: owned<ServerOptions>): Server;

export function request(options: RequestOptions, callback: owned<(response: owned<IncomingMessage>) => Task<void>>): ClientRequest;
export function request(options: RequestOptions): ClientRequest;
export function get(url: string): ClientRequest;
export function get(url: string, callback: owned<(response: owned<IncomingMessage>) => Task<void>>): ClientRequest;
export function request(url: string): ClientRequest;
export function request(url: string, callback: owned<(response: owned<IncomingMessage>) => Task<void>>): ClientRequest;
export function get(options: RequestOptions, callback: owned<(response: owned<IncomingMessage>) => Task<void>>): ClientRequest;
export function get(options: RequestOptions): ClientRequest;
```

`Headers`, `IncomingMessage`, `ServerResponse` and `ClientRequest` are imported from `node:http`. `EventSubscription` from `node:events`; `Duplex` from `node:stream`; `AddressInfo` from `node:net`; `TLSSocket` and `SecureContext` from `node:tls`.

All timeout and delay fields and arguments in this module are milliseconds.

## behavior

The server implements `closed()` under the [shared wait contract](net.md#waiting-for-server-close).

- `Agent` and `AgentOptions` follow `node:http`: each `Agent` constructor initializes the whole object (the no-argument constructor starts with null option fields), and `globalAgent()` returns the shared TLS pool handle. `createServer` creates a TLS context from `key`/`cert` or `pfx`, the optional TLS fields and the server timeout fields. The no-argument `ServerOptions` constructor initializes every field with `null` defaults and permits an empty initial context for late selection through SNI. Node validates supplied credentials. The `(key, cert)` constructor initializes every field and sets both credentials. Each constructor initializes the whole object. `pfx` bytes and `ticketKeys` bytes are copied at the call. A malformed credential or option throws at the call. `setSecureContext` validates and replaces the context for new handshakes; established sockets keep their original context. `getTicketKeys` and `setTicketKeys` follow the opaque [TLS ticket contract](tls.md). Node copies exactly 48 bytes in each direction. `METHODS()` and `STATUS_CODES()` return independent copies. The server is not listening until `listen`; a bind error rejects `listen` and reaches `onError`. A background failure remains a rejected promise.
- The TLS handshake runs before HTTP parsing. Handshake failures are reported to `onClientError` and `onError`, never to `onRequest`; the connection is dropped. `onSecureConnection` runs after a successful handshake and before `onRequest`; a failing handler task reports to `onError` and closes the socket.
- Requests, responses, headers, streaming reads/writes, `end()`, `end(text)`, `end(bytes)`, backpressure, abort, close, upgrade/connect, `writeContinue`, `writeEarlyHints`, `flushHeaders`, response and request trailers, `setNoDelay`, `setSocketKeepAlive`, `checkContinue`/`checkExpectation`, `finished()` and `writableEnded()`, and `Server.close()`/`closeAllConnections()` follow `node:http` exactly. `onUpgrade`/`onConnect` receive a `Duplex` owned by the handler, which must close it. Every handler task is started and observed by the wrapper; failures close the associated object and reach `onError`, never becoming unobserved rejections.
- `request` and `get` use the same request/response ownership as `node:http`: `RequestOptions.headers` is copied at the call, response handlers own the response and must read to EOF or close it, and a received response remains available to `response()` and response handlers even with no listener until taken or the request closes. `rejectUnauthorized` defaults to true when `null`; `ca` replaces the trust store; `pfx` bytes are copied before the request task starts.
- `Server.close()` waits for in-flight responses and open TLS sockets; the caller keeps ownership of sockets delivered to `onSecureConnection` and must close them, otherwise `close()` waits.
- `EventSubscription.close()` stops future calls and makes `isClosed()` true; a call in progress finishes.

## errors

Same argument and header errors as `node:http`. TLS configuration errors throw at `createServer`/`request`/`setSecureContext`/`setTicketKeys` with `ERR_INVALID_ARG_TYPE`, `ERR_INVALID_ARG_VALUE` or the TLS parser error. Runtime socket and certificate errors are task failures or events with Node's code at the start: `ECONNREFUSED`, `ECONNRESET`, `ERR_TLS_CERT_ALTNAME_INVALID`, `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, `ERR_STREAM_PREMATURE_CLOSE`, `ERR_HTTP_HEADERS_SENT`, `ERR_SERVER_NOT_RUNNING`.

## omissions

| Name | Reason |
| --- | --- |
| Raw connection handles and Node subclass hooks | the public form has no raw host handle or subclass hooks, as in `node:http`. |
| Mixing HTTP/1 and HTTP/2 on one port | the HTTP/1 and HTTP/2 handler contracts use different stream types and the form has no dynamic compatibility adapter between them; mixed protocol servers are owned by `node:http2`. |

## files and tests

Product paths: `src/https.ts`, `src/https.mjs`, `src/https.rules.json`.

The following scenarios are test requirements.

- trusted self-signed server handles GET text and POST bytes; client reads status, headers and body.
- client without CA fails with a certificate verification error.
- `rejectUnauthorized: false` connects; `authorized()` is false.
- non-TLS client is rejected on `onClientError`/`onError`; server keeps serving.
- `close()` resolves after the in-flight response and refuses new connections.
- `closeAllConnections()` fails an in-flight response with premature close.
- configured keep-alive, headers and idle timeouts apply.
- malformed PEM throws at `createServer`.
- failing request handler reaches `onError`; a later request succeeds.
- upgrade over TLS hands a `Duplex` to the handler; handler echoes bytes and closes it.
- `Headers` and `RequestOptions.headers` behave exactly as in `node:http`.
- a server created with `pfx` bytes and passphrase accepts a verified client.
- `sigalgs`, `ecdhCurve`, `ciphers` and min/max version options configure a handshake; invalid values throw at the call.
- Use the full value returned by one server in the options of another and compare each byte. Check `setTicketKeys` separately. A wrong length throws `ERR_INVALID_ARG_VALUE` before any state change.
- a response awaited after `end` with no listener registered is still available.
- `onCheckContinue` with `writeContinue()` handles Expect 100-continue.
- `METHODS()` and `STATUS_CODES()` return independent copies.
- `alpnCallback` selects an offered protocol and reports it through `getAlpnProtocol()`.

## JavaScript implementation

The agent and client pass their scalar settings in records. They lend
PFX and ALPN inputs separately. The request lends one `HeaderSnapshot`
and selects its own agent. The native adapter reads that snapshot only
while building the request. `headerObject` constructs a fresh record and
copies each list of multiple values before Node can keep it. A server supplies the same
owned TLS fields and two callback inputs as `node:tls` and a separate
record of HTTP limits. The context setter shares TLS context fields.

The typed wrapper transfers SNI and ALPN callbacks from the owned server
options. HTTP header snapshots and protocol handlers come from `src/http`.
`src/tls/context.mjs` builds platform options for TLS and HTTPS,
including credential copies and callback adaptation. The native operations
in `src/https.mjs` start the platform server, select a connection pool and
submit requests. Both protocols use the same error and task observation
paths. Node already delivers the handshake failure to the client-error
listener. The HTTPS adapter also forwards it to the server error listener.

### Construction boundary

`ServerHandle` is private to HTTPS. Both protocols share the private
`AgentSlot` and `NativeAgent` of `http/handles.ts`. Only the package
can pass a slot to `Agent` or its `select` method. The default constructor
creates an independent pool. The global factory wraps the platform pool.
Requests use the supplied agent when present.

### Installed checks

The cases `https/pool.ts`, `https/post.ts` and
`https/handshake.ts` exercise the selected pool, trust, body length,
headers, context replacement, handshake failures and shutdown.

An error in the secure connection task reaches the HTTPS server error
listener and closes the accepted TLS socket.

The HTTPS layer uses TCP's connection count and socket destruction.
The platform pool destroys only Node sockets. Set optional server timeouts
and limits on construction and check request method, path, host, status
and body on loopback. The client trusts only the local test certificate.
Check credentials and synchronous callback failure separately from a
failed handler task.

The installed handshake client checks that malformed credentials fail
before listen or request I/O with the platform error code.

The HTTP server delegate owns the `ListenerHold`, including through
repeated listen. Secure connections use the HTTP server task observer.

A failed handler task reaches the owner's `onError` listeners and closes the affected connection even without a listener, while an exception thrown by a synchronous listener is uncaught.
Keep error listeners through settlement of every started handler, including
ones that outlive close. Keep the server available for further requests.
Test two late failures after close, with and without an error listener,
and check that completion of the first leaves the second observed.

An `Agent` is a `Copyable` handle to a mutable connection pool. Use
`copy(agent)` to share it with request options while retaining the
original handle. Both refer to the same pool.

The [TLS construction helper](tls.md) owns the SNI and ALPN callbacks
through construction failure or the last server wrapper release.

### Files of https

- `contract/cases/https/malformed.out`, `contract/cases/https/malformed.ts`
- `contract/cases/https/tickets.out`, `contract/cases/https/tickets.ts`
- `contract/cases/https/closed.out`, `contract/cases/https/closed.ts`
- `contract/cases/https/late-errors.out`, `contract/cases/https/late-errors.ts`
- `contract/cases/https/configured.out`, `contract/cases/https/configured.ts`
- `contract/cases/https/callback-failure.out`, `contract/cases/https/callback-failure.ts`
- `contract/cases/https/handshake.out`, `contract/cases/https/handshake.ts`
- `contract/cases/https/pool.out`, `contract/cases/https/pool.ts`
- `contract/cases/https/post.out`, `contract/cases/https/post.ts`
- `contract/cases/https/server.out`, `contract/cases/https/server.ts`
- `contract/cases/https/settings.out`, `contract/cases/https/settings.ts`
- `src/https.mjs`, `src/https.rules.json`, `src/https.ts`
- `src/https/handles.mjs`, `src/https/handles.rules.json`, `src/https/handles.ts`
- `src/https/options.ts`
- `src/https/server.ts`
