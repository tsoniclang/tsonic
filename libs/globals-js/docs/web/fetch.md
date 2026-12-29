## js:fetch

`Headers`, `FormData` and `Request` implement `Clone`. A second
owner of a handle observes updates to the same state. For a Request,
import `{ clone as share }` from `"lang:ownership"` and call
`request.share()` for that operation. The declared method
`request.clone()` creates a separate request before the body is used.
Cloning a Blob or File can share the immutable bytes. An outstanding
body read holds its guard while waiting for the response. It completes
on input, cancellation or failure even if the original request owner
has gone out of scope.

### Fetch, bodies, headers and requests

```ts
export class HeaderPair {
    constructor(name: string, value: string);
    readonly name: string;
    readonly value: string;
}

export class HeaderEntry {
    constructor(name: string, value: string);
    readonly name: string;
    readonly value: string;
}

export class Headers implements Clone {
    constructor();
    constructor(pairs: Slice<HeaderPair>);
    constructor(init: Headers);
    append(this: mut<Headers>, name: string, value: string): void;
    set(this: mut<Headers>, name: string, value: string): void;
    get(name: string): string | null;
    getSetCookie(): string[];
    has(name: string): boolean;
    delete(this: mut<Headers>, name: string): void;
    entries(): HeaderEntry[];
    keys(): string[];
    values(): string[];
    count(): uint32;
    forEach(callback: (entry: HeaderEntry) => void): void;
}

export class Blob implements Clone {
    constructor(handle: NativeBlob);
    prepare(target: mut<FetchInput<NativeBlob>>): void;
    constructor(data: Slice<uint8>, mediaType: string);
    constructor(text: string, mediaType: string);
    readonly size: int64;
    readonly type: string;
    bytes(): Task<uint8[]>;
    text(): Task<string>;
    stream(): ReadableStream;
    slice(start: int64): Blob;
    slice(start: int64, end: int64): Blob;
    slice(start: int64, end: int64, mediaType: string): Blob;
}

export class File implements Clone {
    constructor(data: Slice<uint8>, name: string, mediaType: string, lastModified: int64);
    readonly name: string;
    readonly lastModified: int64;
    readonly size: int64;
    readonly type: string;
    bytes(): Task<uint8[]>;
    text(): Task<string>;
    stream(): ReadableStream;
    slice(start: int64): Blob;
    slice(start: int64, end: int64): Blob;
    slice(start: int64, end: int64, mediaType: string): Blob;
    blob(): Blob;
}

export class FormDataEntry {
    constructor(
        name: string,
        text: string | null,
        bytes: uint8[] | null,
        fileName: string | null
    );
    readonly name: string;
    readonly text: string | null;
    readonly bytes: uint8[] | null;
    readonly fileName: string | null;
}

export class FormData implements Clone {
    constructor(handle: NativeFormData);
    prepare(target: mut<FetchInput<NativeFormData>>): void;
    constructor();
    append(this: mut<FormData>, name: string, value: string): void;
    append(this: mut<FormData>, name: string, value: Slice<uint8>, fileName: string): void;
    append(this: mut<FormData>, name: string, value: Blob): void;
    append(this: mut<FormData>, name: string, value: Blob, fileName: string): void;
    append(this: mut<FormData>, name: string, value: File): void;
    append(this: mut<FormData>, name: string, value: File, fileName: string): void;
    set(this: mut<FormData>, name: string, value: string): void;
    set(this: mut<FormData>, name: string, value: Slice<uint8>, fileName: string): void;
    set(this: mut<FormData>, name: string, value: Blob): void;
    set(this: mut<FormData>, name: string, value: Blob, fileName: string): void;
    set(this: mut<FormData>, name: string, value: File): void;
    set(this: mut<FormData>, name: string, value: File, fileName: string): void;
    get(name: string): string | null;
    getBytes(name: string): uint8[] | null;
    getAll(name: string): (string | uint8[])[];
    has(name: string): boolean;
    delete(this: mut<FormData>, name: string): void;
    entries(): FormDataEntry[];
    count(): uint32;
    forEach(callback: (entry: FormDataEntry) => void): void;
}

export class RequestInit {
    constructor();
    method: string | null;
    headers: Headers | null;
    body: string | uint8[] | ReadableStream | FormData | Blob | null;
    redirect: string | null;
    mode: string | null;
    credentials: string | null;
    cache: string | null;
    integrity: string | null;
    keepalive: boolean | null;
    signal: AbortSignal | null;
    referrer: string | null;
    referrerPolicy: string | null;
    duplex: string | null;
    priority: string | null;
}

export class Request implements Clone {
    prepare(target: mut<FetchInput<NativeRequest>>): void;
    constructor(input: string);
    constructor(input: string, init: RequestInit);
    constructor(input: URL);
    constructor(input: URL, init: RequestInit);
    constructor(input: Request);
    constructor(input: Request, init: RequestInit);
    readonly url: string;
    readonly method: string;
    readonly headers: Headers;
    readonly redirect: string;
    readonly mode: string;
    readonly credentials: string;
    readonly cache: string;
    readonly integrity: string;
    readonly keepalive: boolean;
    readonly destination: string;
    readonly referrer: string;
    readonly referrerPolicy: string;
    readonly signal: AbortSignal;
    bodyUsed(): boolean;
    body(this: mut<Request>): ReadableStream | null;
    values(this: mut<Request>): AsyncSequence<uint8[]> | null;
    bytes(this: mut<Request>): Task<uint8[]>;
    text(this: mut<Request>): Task<string>;
    blob(this: mut<Request>): Task<Blob>;
    formData(this: mut<Request>): Task<FormData>;
    clone(this: mut<Request>): Request;
}

export class ResponseInit {
    constructor();
    status: int32 | null;
    statusText: string | null;
    headers: Headers | null;
}

export class Response {
    constructor(handle: NativeResponse, hold: owned<BodyHold>);
    constructor();
    constructor(body: Slice<uint8>);
    constructor(body: Slice<uint8>, init: ResponseInit);
    constructor(body: string);
    constructor(body: string, init: ResponseInit);
    constructor(body: owned<ReadableStream>);
    constructor(body: owned<ReadableStream>, init: ResponseInit);
    constructor(body: FormData);
    constructor(body: FormData, init: ResponseInit);
    constructor(body: Blob);
    constructor(body: Blob, init: ResponseInit);
    constructor(body: null);
    constructor(body: null, init: ResponseInit);
    static redirect(url: string, status: int32): Response;
    static error(): Response;
    readonly status: int32;
    readonly statusText: string;
    readonly ok: boolean;
    readonly headers: Headers;
    readonly url: string;
    readonly redirected: boolean;
    readonly type: string;
    bodyUsed(): boolean;
    body(this: mut<Response>): ReadableStream | null;
    values(this: mut<Response>): AsyncSequence<uint8[]> | null;
    bytes(this: mut<Response>): Task<uint8[]>;
    text(this: mut<Response>): Task<string>;
    blob(this: mut<Response>): Task<Blob>;
    formData(this: mut<Response>): Task<FormData>;
    clone(this: mut<Response>): Response;
    readChunk(this: mut<Response>): Task<uint8[] | null>;
    cancelBody(this: mut<Response>): void;
}

export function fetch(input: string): Task<Response>;
export function fetch(input: string, init: owned<RequestInit>): Task<Response>;
export function fetch(input: URL): Task<Response>;
export function fetch(input: URL, init: owned<RequestInit>): Task<Response>;
export function fetch(input: Request): Task<Response>;
export function fetch(input: Request, init: owned<RequestInit>): Task<Response>;
```

