# 16. Libraries of ours, and ambient modules

[Design index](README.md) · [Modules and targets](13-modules.md) · [Descriptions](14-descriptions.md) · [Text and maps](18-text-and-maps.md)

The JavaScript packages define the public contracts of `js:` and `node:` modules. Providers implement those contracts for the selected target. Ambient modules use the same compiler rules across targets. See [target coverage](../../../docs/handbook/reference/targets.md#which-features-can-i-use).

## 1. Three layers

| Layer | Contents | How a program gets it |
| --- | --- | --- |
| language | what the syntax needs, and what must have the full speed of the platform ([part 13](13-modules.md), section 6) | always there, without an import |
| convenience libraries of ours | `node:…` and `js:…` | an import, or ambient |
| other libraries, including our separate packages | any library API, including JSON, GPU kernels, CPU vectors, storage and pointers | an import, or ambient |

The familiar `js:` and `node:` names cover platform services. Our other packages
use the same [library lookup](13-modules.md#6-finding-a-library-name).
See the [package list](21-command.md#12-installation-with-npm) for the distribution
and [parts 29](target-access/29-simd.md) and [30](target-access/30-memory.md)
for CPU vectors, storage and addresses.

Tsonic is a language of its own and does not have to be compatible with JavaScript. The basic types belong to the language, because every program needs them and a wrapper in a library would have to be written for each platform. For files, processes and dates, good and well-known names exist already. A third set of names would have to be learned and written, and would say the same.

For all other libraries, the [second condition](../HLD.md#second-condition-the-tools-of-the-platform-build) of the design holds.

## 2. `node:` and `js:`

The reference for `node:` is the [scope of node-js](https://github.com/tsoniclang/libs/blob/main/node-js/docs/scope.md). The reference for `js:`, including `js:globals` and `js:intl`, is the [scope of globals-js](https://github.com/tsoniclang/libs/blob/main/globals-js/docs/scope.md). These pages and their module designs own the lists of exports, types, overloads, rules and results.

A global operation belongs to one subject. For example, `js:uri` owns URI and legacy escapes, `js:base64` owns the Latin-1 conversions and `js:number` owns numeric parsing and predicates. `js:math` imports those predicates. `js:globals` forwards the same declarations, including when it is ambient.

- **Installation.** Each target has ordinary packages for these names. They declare `node:` or `js:` as the `name` in `tsonic.json`. They are installed and found by [part 13, section 6](13-modules.md#6-finding-a-library-name). The compiler and its backends have no built-in list of packages. A project can install another implementation under the same name. Distribution preserves source package identity. All targets obtain Tsonic packages from npm. A target-specific distribution includes its native files under P6. The shared JSON package uses native text-unit operations on each target. The same npm archive of each installed Tsonic library serves Linux x64 and macOS on Apple silicon. Its native modules select the host ABI at compile time. Resolve the Mojo project's native dependencies for `linux-64` or `osx-arm64` in Pixi. GPU execution requires a compatible Linux host.
- **Resolution.** `node:fs` asks for a Tsonic library even on JavaScript. Without an installed provider the result is LINK07. On JavaScript the bare name `fs` reaches Node itself. A Node module available only under a prefix can be reached through a native file or an export of the installed library. Keeping these paths distinct gives programs the same import contract on every target.
- **Results.** The `js:` and `node:` libraries share names, purposes and rounding rules across targets. For example, `Math.round` takes the nearer integer and breaks a tie towards positive infinity. It gives 3 for 2.5 and −2 for −2.5. Arithmetic, numeric parsing, limits and the last digits of math functions can vary by target. Text counts and ordering follow the native units of the target, including the input count of `encodeInto` and the sort order of URL parameter names. Each library documents these differences. A direct import from Mojo keeps its native behavior, including `round(2.5)` giving 2. The library rules do not change Tsonic operators or conversions. Values, memory, tasks and threads keep the native forms of the target. Process lifetime follows [part 15](15-iteration-and-async.md#a-main-that-waits).
- **Message ports.** Moving a port transfers its whole pending state in order, including unread bytes, queued writes and attached ports at their original offsets. Finish the current delivery at its listener. Resume inherited writes before new ones. JavaScript delegates transfer to Node. On macOS the native providers retain sent descriptors until the receiver takes them and closes the receipt pipe writer. EOF permits the sender to release the descriptors. Delivery to the application can occur later.
- **Host limits.** Record each platform restriction in the provider scope and exercise it with a case for that platform.
- **Deliberate differences.** The reference module must state a difference and its reason. All implementations then use the same rule. For example, the date API keeps years 0 through 99 as written and returns `null` for a nonexistent date or a time without a zone. This avoids implicit changes of year, calendar normalization and dependence on local time. A date alone uses UTC. An undocumented difference is a defect.
- **Availability.** A platform that cannot provide an operation leaves that export out and records the platform restriction in its scope. An import then gets the ordinary missing-export finding. Implementation cost and unfinished work do not qualify as platform restrictions. The reference scope stays intact.
- **Proof.** Compare signatures with the reference scope and account for each unavailable export. One set of programs checks every implementation and, for `node:`, compares the results with Node itself. [Section 6 of the node-js design](https://github.com/tsoniclang/libs/blob/main/node-js/docs/design.md#6-tests) describes the checks.

The [Rust providers](https://github.com/tsoniclang/tsonic-rust/blob/main/docs/libraries.md)
gate native dependencies by the files reached. The `url` feature covers
IDNA conversion in both providers. Node also supplies `util` and `readline`.
The `http2` feature builds nghttp2 from the C sources in the package.

A name of the language such as `Map` is provided by the language alone. A function of npm that returns a promise gives a `Task`. JSON belongs to the separate library [`@tsonic/json`](https://github.com/tsoniclang/libs/tree/main/json). It is absent from the language, `node:` and `js:`. The command has its own private reader for `tsonic.json` so that it can report the place of each error.

## 3. Ambient modules

An ambient module is one whose exports can be used in every file of a package without an import. Nothing else is different.

    { "main": "src/main.ts", "targets": ["js"], "ambient": ["js:globals", "acme/globals"] }

| Rule | |
| --- | --- |
| M1 | The package that is compiled decides, in its own `tsonic.json`. A library cannot turn it on for others. Otherwise an installation or an update could add names to a program without being seen. |
| M2 | The list has names of modules and not of packages. Any library module can be listed. An author offers one by making a module with the names that are worth it. There is no field for this in the library. |
| M3 | A name is looked up in this order: declared or imported in the file, the language, the ambient modules. |
| M4 | Two ambient modules with the same exported name: LINK02 where the name is used, and not before. An import in the file settles it. |
| M5 | An ambient module that exports a name of the language is an error in `tsonic.json` (LINK02), one for each name. |
| M6 | A module that is not found is LINK07 at its place in `tsonic.json`. So is a path such as `"./own"`: the list has names of libraries. In either case keep the package on the list of those missing a module. Suppress unknown names in that package because this module could supply them. |
| M7 | The list holds for this package only. A library it uses has its own list. A file never asks itself for an ambient name. |
| M8 | It gives names and nothing more: no members for types that exist, and no code that runs. A name that is not used is not in the output. |
| M9 | A module for one target can be in the list. A file for all targets that uses one of its names has LINK09 at the name. A file for this target can use it. First compare declarations for M4, then check availability. For the same declaration one unrestricted route to the requested type or value is enough, in either order. A type-only export supplies no value. |
| M10 | A file can pass on an ambient name with `export { Math };`, as it can with an imported one. |

**How it is found out.** Each module of the list is asked for even if nothing uses it, with the names of types and values in the files of the package that the file neither imports nor declares at its top, and with all names of the language, for M5. For `export { x };`, ask for `x` only if no declaration or import in the file supplies it, even one written later. A name of an input or of a local value can be among them, because scopes are known only in the check. A name that one ambient module does not have is no error, it is asked of the others and then reported as unknown. A name after a point is never asked for. An import that is wrong is reported as wrong and is not saved by an ambient name. Two modules that pass on the same declaration are no conflict, and neither is a module that passes on a name of the language under this name. A match that was left out of a description counts for M4 and M5. If it is the only one, its reason is reported at the use (LINK10). Asking for a module makes no import in the output. Only a value that is used does.

**The language** is always ambient, in every package and on every target. It is not in the list and cannot be turned off.

## 4. Use

- **Tsumo** uses the language for lists, maps, text and patterns, `node:` for files, paths, processes and digests, and `js:globals` for mathematics and dates. Its preview uses a native bridge described in [the Tsumo design](https://github.com/tsoniclang/tsumo/blob/main/docs/design.md#6-the-command). The table of entities, the addresses and the formats of numbers and dates that Hugo has stay in Tsumo, written in Tsonic. Highlighting of code is written in Tsonic too, in `src/highlight`, and is the same on every target.
- **The command line** of the compiler (part 13, section 9) uses `node:fs`, `node:path`, `node:process`. It reads `tsonic.json` with a reader of its own, which gives a place for each error. Its own code checks the fields.
- The 11 modules that the frontend itself needs are declared in `tsonic/src/platform` (part 13, section 9). No library uses them, and they use no library.

## 5. Common source

One version of the `libs` repository supplies the runtime and both families of libraries. Resolve private imports with the ordinary package rules. Keep one compiled identity for a shared module, including nominal types, owners, registrations and state. Pin the version and source hashes at packaging. A program with no provider imports can still use language operations. It incurs no cost for unused providers.

**Demand.** Start with an empty set of private operations. Implement each public operation of `node:`, `js:`, JSON, memory, SIMD, pointers and GPU in Tsonic from the caller down. Include the language runtime in common and the operations the compilers actually request under [part 24](24-native-targets.md#runtime-providers). An old declaration, forwarding import or test alone establishes no demand. Put shared behavior in common once.

Reuse an existing operation first. Add the smallest typed binding only where Tsonic must reach the system or machine, or a platform primitive already supplies the exact contract. Give the caller and reason for each new contract. Use one contract across the three native targets. Keep policy, checks and combinations in Tsonic. Apply the same review to existing bindings and [handwritten native code](12-cases.md).

The libraries check must trace every contract, platform function and host function to a real use in those sources or a compiler request. Reject unused rows, including cycles with no caller. When the last use goes, remove the private operation, its suppliers and their dedicated cases together. Retain public behavior tests.

**Who supplies a library operation.** Apply one rule at each reached call, including calls inside the five packages below. Write the operation in Tsonic wherever the language expresses it. Use the compiler's existing operation for language behavior. A private compiler binding is justified only for the part that needs the writer's own representation or execution protocol and cannot be expressed by an ordinary typed call. A system or machine operation with an independent typed contract belongs to the platform. A type argument, a performance goal or a previous native file alone establishes neither need.

| Package | Tsonic source | Boundary when required |
| --- | --- | --- |
| JSON | Parse, validate, convert and write in the package. Use the ordinary text operations and preserve the specified positions in diagnostics. | The writer already implements text access. No JSON operation in the compiler. |
| [Memory](target-access/30-memory.md) | Check `Plain`, extent and the caller's obligation to fill before use under the usual rules. | A private construction of an unfilled list or fixed array needs the writer's actual storage for the closed element and extent. Use that layout, including for zero length. No second container representation or promise of initialized values. |
| [Pointers](target-access/30-memory.md) | Keep allocation policy, growth, initialized length, checked ranges and release with the allocator and containers. | The writer bridges a writable slice to its stable address and an address to a loan with the checked origin. Typed heap allocation, release, address arithmetic, raw transfer and block copy are machine operations. Keep the raw address distinct from its owner. Preserve every condition on lifetime, alignment and access. |
| [SIMD](target-access/29-simd.md) | Own the vector and mask API, checks, lane order, inactive lanes, arithmetic semantics and reductions. Reuse the same types on the device. | Keep the private `Packed` representation and access to every supported native vector operation. The writer supplies any required layout and unchecked access bridge for `loadAt`, `storeAt` and `gatherAt`. Preserve the distinct test instrumentation rules of part 29 §3. Bind exact machine instructions through the target. No second vector API. |
| [GPU](25-kernels.md) | Own shape checks, queue policy, resource ownership and algorithms. | The compiler checks and emits the selected kernel, its captures and the launch bridge. Discovery, actual device instructions, allocation, submission and transfers use the required device facilities. |

Keep public packages ordinary. Resolve private calls by checked identity and closed signature as in [part 24](24-native-targets.md#runtime-providers). Never select an operation by a public spelling. Record the caller and required layout or protocol for each private compiler binding. Use one owner per operation. Preserve target availability, including refusal of raw pointers on JavaScript. A missing facility remains a gap. Handwritten native files require explicit core team approval.

| Directory | Responsibility |
| --- | --- |
| `common/` | Algorithms for text, patterns, numbers, collections and sequences. One task implementation for Rust and Mojo. Own the single table of platform contracts here. Pin the four platform packages and import the selected operations directly. Generated compiler requests use part 24. |
| `globals-js/`, `node-js/`, `globals-native/` and `node-native/` | Public modules, validation, error labels and protocols. Keep the reference forms and cases of section 2. |
| `platform-js/`, `platform-csharp/`, `platform-rust/` and `platform-mojo/` | Single-target Tsonic bindings for the private name `platform:`. Use described imports of that target. Generated protocol parts such as a future or awaiter carry no second scheduler or cleanup policy. |
| `host/` | System operations in Tsonic compiled to Rust. A use from another target requires a separate decision for each operation unavailable there. No boundary for a portable calculation. |
| Each package’s `test/` | Check package identity, selected dependencies, boundary behavior and common traces. Each target checks installation and measures the implementation in its native build. |

Use the [two native packages](21-command.md#release-archives) for C#, Rust and Mojo. Share source and rules as required by part 13 P6. Normalize representation differences in the binding. Keep all target-specific bindings out of common, node-native and globals-native. Do not widen a contract to merge two implementations.

All four targets share common and use their own platform package. JavaScript needs only a few of those bindings. Above common, `node-js` and `globals-js` call Node directly where Node supplies the operation itself. Routing those calls through another implementation would duplicate the platform.

**Private imports.** For example, a file operation in `common` can write `import { rename } from "platform:fs";`. Resolve it by [part 13 section 6](13-modules.md#6-finding-a-library-name). The packages that import the prefix declare the suppliers as direct dependencies with disjoint target sets. Select exactly one for this target. The prefix has no special meaning to the compiler. The binding exports to its dependents, so marking that module `internal` would also exclude its direct callers. Keep the suppliers transitive for applications. Neither public family forwards a binding or makes it ambient.

Each backend wrapper and both native libraries pin the same common package under [part 21](21-command.md#release-archives). Common pins all four platform packages. The target selects one. Keep shared operations that use the system in common, with direct calls to that platform. Avoid service arguments and forwarding modules. A platform package and `host` never import common. Put the plain types needed by an operation in its platform module. The host owns decoding of Rust service status and results. The compiler constructs the failure report at the origin using [typed provisions](24-native-targets.md#runtime-providers). Keep the contract data in the repository for checking suppliers. Check the signature and facts of each implementation against the one contract in `libs/common`. Do not duplicate the declarations in a second module of that name.

Use the target's description and link only when they express the required operation, including its errors. A C# binding can import `File` from `System.IO` and a Rust binding a described function from `std::fs`. Check the semantics as well as the signature. For example, `File.Move` can copy between volumes, so it cannot implement a rename that must fail across devices. A Mojo binding needing an approved Rust service uses the typed host boundary below. A prefix cannot by itself provide a conversion or a host link. A missing operation needs review under the same rules as any other leaf.

**Typed operations.** The libraries' single table of runtime operations records the required leaves. Supply a declared signature, modes, failure, ownership on both outcomes and thread conditions for each used binding. Apply parts 9, 14 and 24. No untyped address or universal value. Adding an operation or an unsafe site requires separate review.

- Use initialized storage, checked ranges and ordinary ownership transfer. Exchange returns the old owner without ending it. Keep the release order of part 18 for map updates. Hash only supported keys and compare on collision.
- Keep text positions in their own text. Check boundaries, append scalars and transfer the finished text once. Number bit views preserve the represented bits.
- Use the atomic and guard rules of part 9. Publish an owned message before waking the executor. A refused transfer leaves the owner with the sender. Observe each accepted outcome once, including disposal of a late result. Resume only on the owning executor. JavaScript and .NET use their own scheduling.
- One wait set serves the runtime and libraries on an executor that needs one. Give read and write separate identities. Preserve the other interest on a change. A queued event retains the identities in force on registration, even across descriptor reuse. Capture both ready directions before dispatch. Discard stale generations. Distinguish wake, timeout and readiness. Recheck the absolute monotonic deadline after interruption. On close retire outstanding interests and quiesce users before release. A language task can close immediately.
- Restrict the Rust libc dependency to the wait set. Use a standard stream pair to wake it. Adopt only the fresh queue descriptor once. Use epoll creation, control and wait on Linux. On macOS use kqueue, close-on-exec before any inheriting spawn, and kevent for changes and waits. Each unsafe invocation needs its own checked preconditions.

**Failure report.** The private Tsonic record `FailureReport` in `common/src/failure.ts` carries an `Error`. Its immutable fields are `text: string`, `place: string` at the origin and `detail: HostFailure | null`. Its `offered: boolean` starts false. This flag belongs to one delivery, even for a shared literal. Mark it before offering an uncaught failure. A failure escaping that handler has already been offered. A catch inside the program does not offer it. Keep this state through suspension and transfer. Only the text is the public message.

Construct the record with owned values once at the origin under [part 24](24-native-targets.md#runtime-providers). A plain language error has no detail. A host error with unknown kind and no code still has a detail. Use a closed union of nominal kinds. Keep an absent code distinct from zero and from empty text. The report contains no `Error`, loan, registration or fallible release. The Rust and Mojo writers generate the fault module from the selected record and its checked construction functions, excluding the frozen module from that output.

**Host failure.** A private `hostFailure(e: Error): HostFailure | null` borrows for the call only, cannot fail or reenter and works on any thread. An ordinary error gives null. A host error gives an owned immutable detail with a typed kind and `nativeCode: int32 | string | null`. Classify at the originating boundary. Preserve unknown codes under Other. The text is still `e.message`. Rethrow and task delivery preserve the detail. A replacing failure supplies its own. Use the existing catch and cleanup rules of part 8.

    try { stat(path); return true; }
    catch (e) {
        const h = hostFailure(e);
        if (h !== null && is<NotFound>(h.kind)) return false;
        throw move(e);
    }

For the Mojo rename binding alone, the Rust service takes the two paths for the duration of the call. Return status, a stable kind and the presence and value of a signed 32-bit native code on failure. Never transfer a Rust allocation or a target enum ordinal. Common Tsonic code renders the Mojo message from the kind and code at the call site. This service does not promise Rust's display text.

Check missing components, non-directory, permission and existence separately even with identical text. Check a failure before I/O and a failure during cleanup. Compare traces before replacing an implementation. Compare paired optimized runs against the current implementation and native code, including build time and a program without the feature. A regression requires an explicit decision.
