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

**Functions in platform modules.** Our libraries use the same [`foreign` row](14-descriptions.md#linking-a-function-from-a-platform-module) as any other package to give a Tsonic declaration and written rules for an existing platform function. Import its outside types from their defining modules. For example, a parameter that points to `libc.timespec` needs that very native type and a checked pointer or loan projection. A local record with identical fields cannot stand in for it. Use a native file for work that actually requires a change of representation.

Test a library and an application against the same installation. Check that the ordinary import and the declaration select the same native function. Include overloads, a concrete specialization and a generic declaration. Refuse an absent or ambiguous function, a different native type, wrong access or result origin, and a generic declaration that admits an argument outside a native bound. Check that the written warranty does not change the ordinary import.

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

**Proof with other names.** For the final release gate make a fresh copy of every library, including transitive suppliers. Change each package name, logical name and import prefix, for example to `@example/x` and `acme:`. Update dependency edges, imports, installed metadata and expected names consistently, preserving versions, shared and distinct instances, public signatures and test inputs. Build the packages and run the same suites for every supported target from clean packed installations. Keep all compilers, generators and launcher binaries unchanged. No original installation may be available by fallback. Compare acceptance, refusals, selected implementations, effects, values and cleanup, accounting only for the explicit renaming. An unexplained difference blocks release. Also exercise an independent author's package and two versions in one application.


One version of the `libs` repository supplies the runtime and both families of libraries. Resolve private imports with the ordinary package rules. Keep one compiled identity for a shared module, including nominal types, owners, registrations and state. Pin the version and source hashes at packaging. A program with no provider imports can still use language operations. It incurs no cost for unused providers.

**Demand.** Start with an empty set of private operations. Implement each public operation of `node:`, `js:`, JSON, memory, SIMD, pointers and GPU in Tsonic from the caller down. Include the language runtime in common and the operations the compilers actually request under [part 24](24-native-targets.md#runtime-providers). An old declaration, forwarding import or test alone establishes no demand. Put shared behavior in common once.

Reuse an existing operation first. Add the smallest typed binding only where Tsonic must reach the system or machine, or a platform primitive already supplies the exact contract. Give the caller and reason for each new contract. Use one contract across the three native targets. Keep policy, checks and combinations in Tsonic. Apply the same review to existing bindings and [handwritten native code](12-cases.md).

Trace each platform contract to a real use in ets and each private compiler operation to a reached request. Generating or importing a host symbol supplies no evidence of use. A contract needs no separate customer for its host export. Reject unused rows, including cycles with no caller. When the last use goes, remove the private operation, its suppliers and their dedicated cases together. Retain public behavior tests.

**Who supplies a library operation.** Apply one rule at each reached call, including calls inside the five packages below. Write the operation in Tsonic wherever the language expresses it. Use the compiler's existing operation for language behavior. A private compiler binding is justified only for the part that needs the writer's own representation or execution protocol and cannot be expressed by an ordinary typed call. A system or machine operation with an independent typed contract belongs to the platform. A type argument, a performance goal or a previous native file alone establishes neither need.

| Package | Tsonic source | Boundary when required |
| --- | --- | --- |
| JSON | Parse, validate, convert and write in the package. Use the ordinary text operations and preserve the specified positions in diagnostics. | The writer already implements text access. No JSON operation in the compiler. |
| [Memory](target-access/30-memory.md) | Check `Plain`, extent and the caller's obligation to fill before use under the usual rules. | A private construction of an unfilled list or fixed array needs the writer's actual storage for the closed element and extent. Use that layout, including for zero length. No second container representation or promise of initialized values. |
| [Pointers](target-access/30-memory.md) | Keep allocation policy, growth, initialized length, checked ranges and release with the allocator and containers. | The writer bridges a read or writable slice to its stable address and an address to a loan with the checked origin. The six machine operations on the opaque address use its runtime representation through the checked roles below. Keep the raw address distinct from its owner. Preserve every condition on lifetime, alignment and access. |
| [SIMD](target-access/29-simd.md) | Own the vector and mask API, checks, vector element order, inactive elements, arithmetic semantics and reductions. Reuse the same types on the device. | Keep the private `Packed` representation and access to every supported native vector operation. The writer supplies any required layout and unchecked access bridge for `loadAt`, `storeAt` and `gatherAt`. Preserve the distinct test instrumentation rules of part 29 §3. Bind exact machine instructions through the target. No second vector API. |
| [GPU](25-kernels.md) | Own shape checks, queue policy, resource ownership and algorithms. | The compiler checks and emits the selected kernel, its captures and the launch bridge. Discovery, actual device instructions, allocation, submission and transfers use the required device facilities. |

Keep every package ordinary. Resolve runtime bindings by the checked role and closed signature under [part 14 §4](14-descriptions.md#4-facts). Select source implementations of generated requests under [part 24](24-native-targets.md#runtime-providers). No compiler recognizes our packages by name, prefix, path or instance. Record the caller and required layout or protocol for each private compiler binding. Use one owner per operation. Preserve target availability, including refusal of raw pointers on JavaScript. A missing facility remains a gap. Handwritten native files require explicit core team approval.

| Directory | Responsibility |
| --- | --- |
| `common/` | Algorithms for text, patterns, numbers, collections and sequences. One task implementation for Rust and Mojo. Own the single table of platform contracts here. Pin the four platform packages and import the selected operations directly. Generated compiler requests use part 24. |
| `globals-js/`, `node-js/`, `globals-native/` and `node-native/` | Public modules, validation, error labels and protocols. Keep the reference forms and cases of section 2. |
| `platform-js/`, `platform-csharp/`, `platform-rust/` and `platform-mojo/` | Single-target Tsonic bindings for the private name `platform:`. Use described imports of that target. Generated protocol parts such as a future or awaiter carry no second scheduler or cleanup policy. |
| `host/` | Generate all eligible Rust exports and the C# and Mojo imports together from the checked contracts. Build the complete Rust platform library once per system and architecture. |
| Each package’s `test/` | Check package identity, selected dependencies, boundary behavior and common traces. Each target checks installation and measures the implementation in its native build. |

Use the [two native packages](21-command.md#release-archives) for C#, Rust and Mojo. Default to shared source and rules. Normalize representation differences in the platform binding. Keep system bindings out of common, node-native and globals-native. Do not widen a contract to merge two implementations.

**Files for one target.** [Part 13 P6](13-modules.md#3-form-of-a-package) applies to every library. In our own multi-target libraries, require core team approval for each target file, measurements justifying the choice and the same behavior tests for both implementations. The architecture check in `libs` lists approved source paths with their decision, measurements and shared tests. Match each package's configured source folder, targets and file pattern. Reject unlisted target files and stale approvals. Start with an empty list. This policy adds no restriction to another author's package.

**Exporting a measured common operation.** Only after such a decision, give the host build the approved common module and function identity. As a separate Rust build root, compile that entry from the shared implementation with the Rust target selected. Resolve its ordinary dependencies through common to platform-rust. Derive its export and the consuming target's typed import with the same generator, checked signature and transfer rules as below. Keep its symbol distinct by including the common module identity. The target file calls the generated import. Reject any path from the Rust entry back to a host import or a target override of that entry. Neither the generator nor a platform package imports common. The consuming build links the resulting artifact without adding a source or package dependency back to common. No such entry is selected initially.

All four targets share common and use their own platform package. JavaScript needs only a few of those bindings. Above common, `node-js` and `globals-js` call Node directly where Node supplies the operation itself. Routing those calls through another implementation would duplicate the platform.

**Private imports.** For example, a file operation in `common` can write `import { rename } from "platform:fs";`. Resolve it by [part 13 section 6](13-modules.md#6-finding-a-library-name). The packages that import the prefix declare the suppliers as direct dependencies with disjoint target sets. Select exactly one for this target. The prefix has no special meaning to the compiler. The binding exports to its dependents, so marking that module `internal` would also exclude its direct callers. Keep the suppliers transitive for applications. Neither public family forwards a binding or makes it ambient.

Each backend wrapper and both native libraries pin the same common package under [part 21](21-command.md#release-archives). Common pins all four platform packages. The target selects one. Keep shared operations that use the system in common, with direct calls to that platform. Avoid service arguments and forwarding modules. A platform package and `host` never import common. Put the plain types needed by an operation in its platform module. The host generator supplies the typed status and result readers in each consuming platform. The compiler constructs the failure report at the origin using [typed provisions](24-native-targets.md#runtime-providers). Keep the contract data in the repository for checking suppliers. Check the signature and facts of each implementation against the one contract in `libs/common`. Do not duplicate the declarations in a second module of that name.

Use the target's description and link only when they express the required operation, including its errors. A C# binding can import `File` from `System.IO` and a Rust binding a described function from `std::fs`. Check the semantics as well as the signature. For example, `File.Move` can copy between volumes, so it cannot implement a rename that must fail across devices. C# and Mojo use the exact local operation when available. Otherwise use the generated binding below. Rust uses its own implementation directly. A prefix cannot by itself provide a conversion or a host link. A missing operation needs review under the same rules as any other leaf.

**Runtime roles.** The following declarations can occur in any library. Use a `runtime` fact on the declaration itself. Each key has one contract, including the safety conditions of the referenced operation. Match roles of external types on the declaration of the type itself. Preserve nominal identity when a signature refers to such a type. No author can obtain a raw operation by giving a declaration a familiar name.

A target may refuse a requested runtime role for which it has no safe implementation. At the use, identify the target, the key and the missing guarantee. For `process.slot` on Mojo report “Mojo cannot implement process.slot safely because it has no public safe owner for the whole process.” An executor-local owner cannot substitute for process-wide storage. Unused roles require no implementation.

| Keys | Required behavior |
| --- | --- |
| `task.uncaught` | Take one owned Error on the program thread. The call can reenter, returns void and never throws to its caller. Transfer the report to the [listener failure path](09-concurrency.md#listener-errors-and-microtasks). |
| `task.suspend`, `task.background`, `task.microtask` | [Part 9](09-concurrency.md) gives the same-executor completion, revocable stop, non-task error delivery and queued callback contracts. |
| `failure.damaged` | [Stop on an inconsistent installation](14-descriptions.md#damaged-installation) with diagnostic text. No program failure or normal return. |
| `failure.claim` | [Mark a report offered](14-descriptions.md#offering-a-failure) under exclusive access. Only the first claim succeeds. |
| `failure.detail` | Read the [optional host detail](14-descriptions.md#reading-failure-detail) of an error without consuming or altering it. |
| `failure.host` | Construct and raise the original checked failure with optional detail under [part 14](14-descriptions.md#constructing-a-failure). |
| `task.spawn` | Own a Sendable input and a worker function taking that owned input and returning a Sendable result. Deliver the result as a task. Apply the foreign invocation proof of part 14 and the cancellation and late outcome rules of part 9. |
| `process.slot` | Share one owner per closed type across the process under [process storage](#process-storage). Require both transfer bounds. |
| `loop.slot`, `loop.idle` | Get one shared owner per executor and closed nominal state type or read cumulative idle nanoseconds as int64. Slot runs the owned zero-argument factory synchronously only on first use. Reject recursive initialization, clear a failed attempt and retire the stored owner at shutdown. Require `callsThroughResult: "none"` under part 14. Keep the ordinary checks on the factory. |
| `io.endpoint` | Opaque endpoint type. Keep one registration identity for each endpoint on its executor. A shared service uses that owner and short leases. Retire before reuse and finish only after quiescence. |
| `io.lease`, `io.adopt`, `io.acquire`, `io.file`, `io.descriptor` | An owning lease pins a live registration. Use free functions for `io.adopt` and `io.file`. For the payload `P` checked in [part 14](14-descriptions.md#native-projections), `adopt(file: owned<P>): Endpoint` moves the payload into the endpoint. After acquiring a lease, `file(lease: Lease): borrow<P, lease>` borrows the same nominal type or closed union from it. Neither operation takes a receiver. A system with poll descriptors can also expose the signed 32-bit poll number. Neither a number nor a borrow transfers ownership. |
| `io.standard`, `io.close` | Acquire a registered endpoint for a standard descriptor without owning that descriptor. Close the endpoint once, retiring waits and deferring release through live leases. |
| `timer.start`, `diagnostics.stack` | Start a cancellable monotonic delay in milliseconds with a reference flag or return the calling target's own stack text. Preserve the wait and cancellation rules below. |
| `memory.list`, `memory.array` | Construct unfilled storage for the specified count or fixed extent of a Plain element. Require the fill obligation of part 30. |
| `pointer.Pointer`, `pointer.address`, `pointer.view`, `pointer.edit` | Use the checked raw pointer type with one Plain element parameter. Import the identity of its declaring source type by [role](11-interface.md#3-input) in native value descriptions. Bridge a read or writable slice to its stable address under its existing access or a pointer to a read or write slice with that pointer's origin. Enforce the lifetime, bounds and access conditions of part 30. |
| `pointer.heapAllocate`, `pointer.freeBlock`, `pointer.copyPrefix` | Allocate a count of Plain elements, free an original block of the exact same count, or copy an initialized prefix to a disjoint exclusive block of the same type. Check the size calculation and preserve the empty sentinel. Require acknowledgement for release and copy. |
| `pointer.cast` | A read receiver of the checked `Pointer<T>` has one method parameter `U extends Plain`, no value inputs and the value result `Pointer<U>` of the same declaration. Require `thread: any`, no failure, no reentry and `requires: nothing`. Preserve the address and apply the access conditions of [part 30](target-access/30-memory.md) to its later uses. |
| `pointer.offset`, `pointer.read`, `pointer.write` | A read receiver of the checked pointer type takes an int64 displacement in elements, reads a complete initialized element or writes the same element type without reading the old value. Require the caller conditions of part 30 on each. |
| `gpu.at`, `gpu.launch` | [Part 25](25-kernels.md) owns the position value and the one launch operation. The writer derives kernel specialization, encoding, submission and first-error recording. No separate source keys for these steps. |
| `target.linux` | A zero-input, non-failing, non-reentrant Boolean query available on any thread. [Part 13](13-modules.md#7-collecting) selects the system. A spelling without the role has no implied behavior. |
| `simd.Packed`, `simd.pack`, `simd.lanes`, `simd.load`, `simd.store`, `simd.gather` | The packed type and its five bridges under part 29. Check the vector element type, fixed extent and mask representation. Preserve snapshot semantics, caller proofs and the prescribed test instrumentation. |

#### Process storage

An executor slot cannot serialize the installation of a process signal handler by two executors. A process slot holds a single strongly owned value of a checked closed state type for the entire process. The type gives the identity, regardless of source alias or supplier spelling. Use a distinct state type for independent slots. Process shutdown never releases the value while another executor or handler can still use it.

```ts
export declare function processSlot<T extends Sendable & Shareable>(create: owned<() => T>): Shared<T>;
```

```json
{
    "processSlot": {
        "runtime": "process.slot", "callsThroughResult": "none",
        "types": [{"takes": "any"}],
        "fails": true, "reenters": true, "thread": "any", "requires": "nothing",
        "inputs": [{"keeps": false, "calls": ["during"], "accepts": "passes"}]
    }
}
```

Require both transfer capabilities of T under part 9. The synchronous factory stays on the calling thread. Admit one initializer for the type at a time. Waiters observe only a fully initialized owner. A failed attempt resets the slot, wakes waiters and propagates the failure to its caller. Detect recursion on the initializing thread before waiting. End each passed factory once, including those never called. Preserve ordinary failure and cleanup routing. On success publish one strong owner, return a share to each caller and retain the process owner across executor shutdown. An implementation unable to guarantee one shared identity and safe publication must reject the provision. A per-thread cache cannot supply it.

Check competing calls, two types, one type through two aliases, failed initialization followed by success, same-thread recursion, disposal of unused factories, repeated executor startup and shutdown, and rejection of missing transfer bounds.

#### Executor operations

**Executor ownership.** The contract marks a local executor operation with `owner: "executor"`. Use the ordinary runtime fact for its declaration as for [suspend](09-concurrency.md). Keep `loop.slot`, `loop.idle`, `timer.start` and `diagnostics.stack` on the calling executor. The contract decides ownership even for scalar inputs and results. Neither the name nor the calling thread establishes it.

Only `timer.start` returns a task among these platform contracts. The common broker waits for readiness. Keep the reference flag in ordinary library state and lend its live answer through the owned third callback of [suspend](09-concurrency.md#a-completion-on-the-same-executor). Keep asynchronous composition in common. Run the synchronous `resolveHost` and `resolveService` through `common:tasks/blocking`. Start a connection once. If pending, wait for write readiness and query completion, including the socket error. Readiness alone cannot establish success. A watcher uses an ordinary endpoint. Drain available watch records with `watchNext` and close with `io.close`. On an empty live source wait for read readiness and retry. Keep closure and overflow distinguishable from an empty queue. Closing must wake a pending wait.

**Proposed use of the author tool.** Submit the selected transferable exports of the Rust supplier to the [ordinary bridge tool](details/16-bridge.md). Use the same generated declarations, rules and source as an outside author. Resolve them by [part 13](13-modules.md#4-the-file-of-a-module) and [part 14](14-descriptions.md#foreign-calls) on every consumer. No compiler or command recognizes our supplier, symbols, archive names, wire layout or service protocol. Our own tests compare the selected exports with the required contracts. The tool has no dependency on that inventory. Exclude executor work and local observations from the exported service. Keep only resources retained by the service in its typed slots. A poll number is borrowed only for a live registration. Direct Rust calls need no service table.

**One installed service package.** The library that provides the Rust implementation ships one consumer package supporting C# and Mojo. Include each system archive once, one set of typed reader sources and one set of ordinary declarations and rules. Both platform packages import that library by its declared name. Keep all shared conversions in the shared source. Where the bit-preserving operation differs, select the platform file for just that operation under part 13. Compare bit patterns, including NaN payloads and signed zero, on both targets. The archive is built before packing. No consumer needs Rust or its build tools.

**Same-process open.** An explicitly owned handoff of a newly opened file gives its descriptor to the consumer exactly once. An ordinary integer or service token never supplies that right. This handoff needs a shared descriptor table, close-on-exec and a supported adopting type. Validate the fixed output capacity first. Keep the file owned by the supplier through every fallible step before handoff. At the commit point consume the file into its descriptor, publish it once and give up the supplier's right to use or close it. No retry. The receiving guard must own a valid transferred descriptor before any subsequent fallible work. Move it into exactly one local endpoint and disarm the guard on success. On abandonment or failure close once. Never close an arbitrary number from a malformed response. Use this handoff only on .NET and adopt into an owning SafeFileHandle. On Mojo keep every descriptor with the service. The platform owns one endpoint around the service token and provides the endpoint role. The service package has no runtime role. Use the same wait set for all Mojo endpoints. An outstanding call or registration holds a lease through completion, also when a native helper borrows the number. Revocation precedes reuse.

**Direct buffers.** Pass the caller's initialized byte range and exact capacity through the ordinary external projection. A read, network receive or handle receive writes directly into the mutable range. Validate its returned count against capacity. Commit only that prefix and leave the rest untouched. Zero means end for a nonempty file read and null means retry. A zero-length request makes no progress. On a retry or error without committed progress preserve the buffer. A short write commits exactly the reported count. Preserve the shared sequential offset, append rules and partial transfers. Use positioned operations only for a specified position and preserve the sequential offset. A helper for missing positioned I/O borrows a live descriptor for the call and never acquires ownership. A transfer into caller storage requires no intermediate list or ticket for those bytes.

Test failed open, failure before commit, early exit before adoption, ordinary close, concurrent close during a loan and reuse of the same number. Count ownership transfers and closes. Exercise zero capacity, retry, EOF, short reads and writes, append, positioned calls and nonseekable inputs.

**Generated adapter.** Apply the [same unsafe limits](details/16-bridge.md#safety-and-proof) as every other use of this tool. Each new unsafe site needs separate review.

**Typed operations.** The libraries' single table of runtime operations records the required leaves. Supply a declared signature, modes, failure, ownership on both outcomes and thread conditions for each used binding. Apply parts 9, 14 and 24. No untyped address or universal value. Adding an operation or an unsafe site requires separate review.

- Use initialized storage, checked ranges and ordinary ownership transfer. Exchange returns the old owner without ending it. Keep the release order of part 18 for map updates. Hash only supported keys and compare on collision.
- Keep text positions in their own text. Check boundaries, append scalars and transfer the finished text once. Number bit views preserve the represented bits.
- Use the atomic and guard rules of part 9. Publish an owned message before waking the executor. A refused transfer leaves the owner with the sender. Observe each accepted outcome once, including disposal of a late result. Resume only on the owning executor. JavaScript and .NET use their own scheduling.
- One wait set serves the runtime and libraries on an executor that needs one. Give read and write separate identities. Preserve the other interest on a change. A queued event retains the identities in force on registration, even across descriptor reuse. Capture both ready directions before dispatch. Discard stale generations. Distinguish wake, timeout and readiness. Recheck the absolute monotonic deadline after interruption. On close retire outstanding interests and quiesce users before release. A language task can close immediately.
- Use safe Rust facilities wherever they give the exact operation. The only eligible libc uses are the wait set, clocks, user and group identities, group membership, account lookup, limits and resource usage, system identity, process signals including kill, umask, terminal operations, access checks, file times, filesystem data, open flags, name resolution, socket options and descriptor transfer. Require an individual review of each necessary call with the exact line, inputs, validity and ownership on success and failure. A listed family alone authorizes no unsafe expression. For the wait set use a standard stream pair to wake it. Adopt only the fresh queue descriptor once. Use epoll creation, control and wait on Linux. On macOS use kqueue, close-on-exec before any inheriting spawn, and kevent for changes and waits. Each unsafe invocation needs its own checked preconditions.

**Failure report.** The Tsonic implementation uses the private record `FailureReport` in `common/src/failure.ts` to represent an `Error`. The declaration and its checked role determine the representation independently of that choice of names. Its immutable fields are `text: string`, `place: string` at the origin and `detail: HostFailure | null`. Its `offered: boolean` starts false. This flag belongs to one delivery, even for a shared literal. Mark it before offering an uncaught failure. A failure escaping that handler has already been offered. A catch inside the program does not offer it. Keep this state through suspension and transfer. Only the text is the public message.

Construct the record with owned values once at the origin under [part 24](24-native-targets.md#runtime-providers). A plain language error has no detail. A host error with unknown kind and no code still has a detail. Use a closed union of nominal kinds. Keep an absent code distinct from zero and from empty text. The report contains no `Error`, loan, registration or fallible release. The Rust and Mojo writers generate the fault module from the selected record and its checked construction functions, excluding the frozen module from that output.

**Host failure.** A private `hostFailure(e: Error): HostFailure | null` borrows for the call only, cannot fail or reenter and works on any thread. An ordinary error gives null. A host error gives an owned immutable detail with a typed kind and `nativeCode: int32 | string | null`. Classify at the originating boundary. Preserve unknown codes under Other. The text is still `e.message`. Rethrow and task delivery preserve the detail. A replacing failure supplies its own. Use the existing catch and cleanup rules of part 8.

    try { stat(path); return true; }
    catch (e) {
        const h = hostFailure(e);
        if (h !== null && is<NotFound>(h.kind)) return false;
        throw move(e);
    }

Use the [tool's checked failure encoding](details/16-bridge.md#values-and-failures). Keep a missing detail distinct from Other. Preserve the original kind, optional code, message and place. No target enum ordinal or Rust allocation crosses the boundary.

Check missing components, non-directory, permission and existence separately even with identical text. Check a failure before I/O and a failure during cleanup. Compare traces before replacing an implementation. Compare paired optimized runs against the current implementation and native code, including build time and a program without the feature. A regression requires an explicit decision.
