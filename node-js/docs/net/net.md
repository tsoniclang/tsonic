# node:net

TCP and local-stream sockets. This module owns `AddressInfo`, `SocketAddress`, `BlockList`, `ConnectOptions`, `ServerOptions`, `Server` and `Socket`; `node:http`, `node:http2`, and `node:dgram` import `AddressInfo` from here and name it explicitly. `EventSubscription` belongs to `node:events`. `Socket` implements the `ReadableSource`, `WritableSink`, `StreamStage` and `StreamCompletion` interfaces of `node:stream` directly.

Socket text operations use UTF-8. Invalid UTF-8 becomes U+FFFD on read. Writes use no BOM.

## node:net

```ts
export class AddressInfo {
    constructor(address: string, family: string, port: uint32);
    readonly address: string;
    readonly family: string;
    readonly port: uint32;
}

export class SocketAddress {
    constructor();
    constructor(address: string, family: string, port: uint32, flowlabel: uint32);
    readonly address: string;
    readonly family: string;
    readonly port: uint32;
    readonly flowlabel: uint32;
}

export class ConnectOptions {
    constructor(host: string, port: uint32);
    host: string;
    port: uint32;
    localAddress: string | null;
    localPort: uint32 | null;
    family: int32 | null;
    autoSelectFamily: boolean | null;
    autoSelectFamilyAttemptTimeout: uint32 | null;
}

export class BlockList {
    constructor();
    addAddress(this: mut<BlockList>, address: string, type: string): void;
    addAddress(this: mut<BlockList>, address: string): void;
    addSubnet(this: mut<BlockList>, network: string, prefixLength: int32, type: string): void;
    addSubnet(this: mut<BlockList>, network: string, prefixLength: int32): void;
    addRange(this: mut<BlockList>, start: string, end: string, type: string): void;
    addRange(this: mut<BlockList>, start: string, end: string): void;
    check(address: string, type: string): boolean;
    check(address: string): boolean;
    check(address: SocketAddress, type: string): boolean;
    check(address: SocketAddress): boolean;
    rules(): string[];
}

export class ServerOptions {
    constructor();
    allowHalfOpen: boolean | null;
    pauseOnConnect: boolean | null;
    keepAlive: boolean | null;
    keepAliveInitialDelay: uint32 | null;
}

export class Server {
    constructor(handle: owned<ServerHandle>);
    listen(port: uint32, host: string): Task<AddressInfo>;
    listen(port: uint32): Task<AddressInfo>;
    listenPath(path: string): Task<void>;
    address(): AddressInfo | null;
    close(): Task<void>;
    closed(): Task<void>;
    getConnections(): Task<uint32>;
    maxConnections(): int32;
    setMaxConnections(value: int32): void;
    onConnection(handler: owned<(socket: owned<Socket>) => Task<void>>): origins<EventSubscription, handler>;
    onListening(handler: owned<() => void>): origins<EventSubscription, handler>;
    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>;
    onClose(handler: owned<() => void>): origins<EventSubscription, handler>;
}

export class Socket implements ReadableSource, WritableSink, StreamStage, StreamCompletion {
    constructor(handle: owned<SocketHandle>);
    connect(options: ConnectOptions): Task<void>;
    connect(port: uint32, host: string): Task<void>;
    connectPath(path: string): Task<void>;
    read(): Task<uint8[] | null>;
    readText(): Task<string | null>;
    write(data: owned<uint8[]>): Task<void>;
    write(data: string): Task<void>;
    end(): Task<void>;
    end(data: string): Task<void>;
    end(data: owned<uint8[]>): Task<void>;
    close(): void;
    resetAndDestroy(): void;
    pause(): void;
    resume(): void;
    setNoDelay(noDelay: boolean): void;
    setKeepAlive(enable: boolean, initialDelay: uint32): void;
    setTimeout(milliseconds: uint32): void;
    isConnected(): boolean;
    isDestroyed(): boolean;
    remoteAddress(): AddressInfo | null;
    localAddress(): AddressInfo | null;
    bytesRead(): int64;
    bytesWritten(): int64;
    ref(): void;
    unref(): void;
    onConnect(handler: owned<() => Task<void>>): origins<EventSubscription, handler>;
    onTimeout(handler: owned<() => Task<void>>): origins<EventSubscription, handler>;
    onDrain(handler: owned<() => Task<void>>): origins<EventSubscription, handler>;
    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>;
    onClose(handler: owned<(hadError: boolean) => void>): origins<EventSubscription, handler>;
    values(): AsyncSequence<uint8[]>;
    finished(): Task<void>;
}

export function createServer(options: ServerOptions, connectionListener: owned<(socket: owned<Socket>) => Task<void>>): Server;
export function createServer(options: ServerOptions): Server;
export function createServer(connectionListener: owned<(socket: owned<Socket>) => Task<void>>): Server;
export function createServer(): Server;

export function connect(options: ConnectOptions): Task<Socket>;
export function connect(port: uint32, host: string): Task<Socket>;
export function connectPath(path: string): Task<Socket>;
export function createConnection(options: ConnectOptions): Task<Socket>;
export function createConnection(port: uint32, host: string): Task<Socket>;
export function createConnection(path: string): Task<Socket>;

export function getDefaultAutoSelectFamily(): boolean;
export function setDefaultAutoSelectFamily(value: boolean): void;
export function getDefaultAutoSelectFamilyAttemptTimeout(): uint32;
export function setDefaultAutoSelectFamilyAttemptTimeout(milliseconds: uint32): void;

export function isIP(input: string): int32;
export function isIPv4(input: string): boolean;
export function isIPv6(input: string): boolean;
```

