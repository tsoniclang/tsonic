# Low-level design of the libraries `node:`

`node-js` is the first of several libraries that offer the same modules: `node:fs`, `node:path` and so on. Each one is for one platform. A program installs the one for its platform, and its source stays the same.

| Library | Platform | Calls | State |
| --- | --- | --- | --- |
| `node-js` | JavaScript | Node | this repository, built |
| `node-cil` | .NET, NativeAOT | `System.IO` and the other libraries of .NET | later |
| `node-mojo` | Mojo | native modules and the system libraries | Linux x86-64 |

The rules of the language for such libraries are in [part 16 of the design of the compiler](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/16-our-libraries.md). A missing installed `node:` library is LINK07 on every target. See the [module inventory](HLD.md).

## 1. The form is common, the code is not

**Form:** the modules, exports, types and rules that a program can see. It is common to all libraries, subject to F5. **Code:** what stands in the bodies. It is written for each platform.

For example, `node:crypto` exports `randomUUID(): string` everywhere.
The private `src/crypto/random.ts` delegates to Node on JavaScript
and to the common UUID function on native targets.

Public names, signatures and the purpose of each operation are common.
Numeric limits, numeric edge cases and text indexing follow the host.
In particular, a native integer stays an integer all the way to a native
system call. A target documents its differences from JavaScript.
Protocols still use the units and formats specified by the protocol. For example, `existsSync` returns false for a link whose target is missing. Each library passes the same cases.

| Rule | |
| --- | --- |
| F1 | **No type of a platform is in the form**, also not in a constructor. `Stats` is a class of this library and not the one of Node. A constructor that a program can call is a part of the form and takes only values that every platform has. |
| F2 | The names, the order of inputs and the meaning are those of Node. Use the documented names of Node types, for example `RmOptions`. |
| F3 | Section 4 defines common adaptations to the language. The module page records and justifies each specific difference from Node. Every implementation observes the same differences. |
| F4 | `node-js` defines the form. A change of the form is a change of its version, and the other libraries name the version that they fulfil. |
| F5 | A platform that cannot provide an operation omits it from its own library and records the reason in its scope. Importing it there gives the ordinary missing-export finding. Implementation difficulty is no reason for omission. |
| F6 | Every implemented signature is checked against the scope. A scope change precedes the corresponding implementation. |

## 2. Module map

Each row owns one subject. Keep public entries at their listed paths. List other Tsonic modules in `tsonic.json` under `internal`. Each part lists all its files and installed clients.
Use ordinary Tsonic first. Give host files a stem distinct from any Tsonic module. An explicit import of `./codec.js` requires `codec.d.ts`. Check both directions, both languages and imports. The pair has one owner, counts as one unit and adds no public Tsonic entry.
Use the JavaScript reader. Allow failure and reentry on the program thread. Own callbacks. Copy array ranges in and results out. No implicit writeback. In Tsonic check range and exact round trip for incoming integers. Never round 64-bit values through a host number.

