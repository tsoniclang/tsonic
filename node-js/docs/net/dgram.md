# node:dgram

A `Socket` owns one UDP endpoint (`udp4` or `udp6`). This module defines `RemoteInfo`, `SocketOptions` and `Socket`. `AddressInfo` comes from `node:net` and `EventSubscription` from `node:events`.

## node:dgram

```ts
export class RemoteInfo {
    constructor(address: string, family: string, port: uint32, size: uint32);
    readonly address: string;
    readonly family: string;
    readonly port: uint32;
    readonly size: uint32;
}

export class SocketOptions {
    constructor(family: string);
    family: string;
    reuseAddr: boolean | null;
    ipv6Only: boolean | null;
    recvBufferSize: uint32 | null;
    sendBufferSize: uint32 | null;
}

export class Socket {
    constructor(handle: owned<SocketHandle>);
    bind(port: uint32, address: string): Task<void>;
    bind(port: uint32): Task<void>;
    connect(port: uint32, address: string): Task<void>;
    connect(port: uint32): Task<void>;
    disconnect(): void;
    address(): AddressInfo;
    remoteAddress(): AddressInfo | null;
    send(message: owned<uint8[]>): Task<uint32>;
    send(message: owned<uint8[]>, port: uint32): Task<uint32>;
    send(message: owned<uint8[]>, port: uint32, address: string): Task<uint32>;
    sendText(message: string): Task<uint32>;
    sendText(message: string, port: uint32): Task<uint32>;
    sendText(message: string, port: uint32, address: string): Task<uint32>;
    close(): Task<void>;
    isClosed(): boolean;
    setBroadcast(flag: boolean): void;
    setTTL(ttl: uint32): void;
    setMulticastTTL(ttl: uint32): void;
    setMulticastLoopback(flag: boolean): void;
    addMembership(multicastAddress: string, multicastInterface: string): void;
    addMembership(multicastAddress: string): void;
    dropMembership(multicastAddress: string, multicastInterface: string): void;
    dropMembership(multicastAddress: string): void;
    setRecvBufferSize(size: uint32): void;
    getRecvBufferSize(): uint32;
    setSendBufferSize(size: uint32): void;
    getSendBufferSize(): uint32;
    getSendQueueSize(): int64;
    getSendQueueCount(): uint32;
    ref(): void;
    unref(): void;
    onMessage(handler: owned<(message: owned<uint8[]>, info: owned<RemoteInfo>) => Task<void>>): origins<EventSubscription, handler>;
    onConnect(handler: owned<() => void>): origins<EventSubscription, handler>;
    onListening(handler: owned<() => void>): origins<EventSubscription, handler>;
    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>;
    onClose(handler: owned<() => void>): origins<EventSubscription, handler>;
}

export function createSocket(options: SocketOptions, messageListener: owned<(message: owned<uint8[]>, info: owned<RemoteInfo>) => Task<void>>): Socket;
export function createSocket(options: SocketOptions): Socket;
export function createSocket(family: string, messageListener: owned<(message: owned<uint8[]>, info: owned<RemoteInfo>) => Task<void>>): Socket;
export function createSocket(family: string): Socket;
```

## behavior

