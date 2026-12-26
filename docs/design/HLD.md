# C# target for Tsonic

`tsonic build` writes the target files and ends there. It prints the next
command as text. The user invokes .NET tools for setup, restore, compilation,
publication and execution. Tsonic reads assembly metadata and project assets.
It starts no .NET tool and forwards no options. Platform settings belong in
the SDK project.


## 1. Scope and status

The target takes a closed Tsonic program and produces C# source for .NET 11. The SDK builds a library for a C# caller or publishes
a native application. The repository contains a design and [handwritten
trials](measurements.md). The backend is partially implemented. No release package or application test round has been verified.

Tsonic owns native storage for lists, immutable texts, objects and capture
environments. There is one representation for a closed type.
No setting selects an alternative heap. No allocator optimization has been
approved by choosing this representation.

The contract comes from the [shared language and compiler](https://github.com/tsoniclang/tsonic/tree/main/spec/current).
[Coverage and outstanding differences](coverage.md) identify the GPU
revision used here and its mapping to these chapters.
In this design a numbered part refers to the local low-level design. A
shared part refers to that specification. See the [decision record](../decisions.md)
and [implementation plan](../work.md).

## 2. Direction and owners

    project and installed assemblies -> descriptions -> shared compiler
    Program -> entry reach -> verified links -> layout -> C# tree -> source files
    user project + generated and native sources -> .NET SDK -> application or library

The target uses the same source collection, compiler and command as the other
targets. There is no stage that calls the TypeScript checker or translates a
JavaScript program. The C# compiler is the only producer of managed code.
There is no second IL generator. C# can express the loans measured in
section 2 of the trials when the owner supplies a stable location.

| Path | Decision made there | Contract |
| --- | --- | --- |
| `command/` | Implement the shared Target, including settings, assembly freshness, output and package entry | [7. Command](lld/07-command.md) |
| `libraries/` | Resolve the .NET assemblies, read their metadata, describe usable members and give links | [6. Libraries](lld/06-libraries.md) |
| Shared compiler | Check declarations, evaluate required constants and code, close generic instances and verify every ownership, failure, thread and device rule | Shared parts 0–25 |
| `src/selection/` | Use the selected roots and shared reach, bind ids to native members before choosing representations | [1. Output](lld/01-output.md) |
| `src/layout/` | Closed field and union layouts, storage, access to loans, runtime obligations | [2. Values](lld/02-values.md), [3. Loans and releases](lld/03-loans-and-releases.md) |
| `src/emit/` | Write actions, in checked order, using the selected storage | [3](lld/03-loans-and-releases.md), [4. Functions](lld/04-functions.md), [5. Tasks and threads](lld/05-tasks-and-threads.md) |
| `src/tree/` and `src/printer/` | Typed C# units and their text, escaping and source positions | [1](lld/01-output.md) |
| `src/runtime/` | Target services used by emitted code, in C# except shared data and pattern grammar | [2](lld/02-values.md)–[5](lld/05-tasks-and-threads.md) |
| `src/project/` | Generated entry and source set | [1](lld/01-output.md) |
| `platform/` | The shared compiler's private host primitives for this target | [8. Tests and self-build](lld/08-tests.md) |
| `src/emit/adapters/kernel.ts` | Host launch adapters using shared WGSL for checked device instances | [9. Kernels](lld/09-kernels.md) |
| `test/` and `scripts/` | Structural checks, cases, package and native builds, comparisons | [8](lld/08-tests.md) |

Only `command` imports both `libraries` and `src`. Neither imports the other.
No generated code calls the compiler. No compiler stage knows a library by
its spelling. The target needs assembly identities and calling conventions
to lay out native values. That is why linking precedes layout. Local native calls bind by declaration.
The user's C# compiler verifies their implementations alongside the
generated code in a single project. Only the user owns project files.

## 3. What is already decided when output begins

* Source names, target forms, private imports and overloads, including
  constructors and static members, have one answer. A declaration of a
  library omitted from a description has a reason at its use. Ambiguous
  bindings never reach the emitter.
* Required constant expressions, static extents, class constants, type
  constructors, claims, constraints, defaults, quotations, `ast` inspections,
  `code` and inferred return types have closed answers. A call that remains
  in a body is a runtime call. The emitter never makes a second evaluator,
  type substitution or run-time metadata model of an open type.
* Each body has slots, places, written operations, reachable edges, capture
  and result transfers, cleanup lists, conditional flags and suspension
  facts. Use shared `LoanFlow`, `LoanSources`, `Reach`, `Stays`, `Releasing`,
  `Exits`, `Regions`, `Numbers` and `Supply`. Answer a missing storage
  requirement at its owner. No interpretation of names or second escape
  analysis recovers a missing proof.
* `Program.kernels` is the complete source of launches, function bindings,
  checks, features and reached device bodies. The same body can have both
  CPU and device uses. Only the device instance records a fault and keeps
  running. A native link supplies its platform representation.
* [Part 10](lld/10-target-access.md) covers a single unchecked access,
  declaration metadata, CPU vectors and explicit memory. Shared decisions
  distinguish an unchecked access from a checked one. Test builds retain the
  check. Ownership, lifetime and thread requirements remain in force.
  A C# `unsafe` block only enables the target implementation.
* `attr` precedes its subject and carries only compile-time metadata.
  Readers supply library attributes. CPU vectors use closed fixed layouts.
  Unfilled storage, pointers and custom allocators need the corresponding
  shared permission. These are requirements for the C# backend under development.

## 4. Native forms and necessary differences

| Area | Choice and reason |
| --- | --- |
| Calls | Static closed C# methods and direct calls where known. Type numbers and switches only for closed sets with different environments or suppliers. At the boundary use delegates and CLR interfaces where their lifetimes are representable. |
| Values | Primitive CLR widths, in-place structs, explicit discriminants and typed payloads. A default object representation or boxed union would lose stable writable payload locations and add allocation. Use bits for bfloat16 where the SDK has no exact primitive. |
| Storage | Use `NativeMemory` for addressable payloads, one native representation inside and outside containers and rooted handles only at the managed boundary. The GC still owns ordinary .NET objects, exceptions and async machinery. A raw address into movable memory cannot survive collection. |
| Errors | C# exceptions and protected regions. Filter out internal close signals. Keep pending exits where a source finalizer can replace a return, which a direct C# `finally` cannot express. Every release runs in the verified order. |
| Iteration | Use C# iterators where their deferred entry, legal yield sites and disposal match. A producer with suspension in a handler or an interruptible wait needs the protocol of part 5. |
| Tasks | Native .NET 11 runtime async. A thread-owned dispatcher resumes waits on their owner. Lose a task owner and inject close at the innermost wait. A call as a statement instead hands its task to that thread. Keep nested tasks and results with a `then` method as values. |
| Shared state | `Thread`, `Interlocked` and native lock primitives, with the language's guard against same-thread reentry. Last-owner cleanup and weak upgrade cannot depend on a collector. |
| Text, maps and patterns | UTF-16 storage with scalar positions. Unicode 17.0, number text, insertion order across removals and the shared pattern semantics are fixed. Use platform primitives wherever they produce those results. |
| Devices | WebGPU provider with WGSL from closed device bodies. No device simulation, host function dispatch in a shader or silent fallback to smaller precision. Matrix units remain deferred. |

Use the platform result where the language leaves room, including ordinary
math library rounding, elapsed time and completion of an already-ready wait.
The separately installed `js:` and `node:` packages share their published
rounding and surface contracts. They do not change operators, library calls
from .NET or the native scheduling model. A detectable platform limitation
has a [target diagnostic](lld/07-command.md). A difference that can only
arise at runtime is documented at that boundary. Never weaken the shared
checks to make a target pass.

## 5. Evidence and conditions for revisiting a choice

The Linux x64 trials used SDK 11.0.100. The mixed program took a median
491 ms with native storage and 655 ms in the corresponding managed form.
The difference from the best ordinary C# at 571 ms was inside the trial's
noise threshold. A separate large heap trial ran once. The native form
had fewer long stops and a large final release. Moving a list of 100 texts
into a .NET library took 981 ns versus 56.6 ns in the managed trial. Page
retention, releases on foreign threads and repeated string conversion are
material costs. These numbers justify investigating native storage. They
do not prove a production allocator or a speed ratio on another platform.

Start with direct allocation and deterministic freeing. Introduce no pool
unless measurement of actual generated programs justifies a separate design
covering remote frees, bounded retained pages and thread retirement. Never
ship the trial pool that can strand blocks on foreign threads. Compare
the chosen design against idiomatic C# at the library boundary as well as
in a closed program. Revisit a custom representation when a platform type
meets the same semantics, lifetime and performance requirements. Recheck
the SDK pin, runtime async, generator restrictions, native publishing and
device tools with each toolchain upgrade.

## 6. Organization and release

Use one subject per file, at most 600 lines, preferably 500. At most 20
direct units per folder, preferably 15. Exclude one public library entry file per module name. Same-stem native companions and
facts count together. Group by subject, omit repeated prefixes, and keep
tests in their subject folders. No numbered source shards. The numbers
on the design parts are navigation. The directory inventories in parts
1–9 describe planned files. A changed boundary or file needs a design edit
before implementation.

Shared cases have one expected result and no target exemptions. Native
behavior belongs in target cases. A complete target has no unfinished
refusal, passes the self-build and packaging checks, and documents the
scope and platform exclusions of [each library](../libraries.md).
No test, binary, package or supported-hardware result is implied by this
design.

## 7. Target access

The [shared launcher](lld/07-command.md) selects native commands on Linux x64
and macOS on Apple silicon. The C# binary packages still require validation.
The [task design](lld/05-tasks-and-threads.md) uses .NET 11 async.
A background call transfers ownership to the thread. Closing a named task
signals its innermost wait so finalizers run before control leaves the task.

[Part 10](lld/10-target-access.md) applies the shared rules for
[typed attributes](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/27-attributes.md),
[one unchecked access](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/28-access.md),
[CPU vectors](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/29-simd.md)
and [memory and pointers](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/30-memory.md).
Emit the selected marker constructor and arguments at the correct CLR
destination. Preserve deprecation in a comment where no distinct CLR
destination exists. Alignment needs a proof at every placement. A native
symbol needs an actual exported entry point. Refuse unsupported placements.
`Bound.check(test)` decides each check. `--test` applies to every module.
Fixed lanes, unfilled storage and allocator-backed pointers are ordinary
package contracts. Resolve each package for C# before selecting native code.

The shared checker applies `requires` to calls of bodies and interface
methods, including bounded calls. No backend can erase a condition, extend
its scope or skip checking the body. The launcher provides the base editor
types. Package preparation supplies declarations for each provider and
shared `new` supplies project settings as described in [part 7](lld/07-command.md).
Editor types do not establish ownership or prove a target capability.
See [work remaining](../work.md) for current implementation limits.