`ReadableStream` is declared in `streams.md` and `AbortSignal` in `abort.md`.

**Behavior.** `fetch` uses the target’s network operation and returns when headers are available. `RequestInit.body` is exactly one
typed body or null: text, stored bytes, a readable stream, form data or a blob.
String, byte, form data and blob bodies are copied or serialized during the
call. A readable stream body is consumed and locked by the request or response
body, so the original wrapper must not be used afterward. String request
options use Web platform literal names: `redirect` is `follow`, `error` or
`manual`; `mode` is `cors`, `navigate`, `no-cors` or `same-origin`;
`credentials` is `include`, `omit` or `same-origin`; `cache` is `default`,
`force-cache`, `no-cache`, `no-store`, `only-if-cached` or `reload`; and
`referrerPolicy` is empty text, `no-referrer`, `no-referrer-when-downgrade`,
`same-origin`, `origin`, `strict-origin`, `origin-when-cross-origin`,
`strict-origin-when-cross-origin` or `unsafe-url`. `duplex` accepts `half` and
`priority` accepts `high`, `low` or `auto`. Invalid literal choices fail with
`Error` prefix `ERR_INVALID_ARG_VALUE`. Request construction fails
synchronously. A fetch call never throws synchronously and fails its task
instead. Every `Request` and `Response` constructor with an options argument
has a matching no-options form, and the options form takes a real non-null init
object. Request getters return the resolved platform string or boolean values
from the same literal sets.

