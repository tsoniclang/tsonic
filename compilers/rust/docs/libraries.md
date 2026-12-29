# Libraries

The installed packages `@tsonic/node-native` and `@tsonic/globals-native` provide `node:` and `js:`. Section 8 covers the common JSON package. This is the implementation plan. The common contract is [part 16](https://github.com/tsoniclang/tsonic/blob/main/compilers/shared/design/lld/16-our-libraries.md) of the specification and the scope of [node-js](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/node/js/docs/scope.md) and [globals-js](https://github.com/tsoniclang/tsonic/blob/main/libs/modules/js/js/docs/scope.md).

The crate comparisons in sections 3 and 4 describe candidate implementations.
The manifests in section 2 identify the dependencies used by an installation.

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
The Rust platform crate uses `src/native.rs` as its library root. The
command and its shutdown clients use these Cargo dependencies.

    [dependencies]
    tsonic_runtime = { path = "node_modules/@tsonic/rust/runtime" }
    platform_rust = { path = "node_modules/@tsonic/platform-rust" }
    libc = "0.2"

Use `cargo generate-lockfile --offline` with a prepared cache, then
`cargo build --offline --locked`. The native command also needs the
inspection dependencies in `build/native-command.mjs`. Part 6 of the
[design](../design/lld/06-libraries.md#8-native-files) specifies explicit
imports and linkage. RUST_LINK identifies a missing or mismatched path.

Preserve the import paths of public modules and submodules such as
`node:fs/promises`. One public entry file per module is exempt from
the limit of 20 units per folder. Internal helpers count toward it.

## 3. The loop

Our loop runs the tasks of a thread and waits for descriptors, times and signals from other threads ([part 5](../design/lld/05-tasks-and-threads.md#5-the-calling-executor)). What a crate must have:

| Kind of crate | Can our loop drive it? |
| --- | --- |
| **without input and output of its own**: it takes bytes and gives bytes (`rustls`, `openssl` with memory buffers, nghttp2, `httparse`, the compression crates) | yes. The native file moves the bytes, and waits with `readable` and `writable`. |
| **tells its descriptors and times** (`c-ares`) | yes. Each descriptor and the next time are given to the loop. |
| **gives a future and wakes it with `Waker`** without a reactor (`h2`, channels) | yes. A task of ours has a `Waker` that works from every thread. |
| **needs the reactor of `tokio`** (`tokio::net`, `hyper-util` with its feature `tokio`, `hickory-resolver` with its default features, `tokio-rustls` with a socket of `tokio`) | no. It panics without this reactor. It would need a thread of its own with a second loop and copies between the two. |
| **blocks** (`std::fs`, `getaddrinfo`) | on a thread of the pool with `work` |

## 4. What stands behind the native part

**The system.** `std` where it does the operation and keeps the error code of the system: `io::Error::raw_os_error` gives it, which Mojo's library does not. So more can use `std` here than on Mojo.

| Subject | Mojo | Rust | Reason |
| --- | --- | --- | --- |
| files | libc | `std::fs`, `std::os::unix::fs`; libc for `statfs`, `utimensat`, `copy_file_range`, `mkdtemp`, `access` | `std` has positioned reads and writes, modes, owners, links and times with the error code |
| watching files | inotify | libc | three functions, and a descriptor that our loop waits for. The crate `inotify` adds only its own form of events. |
| processes | `posix_spawn`, pidfd | `std::process::Command` with `CommandExt` (user, group, process group, first argument, `pre_exec` for more descriptors); `pidfd_open` of libc for the end | `std` uses `posix_spawn` where it can. The loop waits for the pidfd. |
| sockets | libc | `socket2`, `std::net` for addresses | `connect` of `std` blocks. `socket2` has the options and a `connect` that does not. |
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

**The larger libraries**

| Subject | Mojo | First choice for Rust | Others, and why not |
| --- | --- | --- | --- |
| digests, keys, signatures, ciphers | OpenSSL ≥ 3.5, 204 names in use | **`openssl` 0.10 with `openssl-sys`** on the OpenSSL of the system. About 24 functions that `openssl-sys` does not declare are declared by the library itself. | `ring` and `aws-lc-rs` have no DSA, no Diffie-Hellman with own groups, few old digests and ciphers, and not all forms of keys that `node:crypto` reads and writes. The crates of RustCrypto would be about twenty dependencies, each with its own form. |
| TLS | OpenSSL | **`openssl`**, as the crypto part needs it already. `Ssl` with a memory `BIO`, and the bytes by our socket. | `rustls` 0.23 is built for a loop of one's own and has TLS 1.2 and 1.3, which are the versions that we offer. But `node:tls` has names of ciphers and curves, PFX files, PSK, tickets and certificates in the form of OpenSSL, and the list of the differences would be long. For `js:fetch` alone it would be enough. One library for both is less. |
| HTTP/1 | in Tsonic | **the same files** | `hyper` has its own rules for bodies, reuse and errors, and the clients compare ours with Node |
| HTTP/2 | nghttp2 ≥ 1.69 | **nghttp2 1.72.0** built from the packaged C sources | `h2` can be driven by our loop: it needs only the traits `AsyncRead` and `AsyncWrite` of `tokio`, no reactor. But it has no frames for ALTSVC and ORIGIN and no settings beyond the known ones, and it keeps streams and sessions in its own form, while `node:http2` shows their states. |
| resolver | c-ares ≥ 1.34 | **`c-ares`** 13, which finds the library of the system or builds its own copy. It has a callback for each descriptor. | `hickory-proto` reads and writes messages without input and output. Servers, repetition, TCP after a cut answer and the settings of the system would have to be written. `hickory-resolver` brings `tokio`. |
| zlib | libz | **`libz-sys`** | `flate2` does not give the strategy and the level of memory, which are options of `node:zlib`. `libz-rs-sys` has the functions of libz written in Rust and could take the place of `libz-sys` without other changes. |
| Brotli | libbrotli | **`brotli`**, written in Rust, with streams and parameters | |
| Zstandard | libzstd | **`zstd-safe`** with its C sources | |
| ICU | ICU4C ≥ 74, 107 names in use, opened at run time | **ICU4C in the same way**: `dlopen` of libc, the names with the number of the version, and declarations of our own | `icu` 2.4 (ICU4X) is written in Rust and brings its data into the program. Its results differ from those of ICU4C, which Node has, and its forms that are not stable yet, which come with the feature `unstable`, would be needed as well. `rust_icu_sys` needs `libclang` when it is built. |
| WebSocket | in Tsonic | **the same files**, native only the mask of a frame | |

**What has to be tried first**, in this order, because it could change a choice:

1. `openssl` with a memory `BIO` on our loop: a handshake, a large body in both directions, and a close while a task waits.
2. Build the packaged nghttp2 sources with `build.rs` and compare the shared HTTP/2 clients on both hosts.
3. `c-ares`: its callback and `ares_process_fd` with descriptors of our poller, and closing a query.
4. The time to build with all features. OpenSSL is taken from the system, the C sources of nghttp2, zstd and c-ares are compiled.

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

Use the Rust entries in the shared `libs` packages. Each package lists
Rust in `tsonic.json` and uses `src/native.rs` as its crate root.
Paths here are relative to the package.

- `@tsonic/simd` checks indexes and slice extents in `src/vector.ts`.
  `src/vector.rs:152–258` indexes lanes in array order, selects by mask
  and interprets gather positions as element indexes. Integer shifts
  wrap the distance in `src/whole.rs:10`.
- `@tsonic/memory` provides unfilled lists and arrays for Plain values.
  `src/index.rs:9–38` initializes zero-valid storage before exposing a
  typed value. No user allocator is an input of these two operations.
- `@tsonic/pointers` stores the selected allocator in AllocatedList and
  AllocatedBox. `src/index.ts:49–67` allocates before replacing a block,
  copies only the initialized prefix and increments length after writing.
  Lines 87–116 release the original capacity or single element through
  that allocator. Only Heap uses the global allocation pair in
  `src/index.rs:46–72`. Plain elements require no per-element drop.