## behavior

### Waiting for server close

`Server.closed(): Task<void>` observes closure without initiating it.
It completes immediately only when the server is neither listening nor
closing. A server that has stopped accepting still waits for open
connections. The shared `ServerHandle` in `src/net/handles-host.js` records
the listening and close events before any public listener runs. The
address disappears when close starts, so it cannot distinguish these
states. Each caller registers its own `onClose` subscription before
waiting and removes only that subscription on completion. A later
listen starts a separate lifetime.

`src/net/closed.ts` owns the wait. One `Wake` per caller carries the
signal even if the event arrives before suspension. Use the same code
for TCP, local sockets, HTTP and HTTP/2 servers.

The `listening` event must mark the handle open before `listen`
completes. Node can set its `listening` flag earlier, especially with
an omitted host. Use the event for readiness. Register `waitListening`
immediately after starting the listener. Readiness, an error or an
early close must settle it once and remove all three subscriptions.
Check these paths directly for TCP, HTTP and HTTP/2.

In `net/closed.ts`, listen twice on the same TCP server and on the
same HTTP server. Start each listen after an asynchronous turn.
With and without an explicit host, call `closed()` and `close()`
immediately after `listen` completes. Await both and check that the
server no longer has an address. Also check that a TCP server trying
to use an occupied port gets `EADDRINUSE` at both `await` and `onError`.

The common client `net/closed.ts` checks two live waiters, a wait
before listen and another after close. For TCP and HTTP it starts
closing during a request and checks that a subsequent wait remains
pending while the server finishes its answer. A JavaScript promise
keeps running if the caller leaves. The Mojo socket release test also
checks a caller that drops a pending wait or the first close task.

All timeout and delay fields and arguments in this module are milliseconds.