Body operations consume the body once. A second read fails with `Error` prefix
`ERR_BODY_USED`. `body()` returns the concrete byte `ReadableStream`.
`values()` exposes the body as `AsyncSequence<uint8[]>` and each item is an
owned byte chunk. `readChunk()` returns owned bytes or null only at EOF.
Calling another consumer after `body()`, `values()` or `readChunk()` starts
fails with `ERR_BODY_USED`. Returning from a started `values()` iterator early cancels its
platform reader in the native async generator's finally block. A
pending next operation settles before a queued return. An iterator
returned before its first next operation has acquired no reader.
`cancelBody()` cancels the body and makes later reads fail. `Response` status
defaults to 200 when `status` is null. A status outside 200-599 or a non-empty
body with a null-body status (204, 205, 304) fails with
`ERR_INVALID_ARG_VALUE`. No body is allowed for those statuses. `Headers` names
are case-insensitive in lookup and normalized by the platform. Invalid names
or forbidden value characters fail with `ERR_INVALID_ARG_VALUE`. Name validation applies to `get`, `has` and `delete` as well as `append` and `set`.
`getSetCookie` returns set-cookie values in order. The records of `entries`,
`keys`, `values`, `forEach`, requests and responses preserve the iterator
order of Node Headers. Each cookie occupies its own position. The shared
`headerPairsOf` reads the iterator once, including every set-cookie pair. `Headers.append`, `set` and
`delete` mutate through `this: mut<Headers>`.

`Blob.slice` and `File.slice` use standard relative offsets: a negative start
or end counts from the end, a still-negative offset clamps to zero, an end past
size clamps to size, and end before start gives an empty Blob. `File.slice`
returns a `Blob` as the standard does. `File.blob()` returns a Blob copy with
the same bytes and media type. `FormData` keeps insertion order and file names
for byte entries. `append` and `set` overloads copy byte slices immediately,
copy Blob bytes with the supplied file name or the platform default, and copy
File bytes with the File name unless a name is supplied. `get` returns the text
entry or null and `getBytes` returns an owned copy of a byte entry or null.
`getAll` returns one owned array in insertion order whose items are each a
string for a text entry or an owned `uint8[]` for a byte entry. `Request` and
`Response` clone as the platform does. Clone after a body is
consumed fails with `ERR_BODY_USED`. An aborted `RequestInit.signal` fails the
fetch task with `Error` message beginning `AbortError`.

