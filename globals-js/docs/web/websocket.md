## js:globals

### WebSocket

The standard WebSocket protocol global, not a `node:net` TCP socket wrapper and
not an external npm package. Typed events replace the event-listener map.

```ts
export class WebSocketMessage {
    constructor(data: string);
    constructor(data: Slice<uint8>);
    readonly data: string | uint8[];
}

export class WebSocketCloseEvent {
    constructor(code: int32, reason: string, wasClean: boolean);
    readonly code: int32;
    readonly reason: string;
    readonly wasClean: boolean;
}

export class WebSocket {
    static readonly CONNECTING: uint8 = 0;
    static readonly OPEN: uint8 = 1;
    static readonly CLOSING: uint8 = 2;
    static readonly CLOSED: uint8 = 3;
    constructor(url: string);
    constructor(url: string, protocols: Slice<string>);
    readonly url: string;
    protocol(): string;
    extensions(): string;
    readyState(): uint8;
    bufferedAmount(): int64;
    send(data: string): void;
    send(data: Slice<uint8>): void;
    close(): void;
    close(code: int32, reason: string): void;
    onOpen(listener: owned<() => void>): EventSubscription;
    onMessage(listener: owned<(message: WebSocketMessage) => void>): EventSubscription;
    onError(listener: owned<(error: Error) => void>): EventSubscription;
    onClose(listener: owned<(event: WebSocketCloseEvent) => void>): EventSubscription;
}
```

`EventSubscription` is the shared type from `events.md`.

**Behavior.** The constructor connects to an absolute `ws:` URL. It also
accepts `http:` and returns the corresponding `ws:` address in `url`.
A fragment makes the URL invalid. After validation, refuse `wss:` and
`https:` before opening a connection with
`ERR_TLS_UNAVAILABLE: TLS is not part of the library`.
`protocols` is copied synchronously before connecting. An invalid URL, invalid
protocol text or duplicate protocol fails synchronously with `Error` prefix
`ERR_INVALID_ARG_VALUE`. Connection progress and network failures arrive later
through `onOpen`, `onMessage`, `onError` and `onClose`. `onError` receives a
language error and does not close the subscription by itself. Each typed
subscription attaches one owned listener and returns the shared
`EventSubscription` whose `close()` removes it. `readyState()` reports the
standard numeric state: 0 for `CONNECTING`, 1 for `OPEN`, 2 for `CLOSING` and
3 for `CLOSED`, matching the static constants. `send` has two typed
overloads: a string sends UTF-8 text and a `Slice<uint8>` is copied into a
binary frame before returning. While `CONNECTING` either overload fails with `Error` prefix
`ERR_INVALID_STATE`. In `CLOSING` or `CLOSED` it returns normally and
discards the data. A send queued by an application can race peer closure.
`bufferedAmount()` reports queued bytes. `close()` closes with normal closure.
`close(code, reason)` validates a permitted close code (1000 or 3000-4999) and
UTF-8 reason length, failing with `ERR_INVALID_ARG_VALUE`, and is idempotent
after closing. The `close` event reports the final code, reason and clean flag.
After a valid peer close, keep its code and reason and set `wasClean`
even if the connection closes before the reply can be written.
`WebSocketMessage` carries one value in its readonly `data` field: UTF-8 text
as a string or bytes as an owned `uint8[]`. Its public constructor copies a
byte slice during the call. There are no nullable text and bytes fields.
`WebSocketCloseEvent` is an immutable plain-data snapshot. Closing the socket closes its open subscriptions and
releases their callbacks. Message and close-event snapshots are owned copies
created before listeners run. Retaining a snapshot never borrows the platform
event.

