# js:globals and js:intl

[Scope](../scope.md) lists the declarations of `js:globals`, `js:intl`
and the public modules they expose. This directory describes their
behavior. The package needs no installed `node:` library.

## Files

    docs/web/
      overview.md          this file: tree, common contracts, prerequisites
      fetch.md             fetch, Headers, Request, Response, Blob, File, FormData
      streams.md           ReadableStream, WritableStream, TransformStream, compression streams
      websocket.md         WebSocket and typed connection events
      abort.md             AbortController, AbortSignal
      events.md            Event, EventTarget, EventSubscription
      url.md               URL, URLSearchParams
      timers.md            setTimeout, setInterval, setImmediate, queueMicrotask, Timer
      performance.md       performance, PerformanceEntry, PerformanceObserver
      crypto.md            crypto, CryptoKey, SubtleCrypto, algorithm parameters
      text.md              TextEncoder, TextDecoder
      clone.md             structuredClone for Copyable types
      intl.md              Intl formatters and Locale for public js:intl
      date.md              Date local time and constructors, immutable rules
      math.md              Math and Number constants, remaining functions and rest forms
      console.md           console operations
      uri.md               URI, component and legacy escaping
      base64.md            Latin-1 and Base64
      number.md            numeric parsing and predicates

The [module map](../design.md#2-module-map) assigns the files to these
subjects. The full paths appear in each module's part.

Native files are thin Node/JS bridges for platform operations that existing
descriptions cannot express: fetch and body classes, web streams, WebSocket,
platform abort objects, URL parser, timers and the event loop, performance
clock and entries, Web Crypto and random source, Intl formatters, platform
local-time conversion and Math. Event dispatch and cleanup are Tsonic.
Event, abort and WebSocket listener failures go through
`subscriptions/report.ts`. Move the original report into
`common:tasks.uncaught` and let the runtime schedule delivery.
Keep the callback dispatch loop intact. No work starts at import. A Tsonic task on JavaScript is a native Promise. Native byte values are Uint8Array,
and native 64-bit integers are bigint.

`js:globals` forwards whole URI and component operations from `js:uri`,
Latin-1 conversions from `js:base64` and numeric parsing and predicates
from `js:number`. The math classes in `js:math` use the same predicates.
The installed `globals/host-conversions.ts` checks the forwarded names
together. Direct imports exercise each subject separately.

## Common contracts

- No platform class, opaque module id, Node type, `any`, `Unknown` cast,
  `unsafe` or raw untyped internal handle appears in a public signature. Typed
  internal handle types from a private module in the map appear only where
  the owning file declares a handle constructor for a class created by a
  factory or callback.
- `Task<T>` delivers one result or failure at `await`.
  `AsyncSequence<T>` delivers an owned item, failure or end on each
  request. A consumer may close it early. Synchronous failures throw
  `Error` as specified by the module.
- Bytes: synchronous inputs are `Slice<uint8>`; retained or asynchronous byte
  inputs are `owned<uint8[]>`; byte results are owned `uint8[]`. Options with
  stored arrays use `T[]` or `T[] | null`. Async retained options are passed as
  `owned<T>` where the platform keeps them.
- Retained callbacks are owned values. A callback passed directly as a
  parameter uses `owned<(...) => ...>`. Settable stored function fields use
  plain nullable function types, as declared in `streams.md`. Synchronous
  callbacks used only during one call may be borrowed for that call. No loan
  crosses an await or a later callback.
- Immutable metadata uses readonly fields. Mutable values use `this:
  mut<Class>` on methods that change their contents. Operations on external
  resources such as timers, streams and sockets do not take a `mut` receiver.
- Overloaded constructors are allowed. Each constructor initializes the whole
  object and never delegates to another constructor. A class created by a
  factory uses a public constructor with plain data, or a typed internal handle
  from a private module in the map. A private constructor is called only by
  its own class. Static-only classes may have a private constructor.
- String choices are checked when used. The module contract specifies which
  names the platform ignores and the error code for a rejected name.
- Events are typed. `EventSubscription` is declared once in `events.md` with
  `close(): void` and `isClosed(): boolean`; abort, EventTarget and WebSocket
  reuse it. There are no other subscription classes.
- Handles have explicit close/cancel/abort operations where one exists
  (`Timer.cancel`, `AbortController.abort`, `EventSubscription.close`,
  `Response.cancelBody`, `ReadableStream.cancel`,
  `WritableStream.abort`, `PerformanceObserver.disconnect`,
  `WebSocket.close`). Platform values without a close operation state that no
  finalizer or close duty is added.
- Object identity is not promised for wrapper handles.
- Strings are Tsonic `string`; no JavaScript value coercion or open
  dictionaries are exposed.
- Releasing a Promise leaves its operation running. Use the operation's
  cancellation method or abort signal. A fetch body keeps a cancellation
  guard until it transfers ownership or the last owner releases the guard.
  See [fetch](fetch.md) for body ownership.
- See [the native table](../design.md#8-javascript-implementation-boundary) for Promises, byte views, iterables and closing.

## Native globals and DOM-only names

Included are the standard JavaScript/Node globals that have a concrete
portable wrapper here: `fetch`, `Headers`, `Request`, `Response`, `Blob`,
`File`, `FormData`, `URL`, `URLSearchParams`, `AbortController`,
`AbortSignal`, `Event`, `EventTarget`, `WebSocket`, `ReadableStream`,
`WritableStream`, `TransformStream`, `CompressionStream`,
`DecompressionStream`, `setTimeout`, `setInterval`, `setImmediate`,
`clearTimeout`, `clearInterval`, `clearImmediate`, `queueMicrotask`,
`performance`, `PerformanceObserver`, `crypto`, `TextEncoder`, `TextDecoder`,
`structuredClone`, `Date`, `Math`, `console`, URI/base64 and numeric globals.
The standard Intl formatter and locale classes, top-level `supportedValuesOf`
and top-level `getCanonicalLocales` are exported by the public `js:intl`
module. A program uses `import * as Intl from "js:intl"` and constructs
`new Intl.NumberFormat("de", options)`. There is no invented `Intl` class or
formatter factories on `js:globals`.

DOM-only names are not globals on every target and are omitted: `window`,
`document`, `navigator`, `location`, `XMLHttpRequest`, `localStorage`,
`sessionStorage`, `DOMParser`, `MutationObserver`, `ResizeObserver`,
`IntersectionObserver`, `requestAnimationFrame`, `EventSource`. No DOM event
classes are exposed. `DOMException` is omitted: Tsonic `throw`/`catch` use
`Error` only, so a wrapper class could be neither thrown nor caught. Error name
and reason travel in the `Error` message prefix.

## Module boundaries

- `node:stream` owns `Readable`, `Writable` and `Duplex` for `node:stream`.
  Web stream globals here are byte-oriented classes. A client can pass
  a byte sequence to `Readable.from` to bridge the two interfaces.
- `node:worker_threads` owns `MessageChannel`, `MessagePort` and
  `BroadcastChannel`. `node:net` owns TCP sockets. `WebSocket` is the standard
  global protocol wrapper here and is not a `node:net` socket or a subclass of
  one.
- `node:zlib` owns the `node:zlib` module. The standard global
  `CompressionStream` and `DecompressionStream` are thin wrappers here. No
  duplicate module API is added.

## Test requirements

`test/support/run.mjs` discovers grouped clients under `contract/cases` and generates
`url/platform.ts`, `date/zone.ts` and `crypto/vectors.ts`. The JavaScript runner
also generates `javascript/date-zone.ts`. Module pages identify installed clients and list required
scenarios. An item in a test plan alone does not establish coverage. Section 6
of [the design](../design.md) describes the checks on both targets.

## Language prerequisites

1. Static constants are readonly class fields with constant initializers.
   Runtime services and target-varying static data use methods, and immutable
   instance metadata uses readonly fields.
2. The rest forms of min, max and hypot accept zero or more arguments.
3. Timer callbacks are owned `() => void` functions with no value parameters.
   `structuredClone<T extends Copyable>` uses the language copy operation.
4. Async bridge operations return a native Promise.
   `AsyncSequence<T>` is a native async iterable.

## Global forms not included

- JSON and regular expressions stay language/library matters as fixed by
  `docs/design.md`.
- No `eval`, `Function`, `Proxy`, `Reflect`, prototype mutation or global
  object mutation.
- No untyped `Unknown` or open record arguments.

### Files of globals

- `contract/cases/globals/calc.out`, `contract/cases/globals/calc.ts`
- `contract/cases/globals/csv.out`, `contract/cases/globals/csv.ts`
- `contract/cases/globals/history.out`, `contract/cases/globals/history.ts`
- `contract/cases/globals/host-conversions.out`, `contract/cases/globals/host-conversions.ts`
- `contract/cases/globals/pipeline.out`, `contract/cases/globals/pipeline.ts`
- `contract/cases/globals/repository.out`, `contract/cases/globals/repository.ts`
- `contract/cases/globals/scene.out`, `contract/cases/globals/scene.ts`
- `src/globals.ts`