**Ownership and errors.** A fetch call never throws synchronously. Every
network, DNS, abort, redirect, decoding and invalid-input error is a task
failure. Constructors and synchronous methods throw `Error` with the listed
code prefix. Byte inputs to synchronous constructors and methods are
`Slice<uint8>` copied during the call. `RequestInit.body` bytes are a stored
`uint8[]`, and `fetch` takes `owned<RequestInit>` so no init loan or array
crosses the await. `Response` and `Request` byte results are owned `uint8[]`.
`body()` returns a concrete `ReadableStream` handle. A body has one
cancellation guard, never copied and never closed twice. The guard transfers
from the request to a live response and then to a body reader or `values()`
sequence. The last owner of a response, reader or values sequence cancels the
body through its own cancellation guard. JavaScript callers await a pending
operation or abort it explicitly. Releasing a promise does not stop it. Explicit
`cancelBody()` or `ReadableStream.cancel()` still works earlier. `values()`
owns its reader and early sequence close releases that reader. `Headers`,
`Blob`, `File` and `FormData` are handles without a close duty. `Blob.bytes`
and `Blob.text` results are owned copies.

**Library-only inputs.** Programs cannot name the internal handle types,
`BodyHold` or `FetchInput`. Preparation transfers a reference to an opaque
platform object within the library. Form serialization uses the same
entry storage, retaining file names and media types. An active body guard
owns its abort registration. Completion or release removes that registration.

**Transport.** This library supports plain HTTP and data URLs. A URL,
Request or redirect response can contain an HTTPS address without sending
anything. An attempt to follow it fails with
`ERR_TLS_UNAVAILABLE: TLS is not part of the library`. Resolve and check the
initial URL and every redirect before contacting the destination. A manual
redirect exposes the original response. The error mode refuses the redirect.

For HTTP follow mode use one manual platform fetch per hop under the same
cancellation signal. Stop after twenty redirects. Keep relative resolution,
method and body rules, and remove credentials when changing origins.
Replay only a repeatable request body. Preserve the bytes and content type
of form data. Release the abandoned response before another request.
Apply integrity to the final response only. Keep its final URL and redirected
flag through cloning. The bridge uses the public Node APIs and never
changes the process dispatcher. One test listens for any attempted connection
to a redirected secure origin, including a connection that fails immediately.