| Layer | Module | Owns | May import | Folders | Public entries | Part | Tests |
| --- | --- | --- | --- | --- | --- | --- | --- |
| values | assert | Assertions and expected failures | — | `src`, `src/assert` | `src/assert.ts`, `src/assert/strict.ts` | `docs/host/assert.md` | `contract/cases/assert` |
| values | buffer | Byte text conversion and encoding names | — | `src`, `src/buffer`, `src/text` | `src/buffer.ts` | `docs/io/buffer.md` | `contract/cases/buffer` |
| values | dns | Name lookup and DNS records | — | `src`, `src/dns` | `src/dns.ts`, `src/dns/promises.ts` | `docs/net/dns.md` | `contract/cases/dns` |
| values | os | Host information and constant records | — | `src`, `src/os` | `src/os.ts` | `docs/host/os.md` | `contract/cases/os` |
| values | path | Platform, POSIX and Windows paths | — | `src`, `src/path` | `src/path.ts`, `src/path/posix.ts`, `src/path/win32.ts` | `docs/host/path.md` | `contract/cases/path` |
| values | string_decoder | Incremental decoding of byte chunks | buffer | `src` | `src/string_decoder.ts` | `docs/io/string_decoder.md` | `contract/cases/string_decoder` |
| delivery | timers | Timer lifetimes and delayed completion | events | `src`, `src/timers` | `src/timers.ts`, `src/timers/promises.ts` | `docs/io/timers.md` | `contract/cases/timers` |
| delivery | events | Subscriptions, waiter notifications and listener failures | — | `src`, `src/events` | `src/events.ts` | `docs/io/events.md` | `contract/cases/events` |
| delivery | stream | Byte flow, backpressure and stream shutdown | events, string_decoder | `src`, `src/stream`, `src/stream/transform` | `src/stream.ts`, `src/stream/consumers.ts`, `src/stream/promises.ts` | `docs/io/stream.md` | `contract/cases/stream` |
| services | process | Environment, process state and standard streams | events, stream | `src`, `src/process` | `src/process.ts` | `docs/host/process.md` | `contract/cases/process` |
| services | child_process | Child options, process launch and termination | events, process, stream, string_decoder | `src`, `src/child_process` | `src/child_process.ts` | `docs/host/child_process.md` | `contract/cases/child_process` |
| services | worker_threads | Worker lifetime and message transfer | events, process, stream | `src`, `src/worker_threads` | `src/worker_threads.ts` | `docs/host/worker_threads.md` | `contract/cases/worker_threads` |
| services | tty | Terminal detection and mode queries | process | `src` | `src/tty.ts` | `docs/io/tty.md` | `contract/cases/tty` |
| services | fs | Files, directories, watchers and open handles | events, stream | `src`, `src/fs` | `src/fs.ts`, `src/fs/promises.ts` | `docs/io/fs.md` | `contract/cases/fs` |
| services | readline | Line editing, questions and prompt lifetime | events, stream | `src`, `src/readline` | `src/readline.ts`, `src/readline/promises.ts` | `docs/io/readline.md` | `contract/cases/readline` |
| services | util | Formatting, parsing and inspection | events, process | `src`, `src/util` | `src/util.ts` | `docs/host/util.md` | `contract/cases/util` |
| services | console | Console formatting, groups and output | process, stream, util | `src`, `src/console` | `src/console.ts` | `docs/host/console.md` | `contract/cases/console` |
| services | perf_hooks | Performance records, timing and observers | events | `src`, `src/perf_hooks` | `src/perf_hooks.ts` | `docs/host/perf_hooks.md` | `contract/cases/perf_hooks` |
| services | crypto | Digests, derivation and random operations | buffer | `src`, `src/crypto` | `src/crypto.ts` | `docs/host/crypto.md` | `contract/cases/crypto` |
| services | zlib | Compression and decompression | events, stream | `src`, `src/zlib` | `src/zlib.ts` | `docs/io/zlib.md` | `contract/cases/zlib` |
| services | url | URL parsing and query parameters | events | `src`, `src/url` | `src/url.ts` | `docs/host/url.md` | `contract/cases/url` |
| services | querystring | Legacy query parsing and serialization | url | `src`, `src/querystring` | `src/querystring.ts` | `docs/host/querystring.md` | `contract/cases/querystring` |
| network | net | Socket addresses, TCP and local sockets | events, stream | `src`, `src/net` | `src/net.ts` | `docs/net/net.md` | `contract/cases/net` |
| network | dgram | Datagram sockets and multicast | buffer, events, net | `src`, `src/dgram` | `src/dgram.ts` | `docs/net/dgram.md` | `contract/cases/dgram` |
| network | http | HTTP requests, responses and servers | events, net, stream, string_decoder | `src`, `src/http`, `src/network` | `src/http.ts` | `docs/net/http.md` | `contract/cases/http` |
| network | http2 | HTTP/2 sessions and streams | events, http, net, stream, string_decoder | `src`, `src/http2` | `src/http2.ts` | `docs/net/http2.md` | `contract/cases/http2` |
| tests | architecture | Source structure and callback retention | support | `test/architecture` | — | `docs/design.md` | `test/architecture` |
| tests | api | Public signatures and checked client uses | — | `test/architecture/api` | — | `docs/design.md` | `test/architecture/api` |
| tests | support | Installed builds and parsing helpers | api, peers, platform | `test/support` | — | `docs/design.md` | `test/support` |
| tests | platform | Installed host clients, generated controls and child fixtures | — | `test/platform` | — | `docs/design.md` | `test/platform` |
| tests | peers | DNS and HTTP peers | — | `test/network` | — | `docs/design.md` | `test/network` |
| tests | native | Native event ordering and resource lifetime | child_process, dgram, events, fs, http, http2, net, process, readline, stream, timers, worker_threads, zlib | `test/native` | — | `docs/design.md` | `test/native` |
| tests | cost | Paired measurements | — | `test/cost` | — | `docs/design.md` | `test/cost` |

### Structure check

The runner imports the public signature check from `test/architecture/api`.
The structure check imports the Mojo parser from `test/support`. Keep the
signature check independent of the runner and the parser so these imports
stay acyclic.

`test/architecture/structure.mjs` reads this map and the file lists below
each module heading in the parts. Check files and folders in both
directions, including clients, rules, native files and outputs. No
file has two owners. Compare all package imports and re-exports against
the allowed module edges. Reject cycles, including cycles in the map.
The public entries must be exactly the files outside the private list.

