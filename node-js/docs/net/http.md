# node:http

HTTP/1.1 servers and clients. This module owns `Headers`, `RequestOptions`, `IncomingMessage`, `ServerResponse`, `ClientRequest` and `Server`; `node:http2` reuses `Headers` from here and names it explicitly. `EventSubscription` is owned by `node:events`; `AddressInfo` by `node:net`; `Duplex` by `node:stream`. No local subscription or stream interface is declared.

## node:http

```ts
export class AgentOptions implements ImplicitlyCopyable {
    constructor();
    keepAlive: boolean | null;
    keepAliveMsecs: uint32 | null;
    maxSockets: uint32 | null;
    maxTotalSockets: uint32 | null;
    maxFreeSockets: uint32 | null;
    timeout: uint32 | null;
    scheduling: string | null;
}
export class Agent implements Copyable {
    constructor();
    constructor(options: AgentOptions);
    constructor(slot: AgentSlot);
    select(slot: mut<AgentSlot>): void;
    destroy(): void;
}
export function globalAgent(): Agent;
export function METHODS(): string[];
export function STATUS_CODES(): Map<uint32, string>;
export class Headers {
    constructor();
    get(name: string): string | null;
    getValues(name: string): string[];
    set(this: mut<Headers>, name: string, value: string): void;
    setValues(this: mut<Headers>, name: string, values: string[]): void;
    append(this: mut<Headers>, name: string, value: string): void;
    has(name: string): boolean;
    names(): string[];
    remove(this: mut<Headers>, name: string): void;
}

export class ServerOptions {
    constructor();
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
    protocol: string | null;
    path: string | null;
    method: string | null;
    headers: Headers | null;
    timeout: uint32 | null;
    setHost: boolean | null;
}

export class IncomingMessage implements ReadableSource, StreamCompletion {
    constructor(handle: owned<IncomingMessageHandle>);
    readonly method: string | null;
    readonly url: string | null;
    readonly statusCode: uint32 | null;
    readonly statusMessage: string | null;
    readonly httpVersion: string;
    readonly headers: Headers;
    trailers(): Headers;
    complete(): boolean;
    aborted(): boolean;
    read(): Task<uint8[] | null>;
    readText(): Task<string | null>;
    close(): void;
    setTimeout(milliseconds: uint32): void;
    onAborted(handler: owned<() => void>): origins<EventSubscription, handler>;
    onTimeout(handler: owned<() => void>): origins<EventSubscription, handler>;
    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>;
    onClose(handler: owned<() => void>): origins<EventSubscription, handler>;
    values(): AsyncSequence<uint8[]>;
    finished(): Task<void>;
}

export class ServerResponse implements WritableSink, StreamCompletion {
    constructor(handle: owned<ServerResponseHandle>);
    setStatusCode(code: uint32): void;
    statusCode(): uint32;
    setHeader(name: string, value: string): void;
    setHeaderValues(name: string, values: string[]): void;
    appendHeader(name: string, value: string): void;
    getHeader(name: string): string | null;
    getHeaderValues(name: string): string[];
    removeHeader(name: string): void;
    headersSent(): boolean;
    writableEnded(): boolean;
    writeHead(statusCode: uint32, headers: Headers): void;
    writeHead(statusCode: uint32): void;
    writeContinue(): void;
    writeEarlyHints(headers: Headers): void;
    flushHeaders(): void;
    addTrailers(headers: Headers): void;
    write(data: owned<uint8[]>): Task<void>;
    write(data: string): Task<void>;
    end(): Task<void>;
    end(data: string): Task<void>;
    end(data: owned<uint8[]>): Task<void>;
    close(): void;
    setTimeout(milliseconds: uint32): void;
    onFinish(handler: owned<() => void>): origins<EventSubscription, handler>;
    onTimeout(handler: owned<() => void>): origins<EventSubscription, handler>;
    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>;
    onClose(handler: owned<() => void>): origins<EventSubscription, handler>;
    finished(): Task<void>;
}

export class ClientRequest implements WritableSink, StreamCompletion {
    constructor(handle: owned<ClientRequestHandle>);
    setHeader(name: string, value: string): void;
    setHeaderValues(name: string, values: string[]): void;
    appendHeader(name: string, value: string): void;
    getHeader(name: string): string | null;
    getHeaderValues(name: string): string[];
    removeHeader(name: string): void;
    flushHeaders(): void;
    addTrailers(headers: Headers): void;
    setNoDelay(noDelay: boolean): void;
    setSocketKeepAlive(enable: boolean, initialDelay: uint32): void;
    write(data: owned<uint8[]>): Task<void>;
    write(data: string): Task<void>;
    end(): Task<void>;
    end(data: string): Task<void>;
    end(data: owned<uint8[]>): Task<void>;
    abort(): void;
    close(): void;
    setTimeout(milliseconds: uint32): void;
    response(): Task<IncomingMessage>;
    onResponse(handler: owned<(response: owned<IncomingMessage>) => Task<void>>): origins<EventSubscription, handler>;
    onInformation(handler: owned<(statusCode: uint32, headers: owned<Headers>) => void>): origins<EventSubscription, handler>;
    onUpgrade(handler: owned<(response: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>>): origins<EventSubscription, handler>;
    onTimeout(handler: owned<() => Task<void>>): origins<EventSubscription, handler>;
    onAbort(handler: owned<() => void>): origins<EventSubscription, handler>;
    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>;
    onClose(handler: owned<() => void>): origins<EventSubscription, handler>;
    finished(): Task<void>;
}

export class Server {
    constructor(handle: owned<ServerHandle>);
    listen(port: uint32, host: string): Task<AddressInfo>;
    listen(port: uint32): Task<AddressInfo>;
    address(): AddressInfo | null;
    close(): Task<void>;
    closed(): Task<void>;
    closeIdleConnections(): void;
    closeAllConnections(): void;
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
    onUpgrade(handler: owned<(request: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>>): origins<EventSubscription, handler>;
    onConnect(handler: owned<(request: owned<IncomingMessage>, socket: owned<Duplex>, head: owned<uint8[]>) => Task<void>>): origins<EventSubscription, handler>;
    onClientError(handler: owned<(error: Error, socket: Duplex) => void>): origins<EventSubscription, handler>;
    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>;
    onListening(handler: owned<() => void>): origins<EventSubscription, handler>;
    onTimeout(handler: owned<(socket: Duplex) => void>): origins<EventSubscription, handler>;
    onClose(handler: owned<() => void>): origins<EventSubscription, handler>;
}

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
```

