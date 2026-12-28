# Libraries on C#

## 1. Contracts and installation

The C# packages are under development. The public interfaces come from [shared
part 16](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/16-our-libraries.md),
[globals-js](https://github.com/tsoniclang/globals-js/blob/main/docs/scope.md)
and [node-js](https://github.com/tsoniclang/node-js/blob/main/docs/scope.md),
including their linked subject pages and contract cases. These references
own names, signatures, overloads, errors, facts and availability. This
document specifies how to supply them on .NET. The compiler has no
reserved provider for these modules.

| Source | Proposed npm name | Name in `tsonic.json` | Public imports |
| --- | --- | --- | --- |
| `globals-csharp` | `@tsonic/globals-csharp` | `js:` | `js:math`, `js:globals` and section 4 |
| `node-csharp` | `@tsonic/node-csharp` | `node:` | `node:fs`, `node:fs/promises` and section 5 |
| `libs/json` | `@tsonic/json` | `@tsonic/json` | `@tsonic/json` |

Install Tsonic libraries with npm. Their package.json dependencies identify
other Tsonic libraries. The shared reader resolves them through node_modules.
A provider that uses .NET packages declares them in its own SDK project
with PackageReference. The user adds a ProjectReference by
path to that project. NuGet supplies the platform dependency graph.
A direct `System.IO` import
needs the reference pack and no Node provider. A missing installed
`node:fs` or `js:math` gives LINK07. A platform-limited export has the
ordinary missing-export finding and a recorded reason. An unfinished
export remains work.

`js:globals` is the re-export module of `js:`. There is no `globals:`
scheme. Listing `js:globals` under `ambient` makes its names available
in that package alone. A declaration or import in the file wins, then
the language, then ambient modules. A collision between ambient modules
gives LINK02 at use. A library states its own dependencies.

## 2. Package layout

Every public name in sections 4 and 5 denotes `src/<name>.ts`, including
subpaths. A public module forwards or implements its contract. Keep
ordinary computation, validation and typed state machines in Tsonic.
Use [native files and checked facts](design/lld/06-libraries.md) for
platform calls. The private module paths below are relative to `src/`.
Exclude one public library entry file per module name from the
20-unit limit. Count private helpers and implementation units normally.

A native stem has `.ts`, `.rules.json` and `.cs` with matching spelling.
An installed or root library declares its package namespace in every
native file. For example, `@tsonic/node-csharp` uses
`namespace tsonic.node_csharp;`. An application keeps its own native
files in the global namespace. See part 06 for escaping and collision
diagnostics. A portable helper needs only `.ts`. Include every private module in
`internal`. Split by subject before 600 lines per file or 20 direct
units per folder. Never edit a checked-in generated copy by hand.

| File in a provider | Responsibility |
| --- | --- |
| `package.json` | npm identity, shipped files and direct Tsonic dependencies. |
| `tsonic.json` | Library name, target `csharp`, module visibility and dependencies by import. No `main` or public entry list. |
| `globals-csharp.csproj` or `node-csharp.csproj` | .NET 11 class library, explicit compile items, nullable metadata, managed and native dependencies, packing rules and identity. |
| `src/system/{errors,clock,output}` | Platform errors, monotonic timestamps, serialized output and flush. |
| `src/system/{wait,subscription}` | Completion posts, stop and detach notifications for the owning thread. |
| `src/text/{bytes,utf8,utf16,hex,base64,join}` | Byte and scalar helpers, encoding state, field joining. |
| `src/network/{address,socket,tls,pool}` | Address conversion, asynchronous socket work, secure transport and connection lifetime. |
| `scripts/{inventory,contract,pack}.mjs` | Record reference versions, compare exports and facts, produce local packages with licenses. |
| `test/{contract,native,install}/run.test.mjs` | Common clients, platform fixtures, restored consumer. |
| `docs/{scope,design}.md` | Each export's source and status, platform limits, ownership and test links. |

Use one implementation per shared helper. Where two providers require
the same helper, use the same portable source at packing or a single
internal dependency with both consumers recorded. Avoid a dependency
between public packages for a private implementation convenience.
Each npm archive contains package.json, tsonic.json, the sources and
rules under src/ and its SDK project if it has native requirements.
Resolve each project relative to its installed package. Keep its native
sources in that project. Never glob them into a consuming project.
Record content and project identities as required by part 6.

Use one physical package per target for providers with native code
(shared P6). The common source package for JSON may
list several targets and must contain no target-specific file.

## 3. Shared platform rules

Use the reviewed Tsonic sources of the Mojo providers as the first
portable implementation candidate. Compare each with the JS contract.
Import no Mojo runtime and preserve no platform-specific limitation
without evidence on C#. Use framework types for ordinary managed work,
including `SafeHandle` where appropriate. Explicitly release handles at
the documented terminal event, including every failed construction
path. A finalizer cannot be the only way to close.

Use `spawn` from `common:threads` for a dedicated thread and `pooled`
for a job on the CLR pool. Each takes one owned job. A thread handle can
be moved to another owner. Joining consumes the handle, including on a
worker error. Dropping it detaches. A pooled result is an ordinary Task
owned by its submitting dispatcher.

Async completion enters the [same dispatcher](design/lld/05-tasks-and-threads.md)
as language tasks. Use .NET asynchronous I/O where available. For a
platform call that must wait, post owned, transferable data to a worker
and marshal the completion. For a callback, retain its environment only
for the stated interval. Handle unsubscribe during invocation and a
race between close and readiness. Do not invoke a Tsonic delegate from
a thread-pool timer, socket or cancellation callback. A close that cannot
safely finish or detach excludes that native form.

Use spans over compatible synchronous storage. Async calls requiring a
buffer must own or snapshot it. Adapt text at a managed boundary once.
Use the requested decoder's replacement or fatal policy. Do not change
the language's valid scalar invariant. Keep platform error details needed
by the reference operation. Translate exactly once. A write to a closed
socket, pipe or standard stream gives `EPIPE` for the corresponding Node
operation. Prevent signal termination at that write without changing
unrelated signal handling. Localized formatting
is used only where the public operation requests it.

Number parsing and math can have platform-specific precision and limits.
Shared rounding choices still apply. `Math.round(2.5)` gives 3 and
`Math.round(-2.5)` gives −2. Keep a negative zero where required. A
direct call of `System.Math.Round` follows .NET. No change to operators,
checked conversion or the shared rules for interpolation.

## 4. Modules of `js:`

| Public modules | Implementation and private files |
| --- | --- |
| `globals` | Re-export each public operation from its owner once. Check the same type identity in a direct and an ambient client. |
| `number`, `math` | C# companions `number.cs` and `math.cs` for floating operations and predicates. Keep lexical prefix and radix handling explicit. Use `System.Math` and `double` operations with shared tie and exceptional-value cases. |
| `clone` | Use checked `copy` for the permitted generic bound. No serialization or reflected property traversal. |
| `base64`, `uri` | Common `text/base64` and `uri/component` for Latin-1, URI components, reserved escapes, legacy forms and malformed inputs. Use platform byte conversion only after validating the public grammar. |
| `text` | `text/{encoder,decoder}` own partial characters, BOM and end-of-input. Map destinations and counts exactly, including write limits at scalar boundaries. |
| `console` | `console/{format,state}` and `system/output` for formatting, labels, counts, groups, streams and ordered flush. |
| `date` | `date/{calendar,iso,local}` for explicit Gregorian rules and offsets. `TimeZoneInfo` for applicable local conversions. Preserve years 0–99, reject nonexistent dates, interpret date alone as UTC and reject an unzoned time. No implicit normalization. |
| `events`, `abort` | `events/{target,wake}`, `abort/handles` for delivery order, removal during dispatch, one-shot reasons and immediate observers of an already aborted action. |
| `timers`, `performance` | `timers/handles` and `performance/{clock,entries,observer}` for delay, cancellation, repeated work, monotonic measurements and observer delivery. Native callbacks enqueue only. |
| `crypto` | `crypto/{handles,model,operations,validation}` and .NET cryptographic services with the OpenSSL exceptions below for the specified random, key and operation contracts. Check usage, errors, ownership, algorithm availability and key disposal. |
| `url` | `url/{host,parser,params}` for the portable syntax, Unicode domains, escaping, ordered duplicates and mutation. Use the common parser where `System.Uri` normalizes differently. |
| `intl` | `intl/{locale,tags,collator,dates,numbers,plurals,lists,relative,segmenter,display,parts,duration}`. Use `System.Globalization` and verified ICU bindings for required data and operations missing there. Record the data version. No silently invariant fallback. |
| `streams` | `streams/{reader,writer,controller,transform,compression}` for single-reader ownership, pressure, cancellation, error propagation and compression. Use native streams inside these ownership rules. |
| `fetch` | `fetch/{request,response,body,headers,formdata,blob,pool}`. Use the shared Tsonic HTTP/1 engine over `Socket` and `SslStream` with explicit redirect, decompression, header and body policy. Enforce one consumption and timely disposal on abort. |
| `websocket` | `websocket/{frames,lifetime}`. Use the shared Tsonic WebSocket engine over `Socket` and `SslStream`. Preserve framing, text validation, close codes and failure ordering. |

The [excluded globals](https://github.com/tsoniclang/globals-js/blob/main/docs/HLD.md)
stay excluded. Language types, promises, atomics and collections have
their own owners. Dynamic JavaScript evaluation, object reflection,
collector-observable APIs, DOM-only classes, typed-array and BigInt APIs,
browser storage, WebAssembly, Temporal, URLPattern, encoder streams and
reader-supplied byte streams are outside the contract. Node facilities
and JSON have their own packages.

## 5. Modules of `node:`

| Public modules | Implementation and private files |
| --- | --- |
| `assert`, `assert/strict` | Checked comparisons, messages and language errors. Forward the strict surface by declaration identity. |
| `path`, `path/posix`, `path/win32` | `path/{parts,lexical,glob}` for lexical operations for both syntaxes on either host. `system/context` supplies the working directory. Preserve root, drive, separator and suffix rules. |
| `querystring`, `url` | `querystring/{parse,escape}`, `url/{host,params}` for duplicate fields, tolerant decoding, legacy and standard URL forms. Share text operations with the corresponding provider. |
| `buffer`, `string_decoder` | `buffer/{encoding,range}` and `text/bytes` for access, endianness, slice versus copy and encodings. `string_decoder.cs` holds decoder state across chunks. Keep detached data alive for async consumers. |
| `util` | `util/{format,decoder,inspect}` for the listed typed utilities, encoding and formatting. No JavaScript object introspection. |
| `events` | `events/{registry,transport,wake,warning}` for listener order, unsubscribe and queue delivery. Preserve the declared uncaught-error behavior. |
| `console`, `perf_hooks` | `console/{format,state}`, `perf_hooks/{entries,samples}` for streams, labels, clock, measures and observers. |
| `os`, `process`, `tty` | `os.cs`, `process/{native,account,signals,limits}` for `Environment`, `RuntimeInformation`, process state, users and limits. Use small native calls for terminal descriptors and unsupported Unix details on each host. Explicit exit bypasses the loop. |
| `timers`, `timers/promises` | `timers/{tokens,wait}` for cancellable time and scheduled work on the caller's dispatcher. |
| `fs`, `fs/promises` | `fs/{handle,options,stats,streams,copy,watch}`. Use `File`, `Directory`, `RandomAccess`, `FileStream` and suitable watcher APIs. Supply exact descriptor, symlink, metadata and ownership behavior, including errors on partial reads and early close. |
| `child_process` | `child_process/{options,launch,pump}` over `Process` with explicit arguments, environment, working directory, pipe drainage, exit and signal mapping. A child stream left untouched by the client still closes on exit. |
| `readline`, `readline/promises` | `readline/{platform,edit}` for terminal state, line delimiters split across chunks, cancellation and cleanup of subscriptions. |
| `stream`, `stream/consumers`, `stream/promises` | `stream/{native,descriptor,pipeline}` for readable, writable and transform coordination, backpressure, ordered failure and destruction on early exit. |
| `dns`, `dns/promises` | `dns/{native,records}` for host resolution with `Dns` and c-ares for record-specific queries. Keep system lookup distinct from explicit DNS requests. |
| `net`, `dgram` | `net/options`, `dgram/state` over `Socket`. Respect half-close, cancellation, address families, listener teardown, message boundaries and peer information. |
| `tls` | `tls/{handles,peer}` over `SslStream` with explicit certificate validation, protocol, server name and close behavior. Record platform-dependent provider limits. |
| `http`, `https` | `http/{client,server,pool,headers,body}` over the selected transport. Preserve request and response streams, trailers, reuse, abort and server events. Use the shared Tsonic HTTP/1 engine over `Socket` and `SslStream`. |
| `http2` | `http2/{engine,frames,session}`. Use nghttp2 ABI 14, version 1.69 or later, through `LibraryImport` for session and stream control. |
| `crypto` | `crypto/{native,state,handles,transform}` for the named operations via platform cryptography, streaming state and disposal. Test actual provider availability on both hosts. |
| `zlib` | `zlib/{native,codec,brotli,zstd}` for framed and raw streams, flush/end states, dictionaries and byte counts. Use `System.IO.Compression` or the native codec when exact options require it. |
| `worker_threads` | `worker_threads/{native,options,frames}` for workers, ports, broadcasts, messages and terminal events. Launch the selected executable for a file entry. Use isolated state and typed messages. No unmanaged sharing of caller locals or implicit execution of script text. |

Use .NET cryptography first. Select OpenSSL 3 only for algorithms or options the .NET API cannot express. These include Ed25519, Ed448, X25519, X448, named digest and cipher enumeration, extra digest and key types, scrypt, AES-CTR, variable GCM nonce or tag sizes, labeled OAEP, nondefault RSA generation and signature parameters and incremental cipher operations with mutable padding or authentication controls. Select the provider before the call. A failed operation never retries under another provider. Use the system library on Linux and ship it beside the program on macOS. SslStream owns TLS. DNS records use c-ares and HTTP/2 uses nghttp2. Both come with the package for Linux x64 and Apple silicon. See part 06 for versioning, loading and release rules.



Preserve the [Node scope exclusions](https://github.com/tsoniclang/node-js/blob/main/docs/HLD.md).
These include private names, `sqlite`, `test` and its reporters, `vm`,
`repl`, `module`, `v8`, inspector APIs, trace events, `cluster`,
`async_hooks`, `diagnostics_channel`, `wasi`, `ffi`, `sea`, legacy
`constants`, `domain`, `punycode`, `sys`, `util/types` and `stream/web`.
Web streams belong to `js:streams`. A restriction of one operating system
requires a named export, platform reason and a client showing the result.

## 6. Typed JSON

Pack `libs/json/src/index.ts` with `reader.ts`, `generate.ts`, `writer.ts`
and `path.ts` unchanged. Add C# to supported targets when proved. Run
the same `parse<T>` and `stringify<T>` clients, including indentation,
duplicate names, exact 64-bit numbers, absent fields, union selection,
paths, depth limits and invalid types at compile time. Typed code
generation belongs to the compiler. Syntax, conversion and diagnostics
of a document belong to the package. No platform parser or compiler JSON
intrinsic. The private settings reader remains separate.

C# has no GPU package. The ordinary target selection rule applies.

## 7. Acceptance

Compare every public declaration, exported type, overload and fact with
the reference at a recorded revision. Also compare every use from common
clients with the reached declaration. Check helper privacy and ambient
behavior. Run the shared contract clients, Node comparisons where defined,
package examples and a clean restored consumer on each host. Use native
fixtures for errors, thread identity, late completion, repeated release
and resource counts. Record selected SDK, dependencies, licenses and
unavailable platform features. No native dependency is selected for
distribution by this design alone. See [work](work.md) for assignments.

## Command provider status

The first node-csharp source slice has POSIX path operations, synchronous
filesystem calls, UTF-8 files, argv, working directory, exit and text output
on the two standard streams. It has no dependency on js: modules. The
filesystem supplier returns four int64 values for metadata, checked at
the fixed-array import boundary. The operating system resolves links
for realpath and follow-mode stat. The command uses lstat where an entry
itself matters. Linux uses statx and Darwin arm64 uses stat and lstat.
The rest of the public library surface above remains planned.


## Mutable parameters at a .NET boundary

A synchronous mutable list can cross by reference when its elements
support independent conversion and writeback. A mutable list whose
elements own resources with a user-defined drop hook fails with
`CSHARP_EXPORT`. For example, clearing `mut<Item[]>` inside Tsonic
runs each live item's drop hook. A CLR array of records cannot express
those ownership transfers. This restriction applies to the signature,
including calls with an empty array. See [part 6](design/lld/06-libraries.md).

## Apple silicon dependency

Only `globals-csharp` ships libcrypto 3 for osx-arm64. The `node-csharp` package
depends on `globals-csharp` and uses that asset. Publishing a project with both
packages must emit one copy beside the program. An OpenSSL security update
requires a new release of `globals-csharp` alone.