Use the shared `test/architecture/{structure,retention}.mjs` and `test/support/mojo.mjs` from
globals-js. The native callback check verifies all three files at the same
revision. Run the checker with the optional absolute path of a Mojo
provider to check its module map and physical limits. Read the
TypeScript parser from `TSONIC_ROOT` or the sibling compiler checkout.
Exclude the receiver from the input count. For Mojo native operations
also exclude the loop and state supplied by the compiler. For each owned callback input in
a native declaration, follow the implementation through named helpers
to `keep` or `subscribe`. Include function aliases and nullable callbacks.
Owned callback aliases must be declared locally. The check rejects
imported names used in that position unless the source explicitly
declares a class. The only exceptions permitted are calls that use the function only
synchronously, identified by file, declaration and input position with
a reason. Fail a stale exception. The installed lifetime checks also
exercise release of real captured values.

Use the limits in [the high-level design](HLD.md). The folder count
groups companions by stem, including diagnostic expectations. Give
every folder a subject. Reject `internal`, `misc`, `common` and
`helpers` as folder names. Only the test runner and its tools can live
in `test/support`. Group three units starting with one word under a
folder named for that word and omit it from the unit names. Keep
tests below `test` in their subject folders. The installed clients
stand under `contract/cases`. Their module name matches the map.

Only the public module folder `src` has a higher limit, 28 units.
The import name of each public Node module determines its path.

Keep helpers and test programs within the same limits. Separate
independent scenarios into named functions while keeping each public
call in the installed client. Put fields that form one option set into
a private typed record for the native call. Keep slices separate and
leave ownership and invocation facts on the individual callback inputs.
Each larger public signature below has a fixed order in the common form.
An unused exception fails the check.

### Fixed inputs

| File | Function | Inputs | Reason |
| --- | --- | ---: | --- |
| `src/child_process.ts` | `SpawnSyncResult.constructor` | 6 | The common spawn result takes all six public output fields. |
| `src/dns/records.ts` | `NaptrRecord.constructor` | 6 | The public constructor takes the six NAPTR fields. |
| `src/dns/records.ts` | `SoaRecord.constructor` | 7 | The public constructor takes the seven SOA fields. |
| `src/dns/records.ts` | `AnyNaptrRecord.constructor` | 6 | The tagged NAPTR result has the same six public inputs. |
| `src/dns/records.ts` | `AnySoaRecord.constructor` | 7 | The tagged SOA result has the same seven public inputs. |
| `src/fs/stats.ts` | `Dirent.constructor` | 9 | The public entry takes both names and seven kind flags. |
| `src/fs/stats.ts` | `StatFs.constructor` | 7 | The public snapshot requires seven file system counters. |
| `src/os/values.ts` | `CpuInfo.constructor` | 7 | The public processor record requires the model, speed and five times. |
| `src/os/values.ts` | `NetworkAddress.constructor` | 6 | The public address record requires all six network fields. |
| `src/process/values.ts` | `ResourceUsage.constructor` | 16 | The public snapshot preserves the order of all resource counters. |
| `src/url/parts.ts` | `LegacyUrl.constructor` | 12 | The public legacy parser result exposes all twelve components in order. |

## 3. Rules for the code

1. Use native calls for host operations, encodings, URL parsing, system randomness and compression. Implement portable policy once in Tsonic, including events, listeners, querystring, assertions, pipeline, compose, consumers, parseArgs and format.
2. Node is imported by its short name: `"fs"`, never `"node:fs"`, which is this library.
3. A function of Node that is called gets another name in the import, so that ours can have the name of Node.
4. No cast, no `any`, no `unsafe`. What cannot be written is left out and goes to `docs/scope.md` with the reason.
5. A file is in the order: imports, classes, functions by name.
6. A comment only where something differs from Node, with the reason.

## 4. How the form differs from Node

