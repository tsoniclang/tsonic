# node:tls

TLS over TCP with PEM or PFX credentials. This module owns `SecureContext`, `PeerCertificate`, `SecureContextOptions`, `ServerOptions`, `ConnectOptions`, `Server` and `TLSSocket`; `node:https` imports `TLSSocket` and `SecureContext` from here. `AddressInfo` is owned by `node:net`; `EventSubscription` by `node:events`. `TLSSocket` exposes the shared stream methods as its own methods and does not inherit from `node:net` or `node:stream`.

## node:tls

```ts
export class SecureContext implements ImplicitlyCopyable {
    constructor(handle: owned<SecureContextHandle>);
}

export class PeerCertificate {
    constructor(subject: string, issuer: string, subjectAltName: string, validFrom: string, validTo: string, fingerprint256: string);
    readonly subject: string;
    readonly issuer: string;
    readonly subjectAltName: string;
    readonly validFrom: string;
    readonly validTo: string;
    readonly fingerprint256: string;
}

export class SecureContextOptions {
    constructor();
    key: string | null;
    cert: string | null;
    pfx: string | uint8[] | null;
    ca: string | null;
    passphrase: string | null;
    ciphers: string | null;
    sigalgs: string | null;
    ecdhCurve: string | null;
    secureProtocol: string | null;
    minVersion: string | null;
    maxVersion: string | null;
}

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
    ticketKeys: uint8[] | null;
    alpnProtocols: string[] | null;
    sniCallback: ((servername: string) => SecureContext | null) | null;
    alpnCallback: ((servername: string, protocols: string[]) => string | null) | null;
}

export class ConnectOptions {
    constructor(host: string, port: uint32);
    host: string;
    port: uint32;
    servername: string | null;
    ca: string | null;
    cert: string | null;
    key: string | null;
    pfx: string | uint8[] | null;
    passphrase: string | null;
    ciphers: string | null;
    sigalgs: string | null;
    ecdhCurve: string | null;
    secureProtocol: string | null;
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
    setSecureContext(options: ServerOptions): void;
    setTicketKeys(keys: Slice<uint8>): void;
    getTicketKeys(): uint8[];
    onSecureConnection(handler: owned<(socket: owned<TLSSocket>) => Task<void>>): origins<EventSubscription, handler>;
    onListening(handler: owned<() => void>): origins<EventSubscription, handler>;
    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>;
    onClose(handler: owned<() => void>): origins<EventSubscription, handler>;
}

export class TLSSocket implements ReadableSource, WritableSink, StreamStage, StreamCompletion {
    constructor(handle: owned<TLSSocketHandle>);
    read(): Task<uint8[] | null>;
    readText(): Task<string | null>;
    write(data: owned<uint8[]>): Task<void>;
    write(data: string): Task<void>;
    end(): Task<void>;
    end(data: string): Task<void>;
    end(data: owned<uint8[]>): Task<void>;
    close(): void;
    pause(): void;
    resume(): void;
    setNoDelay(noDelay: boolean): void;
    setKeepAlive(enable: boolean, initialDelay: uint32): void;
    setTimeout(milliseconds: uint32): void;
    isConnected(): boolean;
    isDestroyed(): boolean;
    authorized(): boolean | null;
    getProtocol(): string | null;
    getCipherName(): string | null;
    getAlpnProtocol(): string | null;
    getPeerCertificate(): PeerCertificate | null;
    getServername(): string | null;
    remoteAddress(): AddressInfo | null;
    localAddress(): AddressInfo | null;
    bytesRead(): int64;
    bytesWritten(): int64;
    onTimeout(handler: owned<() => Task<void>>): origins<EventSubscription, handler>;
    onDrain(handler: owned<() => Task<void>>): origins<EventSubscription, handler>;
    onError(handler: owned<(error: Error) => void>): origins<EventSubscription, handler>;
    onClose(handler: owned<(hadError: boolean) => void>): origins<EventSubscription, handler>;
    values(): AsyncSequence<uint8[]>;
    finished(): Task<void>;
}

export function createServer(options: owned<ServerOptions>, secureConnectionListener: owned<(socket: owned<TLSSocket>) => Task<void>>): Server;
export function createServer(options: owned<ServerOptions>): Server;

export function connect(options: ConnectOptions): Task<TLSSocket>;
export function connect(port: uint32, host: string): Task<TLSSocket>;

export function createSecureContext(options: SecureContextOptions): SecureContext;
export function DEFAULT_MIN_VERSION(): string;
export function DEFAULT_MAX_VERSION(): string;
export function getCiphers(): string[];
export function checkServerIdentity(hostname: string, certificate: PeerCertificate): Error | null;
```