- `listen` resolves with the bound address once the listener is listening; port `0` returns the assigned port. A second active listen call rejects with `ERR_SERVER_ALREADY_LISTEN`. A bind failure rejects the returned task with the platform error (`EADDRINUSE`, `EADDRNOTAVAIL`, `EACCES`) and also reaches `onError`. A background failure remains a rejected promise.
- The maximum connection count is a signed setting as in Node. An unset limit reads back as zero.
- `address()` returns `null` before listening and after `close()`; it is a copy. `close()` rejects with `ERR_SERVER_NOT_RUNNING` if the server never listened; otherwise it stops accepting, waits for open connections and resolves. It does not force sockets shut; a handler that never closes a socket prevents settlement. `close()` after a completed close is idempotent and resolves.
- `connect` connects and resolves with the connected socket only after the connection is established. Connection failures reject the task with the platform error and close the internal socket; no `Socket` value is produced. `connectPath` is the local-stream form; on a system without local sockets it fails in the task with the platform error. `createConnection` has the same behavior and overloads as `connect`, including the path overload.
- `ConnectOptions.autoSelectFamily` and `autoSelectFamilyAttemptTimeout` control the family selection attempt; `null` uses the current defaults. `getDefaultAutoSelectFamily`/`setDefaultAutoSelectFamily` and `getDefaultAutoSelectFamilyAttemptTimeout`/`setDefaultAutoSelectFamilyAttemptTimeout` read and change the process defaults; the attempt timeout is a positive millisecond value passed to Node for validation. `BlockList` is an independent mutable value. Insertions validate the case-insensitive family, then the address and range or prefix. The respective errors are `ERR_INVALID_ARG_VALUE`, `ERR_INVALID_ADDRESS`, `ERR_INVALID_ARG_VALUE` for reversed ranges and `ERR_OUT_OF_RANGE` for invalid prefixes. An invalid address in a text lookup gives false. For text lookup Node 26.13.1 uses IPv4 for a case-insensitive `ipv4` and IPv6 for any other family string. This includes an unknown family, although an insertion with that family fails. A `SocketAddress` carries its own family, so a separate family argument has no effect. `rules()` returns an independent list of normalized text rules. Exact addresses come first, followed by subnets and then ranges. Exact addresses are deduplicated and follow the platform map order. Programs must not rely on their order. Subnets and ranges each run newest first. IPv4-mapped IPv6 addresses match their IPv4 equivalents.
- `SocketAddress` is an immutable copied value. With no arguments its address is `127.0.0.1`, family is `ipv4`, and port and flow label are zero. The four-argument form requires an explicit address. Use `::` for the IPv6 unspecified address. An empty address or an address of the wrong family fails with `ERR_INVALID_ADDRESS`.
- The family is case-insensitive and reads back as `ipv4` or `ipv6`. IPv4 always reads back a zero flow label. IPv6 keeps a label from 0 through 1048575 and reports `ERR_OUT_OF_RANGE` above that range. The native IPv6 constructor in Node 26.13.1 can terminate the process on a larger label, so this bound is checked before constructing the address. IPv6 text follows Node's numeric spelling, with lowercase hexadecimal, compressed zeros, a dotted IPv4 tail where applicable and no zone suffix.
- `write` resolves when Node accepts the chunk into its send buffer; awaiting it is the backpressure contract. `write` encodes UTF-8. `end()` flushes and half-closes the write side; `end(text)` and `end(bytes)` write then half-close, and their task settles when the write side is finished. A failed or closed socket fails pending tasks and rejects later ones; nothing throws at the call for a runtime socket failure.
- `resetAndDestroy()` closes with a transport reset where the platform supports it and destroys the socket. It fails pending tasks once with `ERR_STREAM_PREMATURE_CLOSE` or the socket error, rejects later operations, and is safe after `close()`. On a connected Unix socket Node reports `ERR_INVALID_HANDLE_TYPE` at the call. The connection stays open. Verify that the next write and read succeed.
- A pending read uses the same readiness watch as the other byte streams. Closing the socket detaches the watch. A promise cannot cancel a read. Concurrent reads fail with `ERR_STREAM_BUSY`.
- `read()` returns chunks in arrival order; `readText()` decodes incrementally across chunk boundaries and flushes at EOF; `null` means EOF. The whole body is obtained by repeating until `null`. `close()` destroys immediately: pending `read`/`write`/`end` tasks fail once with `ERR_STREAM_PREMATURE_CLOSE` or the socket error, and later operations fail. A close during a pending read is explicit cancellation.
- Handler tasks for `createServer`, `onConnection`, `onConnect`, `onTimeout` and `onDrain` are started and observed by the wrapper. A failure is reported to the socket's or server's `onError` (creating a socket error report for a connection handler), closes that socket, and never escapes the event loop or becomes an unobserved rejection. If no `onError` subscriber exists, the wrapper still observes the failure and closes the socket.
- `Server` hands each accepted `Socket` to `onConnection` handlers and stops owning it; the handler must close it. With no handler, the socket is closed immediately. `Socket` from `connect` is owned by the caller.
- `setTimeout` arms an idle timer. A timeout leaves the socket open. New traffic can start another idle period and the same `onTimeout` listener can fire again. A delay of `0` clears the timer. `pause`/`resume` stop and restart `read` delivery; buffered data stays with Node. `setNoDelay` toggles Nagle; `setKeepAlive` toggles keep-alive and uses `initialDelay` in milliseconds.
- `EventSubscription.close()` stops future calls and sets `isClosed()` to true; a call already in progress finishes. `ref`/`unref` return nothing; handles are not passed around.