| In Node | In the form | Reason |
| --- | --- | --- |
| `number` | `int32` for codes and descriptors, `uint32` for counts, `int64` for sizes of files and memory, `float64` for times and fractions | the exact type of the platform |
| `string \| Buffer \| URL` as a path | `string` | a path has one portable text form across platforms |
| a text or bytes, by an option | two signatures: `readFileSync(path): uint8[]` and `readFileSync(path, encoding): string`. Use a nonempty text encoding for the string result. An empty encoding selects bytes in Node, which would violate that result type. | |
| bytes as an input of a function that ends before it returns | `Slice<uint8>` | no copy at the call. For tasks see below. |
| bytes as a result | `uint8[]` | the program owns them |
| options object | a class named for the Node option. Required fields are inputs of the constructor, the others are `T \| null` and begin as `null`. | |
| the result depends on an option | a function for each result, if both are in the scope | |
| `undefined` | `null` | |
| any number of inputs (`join`, `resolve`) | one rest parameter `...parts: Slice<string>` | preserves zero, one and many arguments |
| a value that is known only at run time (`EOL`, `argv`, `pid`, `platform`, `sep`) | a function: `EOL()`, `argv()` | a module of Tsonic runs nothing when it is loaded |
| `exit` in a worker ends the worker only | `exit` ends the program and can only be called on the thread on which the program began. Elsewhere it fails with `ERR_WORKER_UNSUPPORTED_OPERATION`. | the same meaning on every platform |
| `createReadStream` accepts `highWaterMark: 0` | A supplied file read mark is at least 1. Refuse zero with `ERR_OUT_OF_RANGE` before opening. | Node 26.13.1 can leave a read waiting indefinitely or end with no bytes from a nonempty file. A file write mark of zero remains valid. |
| the size of a file as `number` | `int64`. On JavaScript a file larger than 9007199254740991 bytes fails with `ERR_OUT_OF_RANGE`. | Node has rounded a larger number before it gives it to us |
| the first two entries of `argv()` | the program that runs the code and the code; on a platform without that difference both are the program | |
| `process.env.NAME` | `env(name): string \| null` | |
| `Promise<T>` | `Task<T>` | |
| subclass, prototype, `Symbol`, `any` | left out | |

**Errors.** A function that fails throws an `Error`. These texts are promised, always with a colon behind the code:

| Case | Text begins with |
| --- | --- |
| a write to a closed pipe, socket or standard stream that reports a broken pipe | `EPIPE`, never program termination by signal |
| a path that has to exist is missing | `ENOENT` |
| `mkdir` or `symlink` for something that exists | `EEXIST` |
| the system refuses the access | `EACCES` or `EPERM`, as the system says |
| a part of the path is a file and not a directory | `ENOTDIR`, on Windows also `ENOENT` |
| a directory is read as a file | `EISDIR` |
| an invalid text choice without a more specific platform code | `ERR_INVALID_ARG_VALUE` |
| a number outside of its range | `ERR_OUT_OF_RANGE` |

Every other text is that of the platform, for example for `rm` of a directory without `recursive`. A library finds the code from the structured error of its platform and never from the end of a message. Pass a leading code through unchanged. Otherwise put the platform code first, as in `src/dns/platform-host.js`.

**When an error arrives.** A function that returns a `Task` never throws at the call. Every error is in the task, also for an input that is not allowed.

**Named choices.** Validate closed choices, such as the three symlink kinds, in the shared form. Use the host for open sets such as its signals and decoder labels. Each module names its portable operations, any host-specific limits and the errors for unsupported names.

**Bytes and tasks.** A function that keeps bytes after return takes them as `owned<uint8[]>`. The task keeps them until the platform is ready, also if nobody waits for it any more. A function may read a `Slice` only during the call. For example, `Console.log` formats its `Slice<string>` of remaining arguments before the first wait. The pending write needs only the resulting text.

**Paths.** The separator and the rules are those of the system on which the program runs.

**Copies.** A class with values, such as `Stats`, reads them when it is made. So it does not change afterwards, on every platform.

## 5. Example: the class `Stats`

    // src/fs/stats.ts

    export class Stats {
        readonly size: int64;
        readonly mtimeMs: float64;
        private readonly file: boolean;
        private readonly folder: boolean;
        private readonly link: boolean;

        constructor(size: int64, mtimeMs: float64, file: boolean, folder: boolean, link: boolean) {
            this.size = size;
            this.mtimeMs = mtimeMs;
            this.file = file;
            this.folder = folder;
            this.link = link;
        }

        isFile(): boolean { return this.file; }
        isDirectory(): boolean { return this.folder; }
        isSymbolicLink(): boolean { return this.link; }
    }

    // src/fs.ts
    import { statSync as nodeStatSync } from "fs";
    import { toStats } from "./fs/from-node";
    import { Stats } from "./fs/stats";
    export { Stats } from "./fs/stats";
    export function statSync(path: string): Stats { return toStats(nodeStatSync(path)); }

    // src/fs/from-node.ts
    import { Stats as NodeStats } from "fs";
    import { Stats } from "./stats";

    export function toStats(found: NodeStats): Stats {
        // Node has rounded a larger size already.
        const size = found.size();
        if (size > 9007199254740991) {
            throw new Error("ERR_OUT_OF_RANGE: The size of the file must be at most 9007199254740991");
        }
        return new Stats(
            int64(size),
            found.mtimeMs(),
            found.isFile(),
            found.isDirectory(),
            found.isSymbolicLink()
        );
    }

The one-argument forms of `lstatSync`, `stat` and `lstat` use `toStats` too. The overloads taking `StatOptions` receive a nullable record from the native operation and use `toStatsRecord` after checking absence. Both conversions apply the same size limit. The module is in `internal`, because a program must not see the class of Node.