**Manual hops.** Keep the public request and its mode. A public
`no-cors` request requires follow mode under [Fetch](https://fetch.spec.whatwg.org/#main-fetch).
For that combination only, use Node's server-side `cors` on the internal
manual hop. This can change the Node-generated Sec-Fetch-Mode field. The
original method and header restrictions have already been applied. Do not
alter a caller's manual or error policy. Preserve the explicit referrer and
policy when overriding redirect. Apply the last recognized Referrer-Policy
value to the next URL. Never restore a referrer stripped on an earlier hop.

Keep one repeatable backup. Read it only for a redirect that preserves the
body. Retain the complete serialized bytes, including multipart boundaries,
and the original content type. A one-shot stream cannot be replayed. Only
303 can drop it without first requiring a repeatable body. Dispose unread
branches without waiting for a live sibling. Cancel the active reader on
abort. Check the same signal before each dispatch, before and after replay
and before returning. Do not turn cancellation into a second failure.

For final integrity use only the strongest supported metadata under
[Subresource Integrity](https://www.w3.org/TR/SRI/). Accept any matching
digest at that strength. Ignore unknown algorithms. Read the complete
decoded representation of a clone, including zero bytes, once. Leave the
original readable. Use the platform hash implementation. A mismatch fails
before the response escapes.

**JavaScript implementation.** `fetch/host.js` uses the platform globals.
The reader takes `nativeFetch` from `fetch/host.d.ts`. The bridges under
`fetch/` name their own host modules with explicit imports.

| Module under `src/fetch` | Responsibility |
| --- | --- |
| `body` | One cancellation guard, abort registration, cancellation and completion |
| `entities` | Header access and validation, Blob and File operations |
| `formdata` | Form entries, file metadata and decoding |
| `request` | Request construction, cloning, body reads and sequences |
| `response` | Response construction, cloning, reads, chunks, sequences and cancellation |
| `model.ts`, `validation.ts` | Shared typed data and Tsonic helpers |

`fetch/handles` owns opaque handle declarations and their identities.
`File` stores its name and timestamp as the two typed constructor
arguments. It shares byte storage and media type normalization with
`Blob`. An entry with no text always holds bytes. A byte entry always has
a file name, including the default
`blob`. Parsed file entries supply the platform file name and type.
The platform supplies every field of a Request and Response snapshot.
The bridge reads them directly. Cloning Headers or copying from their
checked entries does not validate them again. A public clone checks
body use before calling the host. The last remaining non-null request
body type after text, bytes, form data and blob is a readable stream.

Fetch and body reads are fallible tasks on the program thread. The
target converts Promises and byte iterables under design section 8.
`Blob.stream`, `File.stream`, `Response.body` and `Request.body` reuse
the byte stream in `streams.ts`.

**Omissions.** `Response.json`, `Request.json` and `Response.arrayBuffer`/
`Request.arrayBuffer`/`Blob.arrayBuffer` are omitted: JSON is not in the
language and no `ArrayBuffer` type is exposed. Use `bytes()`, `text()`,
`values()` and `FormData`. `FormData` from an HTML form is absent. Request
`mode` accepts the standard literal `navigate`, and platforms enforce
navigation rules. No browser-only policy behavior is added. `Headers` record
init from an open map is omitted. Use pairs or another `Headers`. Body
streaming is concrete through the single `body` union and `body()`. There is no
`DuplexLike` abstraction. Pass `body.values()` to
`Readable.from` to read the bytes through `node:stream`. Subclassing fetch
classes is omitted. `navigator.sendBeacon`, `XMLHttpRequest` and `window.fetch`
are absent.

**Installed clients.** `contract/cases/fetch` contains `basic.ts`, `bodies.ts`, `bytes.ts`, `empty.ts`, `live.ts`, `media.ts`, `sequence.ts`,
`entities.ts`, `model.ts`, `edges.ts`, `ownership.ts`, `request.ts`, `formdata.ts` and `overloads.ts`.

**Required checks.** get text, post bytes, headers case insensitive, headers set
cookie, redirect manual, body used twice, abort before response, abort mid body,
invalid status, blob slice, file metadata, form data entries, form data append
overloads, request option strings, request body union, response clone, request
clone, response body stream, request body stream, response values, request
values, response cancel body, response last owner, form data get all, request
response no init, invalid header names.


The installed examples in `contract/cases/fetch` check data URLs,
multipart files and media types, empty streams, cloning, chunk reads,
repeated use, abort and loopback connection lifetime. `ownership.ts` checks
absent bodies, transfer and clone, referrers, mode validation and Blob
snapshots. `request.ts` checks a
streaming POST, a blob with a media type, initial headers on both request and
response, and the error prefix for an invalid URL.

### Response lifetime

The single cancellation guard starts with the request. An active guard owns
exactly one target, a pending fetch controller, a request or a response.
A typed cancellation carries text, and cancellation before headers
records its final error message before aborting the controller. The
first cancellation wins. A canceled or finished guard has no target. On success, ownership
moves into the live response and then to any transferred body reader or
`values()` sequence. The guard is transferred once, never copied and never
closed twice. The last owner of a response, reader or values sequence cancels
the body through its own cancellation guard. JavaScript callers await a pending
operation or abort it explicitly. Releasing a promise does not stop it. Explicit
`cancelBody()` earlier is still possible and makes later reads fail. Never
abort merely because the headers arrived. Closing while waiting aborts the
work. A response without its guard has transferred or canceled its
body and cannot produce a new reader. A failed transfer restores its
guard so that a prior chunk reader can finish. Reading bytes or a chunk
holds one cancellation token until the task finishes. The signal is
checked before starting the fetch and a response can only be cloned
before use or cancellation. A listener registered before the fetch can
clone the unused response during abort delivery, before cancellation
reaches the original body. A clone whose signal has already fired
cancels its body immediately with that reason. Adding a listener alone
would miss that abort. The live client checks the failure of both reads.
Finishing or explicitly cancelling the body releases its resources.
The body subscription belongs to the abort signal. Detaching it
removes a native listener without invoking user code. The shared
subscription type also accepts fallible cleanup actions, so a drop
method must catch and report a failure even when its own action
cannot fail. Test failure
of the request before a response, completion of a leased iterator,
and release after the first item. If a
response is cloned, cancelling one reader leaves the other readable. Test
delayed bytes after headers, close before headers, a pending read during close
and release after the last reader. See [Fetch cancellation](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch#canceling_a_request).

Only library adapters can fill a private FetchInput. A read before an
adapter supplies its handle reports that internal error.

Use the stream cursor for response and request body reads and a Web
stream made from the next callback for uploads. Begin body use before
returning the cursor. On failed construction cancel the supplied stream.
See common LLD, JavaScript sequence boundaries.

### Files of fetch

- `contract/cases/fetch/basic.out`, `contract/cases/fetch/basic.ts`
- `contract/cases/fetch/bodies.out`, `contract/cases/fetch/bodies.ts`
- `contract/cases/fetch/bytes.out`, `contract/cases/fetch/bytes.ts`
- `contract/cases/fetch/edges.out`, `contract/cases/fetch/edges.ts`
- `contract/cases/fetch/empty.out`, `contract/cases/fetch/empty.ts`
- `contract/cases/fetch/entities.out`, `contract/cases/fetch/entities.ts`
- `contract/cases/fetch/formdata.out`, `contract/cases/fetch/formdata.ts`
- `contract/cases/fetch/live.out`, `contract/cases/fetch/live.ts`
- `contract/cases/fetch/media.out`, `contract/cases/fetch/media.ts`
- `contract/cases/fetch/model.out`, `contract/cases/fetch/model.ts`
- `contract/cases/fetch/overloads.out`, `contract/cases/fetch/overloads.ts`
- `contract/cases/fetch/ownership.out`, `contract/cases/fetch/ownership.ts`
- `contract/cases/fetch/request.out`, `contract/cases/fetch/request.ts`
- `contract/cases/fetch/sequence.out`, `contract/cases/fetch/sequence.ts`
- `src/fetch/host.js`, `src/fetch/host.d.ts`, `src/fetch.ts`
- `src/fetch/body-host.js`, `src/fetch/body-host.d.ts`, `src/fetch/body.ts`
- `src/fetch/entities-host.js`, `src/fetch/entities-host.d.ts`, `src/fetch/entities.ts`
- `src/fetch/formdata-host.js`, `src/fetch/formdata-host.d.ts`, `src/fetch/formdata.ts`
- `src/fetch/handles.ts`
- `src/fetch/model.ts`
- `src/fetch/platform.mjs`
- `src/fetch/transport.mjs`
- `src/fetch/request-host.js`, `src/fetch/request-host.d.ts`, `src/fetch/request.ts`
- `src/fetch/response-host.js`, `src/fetch/response-host.d.ts`, `src/fetch/response.ts`
- `src/fetch/validation.ts`

### Files of native-fetch

- `test/native/fetch/cancellation.mjs`
- `test/native/fetch/transport.mjs`

Cancellation releases the active reader or, when no reader exists, the
underlying body. A single cancellation consumes any rejection of the host
operation. The synchronous release remains non-throwing. The native check
uses a rejecting source to verify both paths, repeated cancellation and the
message observed by a later read. It also checks queued next and return
operations, early return before the first read, repeated EOF, failure before
headers and locked host readers. The installed client checks invalid
option fields, clamped slices, status, reused bodies and signal choice.

### File values in form data

File.blob returns a view of the same immutable bytes. Use that view
for the single Blob.prepare call when FormData receives a File. Keep
the file name separately. A File needs no second prepare operation.
Do not read the body or copy its bytes to pass the native Blob.

### Redirect policy before host fetch

After checking the initial scheme, reject a no-cors request whose
redirect policy is manual or error with `fetch failed`. This check
belongs before the first host request. A Node release may accept a
manual redirect here. Only the internal hops of a follow request
can adapt that mode. Check both refusals and the allowed follow case.