## errors

A synchronous constructor or setter throws at the call. For `listen`, `listenPath`, `connect`, `connectPath` and `createConnection`, including the socket methods, argument checks fail the returned task before changing socket state. The error code is `ERR_INVALID_ARG_TYPE`, `ERR_INVALID_ARG_VALUE`, `ERR_SOCKET_BAD_PORT` or `ERR_OUT_OF_RANGE`. Runtime failures appear in tasks or events with the platform code at the start: `ECONNREFUSED`, `ECONNRESET`, `ETIMEDOUT`, `EADDRINUSE`, `EADDRNOTAVAIL`, `ENOTFOUND`, `EPIPE`, `ERR_STREAM_PREMATURE_CLOSE`, `ERR_SERVER_ALREADY_LISTEN`, `ERR_SERVER_NOT_RUNNING`.

## omissions

| Name | Reason |
| --- | --- |
| `Socket._write`, `_read`, `allowHalfOpen` callback protocol | the form has no subclass or prototype hooks and no dynamic callback values. |
| `ref`/`unref` return value | the receiver is already an owned handle, so returning it would create a second handle alias. |

## files and tests

The following scenarios are test requirements.

- server on port 0; connect, write bytes and text, read back, end and close.
- `address()` port matches `listen(0)`, family is IPv4 or IPv6.
- local path listen and connect on a system with local sockets.
- connection refused rejects the task with `ECONNREFUSED`.
- `close()` fails a waiting `read` with `ERR_STREAM_PREMATURE_CLOSE`.
- many large awaited writes arrive intact in order.
- one idle period delivers one timeout, `setTimeout(0)` clears it.
- `end()` flushes and the peer observes EOF; `end(text)` and `end(bytes)` work.
- a port above 65535 fails at `await` with `ERR_SOCKET_BAD_PORT`. Empty paths and an invalid address family fail at `await` with `ERR_INVALID_ARG_VALUE`.
- limit refuses extra connections without closing the listener.
- failing connection handler reaches server `onError`; socket closes; server stays up.
- closed `EventSubscription` receives no further connections; `isClosed()` is true.
- `createConnection` overloads match `connect` for options, port/host and local path.
- IPv4 and IPv6 addresses, subnets and ranges are checked; `rules()` is an independent copy; invalid types throw `ERR_INVALID_ARG_VALUE`.
- `SocketAddress` copies address, family, port and flowlabel and works with `BlockList.check`.
- `resetAndDestroy` fails a pending read once and later operations fail.
  The client can connect before the server accepts, as on macOS. Wait
  for the server handler to start its read before resetting the peer.
- defaults round-trip for family selection and attempt timeout; `autoSelectFamily: true` connects on loopback; the default timeout setter throws for an invalid timeout and a bad per-connection timeout fails the connection task.

## JavaScript implementation

`ConnectFields` carries the host, port, local binding and family-selection
settings to both `connectNode(fields)` and `connectSocketNode(socket, fields)`.
One builder omits absent values in both forms.

Use Promises for native waits and observe every asynchronous handler per design section 8. Registration and value access are synchronous. Native helpers build Node options and adapt address records, typed events and block list access.

