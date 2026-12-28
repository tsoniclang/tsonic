# node:http2

HTTP/2 cleartext (`h2c`) and TLS (`h2`) servers and clients. `Headers` is owned by `node:http` and imported from there; this module does not redeclare it. `AddressInfo` is owned by `node:net`; `EventSubscription` by `node:events`; `SecureContext` by `node:tls`. A session is one connection; each request/response is a stream exposing the shared read/write/end/close methods as its own methods, without stream inheritance.

## node:http2

```ts
export class Settings {
    constructor();
    headerTableSize: uint32 | null;
    enablePush: boolean | null;
    maxConcurrentStreams: uint32 | null;
    initialWindowSize: uint32 | null;
    maxFrameSize: uint32 | null;
    maxHeaderListSize: uint32 | null;
}

export class ServerOptions {
    constructor();
    settings: Settings | null;
    peerMaxConcurrentStreams: uint32 | null;
}

export class SecureServerOptions {
    constructor(key: owned<string>, cert: owned<string>);
    key: string;
    cert: string;
    ca: string | null;
    passphrase: string | null;
    minVersion: string | null;
    maxVersion: string | null;
    alpnProtocols: string[] | null;
    sniCallback: ((servername: string) => SecureContext | null) | null;
    settings: Settings | null;
    peerMaxConcurrentStreams: uint32 | null;
}

export class ClientSessionOptions {
    constructor();
    ca: string | null;
    cert: string | null;
    key: string | null;
    passphrase: string | null;
    rejectUnauthorized: boolean | null;
    servername: string | null;
    minVersion: string | null;
    maxVersion: string | null;
    settings: Settings | null;
    peerMaxConcurrentStreams: uint32 | null;
}

export class ClientSessionRequestOptions {
    constructor();
    endStream: boolean | null;
    exclusive: boolean | null;
    waitForTrailers: boolean | null;
    timeout: uint32 | null;
}

export class Server {
    constructor(handle: owned<ServerHandle>);
    listen(port: uint32, host: string): Task<AddressInfo>;
    listen(port: uint32): Task<AddressInfo>;
    address(): AddressInfo | null;
    close(): Task<void>;
    closed(): Task<void>;
    setTimeout(milliseconds: uint32): void;
    onSession(handler: owned<(session: owned<ServerHttp2Session>) => Task<void>>): origins<EventSubscription, handler>;
    onStream(handler: owned<(stream: owned<ServerHttp2Stream>, headers: owned<Headers>) => Task<void>>): origins<EventSubscription, handler>;
    onSessionError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>;
    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>;
    onTimeout(handler: owned<() => void>): origins<EventSubscription, handler>;
    onListening(handler: owned<() => void>): origins<EventSubscription, handler>;
    onClose(handler: owned<() => void>): origins<EventSubscription, handler>;
}

export class SecureServer {
    constructor(handle: owned<ServerHandle>);
    listen(port: uint32, host: string): Task<AddressInfo>;
    listen(port: uint32): Task<AddressInfo>;
    address(): AddressInfo | null;
    close(): Task<void>;
    closed(): Task<void>;
    setTimeout(milliseconds: uint32): void;
    onSession(handler: owned<(session: owned<ServerHttp2Session>) => Task<void>>): origins<EventSubscription, handler>;
    onStream(handler: owned<(stream: owned<ServerHttp2Stream>, headers: owned<Headers>) => Task<void>>): origins<EventSubscription, handler>;
    onSessionError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>;
    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>;
    onTimeout(handler: owned<() => void>): origins<EventSubscription, handler>;
    onListening(handler: owned<() => void>): origins<EventSubscription, handler>;
    onClose(handler: owned<() => void>): origins<EventSubscription, handler>;
}

export class ClientHttp2Session {
    constructor(handle: owned<SessionPlatform>);
    request(headers: Headers, options: ClientSessionRequestOptions): ClientHttp2Stream;
    request(headers: Headers): ClientHttp2Stream;
    ping(): Task<void>;
    ping(data: owned<uint8[]>): Task<void>;
    settings(): Settings;
    remoteSettings(): Settings;
    close(): Task<void>;
    destroy(): void;
    setTimeout(milliseconds: uint32): void;
    onSettings(handler: owned<(settings: owned<Settings>) => void>): origins<EventSubscription, handler>;
    onGoaway(handler: owned<(errorCode: uint32, lastStreamID: uint32, opaqueData: owned<uint8[]>) => void>): origins<EventSubscription, handler>;
    onTimeout(handler: owned<() => void>): origins<EventSubscription, handler>;
    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>;
    onClose(handler: owned<() => void>): origins<EventSubscription, handler>;
}

export class ServerHttp2Session {
    constructor(handle: owned<SessionPlatform>);
    ping(): Task<void>;
    ping(data: owned<uint8[]>): Task<void>;
    settings(): Settings;
    remoteSettings(): Settings;
    close(): Task<void>;
    destroy(): void;
    setTimeout(milliseconds: uint32): void;
    onSettings(handler: owned<(settings: owned<Settings>) => void>): origins<EventSubscription, handler>;
    onGoaway(handler: owned<(errorCode: uint32, lastStreamID: uint32, opaqueData: owned<uint8[]>) => void>): origins<EventSubscription, handler>;
    onTimeout(handler: owned<() => void>): origins<EventSubscription, handler>;
    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>;
    onClose(handler: owned<() => void>): origins<EventSubscription, handler>;
}

export class ServerHttp2Stream implements ReadableSource, WritableSink, StreamStage, StreamCompletion {
    constructor(handle: owned<StreamPlatform>);
    respond(headers: Headers, endStream: boolean, waitForTrailers: boolean): void;
    respond(headers: Headers, endStream: boolean): void;
    respond(headers: Headers): void;
    additionalHeaders(headers: Headers): void;
    sendTrailers(headers: Headers): void;
    onWantTrailers(handler: owned<() => void>): origins<EventSubscription, handler>;
    read(): Task<uint8[] | null>;
    readText(): Task<string | null>;
    write(data: owned<uint8[]>): Task<void>;
    write(data: string): Task<void>;
    end(): Task<void>;
    end(data: string): Task<void>;
    end(data: owned<uint8[]>): Task<void>;
    close(): void;
    closeWithCode(code: uint32): void;
    id(): uint32;
    closed(): boolean;
    destroyed(): boolean;
    setTimeout(milliseconds: uint32): void;
    onTrailers(handler: owned<(headers: owned<Headers>) => void>): origins<EventSubscription, handler>;
    onTimeout(handler: owned<() => void>): origins<EventSubscription, handler>;
    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>;
    onClose(handler: owned<() => void>): origins<EventSubscription, handler>;
    values(): AsyncSequence<uint8[]>;
    finished(): Task<void>;
}

export class ClientHttp2Stream implements ReadableSource, WritableSink, StreamStage, StreamCompletion {
    constructor(handle: owned<StreamPlatform>);
    responseHeaders(): Task<Headers>;
    sendTrailers(headers: Headers): void;
    onWantTrailers(handler: owned<() => void>): origins<EventSubscription, handler>;
    read(): Task<uint8[] | null>;
    readText(): Task<string | null>;
    write(data: owned<uint8[]>): Task<void>;
    write(data: string): Task<void>;
    end(): Task<void>;
    end(data: string): Task<void>;
    end(data: owned<uint8[]>): Task<void>;
    close(): void;
    closeWithCode(code: uint32): void;
    id(): uint32;
    closed(): boolean;
    destroyed(): boolean;
    setTimeout(milliseconds: uint32): void;
    onTrailers(handler: owned<(headers: owned<Headers>) => void>): origins<EventSubscription, handler>;
    onTimeout(handler: owned<() => void>): origins<EventSubscription, handler>;
    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>;
    onClose(handler: owned<() => void>): origins<EventSubscription, handler>;
    values(): AsyncSequence<uint8[]>;
    finished(): Task<void>;
}

export function createServer(options: ServerOptions, onSession: owned<(session: owned<ServerHttp2Session>) => Task<void>>): Server;
export function createServer(options: ServerOptions): Server;
export function createServer(onSession: owned<(session: owned<ServerHttp2Session>) => Task<void>>): Server;
export function createServer(): Server;

export function createSecureServer(options: owned<SecureServerOptions>, onSession: owned<(session: owned<ServerHttp2Session>) => Task<void>>): SecureServer;
export function createSecureServer(options: owned<SecureServerOptions>): SecureServer;

export function connect(authority: string, options: ClientSessionOptions): Task<ClientHttp2Session>;
export function connect(authority: string): Task<ClientHttp2Session>;
```

