# The installed Node library

Services depend on the matching globals provider and common. A URL used by HTTP is the same js:url value the caller can pass to node:url for file conversion. Standard output and timelines belong to js:console and js:performance. This package owns configured sinks with backpressure and samples of the running event loop.


A Tsonic program imports `node:fs` to use the installed library. Its absence
is LINK07. On JavaScript, `"fs"` denotes Node itself. A wrapper imports that
module directly. The target neither chooses this package nor rewrites its API.
See Tsonic the module, external and library contracts.

A program can change target by installing another implementation of the same
library version for the modules it offers. Names, types, ownership, failure points and specified behavior
stay the same. File names, clocks, available algorithms, networking conditions,
scheduling and other unspecified host details follow the platform. No target
emulates a second runtime.

## Layers and dependencies

The [module map](LLD.md#2-module-map) assigns decisions, imports,
source paths, public entries and installed clients. Imports within a
layer follow the map and cannot form a cycle. Each layer can use the
preceding layers. A bare platform import goes to the host.

1. Values define data and independent host operations.
2. Delivery owns events, waiting and byte streams.
3. Services own process resources, files, terminal I/O and data processing.
4. Network builds the datagram, connection and request protocols on those facilities.

The public catalogue groups related APIs. The dependency order above
governs implementation. For example process streams depend on byte
streams, while the terminal interface can depend on process state.


The test layer runs installed programs and checks the package contract.
Product modules never depend on it. Each source, test and design file
has at most 1,050 lines, preferably at most 500. A folder holds at most
20 units directly, preferably at most 15. An implementation, native file,
rules and expected output with one stem count as one unit. Subfolders
do not count. The exception is `src` with 28 units. Its public names
are the import paths of the 28 top-level Node modules.
Each function, including each test, has at most 120 physical lines and
five inputs apart from the receiver. Only fixed public signatures can
exceed the input limit. The module map names each one with its reason.

## Public surface

[Scope](../docs/scope.md) and its group pages define the checked declarations.
[The common design](LLD.md) gives the portability and error rules.
The module pages specify behavior, implementation boundaries and test
requirements. A target can omit an operation only as specified by F5.

| Owner | Modules and detailed interfaces |
| --- | --- |
| Host | [path, path/posix, path/win32](../docs/host/path.md), [os](../docs/host/os.md), [process](../docs/host/process.md), [child_process](../docs/host/child_process.md), [worker_threads](../docs/host/worker_threads.md) |
| Host | [crypto](../docs/host/crypto.md), [url](../docs/host/url.md), [querystring](../docs/host/querystring.md), [assert](../docs/host/assert.md), [util](../docs/host/util.md), [perf_hooks](../docs/host/perf_hooks.md), [console](../docs/host/console.md) |
| Input and output | [fs, fs/promises](../docs/io/fs.md), [buffer](../docs/io/buffer.md), [string_decoder](../docs/io/string_decoder.md), [events](../docs/io/events.md), [stream, stream/consumers](../docs/io/stream.md) |
| Input and output | [readline](../docs/io/readline.md), [timers/promises](../docs/io/timers.md), [tty](../docs/io/tty.md), [zlib](../docs/io/zlib.md) |
| Network | [net](../docs/net/net.md), [http](../docs/net/http.md), [http2](../docs/net/http2.md), [dns](../docs/net/dns.md), [dgram](../docs/net/dgram.md) |

### Network completion and replacement contexts

`src/events/transport.mjs` starts observing completion when a native
socket or HTTP message is wrapped. It retains the result for every
`finished()` caller, including one arriving after an error or premature
close. A reconnect starts a separate observation. The shared
`net/connection-errors` and `http/failure` clients check late waiters.

## Excluded Node modules

These decisions apply to the portable library on every target. A missing implementation of a covered operation remains work for that target.

| Node 26.13.1 module | Reason |
| --- | --- |
| `sqlite` | The project has no current requirement for the SQLite binding. |
| `test`, `test/reporters` | Compiled programs do not need the Node test runner or its reporters. |
| `vm`, `repl`, `module` | These modules load or execute JavaScript source at run time. |
| `v8`, `inspector`, `inspector/promises`, `trace_events` | These tools inspect or trace the JavaScript engine. |
| `cluster` | Programs can use `child_process`, `worker_threads` and `net` for processes, workers and sockets. |
| `async_hooks`, `diagnostics_channel` | Their resource and message values can have arbitrary JavaScript types. |
| `wasi`, `ffi`, `sea` | WebAssembly hosting, foreign calls and single-executable packaging each require a separate design. |
| `constants`, `domain`, `punycode`, `sys` | These are legacy names and APIs. |
| [`util/types`](../docs/host/util-types.md) | JavaScript object identity predicates have no use with Tsonic's typed values. |
| [`stream/web`](../docs/io/stream.md#nodestreamweb) | The web streams API belongs to the `js:` library. |

Names beginning with an underscore are private to Node.

## Evidence

`test/architecture/api/scope.mjs` compares declarations and exports in both directions.
Line wrapping and an optional leading union bar do not change a type
alias. A trailing parameter comma does not change a method. Every
alternative and parameter and its order must still agree.
`test/support/run.mjs` builds clients from `../test/cases` against the installed
library and compares their output. Clients declare every package they import
directly, including globals and common. Section 6 of the common design specifies
the comparisons between targets and with Node.

## Transport and native source rules

Exclude TLS transport from the library. Retain plain HTTP. Check each
attempt, including redirects, before opening a connection. The error
is `ERR_TLS_UNAVAILABLE: TLS is not part of the library`.
Only Node itself and project code may provide library operations.
Enforce the native file review in the [design](LLD.md).
