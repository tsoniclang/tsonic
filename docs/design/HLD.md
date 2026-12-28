# C# target for Tsonic

[Shared part 0](../../../tsonic/spec/current/lld/program/checked-program.md) defines meaning.
[Shared part 24](../../../tsonic/spec/current/lld/24-native-targets.md) supplies target queries.
Other part numbers refer to this design.

C# is output. A CLR value copy, safe context or collector root cannot
establish a Tsonic copy, loan or release. The same principle applies to
a generated application and to a library called by managed code.

## 1. Scope and status

The target writes C# source for a closed Tsonic program. During check and
build it queries MSBuild for the evaluated SDK project properties and
reference pack. It reads assembly metadata and restored assets as needed.
The user controls the SDK project and invokes restore, compilation,
publication and execution. The command prints the next build command.
The [measurements](https://github.com/tsoniclang/tsonic-csharp/blob/ceb9e2594b5fdc7941916e919cee83bf6cc019dd/docs/design/measurements.md) record the original platform trials.

Use .NET values, arrays and object references. Let the collector move them.
Use the simplest native form that meets each checked storage obligation.
A fixed length through all aliases and calls permits a CLR array. Without
that proof, a growable source type needs a list. A read-only range whose
loan ends with its call uses ReadOnlySpan. Never copy to create an alias.
The shared compiler decides which uses own a value and when ownership ends.
Only observable cleanup requires a release operation.

## 2. Direction and owners

Use published identities and borrowed rows for one emission. A C# plan
is private to the output. The SDK project and provider metadata describe
the platform. Neither adds operations, permissions or exits.

[Part 1](lld/01-output.md#6-names) groups generated
methods by source module and splits large files at member boundaries.
Preserve authored identifiers with exact spelling and case on declarations
and uses. Escape C# keywords. Suffix only a real collision. Generated
details have separate identities. Imported CLR names retain their spelling.
The compiler project disables the trim, AOT and single-file analyzers,
while NativeAOT publication retains the IL checks.

    project and installed assemblies -> descriptions -> shared compiler
    select(Program, choices) -> native bindings -> layout -> C# tree -> source files
    user project + generated and native sources -> .NET SDK -> application or library

The target uses the same source collection, compiler and command as the other
targets. There is no stage that calls the TypeScript checker or translates a
JavaScript program. The C# compiler is the only producer of managed code.
There is no second IL generator. A loan can name a movable location. The CLR tracks a direct byref.
A retained loan identifies its managed backing and evaluated path.

For a CLR caller, [public signatures](lld/01-output.md#public-clr-signatures-for-030)
use export identities and public names from the selection.
The target maps them to CLR values, scoped spans, disposable reference handles
or single-reader cursors. Generated wrappers preserve the source transfer and
release rules. Report an incompatible boundary before emitting the project.

| Path | Decision made there | Contract |
| --- | --- | --- |
| `command/` | Implement the shared Target, including settings, assembly freshness, output and package entry | [7. Command](lld/07-command.md) |
| `libraries/` | Resolve the .NET assemblies, read their metadata, describe usable members and give links | [6. Libraries](lld/06-libraries.md) |
| Shared compiler | Publish checked rows, selection, storage proofs and control | Shared parts 0 and 24 |
| `src/selection/` | Bind selected uses to CLR members and place native definitions | [1. Output](lld/01-output.md) |
| `src/layout/` | Closed field and union layouts, storage, access to loans, runtime obligations | [2. Values](lld/02-values.md), [3. Loans and releases](lld/03-loans-and-releases.md) |
| `src/emit/` | Write actions, in checked order, using the selected storage | [3](lld/03-loans-and-releases.md), [4. Functions](lld/04-functions.md), [5. Tasks, sequences and threads](lld/05-tasks-and-threads.md) |
| `src/tree/` and `src/printer/` | Typed C# units and their text, escaping and source positions | [1](lld/01-output.md) |
| `src/runtime/` | Target services used by emitted code, in C# except shared data and pattern grammar | [2](lld/02-values.md)–[5](lld/05-tasks-and-threads.md) |
| `src/project/` | Generated entry and source set | [1](lld/01-output.md) |
| `platform/` | The shared compiler's private host primitives for this target | [8. Tests](lld/08-tests.md) |
| `test/` and `scripts/` | Structural checks, cases, package and native builds, comparisons | [8](lld/08-tests.md) |

Only `command` imports both `libraries` and `src`. Neither imports the other.
No generated code calls the compiler. No compiler stage knows a library by
its spelling. The target needs assembly identities and calling conventions
to lay out native values. That is why linking precedes layout. Local native calls bind by declaration.
The user's C# compiler verifies their implementations alongside the
generated code in a single project. Only the user owns project files.
Part 7 checks restored inputs and records reference identities and digests
in the manifest. Regenerate after an input changes.

## 3. What is already decided when output begins

Part 1 reads the selection once. Demand includes hooks needed by outside
callers even when the returning method never ends the result. Parts 2–5
consume the selected layouts, bodies, proofs and routes. Part 10 maps
selected attributes. A missing required answer blocks publication.
Refuse an unavailable platform capability at its use before writing files.

For `for (const x of xs) use(x)`, `request(loop)` supplies the traversal.
An Element uses a C# `for` and a reference into xs. For `s=s+part()`,
`prefix(write)` allows appending at Replace only with
`canGive`. Without permission emit Copy and Join as supplied.

## 4. Native forms and necessary differences

| Area | Choice and reason |
| --- | --- |
| Calls | Static closed C# methods and direct calls where known. Type numbers and switches only for closed sets with different environments or suppliers. At the boundary use delegates and CLR interfaces where their lifetimes are representable. |
| Values | Primitive CLR widths, in-place structs, explicit discriminants and typed payloads. Use distinct fields for union arms and a managed link for identity, large values or recursion. Preserve independent mutable copies. Use bits for bfloat16 where the SDK has no exact primitive. |
| Storage | Managed arrays with logical counts, managed objects for reference identities and retained cells, ordinary references to CLR objects. Captures use the same locations as their defining activation. |
| Errors | C# exceptions and protected regions. Filter out internal close signals. Keep pending exits where a source finalizer can replace a return, which a direct C# `finally` cannot express. Every release runs in the verified order. |
| Iteration | Use C# iterators where their deferred entry, legal yield sites and disposal match. A producer with suspension in a handler or an interruptible wait needs the protocol of part 5. |
| Threads | Use the checked consuming callable and its owned captures. A dedicated thread has one transferable join right. Dropping it detaches. A pooled job uses the CLR worker pool with delivery to the caller's dispatcher. The shared compiler owns thread qualifications and ThreadBound. See [worker entry](lld/05a-executor-boundary.md#consuming-worker-entry). |
| Tasks | Native .NET 11 runtime async. A thread-owned dispatcher resumes waits on their owner. Dispatch close to the paused frame and execute its route. Background hands its task to that thread. Keep nested tasks and results with a `then` method as values. |
| Shared state | Use the crossing and exposure facts to choose local or synchronized storage. Last-owner cleanup and weak upgrade stay explicit. |
| Text, maps and patterns | Use immutable UTF-16 ranges, scalar positions and ordered live entries. Apply shared part 0, Results and Language faults and part 24 Unicode data. |
| GPU | No C# device provider. Use [part 9](lld/09-kernels.md) for reached execution. |

### Observable differences

“Where targets may differ” in shared part 0 limits the choices below.

* Keep separate rounding and operand order. Use platform floating power
  within the listed exceptions. No reassociation or extra tolerances.
* Run ready continuations inline when possible. Schedule independent
  work on its allowed threads. Wait for main's task. Drain background
  work transitively on success and close it on failure.
* Close immediately on the owner thread, including stored tasks and
  producers before first request. Consume outstanding work through the
  checked action. An active async iterator's close error wins even over
  a body error. Later failed ends follow their own routes.
* Nested tasks and callable `then` remain values. Import provider errors
  once with the message conversion of part 3. Preserve every later transfer.

Missing capabilities include an unsupported launch (part 9), a CLR alias
that cannot stay valid (part 3) or an unavailable provider (part 6).
Use the operation, declaration or marker site in the diagnostic. There is
no permission to substitute another behavior at run time.

## 5. Evidence and conditions for revisiting a choice

The original trials compared hand-written layouts and included an
allocator that did not ship. They cannot establish the cost of a compiled
program. Keep the NativeAOT comparisons against ordinary C# and measure
the generated command itself. Report time, space, allocation and pauses
on the same machine and toolchain. Preserve failed comparisons. A missed
budget requires investigation and a decision by the project owner.

Use the platform representation directly wherever it preserves the
language contract. A mutable list needs addressable elements, a map needs
stable insertion order and a text slice must share its input. A text
append can reserve an unpublished tail without modifying any published
range. A logical count remains only for observable last-owner events,
including a reachable weak upgrade. Finalizers never run language ends.
Recheck the SDK pin, runtime async, generator restrictions and native
publication with each toolchain upgrade.

## 6. Organization and release

Use one subject per file, at most 600 lines, preferably 500. At most 20
direct units per folder, preferably 15. Exclude one public library entry file per module name. Same-stem native companions and
facts count together. Group by subject, omit repeated prefixes, and keep
tests in their subject folders. No numbered source shards. The numbers
on design parts are navigation. Part 1 owns the file inventory.

Shared cases have one expected result and no target exemptions. Native
behavior belongs in target cases. A complete target has no unfinished
refusal, passes the self-build and packaging checks, and documents the
scope and platform exclusions of [each library](https://github.com/tsoniclang/tsonic-csharp/blob/ceb9e2594b5fdc7941916e919cee83bf6cc019dd/docs/libraries.md).
No test, binary, package or supported-hardware result is implied by this
design.

## 7. Target access

The [shared launcher](lld/07-command.md) selects native commands on Linux x64
and macOS on Apple silicon. The C# binary packages still require validation.
The [task design](lld/05-tasks-and-threads.md) uses .NET 11 async.
Part 5 covers background work and immediate close.
[Part 10](lld/10-target-access.md) maps `Attribute`, `Bound` and linked
package operations to CLR metadata, checks and native adapters. A C#
`unsafe` block grants no language permission. The command supplies the
project context. Editor types grant no rights.

## 8. Managed storage and safety

Ordinary output, including the selected runtime, compiles with unsafe
blocks disabled. The target uses no unchecked alias conversion, manual
allocator, function pointer or GC handle for storage. Follow the
[dependency policy](#9-dependencies) for every library operation.
A source acknowledgement never authorizes unsafe C#. Any proposal
for an unchecked operation must state its precondition, evidence at each
use and a bounded lifetime. A provider's project settings do not propagate
to the caller.

For `edit(n)` pass the actual `ref`. If a loan is kept in a field,
closure, result or suspended frame, retain the managed origin and the
evaluated positions needed to project it. Access the original location,
including across movement, reentry and cleanup. Never substitute delayed
writeback for an alias. A caller's byref alone cannot be captured in a
managed object. Part 3 covers this boundary and the closed choice of
locations. Neither storage selection nor projection adds an access right.

For `take(move(x))` transfer one obligation and vacate its source.
An independent mutable copy must stay independent. Elide storage-only
work. Retain every checked hook, guard, close, failure and last-owner
transition, including those inside containers and erased environments.
Deep cleanup uses a managed work list.

For `try{return f()}finally{g()}` one native `try … finally` suffices
only if it implements every checked transfer, including loss of a held
owner. Otherwise store the waiting reason and run one shared finalizer
body. For `await f()` use the CLR continuation for timing and the checked
frame for values, result, failure and disposal. A ready result takes
the same delivery edge. No second flow analysis lives in the emitter.

## 9. Dependencies

This rule covers every direct and indirect dependency we ship in the
compiler, runtime, generated project and libraries. A user's own additions
to a project are independent of this rule.

1. Use the target's own services first. For C# this means .NET, its SDK
   and packages maintained by Microsoft. Verify each package individually,
   including those brought by an approved package. A name prefix is
   insufficient. The JavaScript bootstrap uses Node and our own code.
2. For a missing pure calculation, write one shared implementation in
   ets and compile it to the target. Never implement cryptography here.
3. For a missing platform service use only the common library, written
   in ets and compiled by Tsonic to Rust for Linux x64 and Apple silicon.
   Each fixed entry name needs an individual decision with the argument
   and lifetime proof. Only numbers and pin-free managed forms cross the
   C# boundary. Report any other requirement to core before use.
4. Hand-written Rust belongs only at an identified gap in ets, reported
   to core. No C library or other external package is permitted.

Report unavailable operations explicitly. The C# exception list is empty.
[Part 8](lld/08-tests.md#dependency-inventory) checks the actual closure.
