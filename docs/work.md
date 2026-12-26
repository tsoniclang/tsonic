# C# implementation history

Earlier entries record the state at the time of each slice. For current
support see [coverage](design/coverage.md) and the [remaining checks](#deferred-checks-after-the-rust-and-c-hold).

## 1. Starting point

This branch has [trials](design/measurements.md) and a [design](design/HLD.md).
Construction starts with scalar applications. The shared host checks these sources. Application execution and release evidence are pending. Native storage for lists, text and objects is decided.

Write the cases with their slice. During the initial implementation only
check the target sources or compile a small, isolated .NET 11 program.
Defer all test rounds and measurement series until the language and library work is written and the coordinator starts the common round. Keep a failure as a small reproducible case.
Use the shared compiler for language decisions. A missing shared fact
goes back to its owner, with an example. Update the affected design before
dependent code. No project recognition, second verifier, per-case waiver
or target restriction to get a compiler build through.

**Prerequisites for self-build.** Compile early projects with a working
host. Before slice 9 make the `node:fs`, `node:path` and `node:process`
operations used by the shared command available from the ordinary C#
provider.
Check transitive dependencies and required contracts at that point.
Slice 10 completes their public scope. No compiler-only replacement
provider. Public library entry files, one per module name, are exempt from the 20-unit limit.

For command and program tests set TSONIC_CSHARP_COMMAND to the absolute command entry printed by the JS bootstrap build. The program tests include native publication and require a dedicated build window.

### First test round for slices 1–5

No implementation rows remain on the initial list. Execution evidence
is outstanding. Reopen each mismatch at its owning slice. In particular
run the following with the common cases.

* Check the native field, explicit alignment, missing CLR metadata
  destinations and scalar C ABI cases in `test/command/command.test.mjs`.
* Check return replacement and release failure across finalizers in
  `test/programs/owners.test.mjs` and shared `failure/results`.
* Check unfilled descriptors, pointer copies, allocation growth with wide
  vectors and saturating arithmetic in `test/programs/memory.test.mjs`.
  The isolated .NET probes covered pointer copying and release, plus
  signed and unsigned saturation with unaligned input and partial tails.

After recursive lists and maps in slice 4, handle erased
captures, interface boxes and finally shared payloads in slice 5.
All must use bounded stack space across a mixed chain.

Freeze current results first. Follow [part 10](design/lld/10-target-access.md)
as shared contracts arrive. The first common test round includes the paired cost suite in part 8,
all closed synchronous cases and the new target features. Report an unfinished
cost case with the compiler diagnostic. Inline storage follows the closed byte limit in part 2.

### Task work in slice 6

The task wrapper, thread loop, completion registration, background handoff,
immediate close chain and stable activation storage are written. The native
recipient currently requires a late result that allows off-thread disposal.
Integrating actual native calls, worker entries, generated producers, hosted
exports and measuring slot placement are still open.
Pending returns use typed slots, verified continuation edges and late releases across waits. Run the replacement and failed sequence-close regressions in owners.test.mjs with the shared failure/results cases. Check nested close, redirecting finalizers and all shared suspension cases
in the deferred round. Individual .NET probes do not establish end-to-end
program behavior.

### Current implementation limits for target access

C# consumes `Bound.check(test)` and typed attribute requests. Class payloads accept explicit alignment. The C ABI accepts integer, boolean and float32/64 arguments and results, plus void results. Signatures without a defined C representation receive `CSHARP_ATTRIBUTE`. Reader-backed attributes currently
require representable C# identifiers, constants and CLR destinations.
Structural aliases and their members lack distinct CLR metadata owners.
Generated constructors are methods and generated class layouts are structs. Part 27 requires a marker-site refusal when the requested metadata owner is absent. The command regressions cover aliases, constructor-only and class-only destinations.
A property-only request fails where an address is needed. Deprecation
survives erasure as an escaped comment. The C# packages in libs supply SIMD, memory, pointers
and JSON. The reader reports an absent target at import. Checking the
installed editor setup remains in slice 10.

## 2. Slices

| Slice | Build together | Evidence to finish |
| --- | --- | --- |
| 1. First project | `src/index.ts`, selection, minimal tree, printer and source output, shared command target, no dependencies. Static methods, simple locals, primitives, source locations, branches and application entry. | A checked program, a shared source finding and one temporary unsupported refusal. Build and run a native application from another directory. Only query MSBuild project properties. |
| 2. Values and control | Closed layouts, records, value and reference classes, constants, fields, constructors, typed dispatch of arithmetic and conversion, short circuit, labeled loops, returns and errors. Start memory accounting and region emission together. | Compare ordered effects, half precision boundaries, negative zero, unchecked arithmetic, powers, shifts and nested handlers. Show correct abandonment of a partly initialized instance. |
| 3. Loans and releases | Stable storage, loan propagation, release groups, physical ends, overwritten places, tagged and collapsed unions, widening, flags, pending results, user hooks, explicit completion. | No stale address after growth or collection, no doubled claim at a merge, last failure wins and all releases complete. Run the recursive release and large-value evidence of parts 2–3. |
| 4. Collections and text | Fixed arrays, lists, slices, destructuring, lookup and iteration, map and set order, UTF-16, positions, Unicode, number text and interpolation. | Cover empty and large extents, split boundaries, changed elements, ignored gaps, case expansion, precision and order. Compare interop allocation and release costs with the trial and ordinary C#. |
| 5. Functions and shared state | Closed generic and evaluator outputs, function constants and environments, interfaces, shared and weak owners, mutexes and atomics. | Exercise repeated mutable calls, indirect releases, interface loans in unions, hidden `Indexed`, thread contention and weak upgrade. No open target survives. |
| 6. Tasks and sequences | Native runtime async, dispatcher, close, live loans, native completion, generators, advances, background calls and workers. | Execute early and late completion, immediate close at each suspension, nested failure, wait races, worker exit and deep chains. Measure fast path and allocation under NativeAOT. |
| 7. Patterns | Embed the shared grammar and versioned data, implement the target matcher, replacement and lazy matches. | Compare matches, captures, positions, flags, refusals and seeded cases. A client without patterns links no matcher. |
| 8. Assemblies and packages | Pack discovery, PE and CLI metadata, descriptions, overloads, guarantees, user project references, asset verification, native facts, exported library and hosted dispatcher. | Prove exact resolution on compiled fixtures. Restore and install a package. Compare restored assets and missing references. Consume a library from C#. Verify local native mismatches during the user build. |
| 9. Self-build | Complete the private catalog, filesystem and command host, comparison harness and compiler bootstrapping. | Generations 1–3 match byte for byte. Run the catalog and common corpus on generated compilers. Isolate every defect found. |
| 10. Installation and libraries | Platform archives and launchers, npm libraries with native project references, reference inventory, local service fixtures and common clients. Start with portable modules, then stateful providers and full projects. | A clean install and standalone compiler on both hosts, real NativeAOT clients, matching signatures, documented platform limitations and complete evidence for each supported module. |
| 11. Release comparison | Rebuild changed projects, replay unchanged evidence with the input conditions of part 8, compare documentation and package contents. | No temporary refusal or unaccounted case. Record all diagnostics, manual checks, platform gaps and costs before any release decision. |

Use `npm test` as the future local entry for the checks in [part 8](design/lld/08-tests.md).
Keep ordinary package commands usable outside the repository. The SDK
owns native publish. Check release archive and application contents
independently. A compiler that can compile its own sources can still
miscompile a program.

## 3. Work that can use a finished model

**Easy** means a bounded port or test with a matching declaration, a
finished model and an independent expected result. **Hard** means a
decision about representation, concurrency, ownership, error ordering,
availability, system calls or other new behavior. Start easy work only
after the named base exists and a reviewer has checked it. Before the
first native assignment the implementer must finish and review one C#
module with its rules, tests and installed client. No finished C#
provider exists today. The proposed first model is `js:number`.
Do not assign unproved native patterns as routine translation.

Use the reference scope and the Tsonic module at the same public path.
The planning inventory used the following revisions. Refresh the pins
together at implementation. Never copy a native Mojo representation.

| Key | Finished portable source | Reference clients relative to `contract/cases/` |
| --- | --- | --- |
| G | `globals-mojo/src` at `cad4ee7` | `globals-js` at `bb6d1ed` |
| N | `node-mojo/src` at `2630f5a` | `node-js` at `27036d6` |

The groups below give declaration, operation, client and model for each
easy handoff. Every other path stays with the hard group of its public
module. A partial assignment never counts as a finished module.

| Easy module or limited subtask | Declaration and operation | Cases and finished model |
| --- | --- | --- |
| `js:clone` | G `clone.ts`, `structuredClone<T extends Copyable>(value: T): T` uses `copy(value)`. | `clone/host-copy.ts`, G `clone.ts`. Include nested independent fields. |
| `js:base64` | G `base64.ts`, `atob(data: string): string`, `btoa(data: string): string`. Use reviewed `text/base64` for Latin-1. | `base64/latin1.ts`, G `base64.ts`. Include a rejected non-Latin-1 input. |
| `js:uri` | G `uri.ts`, all encode/decode, component and legacy string forms. Use `uri/component.ts` and the reviewed scalar and percent helpers. | `uri/{address,encode,decode}.ts`, G `uri.ts`. Check reserved escapes and malformed text. |
| `js:globals` | G `globals.ts`, named re-exports only. No extra native calls. | `globals/{calc,csv,history,host-conversions,pipeline,repository,scene}.ts` and `core/`. G `globals.ts` after all owners exist. |
| `node:assert` synchronous subset, `node:assert/strict` forwarding | N `assert.ts`, `assert(value: boolean): void` and overloads. Conditions, language errors and re-exports in `assert/strict.ts`. | `assert/{overloads,synchronous}.ts`, N `assert.ts` and `assert/strict.ts`. Wait for the async owner before forwarding rejection helpers. |
| `node:path`, `node:path/posix`, `node:path/win32` | N `path.ts`, `path/posix.ts`, `path/win32.ts`, including `join(...parts: Slice<string>): string`. Lexical operations, `path/{parts,lexical,glob}` and reviewed `workingFolder`. | `path/` including `host-variants.ts`, `variadic.ts`, `relative-equal.ts`. N `path.ts` and submodules. Preserve roots and drive letters. |
| `node:querystring` | N `querystring.ts`, `parse(text: string): QueryString` and option overloads. Reuse the query entry and component operations. | `querystring/{options,percent,values}.ts`, N `querystring.ts`. Check order, malformed escapes and duplicates. |
| `node:tty` | N `tty.ts`, `isatty(fd: int32): boolean` and re-exports of process streams. Call reviewed `process/native.isTerminal` using Unix `isatty`. | `tty/standard.ts`, N `tty.ts`. Descriptor handling and streams must already be proved. |
| `js:number` predicates only | G `number.ts`, `nativeIsFinite` and `nativeIsNaN`, each `(value: float64): boolean`. Use `double.IsFinite` and `double.IsNaN`. | `number/parsing.ts` plus finite, infinities, both zeros and NaN. G `number.ts` with `number.mojo` for the contract. Reviewer writes the first C# version. |
| `js:math` selected calls only | G `math.ts`, `nativeAbs`, `nativeCeil`, `nativeFloor`, `nativeTrunc`, `nativeSqrt`, each `(x: float64): float64`. Use `System.Math.Abs`, `Ceiling`, `Floor`, `Truncate`, `Sqrt`. | `math/{operations,roots-and-rounding,limits}.ts` and direct edge cases. G `math.ts` and the finished C# predicates. Keep the separate rounding rule. |
| `@tsonic/json` unchanged-source packaging | `libs/json/src/index.ts`, `parse<T>` and both `stringify<T>` forms. Include the same four private helpers and manifest. | `libs/json/test/{cases,refused}`, the existing `libs/json` distribution and one reviewed C# source package. No conversion edit. |

Every handoff reports files, old and new declaration inventory, installed
client, result and remaining difference. Any changed contract, missing
platform guarantee, dependency request or nontrivial behavior returns
to the reviewer. Start no new callback, allocator, event loop or data
conversion from an easy assignment.

## 4. Hard library work

Each row is **hard**, including native companions, internal helpers,
platform fixtures and the client cases exercising these behaviors.
The [library plan](libraries.md) names files, dependencies and choices.
The easy subsets above are the only exceptions.

| Modules | Why the owner must design and review the cases |
| --- | --- |
| `js:number`, `js:math` | Parsing, signed zeros, tie direction, domain limits and native precision. |
| `js:text`, `js:date`, `js:intl`, `js:url` | Partial sequences, calendars and zones, ICU data, normalization and mutating views. |
| `js:console`, `js:events`, `js:abort`, `js:performance`, `js:timers` | State, output order, reentry, callback removal and timing. |
| `js:crypto`, `js:streams`, `js:fetch`, `js:websocket` | Native services, buffer ownership, pressure, cancellation and protocol lifecycle. |
| `node:assert`, `node:assert/strict` rejection behavior | Failure capture and task ownership. |
| `node:buffer`, `node:string_decoder`, `node:url`, `node:util` | Shared storage, truncation, fatal or replacement decoding, parsed state and formatting. |
| `node:console`, `node:events`, `node:perf_hooks`, `node:os`, `node:process` | Output, subscription, machine and process state, signals, descriptors and terminal ownership. |
| `node:fs`, `node:fs/promises`, `node:child_process`, `node:readline`, `node:readline/promises` | Native resources, races, split reads, pipe close and process exit. |
| `node:stream`, `node:stream/consumers`, `node:stream/promises`, `node:timers`, `node:timers/promises`, `node:worker_threads` | Pending work, cancellation, lifecycle, cross-thread delivery and messages. |
| `node:dns`, `node:dns/promises`, `node:dgram`, `node:net`, `node:tls` | Real resolver, datagrams, connection and shutdown behavior, certificate and host differences. |
| `node:http`, `node:https`, `node:http2` | Ordered events, server and client state, abort, stream reuse, multiplexing and sessions. |
| `node:crypto`, `node:zlib` | Native handles, options, long-lived incremental state, transforms and final checks. |
| `@tsonic/json` behavior and generated readers | Ownership in generated code, precision, whole-document syntax and type rejection. |

## 5. Test assignments

The filenames below refer to [part 8 §1](design/lld/08-tests.md).
Each label covers the whole listed group unless narrowed explicitly.

| Group | Easy after a reviewed model | Hard |
| --- | --- | --- |
| `structure` | File count and inventory fixtures for `files`. | Import graph, catalog evidence and implementation of all checks. |
| `cases`, `support` | Additional input rows with independently specified outcomes. | Adapter, calls, boundaries, evidence comparison, pending accounting, drivers and failure reporting. |
| `output` | Names and manifest fixtures, stable paths and keyword samples. | Tree validation, assembly references, source lines, relocation, actual debugger results. |
| `values` | Fixed integer tables, literal limits, simple record reads, count, empty collection and ordinary text examples. | Numeric reference, floating and Unicode edges, storage, mutable aggregates, order, full pattern and differential tests. |
| `ownership` | None. | All places, moves, storage, regions, unwind and recursive groups. |
| `functions` | Simple direct constructors and positive overload calls. | Indirect calls, closures, captures, interfaces, evaluation, dispatch and argument effects. |
| `tasks` | None. | All thread, close, background, native, sequence and guard cases. |
| `libraries` | Simple names, installed import and known missing export after the reader works. | Metadata, fact comparison, native, packages, conversion, callbacks and exports. |
| `command` | Template files, simple settings and known messages checked against shared cases. | Shared integration, stale inputs, builds, native errors, races and recovery. |
| `release` | Run already validated example lists with unchanged expectations. | Self-build, installation, handbook comparison, whole projects, archive reuse and cost. |
| Provider `contract` | Only the clients in §3. | All clients in §4, integration programs, subscription and process fixtures, reference comparison. |
| Provider `native` and `install` | Only unchanged pure-source packaging in §3. | Real package restore, system calls, managed state, native evidence, lifetime and multi-host coverage. |

## 6. Design checks at each boundary

Keep the [coverage map](design/coverage.md) and [decisions](decisions.md)
current at each slice. Check for a shared owner before introducing any
target query. Reuse a native API only once its semantics and cost are
known. Remove superseded paths in the same slice. Check that documentation,
actual codes, examples, paths and installation instructions agree. An
unproved language change is an owner question. A test result alone
cannot settle it.

### Native links and emission order in slice 8

The command and emitter share one selection. OutputNames tracks physical
owners. Supply checks declaration ids once per closed use. The backend
reserves method signatures, slots and module constants, emits types, then
emits method bodies. A late structural layout is an internal error.
Local project functions and exact static CLR methods accept ordinary numeric,
boolean and text arguments with value results. The command tests cover a
missing file and repeated use. The following sections track partial support for providers and assembly calls.
Callbacks and additional exported signatures still need adapters. The end-to-end checks remain pending.

### Patterns in slice 7

Literal matching, captures, lookaround, exact repetitions, Unicode sets,
replacement and lazy enumeration use the target matcher. PatternData.cs
comes from the host Unicode 17 tables via scripts/pattern-data.mjs.
Dynamic construction links the shared reader when staged. A missing reader
still reached a temporary refusal. Generation and execution are pending. Never
interpret an unchecked dynamic pattern in the instruction builder.
The isolated .NET probe exercised a supplementary capture in lookbehind,
case folding, a named backreference, empty split and replacement. End-to-end
programs, callback unwinding and the differential corpus remain unrun.

### Library entry points in slice 8

The public wrappers also handle nullable numbers, truth and text, copied
arrays, Unknown and stable read inputs to waiting calls. A task-enabled library
requires Host.Run for all its entries until per-entry dispatcher needs are
known. The host drains pending task results and background work. Validate
suspended calls, thread affinity and shutdown in the deferred integration
round. The small direct probe covers immediate completion only.

### Closed native calls in slice 8

The adapter admits nullable scalars and text, scalar writable references
and compatible synchronous spans. The reader marks static property
accessors and fields so they use C# member syntax. Exact static methods
can return Task or ValueTask of a scalar, text or void. The dispatcher
observes a value task once. An isolated probe transferred a delayed
ValueTask result through the host. Assembly and generated client tests
remain deferred. Counted reference handles, direct receiver calls, constructors and closed
method arguments have adapters. Constructed owners, optional suffixes and exclusive struct receivers are
written. Hidden out parameters map to the sole output or named record. Callbacks remain open.

### Native providers in slice 8

The command uses installed folders from the shared question, compares
canonical project paths with restored assets and records content identities
for the project and reached native files. The current SDK invocation
requires globally unambiguous supplier names. Distinct provider projects
with conflicting global class spellings still need separate aliases.
The missing-reference and installed-client fixtures have not run.

### Private catalog in slice 9

The source assembler selects the ordinary JavaScript bootstrap or the
C# private catalog. The private catalog type-checks on the JS host with
`node scripts/build.mjs check --platform`. A small standalone .NET probe
compiled the ABI files and called the width, bit and digest functions.
This does not exercise C# emission for the compiler. The first node-csharp provider is written. Its installed path and all
emitted command calls still require validation. No self-build, generation comparison or native publish has run.

Local native lists of plain values or text cross by an explicit copy. The
selection still excludes writable lists. Noncopyable platform owners with
no declared fields use Foreign, including nullable returns. Borrowed inputs
expect a class implementing IDisposable in the local native supplier.
The adapter converts every input before detaching consumed provider handles.
Local receiver calls use the selected instance. Owners defined only by another module still need adapters. The private platform type-check covers signatures only.

### Command preparation in slices 9 and 10

The generation and archive scripts are written. They have not been run.
A prepared reader, verified node-csharp provider, matching package versions
and notices, and permission for native builds are required for release
evidence. The generation comparison covers sources and manifest. Compare
diagnostics with the common cases in a separate step. Set
TSONIC_CSHARP_INSTALL to the native install root for the installation case.
For the JS bootstrap, TSONIC_CSHARP_RUNTIME points to the prepared runtime
including its reader. With no override the bootstrap uses source runtime
files and refuses dynamic patterns until prepared.

### Memory and pointers

The installed-client fixtures use the source, manifest and C# project
from the same package under TSONIC_LIBRARIES. The earlier copies in
providers are disconnected from builds and tests. The current
global class convention collides for two unrelated index modules linked
without assembly aliases. Test them separately and together once alias
support lands. Element layouts requiring separate backing use the physical
copy and release pair of part 10. Multi-provider fixtures can combine
pointers with SIMD because their generated supplier names differ.

## Linux x64 first round

The JS bootstrap command built. All seven architecture checks pass after
correcting jump destinations, union arm indices and the library import
graph. Metadata readers live with package readers. The command supplies
the escaped C# name when registering native files.

Linux x64 step 2 passed nine cases. NativeAOT published and ran an empty
entry and the scalar branch. The ordinary SDK ran record, arithmetic,
optional zero, 16-bit rounding, integer width, interpolation and parsing
cases. Two failures were corrected and individually rerun. Source paths
now resolve relative to the generated file. Single scalar payloads use
explicit offsets.

### Shared corpus, first Linux x64 pass

The SDK compiled 3,660 callable cases without the task host. Of those,
3,659 ran and matched. One failed to compile. In
`generics/instances/origins:finished-callable-recursive-field`, the
constructor's write destination type differs from the declared field type
in the shared Program. Reported to Ada as FINN-1. Fixes for seven recursive
load failures, two missing message tables, one borrowed callable and one
union resize passed targeted reruns. The separate compile-only sweep
built all 3,843 emitted non-host outputs after three targeted corrections.

The following six SDK cases also ran as one NativeAOT executable with
direct calls. All seven results matched.

* constants/requests/order:value-before-body-11
* generics/bounds/expanded-bounds:a-method-that-asks-for-it-like-its-requirement
* generics/static/initializers:inside-a-method
* loops/labels:own-loop
* numbers/expressions/steps:for
* records/spread:a-lent-object-with-a-hook

Across the full input inventory, before filtering by host, 196 callable
cases did not emit. These include 90 missing boundary suppliers, 60
missing turn suppliers and 46 unsupported representations, operations
or exports. In the separate sweep 1,899 output attempts did not emit,
including 1,818 export shapes, 56 supplier links and 25 other refusals.
These totals include asynchronous and overlapping inputs. Hosted outputs
are counted separately. None of the refusals are passes.

### Linux x64 regression inputs

The following corrections use the current language rules. The observations
and expected values stay the same.

* Owners. Declare a growable Box list. Lend a named string to identity.
  Narrow union elements and match captures. Give a missing list position
  an explicit null default. Narrow Unknown conversions before comparison.
  The caught-message case owns its message and chooses the pending return
  before the finalizer. The captured reader owns its message. The suspended
  replacement takes an owned copy of the shared log.
* Programs. Narrow optional results in spread/pop, map updates, text range,
  map replacement and retained union conversions. Supply the short list
  default explicitly. Read a computed position code once. Give the saved
  arrow a snapshot and the shared list an explicit list type. Bind the
  copied map results before lending them.
* Memory. Give pointer displacement and access separate acknowledgements.
  Narrow the allocator pop and write the fixed element type as
  `(int32[2])[]`. All nine memory cases passed.
* Command. Give the aligned Row explicit copy permission. Invoke the CLR
  Count read methods. The direct Math.DivRem tuple checks quotient and
  remainder. Int32.TryParse separately tests a hidden out with a return
  value. A tie between direct 64-bit forms must still report LINK10.

The staged dynamic pattern reader has no line directives pointing to
the staging project. Its regression passed. All fourteen task, generator,
closing and managed task entry regressions passed after the three ownership
and suspension corrections above.

The Linux x64 hosted SDK pass ran 97 callable cases and built 110
compile-only outputs. All passed. The batch driver now aliases each
runtime namespace for the background dispatcher. Two close cases needed
the state of the loop to be restored when a finalizer replaces close
with a jump. The unknown-value compile check used an earlier emission
without the managed message table and passed with the current emitter.

The command adapter passes the assembly image as bytes to the bootstrap.
Nested metadata names no longer add arities to the containing type.
The reader describes the implicit zero constructor of a value type and
records origins for array results. Omitted overloads preserve known input
types. A direct tuple wins over a hidden out projection and is read once.
The SpinWait snapshot is mutable because its Count reader lacks a readonly
annotation. Both Count readers are called as methods. The TryParse case
uses no unsafe acknowledgement.

Of 85 regressions in this step, 83 passed. The remaining two owner tests
stop before emission with DROP01 on reference classes with a drop method.
They remain unchanged pending clarification of FINN-2. The seven structural
checks passed after extracting label printing from the statement printer.

The dispatcher now installs a SynchronizationContext and exposes its end
token through IServiceProvider. The provider probe and five existing
runtime regressions passed on the SDK. The new probe covers local Send,
refusal of foreign Send, cross-thread Post, liveness, end cancellation,
late posts, exceptional exit and restoration of the previous context.
Generated retained callback adapters still require explicit lifetime
evidence. The context alone grants no right to retain a Tsonic loan.

### Linux x64 NativeAOT comparison

The first SDK callable set with successful execution comprises 3,659
non-hosted and 97 hosted cases. Every one ran again in one of 21
NativeAOT executables using the SDK batches' C# files with direct typed
calls. All 5,266 observations agreed with both the expected answers and
the SDK answers. The driver escapes Unicode line terminators for C#.
The per-case table is in the local run directory `.temp/linux-x64.tsv`.
FINN-1 remains a failed SDK compilation and was excluded from native
execution. Compile-only and refused outputs are outside the comparison.
These results precede the SynchronizationContext change.

The SDK allocation probes count ordinary and aligned blocks in a staged
runtime. After warming constants they measured ten failed constructions
each with a text, list or reference field. All three returned to the
baseline. Storage cleanup is independent of the presence of a user hook.

Both DROP01 inputs were invalid. The reference-class rule in the shared
hook-declarations cases requires a hook on an ordinary payload field.
CheckedMark now owns the child in the chain case. Title owns the string
in the widened-record case. The Bag hook verifies the first value by
iteration because a checked index can fail and violate DROP03. Both
regressions passed with their original observations, bringing step 4 to
85 of 85. FINN-2 was withdrawn.

After the dispatcher and language changes the SDK and three NativeAOT
executables ran the same 97 hosted cases and one 320-case non-hosted
group again. All 417 passed in both forms and agreed. The run records
are in .temp/parity-sdk.jsonl and .temp/parity-native.jsonl.
The SDK passed all 34 callable language cases outside public projection
after targeted corrections. Twelve callable cases still require export
work or suppliers. The additional-root check now compiles the selected
bodies together as internal functions without inventing a public ABI.

The 1,818 additional export attempts and 25 language refusals reduce to
1,733 distinct sources with overloads grouped per module. All 25 former
language refusals compiled. Of the 1,733, the SDK compiled 1,670, including
125 after moving public name uniqueness to publication. Two failed to
compile. FINN-1 concerns a recursive callable field and FINN-3 concerns
the cleanup hook on a returned Shared value. Both went to the shared
compiler owner. Of 61 waiting on providers, 33 use boundary and 28 use turn.

The managed ref and index regression passed on the SDK. An out-of-range
index leaves both arguments alone. A throw after writing both the
integer and the text exposes both changes to the caller.

The remaining twelve callable projections produced nine SDK passes,
two nested list calls waiting on turn and a CSHARP_EXPORT refusal for a
mutable list whose elements have a language cleanup hook. The managed
record, mutable export and nullable task probes passed together (3/3).

Three SDK dispatcher probes passed, including the lifecycle service,
duplicate registration, rejection fallback, handler failure status 7,
unhandled status 1, idle reentry, cancellation order and late posts.

All 62 turn calls (60 original plus two nested inputs) ran on the SDK,
and all 62 additional turn sources compiled. The test provider yields
via Task.Yield on the installed program context. Each case gets its own
provider state. The first boundary group passed 43 of 44 calls, 41 of
41 internal compiles. The remaining cases require external names,
handles, controlled callbacks or sequence transport.

C# has no GPU support. No device provider or hardware test slice is planned.

After binding by external ID, 75/90 boundary calls passed on the SDK.
45/47 additional boundary sources compiled. The shared timer cases also
passed after rebinding. The remaining 15 calls require more complete
native callback, record, interface and sequence adapters.

The next SDK group brought the boundary total to 88 of 90 passing.
All 47 internal boundary sources compiled. Interface delivery, receiver
text loans, native tuples, sequences and returned delegate calls ran.
The two remaining callback records await a rerun after distinguishing
automatic field cleanup from a user release hook.

The two callback records now pass. The SDK boundary total is 90/90.
At ece1339 the combined callable ledger has 3,951 SDK passes, one
FINN-1 failure and one export refusal. There are 5,709 other SDK compile
entries with FINN-1 and FINN-3 as the two failures. NativeAOT covered
the initial 3,756 calls. The per-case ledger is .temp/round1-final.tsv.

Fixed arrays now select inline storage at 4096 bytes inclusive, including
nested and tracked elements. The first affected SDK set passed 145/147
and the two spread calls passed after adding inline transfer. The ten
layout examples and two zero-extent checks compile. Inspect the emitted
fixed storage separately from any dynamic lists in the same functions.

After resolving zero extents before child layout and refreshing the
pattern reader manifest, the callable SDK run again passed 3,951 of
3,953. FINN-1 and the managed export refusal remain. Of 1,756 additional
internal sources, 1,754 compiled. FINN-1 and FINN-3 remain visible.
The generated node:path client and the loop with cleanup both built
with warnings treated as errors and ran. The byte threshold probe for
SIMD passed for 1,024 and 1,025 int32 lanes. Structure passed 7/7.

The managed fixed-record projection now fills the exact extent by index.
All six affected public roots compiled again, bringing the public compile
total to 4,064/4,064. The unchanged cleared-only-use case ran through an
internal caller, bringing the callable SDK total to 3,952/3,953 (FINN-1).
The earlier NativeAOT sample remains 3,756. The first provider run passed
19/20 JSON, 3/3 memory, 4/4 SIMD and 10/10 pointers. JSON depth overflowed
the Linux main stack in both Debug and Release.

The namespace build passed all seven architecture checks. The pre-namespace
Point and file clients passed. A first mixed provider snapshot included a
globals namespace in the Node socket file, so the new reader refused that
file with CSHARP_LINK. Repeat the timer, server and file clients using the
completed provider packages. The generated exports retain their encoded
names. Library supplier types use the npm name according to part 06.

The four focused SDK checks passed, including two same-name providers,
a missing namespace followed by a valid provider, a fixed record and
a native value receiver. Use the frozen pair of command and runtime and
the namespaced providers for the next handbook pass.

The corrected snapshots passed both synchronous file and mixed-package
timer programs. Native task results now convert nullable arrays and text
on delivery. The managed handle-array regression passed. The local HTTP
server then built with no warnings, listened and closed normally. Split
runtime catalog selection to restore the function size bound.

On Linux x64 at deb1d1a46 the SDK ran 3,969 public callable cases.
3,967 passed initially. The static operator passed after the harness
supplied it on its declaring class. The recursive field case passed on
083f63492 (FINN-1). The internal caller passed the remaining mutable
array case. FINN-3 now emits with its selected release hook reachable.

The JSON depth client passes in Debug after failure cleanup moved to
finally. Release ran the same program on a 1 MiB thread. The additional
768 KiB probe overflowed with default tiering and passed with tiering
disabled. Eight focused SDK regressions passed, including a close that
fails, a pending result through cleanup, and early async failure.

The fresh comparison on 083f63492 reran 1,043 changed outputs and
controls. Four sequence cases exposed failure cleanup on successful
exhaustion or close. Both paths are corrected. All four passed on the
next applicable run. The combined runtime changes for numbers, lists,
text, search and maps ran in 1,932 affected SDK cases. The final 306-case
comparison passed 305 including the close corrections. The remaining
case, concurrency/async/background:save-report, reads notes after two
unrelated waits. Part 09 leaves that ordering open. A shared correction
is pending. Keep this separate from the earlier aggregate of 3,970.

The three observer clients passed with the dispatcher installed for a
synchronous entry. The latest 12 affected fetch, Intl and WebSocket
clients passed. The handbook probes s726, s753 and s754 passed on the
coordinator's build35 run. The SDK nullable walker crashed during a
separate compiler build. Scope nullable directives to emitted files.

On Linux x64 both corrected shared cases from 4f80dff1d passed in the
SDK harness, with the other cases unchanged. Six NativeAOT controls
passed, covering the four sequence regressions, the static operator and
the recursive callable field. The globals SDK ledger now has 122/122
passes across the retests. Ten runtime checks passed after the isolated
probes included their fixed-storage, cell and diagnostic dependencies.
They include an already queued failure, a self-posting timer and a waiting
entry without referenced host operations. Architecture checks passed 7/7.

Linux x64 adapter repeat on frozen command 40. All 19 affected Node clients
passed with SDK Roslyn. The local runner initially held standard input open
for process/handles.ts. Supplying EOF as specified passed the isolated repeat.
The managed late-result disposal regression passed separately.

Linux x64 generated-source check. The two-module SDK test verifies that
changing the worker leaves the caller file unchanged and that two calls
map to lines 2 and 3. Both command checks and seven structure checks passed
on build 43. On child_process/duplex the split method files plus Messages
went from 25,875 lines / 1,311,899 bytes to 21,258 / 845,881 with sparse
source maps. Single Release builds took 5.59 and 7.38 seconds under load.
No build speedup is inferred from these two samples. Ada separately measured
the frozen build 40 compiler project at 318.73 and 66.27 seconds for clean
managed Release builds before and after disabling the three ILLink Roslyn
analyzers. Those measurements exclude native publication.

Build 44 grouped value locals by type. The same duplex sample compiled
with 20,349 lines / 828,879 bytes in 11.76 seconds under load. The timing
does not establish a speed improvement. Build 45 passed the nested Pair
of Points result and input test and the existing mutable receiver test.
The plain input form reads a Pair and owned<Pair> passes a value.

Frozen 46 selected the specialized append and passed three client checks
and three runtime checks. Build 47 passed the adjacent direct chain,
delayed observation of a failed task, managed task arrays and a native task
whose eventual delivery fails. Calls whose suspension cannot be excluded
retain the dispatcher. The seven structure checks passed.

## Deferred checks after the Rust and C# hold

* Rebuild the command and run structure, command, provider, metadata,
  runtime and program regressions. Check both bootstrap languages and the
  first-generation compiler for the MSBuild selection and source maps.
* Repeat the full Linux shared and client inventories and selected native
  publications. Include all 288 Node clients and current globals and JSON.
* Check the 8,192-line continuation boundary with a large source module.
  Compare manifests and compiler output bytes across generations.
* Repeat the agreed performance controls after the remaining changes.
  Keep managed Release results distinct from native publications and
  schedule the Darwin checks with the coordinator.

Build 67 cached aggregate layouts and placement. Lena measured 820 identical files from Node and
NativeAOT on Linux x64 (22.47 and 41.04 seconds, one run each, shared 1110ceba5). Juno measured
35.97 and 36.34 seconds on build 74. Neither pair establishes a repeatable performance ratio.
Focused Linux checks passed for SDK field binding, opaque provider types, project settings, nested
list ownership, borrowed and consumed callbacks, scalar and small record copies, writable slices,
maps, sets and cursors. On d33d02012 public names remained stable under two selections. The CLR
caller preserved reference identity and observed one nested drop after async transfer. Suspension
with a mutable CLR input and an eight-element tuple in a local package produced their specified
refusals. Build 87 passed Error message copying, re-export and closed generic and module collisions.
Release 28 linked 577 Node and 36 library operations. The split owner-array case also ran after
including text conversion for platform owners.

See [C# safety and native storage](design/measurements.md#c-safety-and-native-storage-linux-x64) for the Linux place and runtime checks.