## behavior

The server implements `closed()` under the [shared wait contract](net.md#waiting-for-server-close).

Timeout and delay arguments in this module are milliseconds.
Server creation takes ownership of its options. The server retains the
two optional callbacks, moving them out of the options at construction.
The constructor takes its key and certificate strings by value. The
context replacement operation reads ordinary context fields only.
The installed tests create a temporary loopback identity with OpenSSL in
the test directory. No certificate or private key is installed with the module.

- `connect` resolves after the TCP connection and TLS handshake, including any required identity check. A certificate or socket failure rejects the task with the platform code at the start (`ERR_TLS_CERT_ALTNAME_INVALID`, `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, `ECONNREFUSED`, `ETIMEDOUT`) and closes the internal socket; no `TLSSocket` is produced. `connect(port, host)` uses host as the default SNI name when it is a DNS name. The wrapper supplies the credential text and copies `pfx` bytes before the first wait.
- `authorized()` is true only when verification succeeded; with `rejectUnauthorized: false` a failed verification permits the connection and leaves `authorized() === false`. `null` means the handshake has not completed.
- `getPeerCertificate()` returns a copy of the certificate strings, or `null` before the handshake or when the peer sent none. No native X.509 handle is exposed. `getCipherName`, `getProtocol`, `getAlpnProtocol` and `getServername` return copies or `null`.
- `read`/`readText`/`write`/`end`/`close`, backpressure, pending-task failure and half-close follow `node:net`. `close()` destroys the TLS session immediately and fails pending tasks once. `end()`/`end(text)`/`end(bytes)` flush, then send close-notify.
- `SecureContext` wraps the private handle type from `src/tls/handles.ts`; `createSecureContext` returns one and an SNI callback can select it. `createServer` creates its initial context from `key`/`cert` or `pfx`, `ca`, `passphrase`, the version limits, `ciphers`, `sigalgs`, `ecdhCurve`, `secureProtocol`, `alpnProtocols` and `ticketKeys`. The no-argument `ServerOptions` constructor initializes every field with `null` defaults and permits an initially empty context. A server may choose a context later through SNI. An explicit CA list can be used without a client certificate. Establishing a verified connection still requires an appropriate identity. The `(key, cert)` constructor also sets both credentials. `pfx` and `ticketKeys` bytes are copied at the call. Node reports errors parsing the key, certificate or PFX at the call. In Node 26.13.1 malformed CA text alone can pass construction. `createServer` does not listen until `listen`. A bind failure rejects `listen` and reaches `onError`. A background failure remains a rejected promise. Only a successful handshake reaches `onSecureConnection`. A failed handshake reaches `onError` and closes the connection.
- `getTicketKeys` returns an owned copy of an opaque value. `setTicketKeys` accepts that value on any server with the same provider. Node requires exactly 48 bytes. The provider defines the size because it owns ticket encryption and authentication. `setSecureContext` follows the context replacement rule below. `alpnCallback` runs synchronously during the handshake with the SNI name and offered protocols and returns the selected protocol or `null` (reject all offered protocols); a thrown error aborts the handshake and is reported as a TLS error.
- Handler tasks passed to `createServer` and `onSecureConnection` are started and observed by the wrapper. A failure reaches `onError` and closes the socket; it never escapes the event loop or becomes an unobserved rejection. With no `onError` subscriber the wrapper still observes the failure and closes the socket.
- `setSecureContext` affects new handshakes only; established sockets keep their original context. `sniCallback` runs synchronously during the handshake on the program thread; returning `null` keeps the default context, and a thrown error aborts the handshake and is reported as a TLS error. Both callbacks run on the program thread and keep no wrapper value after the call.
- `close()` on the server stops accepting and waits for open sockets; the caller owns sockets delivered to `onSecureConnection`/`connect` and must close them. `SecureContext` is retained by the server or socket that uses it and has no close.
- `EventSubscription.close()` stops future calls and makes `isClosed()` true; a call already in progress finishes.

## errors

`connect` and `listen` deliver validation errors through the returned task before opening a connection or binding a socket. Constructors, `createServer`, `createSecureContext`, `setSecureContext` and `setTicketKeys` throw at the call. Invalid ports, malformed credentials, wrong option types, wrong ticket-key lengths and invalid versions give `ERR_SOCKET_BAD_PORT`, `ERR_INVALID_ARG_TYPE`, `ERR_INVALID_ARG_VALUE` or the TLS parser error. Runtime TLS, socket and certificate errors are task failures or `onError` events with the platform code at the start: `ECONNREFUSED`, `ECONNRESET`, `ETIMEDOUT`, `ERR_TLS_CERT_ALTNAME_INVALID`, `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, `ERR_SSL_...`, `ERR_STREAM_PREMATURE_CLOSE`, `ERR_SERVER_NOT_RUNNING`.

## omissions

| Name | Reason |
| --- | --- |
| `TLSSocket.setServername` | Node requires the name before the handshake and can terminate the process if it is set later. Use `ConnectOptions.servername` since `connect` returns only after the handshake. |
| `TLSSocket.onSecureConnect` | Node emits the client event once during that handshake. The completion of `connect` delivers it. A server reports new peers through `Server.onSecureConnection`. |
| `TLSSocket` constructor with a raw `net.Socket` | the public form has no raw platform socket handle; use `connect` or the server listener. |
| `connect(port, host, options)` three-argument form | `ConnectOptions` already carries the host and port target, so the form has one target carrier on the single `connect` name. |
| Session-resumption callbacks (`newSession`, `resumeSession`) | they exchange opaque Node session handles and callback buffers with no portable closed value type. |
| `getCertificate()` / `getPeerX509Certificate()` | they return native X.509 handles; `PeerCertificate` is the portable value form. |

## files and tests

The following scenarios are test requirements.

- generated fixture; server accepts, client verifies with CA, text and bytes echo.
- client without CA fails verification with a certificate code.
- connection succeeds with `authorized() === false`.
- the server reads the SNI name supplied through `ConnectOptions.servername` with `getServername()`.
- two contexts selected by `sniCallback`; matching certificate is presented.
- offered protocol selected and reported by `getAlpnProtocol()`.
- `getProtocol()` is within min/max version.
- subject, issuer, validity and fingerprint are non-empty copies.
- new handshake uses the replaced context; established socket keeps the old one.
- `close()` fails a waiting read with `ERR_STREAM_PREMATURE_CLOSE`.
- a malformed server key throws at `createServer`. Both `connect` forms and `listen` return a task for a port above 65535, then `await` reports `ERR_SOCKET_BAD_PORT`.
- failing secure-connection handler reaches `onError`; later connection succeeds.
- bind error rejects `listen` and reaches `onError`.
- closed `EventSubscription` receives no further connections; `isClosed()` is true.
- `checkServerIdentity` returns `null` for a matching name and an `Error` text with a TLS code for a mismatch.
- server and client connect using `pfx` bytes and a passphrase.
- `sigalgs` and `ecdhCurve` configure the handshake. Invalid values throw at `createServer` or fail the `connect` task.
- Transfer the full value from one server to another and compare every byte. A wrong length throws `ERR_INVALID_ARG_VALUE` with the expected byte count before changing any key.
- `alpnCallback` selects a protocol from the offered list and reports it through `getAlpnProtocol()`.

## JavaScript implementation

Use Promises for native waits and observe every asynchronous handler per design section 8. Registration and value access are synchronous. Native helpers build Node options and adapt the peer certificate, the SNI callback and typed events.

`src/tls.mjs` with `src/tls.rules.json`:
- `createServerNode(fields, select, negotiate)` receives the server credentials and settings together. The owned fields transfer PFX, tickets and protocol names from the consumed options. Supply SNI and ALPN callbacks separately with their call and release rules.
- `connectNode(fields, pfx, alpnProtocols)`, `createSecureContextNode(fields, pfx)` and `setSecureContextNode(server, fields, pfx)` take scalar snapshots and borrow the caller's PFX or protocol list for the call. `src/tls/handles.ts` defines the private server and context fields shared with HTTPS.
- `src/tls/context.mjs` translates the snapshots to Node options. `setTicketKeysNode(server, keys)` copies the lent bytes and `getTicketKeysNode(server)` transfers the independent buffer returned by Node to the caller.
- Node's server options receive the SNI resolver and ALPN selector at creation. SNI maps a null result to the default context and a thrown error to the Node callback error. A rejected ALPN negotiation fails the handshake.
- `peerCertificate(socket)` copies the six certificate fields in one platform read. A missing certificate gives null. The native adapter uses the platform subject record for identity checks.
- `socketCipherName(socket): string | null`, `socketAlpnProtocol(socket): string | null` convert Node's cipher object and `false`/`null` ALPN value to text or `null`.
- `checkServerIdentityNative(hostname, fields): string | null` builds Node's certificate record from the copied strings, calls `tls.checkServerIdentity`, and returns a code-prefixed error text or `null`; the wrapper turns the text into `Error`.
- Typed event helpers taking the native object and a void-returning sink, returning a remover `() => void`: `onSecureConnection`, `onServerListening`, `onServerError`, `onServerClose`, `onSocketTimeout`, `onSocketDrain`, `onSocketError`, `onSocketClose`. Node's event arguments are one `Unknown[]`; each helper fixes the event name and argument shape. The wrapper starts and observes the returned `Task`; the sink returns `void`.
- Each entry in `tls.rules.json` fixes inputs, `thread: "program"`, `requires: "nothing"`, whether the synchronous Node call can throw and reentry according to actual listener invocation. No caching, state or second TLS implementation; certificate fixtures are generated by test setup, never committed to product paths.


### Construction boundary

The handle inputs of factory-created classes belong to the private module
`src/tls/handles.ts`. Only this package can name them. The constructor
transfers ownership without exposing a platform object.

The failure client checks rejected server and timeout tasks, error
listeners on the appropriate owner and shutdown without a final payload.

The TLS handshake uses the shared `finishOnce` in
`src/events/transport.mjs` for completion after listener removal.

Address snapshots reuse the `node:net` adapter. The negotiation case
uses the local certificate with verification enabled, a named protocol,
a version range and explicit server and client settings. Check empty
context creation, parser failures and both ticket-key length checks.
For a nonempty `ciphers` option, Node 26.13.1 groups colon-separated
entries beginning with `TLS_` or `!TLS_` as TLS 1.3 suites. Other
entries configure earlier protocols. A group with no match fails with
`ERR_SSL_NO_CIPHER_MATCH`. OpenSSL ignores unknown names inside a list
in which another name fits. A list of only separators fails with
`ERR_INVALID_ARG_VALUE`. Check both groups and the negotiated suite on
a connection restricted to one TLS 1.3 suite.

The peer subject and issuer are Node certificate records. Their fields
are strings or arrays of strings. The common-name check also accepts
plain text and `CN=` names supplied by the application. The adapter returns null if the peer supplied no certificate. A
certificate can be present even when verification failed. Its subject
alternative name can be absent. Cipher, protocol and negotiated names can be absent
on a closed or unnegotiated socket. Check these cases, default SNI,
construction failures, listener state and a rejected second listen
using only local fixtures. A ticket key buffer is checked for length
before Node receives a copy. The native TLS callback disposes an
unclaimed socket once.

The subjects client checks the common name as plain text and with a
`CN=` prefix, a malformed encoded subject, and alternative names that
override a matching common name. Invalid alternative name syntax gives
`ERR_TLS_CERT_ALTNAME_FORMAT`. The context-errors client checks the
platform rejection of malformed PEM, invalid protocol names and
malformed PFX records in both byte and text form. Also check invalid
replacement options and that a connection with a malformed context
fails at await. A connection without a listener is destroyed.
`src/tls/handles.ts` owns the JavaScript check for 48 bytes. TLS and
HTTPS call it before creating a server with ticket keys, replacing a
context with those options, or setting the keys themselves. The shared
options carry the bytes without assigning a size to another provider.
After the length check, Node accepts the buffer on the server's own
context. Keep the copy at each ownership boundary. The
JavaScript platform test checks the size, changes the caller’s copy
and confirms that each server retains its keys. Use an ephemeral local
certificate to resume a session on the second server after transfer.
Check TLS 1.2 and TLS 1.3 separately.

The tail client reads bytes 61 E2 in hexadecimal until EOF. It checks
that the decoder emits `a` and one replacement character and a second
read at EOF returns null. Also check an accepted connection with
no client certificate, explicit signature algorithms and default trust
with both a DNS name and a numeric address. The calls client throws
from two callbacks before a task exists. These failures reach the same
listeners as failures after the callbacks return tasks.

Destroying a Node TLS socket reports failures by event. If an error
listener throws, the shared subscription handler reports the exception
on the next tick. The connection guard still closes the socket.
Check a reader which breaks after the first byte while the server still
has the connection open. Socket close must follow the break.

The handshake client starts a connection to a local TCP peer.
That peer reads the opening bytes and closes before completing the
handshake. Await the failure. The connection task destroys the socket
on failure and delivers an owned socket on success. The caller losing
a promise cannot abort a handshake.
The tail client uses a trusted loopback certificate with only a common
name. A missing subject alternative name is reported as empty text.

A server can listen again after close. Its `ListenerHold` uses the same
native server handle as TCP and releases registrations with the server.
TLS sockets have one connection. Their error registrations end after
both close and settlement of all socket handlers.

The shared server constructor in `src/tls/context.mjs` takes ownership
of SNI and ALPN callbacks before building any options. Failure ends both.
Success attaches their end actions to the server listener group until
the last wrapper ends. Reopening the same server must preserve both
callbacks. The `tls/release.ts` client checks release on an unused server.
The platform callback test checks construction failure and the last of
two owners, including a callback after the simulated close event. HTTPS
and HTTP/2 use this same construction path.

### Files of tls

- `contract/cases/tls/tickets.out`, `contract/cases/tls/tickets.ts`
- `contract/cases/tls/ciphers.out`, `contract/cases/tls/ciphers.ts`
- `contract/cases/tls/lists.out`, `contract/cases/tls/lists.ts`
- `contract/cases/tls/selector.out`, `contract/cases/tls/selector.ts`
- `contract/cases/tls/signatures.out`, `contract/cases/tls/signatures.ts`
- `contract/cases/tls/release.out`, `contract/cases/tls/release.ts`
- `contract/cases/tls/handshake.out`, `contract/cases/tls/handshake.ts`
- `contract/cases/tls/break.out`, `contract/cases/tls/break.ts`
- `contract/cases/tls/tail.out`, `contract/cases/tls/tail.ts`
- `contract/cases/tls/calls.out`, `contract/cases/tls/calls.ts`
- `contract/cases/tls/subjects.out`, `contract/cases/tls/subjects.ts`
- `contract/cases/tls/context-errors.out`, `contract/cases/tls/context-errors.ts`
- `contract/cases/tls/listener.out`, `contract/cases/tls/listener.ts`
- `contract/cases/tls/negotiation.out`, `contract/cases/tls/negotiation.ts`
- `contract/cases/tls/failures.out`, `contract/cases/tls/failures.ts`
- `contract/cases/tls/callback.out`, `contract/cases/tls/callback.ts`
- `contract/cases/tls/roundtrip.out`, `contract/cases/tls/roundtrip.ts`
- `contract/cases/tls/settings.out`, `contract/cases/tls/settings.ts`
- `contract/cases/tls/sockets.out`, `contract/cases/tls/sockets.ts`
- `contract/cases/tls/verification.out`, `contract/cases/tls/verification.ts`
- `src/tls.mjs`, `src/tls.rules.json`, `src/tls.ts`
- `src/tls/context.mjs`
- `src/tls/handles.mjs`, `src/tls/handles.rules.json`, `src/tls/handles.ts`
- `src/tls/options.ts`
- `src/tls/support.ts`
