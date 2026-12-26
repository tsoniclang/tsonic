# Libraries

npm supplies `@tsonic/node-rust` and `@tsonic/globals-rust` for `node:` and `js:`. Section 8 covers the common JSON and GPU packages. This is the implementation plan. The common contract is [part 16](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/16-our-libraries.md) of the specification and the scope of [node-js](https://github.com/tsoniclang/node-js/blob/main/docs/scope.md) and [globals-js](https://github.com/tsoniclang/globals-js/blob/main/docs/scope.md).

The crates below are candidates. Versions, licenses, features and functions were read from the crates. None was tried with our loop yet.

## 1. What exists

The following numbers are planning measurements of the Mojo sources.
Refresh the inventory from a pinned revision before each port. The
scope, exported signatures and common clients determine completeness.
`js:globals` re-exports the operations of their owning subjects. There
is no `globals:` prefix. Ambient modules use the shared name resolver.
Keep the exclusions of each reference scope, including engine-specific
APIs and internals. A missing provider gives LINK07. A missing export
has the ordinary import diagnostic. Record each real platform restriction
in the provider scope with a reason. Missing implementation is unfinished
work. Neither omission nor a new target-specific overload can close it.


| Package for Mojo | Tsonic | Files with external functions | Native |
| --- | ---: | ---: | ---: |
| `node-mojo` | 216 files, 25,882 lines | 45 | 111 files, 12,909 lines |
| `globals-mojo` | 124 files, 13,475 lines | 42 | 70 files, 6,948 lines |

- **Use the portable Tsonic sources of the native target.** On JavaScript many modules pass on to Node. In the packages for Mojo HTTP/1, WebSocket, streams, URL, `fetch`, the events and the options are written in Tsonic, and only the system and the C libraries are native.
- **253 files in the baseline have no external function** and nothing of Mojo in them. They are taken by commit and checked byte for byte with `take-form.mjs`, as today between the other packages.
- **87 files** declare functions that a native file implements. These declarations and their rules are the boundary. If the functions in Rust keep it, the files are taken as well. A file is changed only where the declaration has the form of Mojo.
- **71 files are the same in both packages for Mojo**, 32 in Tsonic, 30 native ones and 9 with rules: network, URL, clocks, encodings, output, ICU. They belong to `globals-mojo`. Rust has the same rule: they belong to `globals-rust`, and `node-rust` has a copy that a test compares. A dependency between the crates would not replace this, because a native file belongs to the module that declares it.
- **The tests** are common: the signatures, 120 clients for `js:`, the clients for `node:`, and the comparison with Node.

So the work is the native part. For Mojo it has 16,118 lines if the shared files are counted once.

## 2. The crate of a library

Each native package under node_modules/@tsonic/ declares @tsonic/rust
as a peer at the same version and uses the sibling path in its Cargo.toml.

    [dependencies]
    tsonic_runtime = { path = "../rust/runtime" }

Check that all paths resolve to the same runtime as the application.
An incompatible nested installation needs a single compatible peer.
The reader reports RUST_LINK with the conflicting paths. No Tsonic
crate is published to a Cargo registry.

Example layout


    node_modules/@tsonic/node-rust/
      package.json      npm identity, dependencies and shipped files
      Cargo.toml        [lib] path = "src/native.rs"; include = ["src", "tsonic.json"]
      tsonic.json       "name": "node:"
      src/native.rs     one line for each native file
      src/fs.ts, src/fs.rs, …

Keep `[package].include` separate from `[lib].path` in Cargo. Ship the
license too. Use the same tree in `globals-rust` with `"name": "js:"`.
An application declares Tsonic dependencies in package.json and adds native crates by path, for example `cargo add --path node_modules/@tsonic/node-rust`. Each package
resolves its own dependencies. The command and backend have no list of
their names.

**File plan.** Use the module list in sections 5 and 6 and the relative
`src/**/*.ts` paths of the corresponding native reference package.
Preserve forms and internal paths, including submodules such as
`fs/promises.ts`. For every `p.ts` declaring native operations place
`p.rules.json` and `p.rs` beside it. Only declarations need rules. The
implementation may use private Rust modules. Keep one public Rust entry
per declaration at the path in [part 6](design/lld/06-libraries.md).
Reuse Tsonic files from an identified revision. Compare shared source
and rule copies in `scripts/take-form.mjs`. No copied native code has a
second authority.

| Files in each package | Purpose |
| --- | --- |
| `src/native.rs` | Public modules of the crate, conditional only on whole-file features. |
| `src/system/{error,clock,output,icu}.rs` | Error conversion, monotonic clock, locked writes and ICU symbol lookup. |
| `src/network/{socket,resolve,secure}.rs` | Nonblocking descriptors, host lookup and TLS, shared where declarations agree. |
| `src/system/{watch,child,terminal}.rs` in `node-rust` | File events, process completion and terminal state, each with host-specific sections. |
| `scripts/{take-form,check-scope}.mjs` | Source provenance and reference exports against the package. |
| `test/{contract,clients,native}/run.test.mjs` | Signatures, common cases and native-only tests, respectively. |
| `docs/{scope,design}.md` | Platform restrictions and links to module contracts. |

Split a long module into files by responsibility under its own subject,
preserving its public entry and imports. Apply the limits of part 1 to
every authored file and folder. Shared part 13 requires 28
distinct public root files for the present `node:` scope alone. One public entry per module name is exempt from the 20-unit count. Internal modules count normally.

**Groups of dependencies are features of Cargo.** A program that only needs `node:path` should not have to build OpenSSL:

| Feature | Modules | Brings |
| --- | --- | --- |
| `tls` | `crypto`, `tls`, `https`, `http2`, `js:crypto`, `js:fetch` for `https:` | `openssl` |
| `http2` | `node:http2` | `tls`, `libnghttp2-sys` |
| `compression` | `zlib`, `js:streams` for compression, `content-encoding` | `libz-sys`, `brotli`, `zstd-safe` |
| `dns` | `resolve` and the other queries of `node:dns` | `c-ares` |
| none | everything else | `tsonic_runtime`, `libc`, `socket2` |

Separate the HTTP/2 dependency behind `http2`, which enables `tls` as well. All features are in `default`. A user writes `default-features = false` and the features that are wanted. A line in `src/native.rs` has `#[cfg(feature = "tls")]`. A program that reaches a function of a feature that is off gets RUST_LINK with the name of the feature ([part 6](design/lld/06-libraries.md#8-native-files)).

## 3. The loop

Our loop runs the tasks of a thread and waits for descriptors, times and signals from other threads ([part 5](design/lld/05-tasks-and-threads.md#5-the-loop-of-a-thread)). What a crate must have:

| Kind of crate | Can our loop drive it? |
| --- | --- |
| **without input and output of its own**: it takes bytes and gives bytes (`rustls`, `openssl` with memory buffers, `libnghttp2-sys`, `httparse`, the compression crates) | yes. The native file moves the bytes, and waits with `readable` and `writable`. |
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
| HTTP/2 | nghttp2 ≥ 1.69 | **`libnghttp2-sys`**, which has nghttp2 1.68.1 as C sources and declares all 29 functions that the Mojo files use | `h2` can be driven by our loop: it needs only the traits `AsyncRead` and `AsyncWrite` of `tokio`, no reactor. But it has no frames for ALTSVC and ORIGIN and no settings beyond the known ones, and it keeps streams and sessions in its own form, while `node:http2` shows their states. |
| resolver | c-ares ≥ 1.34 | **`c-ares`** 13, which finds the library of the system or builds its own copy. It has a callback for each descriptor. | `hickory-proto` reads and writes messages without input and output. Servers, repetition, TCP after a cut answer and the settings of the system would have to be written. `hickory-resolver` brings `tokio`. |
| zlib | libz | **`libz-sys`** | `flate2` does not give the strategy and the level of memory, which are options of `node:zlib`. `libz-rs-sys` has the functions of libz written in Rust and could take the place of `libz-sys` without other changes. |
| Brotli | libbrotli | **`brotli`**, written in Rust, with streams and parameters | |
| Zstandard | libzstd | **`zstd-safe`** with its C sources | |
| ICU | ICU4C ≥ 74, 107 names in use, opened at run time | **ICU4C in the same way**: `dlopen` of libc, the names with the number of the version, and declarations of our own | `icu` 2.4 (ICU4X) is written in Rust and brings its data into the program. Its results differ from those of ICU4C, which Node has, and its forms that are not stable yet, which come with the feature `unstable`, would be needed as well. `rust_icu_sys` needs `libclang` when it is built. |
| WebSocket | in Tsonic | **the same files**, native only the mask of a frame | |

**What has to be tried first**, in this order, because it could change a choice:

1. `openssl` with a memory `BIO` on our loop: a handshake, a large body in both directions, and a close while a task waits.
2. The reason for nghttp2 1.69 on Mojo. The crate has 1.68.1. If a function or a correction of 1.69 is needed, the library has to declare the functions itself and use the nghttp2 of the system.
3. `c-ares`: its callback and `ares_process_fd` with descriptors of our poller, and closing a query.
4. The time to build with all features. OpenSSL is taken from the system, the C sources of nghttp2, zstd and c-ares are compiled.

## 5. `globals-rust`

"Tsonic" has the lines in the package for Mojo. "Ext." is the number of files with external functions.

| Module | Tsonic | Ext. | Mojo, native | Tsonic part | Native part in Rust |
| --- | ---: | ---: | ---: | --- | --- |
| `abort`, `uri`, `base64`, `clone`, `globals` | 478 | 0 | | as it is | |
| `events`, `subscriptions` | 361 | 2 | 41 | as it is | the way of an error to `unhandled` |
| `timers`, `performance` | 382 | 2 | 362 | as it is | `sleep`, `interrupt` of the runtime; `Instant` |
| `math`, `number` | 139 | 2 | 198 | as it is | methods of `f64` and `f32`, public parsing and tie rules of §8 |
| `date` | 535 | 1 | 107 | as it is | libc: `localtime_r`; ICU for names of zones |
| `console` | 130 | 1 | 182 | as it is | `std::io`, one lock for each stream |
| `text` | 389 | 2 | 233 | as it is | bytes and texts of the runtime, base64, the calendar |
| `url` | 1,361 | 1 | 82 | as it is | ICU: names of hosts in other scripts |
| `streams` | 1,429 | 2 | 381 | as it is | `libz-sys`, `brotli` |
| `network` | 2,009 | 6 | 1,787 | HTTP/1 as it is; the declarations of TLS and contexts are looked at again | `socket2`, `openssl` |
| `fetch`, `websocket` | 2,609 | 4 | 85 | as it is | small files |
| `crypto` | 1,411 | 6 | 1,532 | as it is; handles of keys may change | `openssl` |
| `intl` | 2,242 | 13 | 1,718 | as it is | ICU4C |
| `system` | | | 239 | | shared: error texts, protected writes, opening libraries |

## 6. `node-rust`

| Module | Tsonic | Ext. | Mojo, native | Tsonic part | Native part in Rust |
| --- | ---: | ---: | ---: | --- | --- |
| `path`, `querystring`, `assert`, `tty` | 1,778 | 0 | | as it is | |
| `url`, `text`, `intl`, `streams`, `performance` | 2,358 | 5 | 1,352 | as it is, shared with `globals-rust` for the most part | shared; the shared parameters of `URL` |
| `buffer`, `string_decoder` | 113 | 2 | 293 | as it is | slices of bytes |
| `util`, `console` | 1,569 | 2 | 151 | as it is | decoder with ICU; one state for each thread |
| `events`, `timers`, `perf_hooks` | 1,307 | 7 | 991 | as it is | hooks and signals of the runtime, `Waker`, times |
| `system`, `process`, `os` | 1,302 | 4 | 1,591 | as it is | `std::env`, `std::fs` for `/proc`, libc |
| `fs` | 1,211 | 5 | 1,418 | as it is; Mojo has handles for files that `std::fs::File` replaces | `std::fs`, libc, the pool |
| `stream`, `readline` | 2,974 | 3 | 814 | as it is | reads and writes of descriptors; terminal and width of characters with libc |
| `child_process` | 871 | 1 | 468 | as it is | `std::process`, pidfd |
| `worker_threads` | 805 | 1 | 495 | as it is | `UnixStream::pair`, libc for descriptors in messages |
| `network`, `net`, `dgram` | 3,920 | 7 | 1,811 | as it is, `network` shared | `socket2` |
| `dns` | 967 | 1 | 517 | as it is; the declarations of records are looked at again | `c-ares`, `getaddrinfo` |
| `crypto` | 658 | 1 | 1,666 | as it is; 70 external functions, handles may change | `openssl` |
| `tls`, `https` | 1,254 | 2 | 272 | as it is | `openssl` |
| `http` | 2,302 | 2 | 89 | as it is | the clock and the pool of connections |
| `http2` | 1,830 | 1 | 455 | as it is | `libnghttp2-sys` |
| `zlib` | 663 | 1 | 515 | as it is | `libz-sys`, `brotli`, `zstd-safe` |

Rust needs less text than Mojo for files, processes, handles and lists of bytes, and about the same for TLS, keys and ICU. We expect 12,000 to 15,000 lines for the native part of both, the shared files counted once.

## 7. Order

| | Modules | Needs of the target |
| --- | --- | --- |
| 1 | `js:` without `network`, `fetch`, `websocket`, `crypto`, `intl`; `node:` with `path`, `querystring`, `assert`, `buffer`, `util`, `console`, `url`, `events` | slices 5 to 8 of [work](work.md) |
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

**JSON.** Package the same `@tsonic/json` sources from `libs/json` for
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

**GPU proposal pending Jeswin’s decision.** The proposed provider would use the single `@tsonic/gpu` source package from `libs/gpu`,
with the import prefix `gpu:`. Under this proposal npm would deliver the Rust crate, common modules,
`*.rules.json`, native declarations and shader sources together. List the
native files of [part 9](design/lld/09-kernels.md#7-native-package) in
the package. Keep the provider dependency in this crate. A CPU program
without that dependency uses no adapter, shader compiler or GPU runtime.

| Common file | Public surface or internal role |
| --- | --- |
| `src/core.ts` | `gpu:core`, discovery, queues and launches. |
| `src/buffer.ts`, `src/memory.ts`, `src/transfer.ts` | Buffer, room and staging operations, waits, ownership and queue dependencies. |
| `src/native.ts`, `src/shape.ts`, `src/device.ts` | Kernel inputs, grids, position, storage, cells, groups and waves. |
| Planned `src/vector.ts` and `src/math.ts` | CPU vector and math implementations plus declared device operations. Keep `Float8` and `Int4x2` as library conversion types. |
| Planned `src/algorithms.ts` | Re-export the shared kernels of `src/algorithms/{map,reduce,scan,filter,sort,matrix}.ts`. Include zip with map, sum/min/max with reduce and multiply/transpose with matrix. |

The common package owns these public names. Follow its final file split
when taking the sources. Keep algorithms in Tsonic. A generic algorithm
that implicitly copies an element requires `Plain & ImplicitlyCopyable`.
A hardware matrix extension is outside this wave. Keep ordinary matrix
operations available without it. Test CPU math without a device and
verify GPU results on real hardware before claiming support.

### Process environment

Until the first program write, read the process environment directly
with `std::env`. At the first write take one snapshot under the program
environment lock. All subsequent program reads, writes, removals and
child environment snapshots use this table. Release the lock before
starting a child or invoking user code. Set the child environment on
its command. Never mutate the host environment with `set_var` or
`remove_var` while native libraries and worker threads may read it.
