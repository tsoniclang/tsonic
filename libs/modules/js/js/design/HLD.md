# The installed globals library

Import the subject that owns the operation. For example, `js:url` owns live addresses, `js:timers` owns cancellable handles and `js:text` owns decoding across chunks. The common scope excludes locale-dependent
formatters on every target. Date retains local time zones, ordinary date
and time text, UTC and ISO forms. The compiler has no cases for these names.
The [checked scope](../docs/scope.md) defines the form for all targets.
The [module designs](../docs/web/overview.md) define behavior and boundaries.
Each provider implements every declaration in that scope. Wrapping a
parameter list and writing a trailing comma leaves its signature unchanged. The exclusions
below apply to all providers. Importing an absent name gives the ordinary
missing-export finding. Difficulty of implementation does not justify
an omission.

## Responsibilities

The public types, ownership, error conditions and specified results are common
to every implementation of this package. JavaScript uses the host's math,
clock, time zone, encoder, network stack, event loop, cryptographic providers
and internationalization data. Unspecified results may depend on the host.
The installed `node:` package is independent. The JavaScript bridge for
uncaught listener errors uses Node's `nextTick`. Programs using Node streams
or worker entry points import the appropriate modules separately.

The language owns text, numeric types, collections, regular expressions,
task scheduling and cleanup. Typed JSON belongs to `@tsonic/json`. DOM trees,
browser navigation, JavaScript evaluation and arbitrary prototype manipulation
cannot be expressed as portable globals. No module changes the process, starts
work or installs listeners when loaded.

The same installed clients check each target against the full contract.
A client declares each package it imports directly, including common.
For each client the runner checks the build, the exit status and the
observable results on that target. Resolved uses of declarations come
only from clients that pass all these checks. A missing declaration
or one without a checked use fails the provider's tests.

The [common design](LLD.md) governs the native boundary, portable
source files and testing. The public form includes ownership, thread
requirements, failure timing and cleanup. The [target differences](../docs/differences.md)
identify the operations that use different host behavior. The module
pages give the reasons.

## Layers and dependencies

The [module map](LLD.md#2-module-map) assigns decisions, imports,
source paths, public entries and installed clients. Imports within a
layer follow the map and cannot form a cycle. Each layer can use the
preceding layers. A bare platform import goes to the host.

1. Values own data conversions, records and their host operations.
2. Delivery owns callbacks, cancellation, observation and time.
3. Services consume these facilities for output, streams and network I/O.
4. Exports assemble the globals entry without implementing operations.

Subscription lifetime belongs to the delivery layer below both event
dispatch and abort signals. Both reuse the same handle and class.
The events entry re-exports the class. A native source owns a callback
until its final call or detachment. A release waits for any active call
to finish, including failure. A listener still attached when a JavaScript
process exits has no guarantee of a final release.


The test layer runs installed programs and checks the package contract.
Product modules never depend on it. Each source, test and design file
has at most 1,050 lines, preferably at most 500. A folder holds at most
20 units directly, preferably at most 15. An implementation, native file,
rules and expected output with one stem count as one unit. Subfolders
do not count.

## Excluded JavaScript globals

These boundaries apply across targets. A covered operation that a target has yet to implement remains in its scope.

| Names and operations | Reason |
| --- | --- |
| Arrays, `Map`, `Set`, strings, numbers, errors, regular expressions | The language supplies these types and operations. |
| `Promise`, `Atomics`, `SharedArrayBuffer` | The language supplies tasks, atomic operations and shared storage. |
| `JSON` | Typed JSON belongs to `@tsonic/json`. |
| `process`, `Buffer`, `MessageChannel`, `BroadcastChannel` | The `node:` library provides these facilities. |
| `Object`, `Function`, `Symbol`, `Proxy`, `Reflect`, `eval`, `globalThis`, `require` | Dynamic JavaScript object access, evaluation and loading cannot be expressed by the portable interface. |
| `WeakMap`, `WeakSet`, `FinalizationRegistry` | Their JavaScript garbage collector semantics cannot be guaranteed across targets. |
| `CustomEvent`, `DOMException`, specialized event classes | The library uses simpler event values and language errors. The supported event types are in the [scope](../docs/scope.md). |
| Typed arrays, `DataView`, `BigInt` | The public interface uses simpler typed collections, slices and numeric values. |
| `navigator`, web storage, `WebAssembly`, `TextEncoderStream`, `TextDecoderStream`, `URLPattern`, `Temporal` | These APIs are outside the selected public surface. |
| Byte streams that use a buffer supplied by the reader | The streams contract excludes this form of reading. |

## Transport and native source rules

Exclude TLS transport from the library. Retain plain HTTP. Check each
attempt, including redirects, before opening a connection. The error
is `ERR_TLS_UNAVAILABLE: TLS is not part of the library`.
Only Node itself and project code may provide library operations.
Enforce the native file review in the [design](LLD.md).