**Ownership and errors.** `WebSocket` is a handle, and `close()` is its explicit
end. `EventSubscription.close()` removes listeners independently. Message and
close-event snapshots contain owned data. `WebSocketMessage.data` bytes are
owned by the snapshot, and mutating them changes only that snapshot. Listeners
are `owned` callbacks called on the program thread,
serialized by the platform event loop, and must not move a loan across the
callback. Listener errors are platform uncaught errors and are not errors of
send or close. The constructor does not run code at module load. On a platform
without a native global `WebSocket`, the constructor fails with `Error` prefix
`ERR_NOT_SUPPORTED`. No npm package or `node:net` handshake implementation is
added. WebSocket operations do not take a `mut` receiver because the socket is
an external resource.

A removal token keeps the listener separately from conversion of the
event arguments. Open and close listeners detach before their only call
and end on return or failure. Other registrations end at removal or
through the close cleanup, including listeners never called. A listener
detaching itself retains its captures until it returns.

**JavaScript implementation.** `websocket.mjs` calls the standard global
`WebSocket` only inside the wrapper. It sets binary message handling so binary
frames are copied to bytes and returns one native removal token per listener.
The token is passed through the internal `src/subscriptions/handle.ts` handle so
every listener returns the shared pure Tsonic `EventSubscription`.
`websocket.rules.json` states retained callbacks are owned, called later,
repeatedly, possibly never after an error, on the program thread, serialized
and with native uncaught error handling. Tsonic checks the ready state immediately before sending.
The program thread cannot dispatch an event between that check and
the call. Node copies a byte view during `send`. Supply that view
directly and keep no loan. A listener is removed exactly once at explicit
close or socket close. A close event supplies its own code, reason and
clean flag. For an error event prefer the underlying error message,
then the event message and finally the text `WebSocket error`. Close and subscription removal do not fail for live handles. No input
loans are kept. No import-time work is added.

**Omissions.** `addEventListener`, `removeEventListener`, `onopen`, `onmessage`,
`onerror` and `onclose` writable fields are replaced by the four typed
subscription methods. Separate `sendText`, `sendBytes`, text and bytes aliases
are replaced by the two `send` overloads and the one `data` field. `binaryType`
is not exposed because messages already carry owned bytes or text. Protocol selection events, permessage-deflate
extension control and custom HTTP headers are omitted. The platform negotiates
extensions and headers. No WebSocket server is provided. Servers belong to the
HTTP and network modules or the test harness. Browser cookie and origin policy
is not added.

**Installed clients.** `contract/cases/websocket` contains `frames.ts`, `invalid.ts`
and `send.ts`. The loopback peer reads and checks the text and binary messages
and both close frames, replies to each close, and refuses a third handshake.
The client checks clean close events, removal of a close listener and delivery
of the refusal to the error listener. The four error clients throw from
one listener and check that a second one runs before the process exits
with that uncaught error. The JavaScript runner repeats `invalid.ts`
with the WebSocket global disabled and checks `ERR_NOT_SUPPORTED`.
Removing a later subscription leaves earlier listeners registered.
Registrations made on a closed socket return closed subscriptions.
The 123-byte limit for a close reason is checked on multibyte text.

**Required checks.** connect open, ready state constants, send text receive,
send bytes receive, close event, error on refused, subscription close, invalid
url, send before open, close code validation, message data union.
Protocol tests use a local loopback server owned by the test harness, not by
the library.

### Files of websocket

- `contract/cases/websocket/release.out`, `contract/cases/websocket/release.ts`
- `contract/cases/websocket/open-error.out`, `contract/cases/websocket/open-error.ts`
- `contract/cases/websocket/message-error.out`, `contract/cases/websocket/message-error.ts`
- `contract/cases/websocket/connection-error.out`, `contract/cases/websocket/connection-error.ts`
- `contract/cases/websocket/close-error.out`, `contract/cases/websocket/close-error.ts`
- `contract/cases/websocket/frames.out`, `contract/cases/websocket/frames.ts`
- `contract/cases/websocket/invalid.out`, `contract/cases/websocket/invalid.ts`
- `contract/cases/websocket/send.out`, `contract/cases/websocket/send.ts`
- `src/websocket.mjs`, `src/websocket.rules.json`, `src/websocket.ts`
- `src/websocket/handles.rules.json`, `src/websocket/handles.ts`