`src/net/host.js` with `src/net/host.d.ts`:
- `createServerNode(allowHalfOpen, pauseOnConnect, keepAlive, keepAliveInitialDelay): native net.Server` and `connectNode(fields): native net.Socket`, `connectPathNode(path): native net.Socket` build Node's plain options objects (a description cannot pass plain data that is not copied) and call `net.createServer`/`net.connect`. `createConnection` reuses the same builders. `server.listen` calls with a port/host or path use the typed descriptions directly. Address parsing for `isIP` and `SocketAddress` and the copying of `SocketAddress` values stay in Tsonic. `resetSocket` calls `resetAndDestroy` and preserves its error code. It can fail on a local socket and keeps no input. The default auto-select accessors call the described Node operations directly.
- `serverAddressFields`, `socketRemoteFields` and `socketLocalFields` read each address once. A missing address gives null. A local socket listener gives its path with an empty family and port zero. TCP and UDP endpoints return the fields of the private `AddressFields` record declared in `src/net/addresses.ts`. Its `addressInfo` function constructs the public snapshot. HTTP servers reuse the listener operation. No native socket is exposed.
- Typed event helpers taking the native object and a void-returning sink, returning a remover `() => void`: `onConnection`, `onServerListening`, `onServerError`, `onServerClose`, `onSocketConnect`, `onSocketClose`, `onSocketError`, `onSocketTimeout`, `onSocketDrain`. Node's event arguments are one `Unknown[]`; each helper fixes the event name and argument shape. The wrapper starts and observes the returned `Task`; the sink returns `void`.
- Each entry in `net.rules.json` fixes inputs, `thread: "program"`, `requires: "nothing"`, whether the synchronous Node call can throw and reentry according to actual listener invocation. No state, cache, timers or second socket implementation.


### Connection records

Keep the public address values and port checks in `src/net/addresses.ts`.
UDP, HTTP and HTTP/2 can use them without importing TCP. In
`src/net/handles.ts` import the JavaScript operations that produce TCP
address records together with their result types. This file also converts
the connection options before a connect call. Only a request for those
operations establishes the result type in the declaration reader.
A UDP client that only sends one datagram must build on its own.

### Block list storage

Each Tsonic `BlockList` owns a single Node `BlockList` through
`BlockListHandle` in `src/net/handles.ts`. Node owns the index, matching,
deduplication and order. A typed method supplies the default family
or the family carried by `SocketAddress`. It calls the corresponding
handle method. The private `BlockListHandle` in `src/net/handles-host.js`
extends Node's class. Its three insertion methods translate Node's
insertion errors through the shared `coded` adapter before returning
to the common Tsonic wrapper. The `blockRules` function returns Node's fresh array
directly. The handle stays on the program thread. None of its operations
calls user code. Only insertions can fail because Node validates the
address, family, range and prefix. The constructor has no arguments,
a malformed lookup returns false and reading the rules needs no I/O.

The prefix client mixes all three kinds, checks both group boundaries
and newest-first order within subnets and ranges, and compares distinct
exact addresses as a set. Editing a returned list leaves the index intact.
In Node 26.13.1 IPv4 and the corresponding mapped IPv6 spelling occupy
one exact entry, with the spelling of the last insertion. An IPv4 value
matches `::/0`, but an IPv4 lookup compares with an IPv6 range only if
both endpoints are mapped. A lookup written as mapped IPv6 uses all
128 bits for the range. Exercise each of these in the same client.

### Construction boundary

The handle inputs of factory-created classes belong to the private module
`src/net/handles.ts`. Only this package can name them. The constructor
transfers ownership without exposing a platform object.

The callback client checks a timeout handler that fails on an idle
loopback connection. The error reaches the socket listener and the
connection is destroyed. Reconnect after close checks the connect event.

Connect, listen, write and end use the shared `finishOnce` in
`src/events/transport.mjs` for completion after listener removal.