The ASCII token rule in `src/network/token.ts` comes from
[the shared transport](https://github.com/tsoniclang/globals-mojo/blob/main/docs/network/http.md).
`test/native/http.mjs` checks the bytes of this private file.
The public header container checks names with this rule and allows
a leading colon only for a pseudo-header. HTTP/1 checks the full name
before writing any field. Keep the platform-specific error codes.

Imports used in signatures, not owned here: `EventSubscription` from `node:events`, `Duplex` from `node:stream`, `AddressInfo` from `node:net`.

## behavior

The server implements `closed()` under the [shared wait contract](net.md#waiting-for-server-close).

Agent reuses connections under the configured limits. Each Agent
constructor initializes the whole object; the no-argument constructor starts
with null option fields. Scheduling is fifo or
lifo. An invalid scheduling word fails with ERR_INVALID_ARG_VALUE. Node uses the defaults for
`maxSockets` and `maxFreeSockets` when they are zero. A zero
`maxTotalSockets` fails with ERR_OUT_OF_RANGE. HTTP passes
non-null options to the platform agent for validation. Destroy releases idle and active
sockets. A request using the global agent borrows the shared pool. STATUS_CODES
returns an independent map and METHODS returns an independent array of
uppercase method names. All timeout and delay fields and arguments in this
module are milliseconds. Test a reused connection, eventual peer closure after dropping an idle agent, explicit destroy, a
queued request at the socket limit and mutation of the returned status map
and method array.

A request accepts `response()` and `onResponse` before or after the
headers arrive. The response stays available even if the exchange or
connection ends on its own. A program gives up the saved response by
calling `close()` or `abort()` on the request. After either operation
a new handler stays silent and a new `response()` reports the failure
or `ERR_STREAM_PREMATURE_CLOSE`. A failure before the reply arrives
also prevents delivery. A wait already given a reply keeps it, even
if its caller resumes later. All readers share one body cursor.
Observe errors even without a listener. Each message gets a snapshot
of the headers. Trailers stay live.


- `createServer` returns a server that is not listening until `listen`. `listen` resolves with the bound address once the `listening` event fires. A bind failure rejects the returned task with the platform error and also delivers it to `onError`. A background failure remains a rejected promise.
- Every handler task passed to `createServer`, `request`, `get` or `onResponse` is started and observed by the wrapper. A failure is delivered to the owning object's `onError` subscribers, closes the response/request/connection as described below, and is never left unobserved or thrown into the event loop. If no `onError` subscriber is registered, the wrapper still observes the failure and closes the object.
- `onRequest` handlers are called in registration order, each with the request and response handles. The first handler to write or end owns the response; handlers must not use a response after `close()` or after its `end` task settles. A handler that returns without ending or closing the response leaves it open; `Server.close()` waits for it.
- `IncomingMessage.read()` returns the next chunk in arrival order; `readText()` uses the stream’s incremental UTF-8 decoder, preserving split characters and flushing once at EOF. `null` means EOF. The whole body is obtained by repeating until `null`. `headers` holds a snapshot and `trailers()` returns a copy; `trailers()` is empty before EOF and complete after `read()` has returned `null`.
- Response header changes before `writeHead` or the first body write; a change after `headersSent()` fails with `ERR_HTTP_HEADERS_SENT`. `writeHead` commits the status and copied headers, setting `headersSent()` even if the first body write carries the bytes. `writeContinue()` sends 100 Continue on a `checkContinue` request. `writeEarlyHints(headers)` sends 103 Early Hints with copied header values. `flushHeaders()` sends the current headers without ending the response. `addTrailers(headers)` appends copied trailers to a chunked response before it ends; on a non-chunked response Node discards them. `finished()` resolves when the response finishes or closes cleanly and rejects with the platform error on premature close or error; `writableEnded()` reports whether `end` was called. Both `write` forms resolve when Node accepts the chunk (backpressure); awaiting the task is the backpressure contract. `end()` flushes and finishes; `end(text)` writes UTF-8 and finishes; `end(bytes)` writes the bytes and finishes. A response ends or closes exactly once; later writes or ends fail in the task.
- `ClientRequest` headers are set before the first write or end. `flushHeaders()` sends the request headers without ending the request. `addTrailers(headers)` appends copied request trailers to a chunked request. `setNoDelay` and `setSocketKeepAlive` configure the underlying connection; `initialDelay` is milliseconds and values set before the connection exists are applied when it is created. `end` settles after the request body is flushed and the request is handed off; it does not wait for the response body. The response arrives through `onResponse` handlers (`request`/`get` callbacks are registered as handlers in order). The handler owns the response and must read to EOF or `close()` it. A failing response handler closes the response and request and reports to the request's `onError`.
- `get` is `request` with method `GET` and no body.
- With an `onCheckContinue` or `onCheckExpectation` handler, Node emits that event instead of sending 100 Continue automatically; the handler calls `response.writeContinue()` and handles the request, or responds without continuing. A failing handler reports to the server's `onError` and closes the response and request. Without those handlers Node's automatic Expect handling remains.
- `abort()` stops an in-flight request, rejects pending write/end tasks with the abort error, rejects pending `response()` waits with `ECONNRESET: The request was aborted`, prevents response delivery, and fires `onAbort` and `onClose`. `close()` destroys the socket immediately and fails every pending task; `close()` after `abort()` or `end` is safe and idempotent. `Server.close()` stops accepting, waits for open responses and sockets, then resolves; `closeAllConnections()` destroys active connections and fails their pending tasks. `Server.close()` on a server that never listened rejects with the Node error code `ERR_SERVER_NOT_RUNNING`.
- `onUpgrade` and `onConnect` receive a `Duplex` (a `node:stream` wrapper for the connection) and the head bytes. The handler owns the duplex after the call and must close it; the server does not close it on the handler's behalf. A handler failure reports to the server's `onError` and closes the duplex.
- `onClientError` receives the error and a `Duplex`; the listener decides whether to close it. `setTimeout` on a request, response or message arms an idle timer; the corresponding `onTimeout` fires once and does not close the object; `0` clears it.
- `Headers` copies values at the call. Header names are case-insensitive; `names()` returns lower-case names in insertion order. HTTP/2 pseudo-header names beginning with `:` may be stored in `Headers`; `node:http` rejects them on outgoing HTTP/1 messages with `ERR_INVALID_HTTP_TOKEN`. `RequestOptions.headers` is read synchronously during `request` and never retained.
- `EventSubscription.close()` stops future calls and sets `isClosed()` to true; a call already in progress finishes. Closing during dispatch prevents any call that has yet to start, including calls due later in that dispatch. Async handler parameters are owned handles or owned byte arrays so no value is borrowed across an `await`.

### Server framing and failure

Keep a HEAD, 204 or 304 response bodyless even with Content-Length.
HTTP/1.0 receives a close-delimited stream if the length is unknown.
Honor Upgrade only with the matching Connection token and a listener.
Close an unhandled CONNECT. Reject a missing Host on HTTP/1.1 and
malformed requests with 400. The default response to an excessive
head is 431 and a request timeout gives 408. Keep the platform Date
and connection fields. Preserve a request body for an asynchronous
consumer until the response ends.

Report an unsuccessful request handler to the server. Before a final
head, send an empty 500 with Connection close and let the platform
drain unread input. After a final head, close without a second answer.
Leave completed responses alone. `finishFailedRequest` in
`src/http/messages-native.mjs` performs this operation on Node's native
response on the program thread. It can call a listener. A rejected
write closes the stream. If a client error listener throws, release
the socket before propagating the exception.

## errors

A synchronous operation throws at the call. A task delivers validation failures through the task. Codes include `ERR_INVALID_HTTP_TOKEN`, `ERR_INVALID_CHAR`, `ERR_SOCKET_BAD_PORT`, `ERR_INVALID_ARG_TYPE`, `ERR_INVALID_ARG_VALUE`. Runtime failures are task failures or events with the platform code at the start of the text: `ECONNREFUSED`, `ECONNRESET`, `ETIMEDOUT`, `EPIPE`, `ERR_HTTP_HEADERS_SENT`, `ERR_STREAM_PREMATURE_CLOSE`, `ERR_HTTP_REQUEST_TIMEOUT`, `ERR_SERVER_NOT_RUNNING`. Closing or aborting fails pending tasks once; a handler failure never crashes the process.

## omissions

| Name | Reason |
| --- | --- |
| `ClientRequest.socket()` | returns the platform socket handle; the public form has no raw host handle. |
| Node subclass hooks (`_implicitHeader`, `_write`, `_read`, `assignSocket`) | the form has no subclass or prototype hooks. |

## files and tests

Product paths: `src/http.ts`, `src/http.mjs`, `src/http.rules.json`.

Installed clients under `contract/cases/http/` include `failure.ts`, `get.ts`, `options.ts`, `post.ts`, `trailers.ts`.

The following scenarios are test requirements.

- GET server with status, header and text body via `end("text")`; client reads status, headers and full body.
- POST with `end(bytes)`, server echoes `Content-Length` and bytes.
- duplicate values, case-insensitive get, append, remove, `Headers` copy isolation.
- chunked request trailers after `read()` returns `null`.
- many awaited `write` calls arrive in order; `end()` after them.
- response with headers and empty `end()`; request with empty `end()`.
- header change after `writeHead` fails `ERR_HTTP_HEADERS_SENT`.
- closed port fails `onError` and pending `end` task with `ECONNREFUSED`.
- an invalid listen port, closing a server that never listened and a write to a closed request or response return tasks. Their failures are observed at `await` with the respective error codes.
- `abort` fails pending response/write tasks; `onAbort` and `onClose` fire once.
- `close` fails pending reads with `ERR_STREAM_PREMATURE_CLOSE`.
- failing `onRequest` task reaches `onError`, response closes, server serves the next request.
- failing `onResponse` task reaches request `onError`, response and request close.
- `close()` waits for the active response, then resolves; `closeAllConnections` fails it.
- `EADDRINUSE` rejects `listen` and reaches `onError` when the caller awaits the failure.
- invalid header name/value throws at the call.
- upgrade hands a `Duplex` to the handler; handler echoes bytes and closes it.
- closed `EventSubscription` receives no further calls; `isClosed()` is true.
- a response awaited after `end` with no listener registered is still available and its body is read.
- `writableEnded()` is false before `end` and true after; `finished()` resolves on completion and rejects on premature close.
- a request with `Expect: 100-continue` reaches `onCheckContinue`; `writeContinue()` sends the interim response and the body follows.
- a non-100 Expect header reaches `onCheckExpectation` and the handler responds.
- `writeEarlyHints` delivers copied headers through `onInformation` before final headers.
- `flushHeaders()` sends headers before the body and the client sees them early.
- `addTrailers` delivers response trailers through `trailers()` after EOF; request trailers round-trip too.
- `setNoDelay` and `setSocketKeepAlive` configure the connection and the request completes.
- `METHODS()` is independent and contains common methods; mutating it does not affect later calls.

## JavaScript implementation

The private `createRequestNative` takes one snapshot of request fields,
the header names and values, and the selected agent. Header order and
duplicates survive the conversion to Node options.

Use Promises for native waits and observe every asynchronous handler per design section 8. Registration and value access are synchronous. Raw Node handles stay private fields of the wrapper classes.

`src/http.ts` owns the Tsonic agent and declares its plain options and
`createAgent` with facts in `src/http.rules.json`. Construction validates
options using the target pool. The private `src/http/handles.ts` and
its rules describe `NativeAgent` and its infallible `destroy()` on the
program thread. HTTP supplies a native pool with this API.
They share the private `AgentSlot` in the same file. The two rows that
take a slot are reachable only in the library because no client can
construct a slot. The global factory invokes the constructor and request
creation calls `select` to choose a supplied pool. The JavaScript module imports its adapters from
`src/http/`. A single incoming handle shares a `StreamReader` and an incremental
`StringDecoder` across response consumers. Each outgoing operation passes
the original payload directly to the Node write or end method. Settled
response waits remove their registration in a finally block. Asynchronous
handlers use the same `events/transport` observer as TCP and UDP.

- `server(options fields...): native http.Server` and `request(options fields...): native http.ClientRequest` build Node plain option objects that existing descriptions cannot pass as values ("plain data that is not copied"), and call `http.createServer`/`http.request`. `get` reuses `request`.
- `setOutgoingHeader(nativeMessage, name, values: string[])`, `writeHead(nativeResponse, statusCode, names: string[], values: string[][])`, `writeEarlyHints(nativeResponse, names: string[], values: string[][])` and `addTrailers(nativeMessage, names: string[], values: string[][])` set typed header values onto Node messages whose declared value type is the union `string | number | string[]` and whose record type is dynamic. `writeContinue`, `flushHeaders`, `setNoDelay` and `setSocketKeepAlive` call the described Node methods directly; no new native helper is needed for them.
- `headerNames(nativeMessage, trailers: boolean): string[]`, `headerValues(nativeMessage, trailers: boolean, name: string): string[]` read Node's dynamic incoming header/trailer records.
- Typed event attachment helpers, one per exposed event, taking the native object and a void-returning sink and returning a remover `() => void`: `onRequest`, `onCheckContinue`, `onCheckExpectation`, `onUpgrade`, `onConnect`, `onClientError`, `onServerError`, `onListening`, `onServerTimeout`, `onServerClose`, `onMessageAborted`, `onMessageTimeout`, `onMessageError`, `onMessageClose`, `onResponseFinish`, `onResponseTimeout`, `onResponseError`, `onResponseClose`, `onRequestResponse`, `onRequestInformation`, `onRequestUpgrade`, `onRequestTimeout`, `onRequestAbort`, `onRequestError`, `onRequestClose`. Node's event listener arguments are one `Unknown[]`; each helper attaches a fixed event name with the fixed argument shape. The wrapper starts and observes the returned `Task`; the native sink returns `void`.
- Each helper has a `src/http/handles.rules.json` entry with fixed inputs, `thread: "program"`, `requires: "nothing"`, `fails` true only where the underlying Node call can throw synchronously, and reentry according to actual listener invocation. No caching, policy, timers, state or second implementation of HTTP behavior.


### Outgoing message identity

Use one local JavaScript function outgoing(message) in http/handles.
Give it two declarations. Each takes one real Node object, a ClientRequest
or a ServerResponse, and returns that object as OutgoingMessage. Both
classes already extend OutgoingMessage in Node. This operation only
returns its input. It cannot fail, retain a reference or call back.

Use that reference for headers, trailers, write, end and finished.
Keep the original object for request and response operations. The two
classes have the same JavaScript type tag. Sending a union directly
would give the native file a tagged container instead of a Node object.
Check identity on both paths, duplicate headers, trailers and write
failures. Keep write ownership and completion order.

### Construction boundary

The handle inputs of factory-created classes belong to the private module
`src/http/handles.ts`. Only this package can name them. The constructor
transfers ownership without exposing a platform object.

A response registration in `src/http/state.ts` carries its own removal
mark. Its subscription can set that mark after `src/http/client.ts`
has taken the handlers for delivery. Read the mark before each call.
Never hold the request lock through a callback.

The callback client checks deregistration before response delivery.
In `delivery.ts`, have one response handler close the next subscription.
Verify that the second handler never starts. Wait for natural close
on a 204 response before calling `response()` or adding a handler.
Repeat both checks after explicit `close()` and after `abort()`.
Failures in request, response, upgrade and timeout tasks reach their
respective error listeners and close the affected transport. An idle
connection checks the server timeout listener.

The HTTP listen operation uses the shared `finishOnce` in
`src/events/transport.mjs` for completion after listener removal.

A server uses the shared `node:net` address snapshot. Node supplies
numeric status codes, timeout values and HTTP versions directly.
Incoming header names and their arrays of values come from the same
distinct header or trailer record. Tests check an explicit Host header,
protocol, path, timeout values, server options and pool limits.

The HTTP listener shares `listenServer` and `closeServer` with TCP.
The platform supplies a typed information event with status and headers,
and supplies a Buffer for the head on connect and upgrade. Header arrays
are copied and numeric values become text. Server timeout fields and
status assignment use the typed properties of Node. Outgoing header
operations check token, value and send state before native access.
On request close store the error if there is no response or earlier
failure. A response waiter sees that failure or the saved response.
Only the first response is delivered. A natural close with a saved
response leaves it available. A call of a handler may throw before producing its
task. Report both that failure and a failed task through the owner.

Test empty, invalid and repeated fields, the tab and Latin-1 value
ranges, late header mutation, response waiter failure on abort, late and
removed handlers, early hints, duplicate listen, invalid request and
server options and failure before and after a task is created.

The installed request-errors client checks the Node 26.13.1 codes for
inconsistent header and request timeouts, a malformed URL, an HTTPS URL
and a path containing a space. The native HTTP check verifies header
arrays, invalid early hints, repeated abort and late stream completion.
Node aborts a live client request by scheduling the event and destroying
the stream. The abort operation has no input to validate and does not
call the abort listener on this stack. Errors raised by user error
listeners stop at the handler boundary.

The tail client reads bytes 61 E2 in hexadecimal until EOF. It checks
that the decoder emits `a` and one replacement character and a second
read at EOF returns null. Subscribing after a failed request never
delivers a response. Trailer names and values have passed HTTP validation
when Node receives the snapshot, so adding them cannot fail validation.

A Node request reports a response before close or a failure without a
response. On early exit from the byte sequence an incomplete response
is aborted. Check the first byte and the aborted state. The native
write test also checks a close after the bytes have drained.
Node 26.13.1 sets writableFinished, calls
the end callback and only then emits finish. The callback removes the
close listener. A close reaching that listener before completion is
therefore an error.

A server can listen again after close. Its `ListenerHold` uses the same
native server handle as TCP and releases registrations with the server.
For requests, keep an abort listener until abort is delivered or the
request closes without an abort. Node 26.13.1 `lib/_http_client.js`
lines 693–699 set `aborted`, queue abort on the next tick and destroy
the request. Lines 1183–1201 can deliver close before that tick when
the socket is still being assigned. The private `abortRequest` reads
the same request's `aborted` and `destroyed` flags and returns true
when it starts the abort. Record the abort in the request state then,
before either queued event settles the response. Preserve any failure
already observed. The public abort subscription still receives the
original Node event. Lines 877–880 deliver upgrade and
close on one stack, before a rejected handler's continuation can run.
The request error listener therefore ends after close and the last
handler, independent of the order of abort and close.

A failed handler task reaches the owner's `onError` listeners and closes the affected connection even without a listener, while an exception thrown by a synchronous listener is uncaught.
Keep error listeners through settlement of every started handler, including
ones that outlive close. Keep the server available for further requests.
Test two late failures after close, with and without an error listener,
and check that completion of the first leaves the second observed.

An `Agent` is a `Copyable` handle to a mutable connection pool. Use
`copy(agent)` to share it with request options while retaining the
original handle. Both refer to the same pool.

### Files of http

- `contract/cases/http/wire.out`, `contract/cases/http/wire.ts`
- `contract/cases/http/late-errors.out`, `contract/cases/http/late-errors.ts`
- `contract/cases/http/break.out`, `contract/cases/http/break.ts`
- `contract/cases/http/tail.out`, `contract/cases/http/tail.ts`
- `contract/cases/http/request-errors.out`, `contract/cases/http/request-errors.ts`
- `contract/cases/http/fields.out`, `contract/cases/http/fields.ts`
- `contract/cases/http/delivery.out`, `contract/cases/http/delivery.ts`
- `contract/cases/http/request-options.out`, `contract/cases/http/request-options.ts`
- `contract/cases/http/callbacks.out`, `contract/cases/http/callbacks.ts`
- `contract/cases/http/client.out`, `contract/cases/http/client.ts`
- `contract/cases/http/failure.out`, `contract/cases/http/failure.ts`
- `contract/cases/http/dropped-agent.out`, `contract/cases/http/dropped-agent.ts`
- `contract/cases/http/get.out`, `contract/cases/http/get.ts`
- `contract/cases/http/header-values.out`, `contract/cases/http/header-values.ts`
- `contract/cases/http/options.out`, `contract/cases/http/options.ts`
- `contract/cases/http/post.out`, `contract/cases/http/post.ts`
- `contract/cases/http/server.out`, `contract/cases/http/server.ts`
- `contract/cases/http/settings.out`, `contract/cases/http/settings.ts`
- `contract/cases/http/trailers.out`, `contract/cases/http/trailers.ts`
- `src/http.mjs`, `src/http.rules.json`, `src/http.ts`
- `src/http/agent-native.mjs`
- `src/http/base-native.mjs`
- `src/http/client.ts`
- `src/http/events-native.mjs`
- `src/http/handles.mjs`, `src/http/handles.rules.json`, `src/http/handles.ts`
- `src/http/headers.ts`
- `src/http/incoming.ts`
- `src/http/messages-native.mjs`
- `src/http/options.ts`
- `src/http/outgoing.ts`
- `src/http/response.ts`
- `src/http/server.ts`
- `src/http/state.ts`
- `src/http/stream-native.mjs`
- `src/http/upgrade.ts`
- `src/network/token.ts`