`Headers` is imported from `node:http`; `EventSubscription` from `node:events`; `AddressInfo` from `node:net`; `SecureContext` from `node:tls`.

All timeout and delay fields and arguments in this module are milliseconds.

## behavior

Both server classes implement `closed()` under the [shared wait contract](net.md#waiting-for-server-close).

- `connect(authority)` accepts `http://host:port` or `https://host:port` and resolves with the session after the connection, protocol preface and initial settings exchange. Connection and TLS failures reject the task with the platform error and close the internal session; no session value is produced. `createServer`/`createSecureServer` do not listen until `listen`; bind failures reject `listen` and reach `onError`. Await every started wait on the normal path.
- A server delivers connections through `onSession` and new streams through `onStream` with the request `Headers` (including `:method`, `:path`, `:scheme` and `:authority`). Handler tasks for sessions, streams and stream/session events are started and observed by the wrapper; a failure reaches the owning `onError`, closes the stream/session as described, and never escapes the event loop or becomes an unobserved rejection. A secure-server TLS handshake failure is reported on `onError` and the connection is dropped.
- `Settings` values are copied at the call. `settings()` returns local effective values; `remoteSettings()` returns the last peer values; `onSettings` receives a copy of each peer change. `null` means the setting was not supplied or reported; protocol defaults apply.
- `ClientHttp2Session.request(headers)` opens a stream and returns it immediately. Request headers include `:method`, `:path` and `:scheme`; a header whose name begins with `:` is a pseudo-header. `responseHeaders()` resolves with a copy once response headers arrive, rejects if the stream or session closes first. The body is read with `read()`/`readText()` until `null`; response trailers arrive through `onTrailers`.
- `ServerHttp2Stream.respond(headers)` sends response headers without ending; `respond(headers, true)` ends the stream. `additionalHeaders` sends an informational response before the final headers. `write(text)`/`write(bytes)` await HTTP/2 flow-control window availability; awaiting is backpressure. `end()`/`end(text)`/`end(bytes)` flush and send END_STREAM. A stream ends or closes once; later writes fail in the task.
- For both directions choose `waitForTrailers` when starting the request or response. After the last data frame the sender receives `onWantTrailers` and calls `sendTrailers` once. Calling it too early fails with `ERR_HTTP2_TRAILERS_NOT_READY`. `read`/`readText`/`write(text)`/`write(bytes)`/`end`/`close` follow the same flow-control and pending-task rules on both stream classes.
- Session `close()` is graceful: sends GOAWAY, refuses new streams, waits for active streams and resolves; `destroy()` is immediate and fails pending tasks once. Stream `close()` destroys the stream and fails pending tasks; `closeWithCode(code)` sends RST_STREAM and closes the stream. A session `destroy()` fails streams, `responseHeaders()` and pending `ping()` tasks with `ERR_HTTP2_STREAM_ERROR`/`ERR_STREAM_PREMATURE_CLOSE` or the session error.
- `ping()` resolves on PING ACK; `ping(data)` transfers its owned eight bytes to the platform. It rejects with `ERR_HTTP2_PING_CANCEL` or the session error if the session closes first. `onGoaway` receives a copy of the error code, last stream id and opaque payload bytes.
- `onStream` receives streams already associated with the server's session; a stream that no `onStream` handler claims is closed with RST_STREAM. `ServerHttp2Stream` and `ClientHttp2Stream` are owned by the handler that receives them; each must be answered/ended/closed. `Server.close()` waits for open sessions and streams; `destroy()` and stream `close()` are the explicit cancellation.
- `EventSubscription.close()` stops future calls and makes `isClosed()` true; a call already in progress finishes. `Headers` copies values at the call; `names()` returns lower-case names in insertion order, including pseudo-header names beginning with `:`.

## errors

Invalid settings and malformed header names throw at the call. The codes include `ERR_HTTP2_INVALID_SETTING_VALUE` and `ERR_INVALID_HTTP_TOKEN`. Node validates pseudo-headers for the particular operation on the copied fields. An unknown request name or a response with `:path` throws `ERR_HTTP2_INVALID_PSEUDOHEADER`. Duplicate request paths throw `ERR_HTTP2_HEADER_SINGLE_VALUE`. A request containing `:status` or an empty `:path` opens a stream on Node 26.13.1. A Node peer resets that stream with `ERR_HTTP2_STREAM_ERROR`. The `connect` task reports invalid settings and TLS versions. The `listen` task reports invalid ports with `ERR_SOCKET_BAD_PORT`. Validation precedes any connection or listener state change. Runtime failures are task failures or events with codes preserved at the start: `ECONNREFUSED`, `ECONNRESET`, `ERR_HTTP2_STREAM_ERROR`, `ERR_HTTP2_STREAM_CANCEL`, `ERR_HTTP2_SESSION_ERROR`, `ERR_HTTP2_GOAWAY_SESSION`, `ERR_HTTP2_PING_CANCEL`, `ERR_STREAM_PREMATURE_CLOSE`, `ERR_SERVER_NOT_RUNNING`. Closing or destroying fails pending tasks once; handler failures never crash the process.

## omissions

| Name | Reason |
| --- | --- |
| server push (`pushStream`, push options and push events) | RFC 9113 disables server push; the push protocol additionally exposes promised-stream callbacks and dynamic push records with no closed typed value form. |
| compatibility API (`createServer` with an HTTP/1 request handler) | HTTP/1 and HTTP/2 handlers use different stream types, and the form has no dynamic compatibility adapter between them. |
| `session.socket`, `setLocalWindowSize`, `getPackedSettings`, `getUnpackedSettings` | `session.socket` is a raw platform socket handle; packed settings are binary encodings rather than the typed `Settings` value. |
| `stream.priority`, `stream.sentInfoHeaders` | priority is removed by RFC 9113; sent-info headers are a dynamic record with no closed typed form. |

## Files and tests

The two providers use one copy of `src/http2.ts` and of `headers.ts`,
`options.ts`, `sessions.ts`, `state.ts` and `streams.ts` in `src/http2/`.
These own the public overloads, settings and header snapshots, request
options, response waits and notification order. The constructor inputs
are private to the package. `handles.ts` owns the platform references.
`server.ts` binds both server types to the net server handle. It destroys
a session if the handshake fails and guards the connected session before delivery. `session.ts` binds session operations.
`channel.ts` adapts a single Node stream to the common stream methods.
The corresponding JavaScript files register and remove native listeners.
Only secure server options carry a retained callback. The server takes
those options and moves the SNI callback into the platform registration.

The installed cases under `contract/cases/http2/` exercise the following paths.

- `clear.ts` sends a UTF-8 POST and checks headers, ping and the body.
- `secure.ts` tests a failed trust check, a trusted connection, peer
  settings, a ping payload, informational headers, byte output, a closed
  subscription and a ping after graceful close.
- `tail.ts` starts a new request in the close listener of a refused
  stream. It checks that a response of 200,000 bytes left unread does
  not block a second response on the same connection. Reading the first
  to the end then returns every byte.
- `failure.ts` checks synchronous server settings errors and task failures at `await` for client settings and listen ports. It also tests handler failure, stream closure,
  successful reuse of the session and connection refusal.
- `trailers.ts` checks premature trailers, ordered writes across the
  flow-control window and a final trailer.
- `secure-sessions.ts` checks the server notification before the
  first settings message, a client listener registered after those settings,
  two ping acknowledgements, graceful GOAWAY and session and server close.
  Run these over a clear connection and over TLS with the fixture certificate.
  Also end a separate session with destroy after a ping.
- `request-trailers.ts` sends a request trailer from the client
  and checks the server's copy, stream identities, text and byte writes,
  completion and close delivery.
- `cancel.ts` starts two response waits on the same stream and checks
  both failures after peer reset.
  A new stream on the same session must still succeed. Closing a client
  stream before response delivery also wakes its waiter.

The test plan also covers request trailers, peer settings notifications,
GOAWAY while a stream is active, a reset with a supplied code, a dropped
connection during a pending read, and suppressed delivery after removing
a subscription. Keep the distinction between an orderly end and a reset
in both directions.

## JavaScript implementation

Client and server pass typed snapshots of their TLS fields apart from
settings, ALPN protocols and SNI callbacks. The transport translates
these fields with the same builders as `node:tls`. A request supplies
one set of stream flags alongside its header names and values.

The platform adapters pass records containing the six supported settings and
use the shared HTTP header adapter. A record is a snapshot. No native function
inspects the layout of a Tsonic class or an object union. Clear and secure
servers both use the same native server protocol. The public session and
stream classes retain the operations specific to each direction.

The host supplies HTTP/2 framing, flow control, TLS negotiation, event
delivery and the callback that acknowledges a ping. The adapter maps that
callback to one Promise per ping. The stream reader and the transport error
adapter are shared with the other Node modules. The response stores the first
header snapshot or failure and wakes all waiting tasks. Each reader receives
its own Headers value. A finished wait removes its registration.

[Node HTTP/2 stream operations](https://nodejs.org/api/http2.html#http2streamadditionalheadersheaders)
distinguish informational headers and trailers.

Check immediate rejection of unknown and repeated pseudo-headers,
peer rejection after opening a stream, client stream destruction and delivery of a rejected session
handler to the server error listener.

The stream close code is already `uint32`, exactly the range Node accepts.
Response headers arrive once. A pending response has exactly one wake
ticket until completion. Close or reset the stream to interrupt the wait.

The HTTP/2 session handshake uses the shared `finishOnce` in
`src/events/transport.mjs` for completion after listener removal. The installed failure client checks that an HTTP/2
stream reset before headers rejects the pending response. Native checks
exercise server, session and stream timeouts and errors. In the session
destruction check, wait for the server's PING acknowledgement before
closing the listener. On macOS the client can receive settings before
that acknowledgement, and closing then can cancel the ping.

Both listener types reuse the `node:net` address snapshot. Check the
unbound address, repeated listen and close, the peer stream limit and
both sides of the frame size and initial window limits.

HTTP/2 shares TCP listener startup and close. Node supplies a complete
settings record while the session is live. After teardown there may be
no settings, so retain nullable fields. A stream may not have an id before
it is ready. A received request without a registered listener is closed
immediately. Test pseudo-header constraints on requests, responses and
trailers, connection failure before the first settings, a second
close, and both forms of handler failure.

A Node HTTP/2 session signals failure with an error event. It has no
`errored` property. A close without a preceding error before settings
arrive gives premature close. A plain server only receives validated
settings and an optional unsigned peer count. Its creation cannot fail
on these options. Secure creation checks malformed credentials at the
call. Timeout registration accepts an unsigned millisecond count and
has no validation error for this type.

Use a local session pair to check the missing stream id before ready,
settings after teardown, GOAWAY data, repeated replies, late additional
headers, a ping after a close, and stream disposal without a listener.
The installed cases check a wrong authority, malformed credentials and
pseudo-headers in trailers.

The tail client reads bytes 61 E2 in hexadecimal until EOF. It checks
that the decoder emits `a` and one replacement character and a second
read at EOF returns null. The installed client also checks that an
empty request path fails the stream. Native checks queue twelve pings
together. With the default limit ten succeed and two report cancellation.

Check that an early break after the first byte closes the HTTP/2
stream without closing the session. The same session must still
acknowledge a ping.

The handshake client connects to a local TCP peer that reads the opening
bytes and closes before sending its settings. The client awaits the failed
connection. A JavaScript promise has no cancellation operation on release.
The Mojo platform checks release of a pending handshake, a response wait
and a server close wait separately.

A server can listen again after close. Its `ListenerHold` uses the same
native server handle as TCP and releases registrations with the server.

A failed handler task reaches the owner's `onError` listeners and closes the affected connection even without a listener, while an exception thrown by a synchronous listener is uncaught.
Keep error listeners through settlement of every started handler, including
ones that outlive close. Keep the server available for further requests.
Test two late failures after close, with and without an error listener,
and check that completion of the first leaves the second observed.

The [TLS construction helper](tls.md) owns the SNI callback
through construction failure or the last server wrapper release.

### Files of http2

- `contract/cases/http2/closed.out`, `contract/cases/http2/closed.ts`
- `contract/cases/http2/late-errors.out`, `contract/cases/http2/late-errors.ts`
- `contract/cases/http2/handshake.out`, `contract/cases/http2/handshake.ts`
- `contract/cases/http2/break.out`, `contract/cases/http2/break.ts`
- `contract/cases/http2/tail.out`, `contract/cases/http2/tail.ts`
- `contract/cases/http2/lifecycle.out`, `contract/cases/http2/lifecycle.ts`
- `contract/cases/http2/cancel.out`, `contract/cases/http2/cancel.ts`
- `contract/cases/http2/clear.out`, `contract/cases/http2/clear.ts`
- `contract/cases/http2/failure.out`, `contract/cases/http2/failure.ts`
- `contract/cases/http2/request-trailers.out`, `contract/cases/http2/request-trailers.ts`
- `contract/cases/http2/secure-sessions.out`, `contract/cases/http2/secure-sessions.ts`
- `contract/cases/http2/secure.out`, `contract/cases/http2/secure.ts`
- `contract/cases/http2/settings.out`, `contract/cases/http2/settings.ts`
- `contract/cases/http2/trailers.out`, `contract/cases/http2/trailers.ts`
- `src/http2.ts`
- `src/http2/server.mjs`, `src/http2/server.rules.json`, `src/http2/server.ts`
- `src/http2/handles.mjs`, `src/http2/handles.rules.json`, `src/http2/handles.ts`
- `src/http2/headers.ts`
- `src/http2/options.ts`
- `src/http2/sessions.ts`
- `src/http2/session.mjs`, `src/http2/session.rules.json`, `src/http2/session.ts`
- `src/http2/state.ts`
- `src/http2/streams.ts`
- `src/http2/channel.mjs`, `src/http2/channel.rules.json`, `src/http2/channel.ts`