The installed TCP checks cover local binding, explicit connection
options and the returned payload. The lifecycle client checks duplicate
listen, unstarted close, repeated close and signed limits. The platform
checks in `test/native/network.mjs` verify completed, destroyed and failed
sockets, pending writes, finish and listener cleanup.

The TCP server adapter also owns the listener operations for the HTTP
families. `listenServer` starts a listener and waits for its ready event.
`closeServer` waits for the close callback even when another close is
underway. The public wrapper diagnoses a first close before listen.
`getConnectionsNative` reports Node's active count. Listen and count
failures keep the platform error code. Server creation only stores typed options. A socket
or server returned by Node supports idempotent destruction or close.
Test refusal on a released loopback port, queued accepts without handlers,
TCP and local listener errors, and delivery of a synchronous callback
failure to the error handler.

When a server runs out of file descriptors, Node closes the waiting connection on macOS and Linux.
An accepted socket with no connection listener is destroyed. Exercise
this on a loopback server. Test a bad local address on both connection
forms and verify the error at await. In IPv6 formatting every low
four-bit digit must produce an ASCII character. An invalid result is an
internal error because omitting the digit would change the address.

The tail client reads bytes 61 E2 in hexadecimal until EOF. It checks
that the decoder emits `a` and one replacement character and a second
read at EOF returns null. Native checks cover a saved socket error at close
and a close after the final write has finished.

A local path must name a socket. Passing an empty path to Node's
options form selects its TCP defaults, which would open the wrong
transport. The typed path operations reject that ambiguity. With a
nonempty string Node reports connection failures on the socket. Typed
writes use only text or bytes and end takes no payload. Both report
errors through callbacks and events. A close callback receives either
success or ERR_SERVER_NOT_RUNNING, both of which mean the listener has
stopped. An early exit from socket values closes the connection. Check
the first byte and await the close without an explicit socket close.

TCP sockets can reconnect and TCP servers can listen again. Each owns
a private `ListenerHold` through release, including across repeated close.
The transport observer tracks server and socket handler tasks separately.

The [callback rule](../io/events.md#kept-callbacks) retains error
listeners through the last outstanding handler. An exception in a
synchronous listener is uncaught. The `late-errors.ts` client starts
two handlers and waits until both have registered their waits before
closing the server. Then it fails one handler at a time.
Check both deliveries with a listener and both completions without one.

### Files of net

- `contract/cases/net/closed.out`, `contract/cases/net/closed.ts`
- `contract/cases/net/late-errors.out`, `contract/cases/net/late-errors.ts`
- `contract/cases/net/break.out`, `contract/cases/net/break.ts`
- `contract/cases/net/tail.out`, `contract/cases/net/tail.ts`
- `contract/cases/net/connection-errors.out`, `contract/cases/net/connection-errors.ts`
- `contract/cases/net/lifecycle.out`, `contract/cases/net/lifecycle.ts`
- `contract/cases/net/tcp-options.out`, `contract/cases/net/tcp-options.ts`
- `contract/cases/net/prefixes.out`, `contract/cases/net/prefixes.ts`
- `contract/cases/net/callbacks.out`, `contract/cases/net/callbacks.ts`
- `contract/cases/net/addresses.out`, `contract/cases/net/addresses.ts`
- `contract/cases/net/busy.out`, `contract/cases/net/busy.ts`
- `contract/cases/net/cancel-read.out`, `contract/cases/net/cancel-read.ts`
- `contract/cases/net/connections.out`, `contract/cases/net/connections.ts`
- `contract/cases/net/echo.out`, `contract/cases/net/echo.ts`
- `contract/cases/net/ip-comparison.out`, `contract/cases/net/ip-comparison.ts`
- `contract/cases/net/option-values.out`, `contract/cases/net/option-values.ts`
- `src/net/host.js`, `src/net/host.d.ts`, `src/net.ts`
- `src/net/addresses.ts`
- `src/net/blocklist.ts`
- `src/net/closed.ts`
- `src/net/handles-host.js`, `src/net/handles-host.d.ts`, `src/net/handles.ts`
- `src/net/ip.ts`