`found.size()` is written with parentheses, because a field of a class of Node is described as a function that reads it. `int64(…)` cannot find a rounding that happened before, so the size is compared first.

## 6. Tests

### Paired measurements

The shared runner lives in `test/support/pairs.mjs`. From node-js run
`node test/support/pairs.mjs build js DIR node http web json` then
`node test/support/pairs.mjs measure js DIR node http web json`.
Use `mojo` and a new directory for the native build. The runner expects
sibling provider and libs checkouts. Use `TSONIC_JS` for the JS compiler,
and `TSONIC_MOJO_COMMAND`, `TSONIC_DRIVER` and `TSONIC_MOJO` for the
Mojo host, installed client support and native compiler respectively.
The handwritten Mojo controls link the system libraries on Linux
x86-64. On macOS arm64, run inside the Pixi environment containing
OpenSSL 3, zlib, libcurl, ICU 78, json-c and libevent 2.1. The runner
uses its `CONDA_PREFIX/lib` for linking and the runtime search path.
The control libraries remain test dependencies.

Use the same runner with `memory` for a fill followed by a checksum.
For ordinary 32-bit lists compare requesting space with filling it once
in advance. Each case then writes and reads the same 4,096 elements.
The host controls differ only in the initial fill.
On Mojo include `pointers` to compare two growing lists that share an
arena. Copy the arena from the package's installed client into that
project. Each group uses one Tsonic client on its supported targets. The corresponding
provider supplies handwritten code for that target. For every workload
alternate the first participant, discard two warmups and measure fifteen
pairs on one core with no competing builds by the runner. Time the batch
inside the process, excluding compilation, setup and the control pipe.
Check every paired result and both exit statuses. Keep every sample. Compare the best
Tsonic time to the best handwritten time. Target 1.10 or below.
Record reasons through 1.50. Track larger ratios as defects except for
the documented JavaScript event dispatch and JSON reading limits.
The JavaScript JSON reading cases have a limit of 3.0 because the typed
reader checks duplicate names and integer spellings that the native
parser discards. See the [JSON comparison](https://github.com/tsoniclang/libs/blob/main/json/docs/design.md#paired-measurements).
These measurements are separate from the ordinary use and signature tests.

Copy the same file as a whole and in chunks. Verify the output bytes.
Walk a directory tree, convert UTF-8 text into a Buffer, parse an HTTPS
URL, normalize a path, compute SHA-256 and HMAC-SHA-256, gzip a payload
and dispatch an event to two listeners. JavaScript calls the Node APIs
directly. A common HTTP client times a batch of small replies and a large
reply over loopback, checking response codes and all bytes. Both servers
keep the connection alive. The runner also measures the globals and JSON
clients against their own providers.

The JavaScript `events` comparison has a limit of 1.60. Each emission
retains the listener snapshot under the shared state lock and unlocks
before calling listeners. A listener can remove other listeners or drop
the emitter without invalidating the current delivery. The handwritten
Node control uses an ordinary listener array.

The JavaScript `url` and `small` comparisons have a limit of 1.50.
Both URL clients use the native parser. The Tsonic
boundary checks the strings returned by the host for unpaired surrogates.
For both HTTP payload sizes the Tsonic server checks the outgoing
stream state and awaits completion, including failure, close and abort.
The handwritten Node server gives the bytes to `end` and returns.

### Contract checks

1. **Cases.** A case is a program that prints, with its expected output beside it. Module test lists are required scenarios. The executable programs are under `contract/cases`.
2. A case makes its files in a new folder below a folder that it is given, and leaves nothing behind.
3. A case does not print what differs between systems: absolute paths, times, sizes of memory.
4. Each signature requires a case for the ordinary way, for the empty or largest input, and for each error that the scope names.
5. Compare behavior directly with Node, subject to the documented differences. Use the same inputs for the host control and the installed clients, including path syntax, file contents and coded errors. Check variable results by their promised properties.
6. The case of an error checks the whole code, and that the function did throw.
7. The cases for paths expect a system with `/`. `test/platform/paths.mjs` supplies two generated clients, `path/many.ts` and `path/windows.ts`. Use Node's POSIX and Windows path operations on the same inputs in the client's working directory. Keep these cases in the full inventory for every target.
8. `test/architecture/api/scope.mjs` follows named exports in each provider and compares its public modules and signatures in both directions with the same checked `scope.md` and linked pages. Check each overload, constructors, field order, access, ownership, origins and abilities under LINK08. Reject duplicate entries and helpers exposed as public modules. Native checks verify thread, retention, failure and cleanup rules. Only documented F5 omissions qualify as platform limits.

9. `test/platform/os.mjs` supplies `os/platform.ts`. Compare the full sets of names and values for signals, errno and priorities. Check the sorted network interface names, address counts, MAC and IP fields against Node on the host. Compare total memory exactly. Use tolerances for free memory, uptime and load averages.

10. `test/platform/process.mjs` checks the declared version against the running Node interpreter. Check the process status after a normal return, a file read task, clearing a previously assigned status and an uncaught error, with the status set to 3. Compare every byte of a write larger than a pipe buffer through ordinary return. On Linux run the exit client again with the abort argument and core dumps disabled. Require SIGABRT from this child.

Check both missing files and paths through a regular file. With
`throwIfNoEntry` false, ENOENT gives null for `statSync`, `lstatSync`
and task `lstat`. ENOTDIR gives null for `statSync` and remains an
error for both `lstat` forms. Task `stat` takes no options.

### Native event checks

`test/native/callbacks.mjs` checks the shared source pin and native
callback ownership on completion, error and cancellation.
The native tests use real Node handles. Deliver events at the native
boundary when public clients cannot determine the order of a close,
cancellation or failure. Check the error code, listener removal and
completion of each outstanding operation. These checks supplement the
installed clients. They supply no credit for a public declaration.

- `test/native/network.mjs` checks pending socket connects, sends, shutdown,
  datagram waits and HTTP/2 handshakes.
- `test/native/http.mjs` checks timeout, abort and close delivery on
  HTTP servers, messages, responses and requests. It verifies the pinned
  [HTTP token rule](net/http.md).
- `test/native/streams.mjs` checks pending writes and ends, direct file opens,
  watcher cleanup, transport error selection and refusal of an unknown codec.
- `test/platform/fs.ts` checks on Linux that a file opened before or after
  its caller throws leaves no descriptor behind.
- `test/native/process.mjs` checks standard stream events, process
  diagnostics, unavailable worker operations, message delivery errors
  and the extent of cloned worker, port and broadcast bytes.

The Linux runner uses `script` and `stty` for a second run of `tty/standard.ts` with all three
descriptors attached to one 80 by 24 terminal. It checks the exact cursor
sequences, terminal console clearing and the restored input mode. Pipe clients retain separate output
and error channels. Their input ends after any fixture bytes.

### Installed clients

`test/support/run.mjs` owns the client list, sources, fixtures, controls and
comparisons. By default it installs this library and runs `tsonic build js`.
With `TSONIC_JS` it runs that JavaScript start file directly with `build`.
For another target, `TSONIC_PROVIDER` names the package root to check and
`TSONIC_DRIVER` names the module that exports
`async runClient(folder, provider)`. Both paths passed to the driver are
absolute. The runner writes `src/main.ts`, prepares the fixtures and keeps
them alive until the run ends. The driver installs the package and its
declared dependencies, builds the program and runs it in that folder.
Scratch folders are under the selected provider's `.temp`.

The result has `ok`, `code`, `output` and `errors`. Once built, `command`
contains the executable and arguments for this same installed program.
On Linux the runner uses them to repeat the terminal and abort checks
for each target. It passes each argument separately. Output and error output
stay separate. A failed build has `ok: false` and `code: "build"` so it
cannot pass a case expecting a particular exit code. Every target uses the
same output, error, exit and cleanup checks. On Mojo repeat the installed
`worker_threads/final.ts` executable for a total of 200 runs. Compare
the complete output and exit code each time.

Check the generated and on-disk names together. Each client name must be
unique. Reject unknown names in a focused run. Every selected client must
pass all checks on the chosen provider.

| Additional installed clients under `contract/cases` | Checks |
| --- | --- |
| `child_process/overloads.ts`, `worker_threads/limits.ts` | Spawn, completion, worker options, parent communication and transfer |
| `crypto/operations.ts`, `util/records.ts` | Overloaded calls, byte and text results, option records |
| `stream/dispatch.ts`, `stream/failed-stage.ts` | Interface calls and the effect of a transform failure on the source and sink |
| `net/connections.ts` | Local and remote addresses, session delivery, bytes and close |
| `http/client.ts`, `http/server.ts`, `http/header-values.ts` | Request and response callbacks, headers and upgrade delivery with loopback peers |

### Shared client coverage

Each public function, overload, constructor, method, field or constant
requires a use in a checked common client. Aliases share the declaration
they forward. Type names and headings alone do not count. A field read
or write counts. A client release of a class value counts its release
hook. Its source position starts at the `@drop` annotation, as in the
checked declaration. An interface member requires a call through that interface or a bound
that includes it. A call through the class counts the class member.

A declaration with an input type outside the public module exports,
including a type inside another input, may require a call inside the
library. This exception applies only when no public declaration supplies
a value of that type. Count an actual call to that declaration reachable
from the checked client. Other declarations require client uses. The
closed bodies establish reachability. Ordinary, limit and error cases
still have to run.

Run the provider's installed `test/platform/numbers.ts` with `--platform`.
Also run `test/platform/stream-limits.ts` with the Node preload
`test/platform/stream-limits.mjs` in its own process. Set both default
high-water marks to 4294967296 before the client starts. The installed
getter must fail with ERR_OUT_OF_RANGE. Set and read 4294967295 through
the public functions for both modes. This moves the two checks from
the former native functions to the installed implementation.

The same option runs two generated supplementary suffix comparisons in
`test/platform/paths.mjs`. On both path syntaxes JavaScript uses Node's
UTF-16 control and Mojo applies its UTF-8 length rule. The shared path
clients still cover all paths and all suffixes with common units. Each
platform case must pass. Keep JavaScript-specific limits on file positions, modes,
random and derived lengths, and the Node overflow warning on that side.
Require its output and warning checks separately. No platform-only
client receives common declaration credit.

Once per full provider run, `test/support/run.mjs` supplies the exact client
sources, including generated programs, to the test reader in
`tsonic-js/test/support/uses.mjs`. `TSONIC_USES` may name another copy of
this script. `TSONIC_ROOT` names the compiler checkout. Without these
overrides both projects are siblings of this package. The reader uses the Tsonic compiler's
selected calls, fields and constants. `test/architecture/api/scope.mjs` matches each by
declaring module and source offset. An interface call uses the source offset of the interface name
and the ordered slot. A target that the compiler cannot identify counts for
no declaration. Compile the sources against the common form for this count
so an export keeps the same identity across targets. Count a source
only when it built, ran and passed against this provider, including
all output and process checks. Report the count and identify every
declaration without a use. Each public declaration must be reached.

Require an exact match of signatures in both directions, including
aliases, interface clauses in class headings and field order. Reject
any extra or missing signature.

## 7. Module boundaries

The [inventory](HLD.md) links every group. For `node:a/b` the public file
is `src/a/b.ts`. Relative imports share the types of that module. Every
other helper module is listed in `internal`. The imports in `src/a/b.ts` identify its host operations.
No helper module becomes a new public import by accident.

`node:events` owns EventSubscription. A registration returns one removable
subscription. Closing it twice is safe. A callback kept after registration
is owned. Only the registering thread invokes it. Removing a subscription
does not undo work already started. Listeners that can retain data receive
an owned value or a handle whose aliases refer to the same host object.

`node:stream` owns Readable, Writable and Duplex. A read returns one fresh
chunk or null at EOF. An empty chunk is data. Writes respect backpressure,
end finishes pending writes and close aborts outstanding operations.
A handle borrowed from process-wide standard streams cannot shut down the
process stream. A child process owns its pipes. Closing a pipe leaves the
child's exit status observable. A linked socket, stream and request share
one native lifetime. Closing through one alias is visible to the others.

An operation with a complete and exact description calls the bare platform
module. For erased listeners, computed options, dynamically keyed maps and
missing overloads, the native file translates the typed fields into one
platform call. It has no fallback implementation or global registry.
Rules describe identity, receiver, thread, retention, callback timing,
reentry and errors for that call. Validation and policy belong in Tsonic.

## 8. JavaScript implementation boundary

The type table in tsonic-js, design part 6, section 8 governs each native
operation. Apply these rules to every matching signature and callback.

| Signature | JavaScript implementation and verification |
| --- | --- |
| `Task<R>` | Return a native Promise. Validate inside the task. The caller awaits it, hands it on or uses a statement for background work. A rejection from background work follows Node's unhandled rejection rules. If the caller leaves by an error, the work continues and the target releases a late owned result. Use explicit close or abort to stop an operation. |
| Byte arrays and slices | The target passes Uint8Array, including Buffer. Read a lent slice only until return. Retain only owned input. Transfer the result permanently. Never give away storage that a pool will overwrite. |
| Other values | A nonbyte slice has data, start and count. A 64-bit integer is a bigint. Map absence to null. |
| `AsyncSequence<T>` | A native async iterable yields one item per request. Early close calls return once. An outstanding read can defer completion. Use a drop guard to destroy a stream when immediate cancellation is promised. |
| Subscription or callback | Specify the actual time, repetition, overlap, failure and thread rules on each call. Observe the Promise of an asynchronous callback. Deliver its failure to the owning operation or its documented error channel. |

A native helper does not import target internals, implement a scheduler,
infer the layout of a wrapper or retain a loan. Only exact described calls
use bare imports. For a missing form, declare a small typed native operation
with its rules. Keep the library's decisions in Tsonic. Each group verifies
the required compiler features against the build that implements them.

## 9. Portable sources

Where the declarations have bodies independent of Node, the library owns
one source file for those types. Other platforms can compare that file
byte for byte. The public module re-exports the type from its private file.
No host import, native declaration or host-only field belongs there.

A shared binding has a separate role. It specifies an opaque handle
or a host operation and its rules. For example, `src/events/wake.ts`
gives both providers the same `NativeSignal` declarations, wait
ownership and native rules. Each supplies its own implementation of
`nativeSignal`, `nativeWait` and `nativeWake`.

| Source | Contents |
| --- | --- |
| src/events.ts | Event dispatch and subscriptions |
| src/http/headers.ts, src/http/options.ts | Public header values and request and server settings |
| src/fs/stats.ts | Stats, StatFs and Dirent |
| src/fs/options.ts | File, directory, stream and watch options |
| src/os/values.ts | CPU, network, user and constant snapshots |
| src/path/parts.ts | The single ParsedPath used by all three path modules |
| src/process/values.ts | Process snapshots and environment validation |
| src/url/parts.ts | QueryEntry, LegacyUrl and HttpUrlOptions |
| src/querystring/options.ts | ParseOptions and StringifyOptions |

The internal list in `tsonic.json` names the private modules, including
implementation helpers. The scope test follows named re-exports and
compares public members in both directions.

## 10. Compiler requirements

Every class member repeated with different parameter types requires method
overload selection. The same applies to a repeated static name. Repeated
constructors require constructor selection. Each constructor initializes the
whole object. Rest inputs and class constants also require the corresponding
language support. The overload sets in the scope use one name per operation.
An internal handle parameter is visible only to the package that owns it.
Only a class with no public construction path uses a private constructor.

### Native source checks

Run `npm run check:native` with the shared compiler checkout beside this
repository or set `TSONIC_ROOT` to that checkout. The test in
`test/architecture/native-files.test.mjs` calls `checkNativeFiles` from
the compiler's `test/architecture/native-files.mjs` under LLD 12.
It holds two literal lists covering the entire repository, including
tests. Approved rows require the decision of all three core reviewers.
The list starts empty. Remaining rows freeze unapproved files by path,
physical line count and SHA-256. Remove a row with its file or move it
to approved after a decision. Never add a remaining row. Reject C.
Before publication reject any remaining file in the package payload.

### Files of architecture

- `test/architecture/native-files.test.mjs`
- `test/architecture/retention.mjs`
- `test/architecture/structure.mjs`

### Files of api

- `test/architecture/api/scope.mjs`

### Files of support

- `test/support/mojo.mjs`
- `test/support/pairs.mjs`
- `test/support/prepare.mjs`
- `test/support/run.mjs`

### Files of platform

- `test/platform/echo.mjs`
- `test/platform/fs.ts`, `test/platform/fs.out`
- `test/platform/numbers.ts`, `test/platform/numbers.out`, `test/platform/numbers.warnings`
- `test/platform/os.mjs`
- `test/platform/paths.mjs`
- `test/platform/process.mjs`
- `test/platform/stream-limits.ts`, `test/platform/stream-limits.out`, `test/platform/stream-limits.mjs`
- `test/platform/worker-limits.ts`, `test/platform/worker-limits.out`

### Files of peers

- `test/network/dns.mjs`
- `test/network/exchange.mjs`

### Files of native

- `test/native/callbacks.mjs`
- `test/native/http.mjs`
- `test/native/network.mjs`
- `test/native/process.mjs`
- `test/native/streams.mjs`


### Files of cost

- `test/cost/node.ts`
- `test/cost/node.mjs`
- `test/cost/http.ts`
- `test/cost/http.mjs`

## Node declarations for the JavaScript reader

Ship one external `node-types/<short name>.d.ts` per built-in imported by Tsonic. For example `fs/promises` uses `node-types/fs/promises.d.ts`. JavaScript LLD 6 resolves them within this package. Public `node:fs` still denotes the Tsonic module. Use only the [Node 26.13.1 API](https://nodejs.org/dist/v26.13.1/docs/api/) signatures in use. Share types by relative import. Keep handles opaque where only platform code operates on them. Preserve options, nullability and promise delivery. The structure check matches files and exports against imports, checks types and package contents and refuses every external dependency in the manifest and lock, including transitive, development and declaration packages.

Only test/architecture/structure.mjs imports the shared libs test/architecture/js-dependencies.mjs. Its exact path is a test dependency. Require @tsonic/common at the matching version, its sibling lock link and only the four matching platform packages in that entry. Keep all other external dependency exclusions, declaration checks and checker digest pins.

## Explicit JavaScript operations

Apply [the shared host boundary](../../common/LLD.md#explicit-javascript-operations)
to every module below src. Import each host file explicitly and ship its
ordinary declaration. Each module page lists the files. Check retained
callbacks from the declaration to their implementation and final release.
