# Libraries

The installed packages `@tsonic/node-native` and `@tsonic/globals-native` provide `node:` and `js:`. Section 8 covers the common JSON package. This is the implementation plan. The common contract is [the common library design](../../../libs/common/design/HLD.md) of the specification and the scope of [node-js](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope.md) and [globals-js](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/js/js/docs/scope.md).

Section 4 states what each subject uses. The manifests in section 2
identify the dependencies of an installation.

## 1. What exists

The shared resolver maps each public module to the source selected by
the installed package. For example, `js:console` is the console module
of `@tsonic/globals-native`. Check exported signatures and run the common
clients on each target. Respect the exclusions and platform restrictions
documented by the owner of the module. An absent provider gives LINK07.
A missing export has the ordinary import diagnostic.

## 2. The crate of a library

Install the packages from a single version of the libraries. The
application lists its imported packages as direct dependencies. Each
package supplies its own `package.json`, `tsonic.json` and `src`.

| Package | Module prefix | Implementation |
| --- | --- | --- |
| `@tsonic/common` | `common:` | Shared Tsonic algorithms and contracts |
| `@tsonic/globals-native` | `js:` | Tsonic modules for native targets |
| `@tsonic/node-native` | `node:` | Tsonic modules for native targets |
| `@tsonic/platform-rust` | `platform:` | Tsonic declarations and the `platform_rust` crate |

Use one installed instance of the runtime under `@tsonic/rust/runtime`.
The Rust platform crate uses [src/native/lib.rs](../../../libs/platform/rust/src/native/lib.rs) as its library root. The
command and its shutdown clients use these Cargo dependencies.

    [dependencies]
    tsonic_runtime = { path = "node_modules/@tsonic/rust/runtime" }
    platform_rust = { path = "node_modules/@tsonic/platform-rust" }
    libc = "0.2"