- `createSocket` creates an unbound socket. The family is `"udp4"` or `"udp6"`; any other text throws `ERR_INVALID_ARG_VALUE`. `bind` resolves when the address is bound; port `0` selects an ephemeral port and `address()` returns it. Calling `bind` twice rejects with `ERR_SOCKET_ALREADY_BOUND`. A bind failure rejects the task. If Node emits an error event, `onError` also receives it. For example, a port conflict emits an error. A duplicate bind fails without an event.
- `connect` binds the socket when needed and resolves once the socket is connected; `onConnect` fires once for the same connection. A connected socket receives datagrams only from its peer, and `remoteAddress()` returns a copy of that peer or `null` when not connected. `connect` on an already connected socket fails with `ERR_SOCKET_DGRAM_IS_CONNECTED`; `connect` after close fails with `ERR_SOCKET_DGRAM_NOT_RUNNING`. `disconnect()` clears the peer and returns to the unconnected state; on an unconnected socket it fails with `ERR_SOCKET_DGRAM_NOT_CONNECTED`. Connection failures follow the same task and event rule as bind.
- `send` takes ownership of its payload; the task resolves with the number of bytes sent once the system accepts the datagram. On an unconnected socket, a destination port is required and `address` defaults to the loopback address of the socket family when omitted; `send` without a destination fails with `ERR_SOCKET_DGRAM_NOT_CONNECTED`. On a connected socket, `send` without a destination uses the connected peer; supplying a port or address fails with `ERR_SOCKET_DGRAM_IS_CONNECTED`. `send` before `bind` auto-binds as in Node when a destination is supplied. A datagram larger than the platform limit rejects with `EMSGSIZE`. Awaiting the send task is the only flow control UDP has. `sendText` encodes UTF-8 then sends the bytes with the same destination overloads as `send`.
- `address()` returns a copy of the bound address; before any binding it reports the platform error (`EBADF` on Linux). After close it throws `ERR_SOCKET_DGRAM_NOT_RUNNING`. `close()` waits for accepted sends, closes the socket and resolves; a second `close()` rejects with `ERR_SOCKET_DGRAM_NOT_RUNNING`. `isClosed()` becomes true once close starts. Sends attempted after close reject with `ERR_SOCKET_DGRAM_NOT_RUNNING` or the platform socket-closed code. Node decides the last incoming datagram, including while sends drain. The [native listener rule](../io/events.md#ownership-and-dispatch) applies. Closing the socket allows already attached handlers to finish delivery of the current datagram. Closing an individual subscription prevents any further call to that listener, including one due later in the same dispatch.
- Send queue counters are available before bind and read zero then. Buffer size operations require an open handle and report platform errors when no buffer exists. Size values are in bytes, queue size is `int64` and queue count is `uint32`. A closed wrapper rejects these operations with `ERR_SOCKET_DGRAM_NOT_RUNNING`.
- Incoming datagrams are copied into a fresh `uint8[]` before the `onMessage` handler receives them; the handler may keep the array. `RemoteInfo.size` is the byte count. Handlers are called in arrival order. A handler returning a failing `Task` is observed by the wrapper, reported on `onError`, and does not stop later datagrams or become an unobserved rejection. With no `onError` subscriber the wrapper still observes the failure.
- Message listeners passed to `createSocket` are registered as the first `onMessage` handler. A listener failure follows the same rule as above.
- Joining or leaving a multicast group calls Node even before an explicit
  bind. Joining on an unbound IPv4 socket assigns a port on Linux. Leaving
  keeps the port. Use the supplied interface, or the default when omitted.
  A failed membership call can also assign a port, so Node alone observes
  whether the socket has a local address.
- On Linux `setBroadcast`, both TTL operations and `setMulticastLoopback`
  give `EBADF` before bind. A bound IPv4 socket rejects TTL 256 and
  unicast TTL 0 with `EINVAL`. Multicast TTL 0 is valid.
- `EventSubscription.close()` stops future calls and makes `isClosed()` true; a call already in progress finishes.

## errors

`bind`, `connect`, `send` and `sendText` report an invalid port through the returned task before changing socket state. Synchronous operations throw at the call. Argument errors include `ERR_SOCKET_BAD_PORT`, `ERR_INVALID_ARG_TYPE`, `ERR_INVALID_ARG_VALUE` and `ERR_OUT_OF_RANGE`. Runtime failures are task failures or `onError` events with the platform code at the start: `EADDRINUSE`, `EADDRNOTAVAIL`, `EMFILE`, `EMSGSIZE`, `ENETUNREACH`, `EHOSTUNREACH`, `EACCES`, `ERR_SOCKET_DGRAM_NOT_RUNNING`, `ERR_SOCKET_ALREADY_BOUND`, `ERR_SOCKET_DGRAM_IS_CONNECTED`, `ERR_SOCKET_DGRAM_NOT_CONNECTED`. The wrapper reports message handler failures to `onError`. An exception thrown by an `onError` listener itself goes to the uncaught exception handler.

## omissions

| Name | Reason |
| --- | --- |
| Callback-only constructor with a raw handle | the public form has no raw platform handle or Node callback constructor. |

## files and tests

`src/dgram.ts` and `src/dgram/state.ts` own public operations, port checks, connection state, accepted sends and the close barrier on both targets. The private `src/dgram/platform.ts` owns the JavaScript declarations, listener adapters, option access and queue queries. It uses the shared `src/events/transport` adapter. Installed cases `dgram/roundtrip.ts`, `dgram/options.ts` and `dgram/close.ts` cover connected and unconnected sends, delivery, addresses, buffer queries, duplicate bind, duplicate close and listener removal. The full test plan follows.

- two sockets on port 0 send bytes and text; received bytes are copied and `RemoteInfo` address/port/size match.
- In the installed `dgram/limits.ts` client, send empty and maximum-size
  datagrams on IPv4 and IPv6 loopback. Check the length, sender metadata and both
  edge bytes of every nonempty packet. Linux accepts 65,507 bytes on IPv4 and 65,527
  on IPv6. Check rejection one byte above each limit and explicitly
  check that 65,508 still works on IPv6. On macOS the default UDP
  datagram limit is 9,216 bytes for both families. Check both limits
  against the host, then send a small packet on the same socket.
- `address()` reports a non-zero assigned port; binding twice rejects with `ERR_SOCKET_ALREADY_BOUND`.
- send auto-binds and delivers a datagram.
- oversized datagram rejects the send task with `EMSGSIZE`.
- sends after close reject; `isClosed()` is true; second `close()` rejects.
- `close()` resolves after accepted sends complete and `onClose` fires.
- failing message handler reaches `onError`; a later datagram is still delivered.
- Before bind check the address and socket option errors. Join a local
  group using the loopback interface, verify a port was assigned and
  leave the group. Verify both TTL boundaries and that connect can
  succeed after a failed connection to port zero.
- closed `EventSubscription` receives no later datagram; `isClosed()` is true.
- a port above 65535 fails at `await` with `ERR_SOCKET_BAD_PORT` for binding, connecting and sending both text and bytes.
- `address()` and `remoteAddress()` return `node:net` `AddressInfo` copies.
- `connect` resolves, `onConnect` fires, `remoteAddress()` matches the peer, connected `send`/`sendText` without a destination round-trip.
- sending with a destination on a connected socket fails with `ERR_SOCKET_DGRAM_IS_CONNECTED`; sending without a destination on an unconnected socket fails with `ERR_SOCKET_DGRAM_NOT_CONNECTED`; `disconnect` restores unconnected sends.
- buffer getters and setters work while bound; queue counters are non-negative; unbound send counters read zero and closed sockets reject queries.

## JavaScript implementation

Use Promises for native waits and observe every asynchronous handler per design section 8. Registration and value access are synchronous. Native helpers adapt the `send` callback, the bound address and event arguments.

The native functions live in `src/dgram/platform.mjs` with rules in `src/dgram/platform.rules.json`.
- `createSocketNative(family, reuseAddr, ipv6Only, recvBufferSize, sendBufferSize): native dgram.Socket` builds Node's plain options object and calls `dgram.createSocket`. It installs a fallback error listener so Node can deliver an error event even without a user listener. The family is already checked by Tsonic. Buffer sizes are applied on bind.
- `bindNative` starts bind after installing the same event listeners as
  `connectNative`. Each returns a task with synchronous and event failures
  mapped to the Node code. Node detects duplicate binds. No binding or
  bound flags are stored in the wrapper. `setFlagNative`, `setTTLNative`
  and `membershipNative` select the requested socket method and preserve
  Node error codes. They cannot reenter a user listener.
- The native send and connect operations return Promises directly. Node retains the transferred byte array until it completes the send. The adapter maps callback errors to rejections, and the socket tracks outstanding sends for close. A null port selects the connected overload.
- `boundFields` and `peerFields` each obtain a single `AddressFields` record from Node. A disconnected socket gives null from Tsonic before querying the peer. The record and the public `AddressInfo` value belong to `node:net`.
- `onMessageNative` attaches the fixed `message` event and extracts the sender fields in native glue so no dynamic `RemoteInfo` record crosses the boundary. `onConnectNative`, `onListeningNative`, `onErrorNative` and `onCloseNative` use the same fixed-shape sink pattern. Each returns a remover `() => void`. The wrapper copies the incoming `Slice<uint8>` to `uint8[]` and observes the handler task. Buffer size and queue methods call the described Node methods directly.
- Each entry in `platform.rules.json` fixes inputs, `thread: "program"`, `requires: "nothing"`, whether the synchronous Node call can throw and reentry according to actual listener invocation. No caching, state, timers or second socket implementation.


### Construction boundary

The handle inputs of factory-created classes belong to the private module
`src/dgram/handles.ts`. Only this package can name them. The constructor
transfers ownership without exposing a platform object.

Check invalid families, unconnected queries, duplicate connection,
sending to a second destination, TTL limits and operations after close.
Each accepted send increments the pending count and releases it once,
including on failure. Closing waits for those sends.

Test UDP bind without an explicit host, address and connect failures,
send with the implicit loopback destination, oversize datagrams and a
message handler that throws at the call. A socket error does not leave
a listener or pending-send count behind. The platform reports the
endpoint through its live address methods.

The close-during-delivery client registers two listeners. The first
closes the socket. Check both byte values, a single close event and no
delivery after that event. The platform test also removes one listener
from the other during delivery.

A UDP socket ends once. Its error registrations wait for both close
and completion of the last observed message handler.

### Files of dgram

- `contract/cases/dgram/limits.out`, `contract/cases/dgram/limits.ts`
- `contract/cases/dgram/close-during-delivery.out`, `contract/cases/dgram/close-during-delivery.ts`
- `contract/cases/dgram/delivery.out`, `contract/cases/dgram/delivery.ts`
- `contract/cases/dgram/lifecycle.out`, `contract/cases/dgram/lifecycle.ts`
- `contract/cases/dgram/close.out`, `contract/cases/dgram/close.ts`
- `contract/cases/dgram/options.out`, `contract/cases/dgram/options.ts`
- `contract/cases/dgram/roundtrip.out`, `contract/cases/dgram/roundtrip.ts`
- `src/dgram.ts`
- `src/dgram/platform.ts`, `src/dgram/platform.mjs`, `src/dgram/platform.rules.json`
- `src/dgram/handles.ts`
- `src/dgram/state.ts`