Use `cargo generate-lockfile --offline` with a prepared cache, then
`cargo build --offline --locked`. The native command also needs the
inspection dependencies in `build/native-command.mjs`. Part 6 of the
[design](../design/hld/06-libraries.md#8-native-files) specifies explicit
imports and linkage. RUST_LINK identifies a missing or mismatched path.

Preserve the import paths of public modules and submodules such as
`node:fs/promises`. One public entry file per module is exempt from
the limit of 20 units per folder. Internal helpers count toward it.

## 3. The loop

Our loop runs the tasks of a thread and waits for descriptors, times and signals from other threads ([part 5](../design/hld/05-tasks-and-threads.md#5-the-calling-executor)).

The platform crate gives the loop a descriptor or a time to wait for.
A blocking operation of the system, such as `getaddrinfo` or a read of a
file, runs on a thread of the pool. No library brings a second loop or a
reactor of its own.

## 4. What stands behind the native part

**The system.** `std` where it does the operation and keeps the error code of the system: `io::Error::raw_os_error` gives it, which Mojo's library does not. So more can use `std` here than on Mojo.

| Subject | Mojo | Rust | Reason |
| --- | --- | --- | --- |
| files | libc | `std::fs`, `std::os::unix::fs`; libc for `statfs`, `utimensat`, `copy_file_range`, `mkdtemp`, `access` | `std` has positioned reads and writes, modes, owners, links and times with the error code |
| watching files | inotify | libc | three functions, and a descriptor that our loop waits for. The crate `inotify` adds only its own form of events. |
| processes | `posix_spawn`, pidfd | `std::process::Command` with `CommandExt` (user, group, process group, first argument, `pre_exec` for more descriptors); `pidfd_open` of libc for the end | `std` uses `posix_spawn` where it can. The loop waits for the pidfd. |
| sockets | libc | libc, with the addresses of `std::net` where they fit | `connect` of `std` blocks, and it has few options. |
| names of hosts | `getaddrinfo` | libc, on the pool | the rules of the system, as Node does |
| terminal, users, limits, `/proc` | libc, files | libc, `std::fs` | `std` has none of it |
| signals | `sigaction` and an eventfd | `handler` and `signal` of `tsonic_runtime::wait`, libc | the runtime has the way from another thread already |
| time | libc | `std::time`; libc for `localtime_r` and the clocks by number | |
| threads | separate processes | the same | A `Worker` is started with an executable. That is the common contract for native targets. |
| random bytes | `getrandom` | libc | one function |

**Hosts.** The Linux entries use inotify, pidfds, eventfd and procfs
where available. On Apple silicon use `kqueue` for vnode changes and
child exit, re-scan a watched directory to identify changes, and use
`waitpid` for status. Handle a child that exits during registration.
Use `sysctl` and native process counters for system information, a
nonblocking wake pipe for inbox signals and the host random byte API.
Use buffered copying where a file-range operation is unavailable. Keep
per-descriptor generation checks across close and reuse on both hosts.
No exported name may silently require Linux.

**Larger subjects.** Their code is Tsonic source in `@tsonic/common` and is
the same on every native target. No crate and no C library stands behind it.

| Subject | Source |
| --- | --- |
| digests, HMAC, HKDF, PBKDF2 | `common:hash`. The platform supplies random bytes. |
| HTTP/1, WebSocket | `common:network` and the packages for `js:` and `node:` |
| HTTP/2 in cleartext | `common:http2` |
| DNS records | `common:network/dns`. Host names use `getaddrinfo` on the pool. |
| deflate, gzip, Brotli, Zstandard | `common:compression` |

TLS is not part of the library, nor are keys, signatures, ciphers and
`Intl`. `node:tls` and `node:https` do not exist, and `https:` and `wss:`
addresses fail with `ERR_TLS_UNAVAILABLE` before a connection.
[The common library design](../../../libs/common/design/HLD.md) owns
these decisions and the exact contracts.

## 5. JavaScript modules on native targets

`@tsonic/globals-native` supplies the `js:` modules. Import the operation
at its source, for example `import { URL } from "js:url"`. Text, URL,
streams and events share their implementation across native targets.
The package selects platform operations through its declared imports.

## 6. Node modules on native targets

`@tsonic/node-native` supplies the `node:` modules. For example
`node:url` uses `URL` from `js:url` for its conversions. Import
`URL` from that same module when constructing one. Use `node:path`
for path operations and `node:fs` or `node:fs/promises` for files.
A test installation needs matching versions of the globals, common and
platform packages to check all these paths together.

## 7. Order

| | Modules | Needs of the target |
| --- | --- | --- |
| 1 | `js:` without `network`, `fetch`, `websocket`, `crypto`, `intl`; `node:` with `path`, `querystring`, `assert`, `buffer`, `util`, `console`, `url`, `events` | [installed client checks](work.md#verification) |
| 2 | `fs`, `process`, `os`, `timers`, `perf_hooks`, `stream`, `readline`, `child_process`, `worker_threads` | slice 6 |
| 3 | `intl`, `crypto`, `zlib`, compression | |
| 4 | `network`, `net`, `dgram`, `dns`, `tls`, `fetch`, `websocket`, `http`, `https`, `http2` | the four trials of section 4 |

A module is finished when its signatures are those of the reference, every common client for it builds and gives the expected output, and its native files run in Miri where they make no system call. A public declaration without a client counts as open.

## 8. Common library contracts

**Numeric and text operations.** Direct Rust calls keep their native
semantics. In `js:math` and `node:` implement each public contract. For
example `Math.round` gives 3 for 2.5 and −2 for −2.5, with negative zero
on the negative side of zero. Rust's ordinary `round` has a different
tie rule. Keep library numeric prefix parsing separate from full-input
language parsing. Use native powers and transcendental functions, with
the documented variation in their final digits. Keep strict language
UTF-8 separate from a decoder that calls for replacement characters.
No JavaScript value representation is needed.

**JSON.** Package the same `@tsonic/json` sources from `libs/packages/json` for
Rust. Set `name` to `@tsonic/json` in the installed Tsonic manifest and
include `rust` in its targets. The npm package includes the five files, the manifest and the license. It needs no Cargo entry, 
native declarations, JSON intrinsic or Rust serialization dependency.

| File | Work |
| --- | --- |
| `src/index.ts` | `parse<T>(source: string): T` and `stringify<T>(value: T): string` with an overload taking `indent: uint32`. |
| `src/reader.ts`, `src/writer.ts` | Scan a document and write the requested representation. |
| `src/path.ts`, `src/generate.ts` | Paths, quoting and typed code selected at compile time. Keep these and reader and writer internal. |

The shared evaluator and generated code checker see the same type
arguments as on other targets. Emit their ordinary closed bodies.
Compare the library's `test/cases` and `test/refused`, including malformed
input, missing fields, nested records, escaping and invalid type arguments.
The compiler's private readers for settings and Rustdoc data are unrelated.

### Process environment

Until the first program write, read the process environment directly
with `std::env`. At the first write take one snapshot under the program
environment lock. All subsequent program reads, writes, removals and
child environment snapshots use this table. Release the lock before
starting a child or invoking user code. Set the child environment on
its command. Never mutate the host environment with `set_var` or
`remove_var` while native libraries and worker threads may read it.

## CPU vectors, memory and pointers

The [platform crate](../../../libs/platform/rust/Cargo.toml) owns the Rust
sources. The three public packages expose Tsonic modules.

- [@tsonic/simd](../../../libs/packages/simd/src/index.ts) exports Vector and
  Mask from [common:simd](../../../libs/common/src/simd.ts). Its
  [integer operations](../../../libs/packages/simd/src/whole.ts) work on the lanes.
- [@tsonic/memory](../../../libs/packages/memory/src/index.ts) provides
  unfilled lists and arrays for Plain values. [common:memory](../../../libs/common/src/memory.ts)
  declares the two operations the writer must supply. Write every element
  before reading or exposing the storage.
- [@tsonic/pointers](../../../libs/packages/pointers/src/index.ts) exports
  AllocatedList and AllocatedBox from [common:pointers](../../../libs/common/src/pointers.ts).
  Both keep the selected allocator for release. Heap uses the
  [Rust pointer operations](../../../libs/platform/rust/src/native/pointers.rs).
