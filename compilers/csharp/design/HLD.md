# C# target for Tsonic

[The checked program](../../shared/design/HLD.md#5-core-program) defines meaning.
[The target interface](../../shared/design/hld/writers.md) supplies target queries.
The [shared output rules](../../shared/design/hld/output.md) govern the C# target. The [writer design](hld/LLD.md) links the file inventory and the
[declaration skeleton](lld/design.ts). [Part 1](hld/01-output.md#1-directory-structure)
lists the other files.

C# is output. A CLR value copy, safe context or collector root cannot
establish a Tsonic copy, loan or release. The same principle applies to
a generated application and to a library called by managed code.

## 1. Scope and status

The target writes C# source for a closed Tsonic program. During check and
build it queries MSBuild for the evaluated SDK project properties and
reference pack. It reads assembly metadata and restored assets as needed.
The user controls the SDK project and invokes restore, compilation,
publication and execution. The command prints the next build command.
[Measurements](measurements.md) distinguish CLR experiments from results for generated programs.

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

[Part 1](hld/01-output.md#6-names) groups generated
methods by source module and splits large files at member boundaries.
Apply the source-form spelling policy consistently to declarations and uses. Escape C# keywords. Suffix only a real collision. Generated
details have separate identities. Imported CLR names retain their spelling.
The compiler project disables the trim, AOT and single-file analyzers,
while NativeAOT publication retains the IL checks.

    project and installed assemblies -> descriptions -> shared compiler
    select(assembly, choices) -> native bindings -> layout -> C# tree -> source files
    user project + generated and native sources -> .NET SDK -> application or library

The target uses the same source collection, compiler and command as the other
targets. There is no stage that calls the TypeScript checker or translates a
JavaScript program. The C# compiler is the only producer of managed code.
There is no second IL generator. A loan can name a movable location. The CLR tracks a direct byref.
A retained loan identifies its managed backing and evaluated path.

For a CLR caller, [public signatures](hld/01-output.md#public-clr-signatures-for-030)
use export identities and public names from the selection.
The target maps them to CLR values, scoped spans, disposable reference handles
or single-reader cursors. Generated wrappers preserve the source transfer and
release rules. Report an incompatible boundary before emitting the project.

| Path | Decision made there | Contract |
| --- | --- | --- |
| `command/` | Implement the shared Target, including settings, assembly freshness, output and package entry | [7. Command](hld/07-command.md) |
| `reader/` | Resolve the .NET assemblies, read their metadata, describe usable members and give links | [6. Libraries](hld/06-libraries.md) |
| Shared compiler | Publish checked rows, selection, storage proofs and control | The checked program and writer interface |
| `src/selection/` | Bind selected uses to CLR members and place native definitions | [1. Output](hld/01-output.md) |
| `src/layout/` | Closed field and union layouts, storage, access to loans, runtime obligations | [2. Values](hld/02-values.md), [3. Loans and releases](hld/03-loans-and-releases.md) |
| `src/emit/` | Visit the selected statements and expressions in their authored order | [3](hld/03-loans-and-releases.md), [4. Functions](hld/04-functions.md), [5. Tasks, sequences and threads](hld/05-tasks-and-threads.md) |
| `src/tree/` and `src/printer/` | Typed C# units and their text, escaping and source positions | [1](hld/01-output.md) |
| `runtime/` | Target services used by emitted code, written in C# | [2](hld/02-values.md)–[5](hld/05-tasks-and-threads.md) |
| `src/project/` | Generated entry and source set | [1](hld/01-output.md) |
| `host/` | The shared compiler's private host primitives for this target | [8. Tests](hld/08-tests.md) |
| `test/` and `build/` | Structural checks, cases, package and native builds, comparisons | [8](hld/08-tests.md) |

Only `command` imports both `reader` and `src`. Neither imports the other.
No generated code calls the compiler. No compiler stage knows a library by
its spelling. The target needs assembly identities and calling conventions
to lay out native values. That is why linking precedes layout. Local native calls bind by declaration.
The user's C# compiler verifies their implementations alongside the
generated code in a single project. Only the user owns project files.
Part 7 checks restored inputs and records reference identities and digests
in the manifest. Regenerate after an input changes.

## 3. What is already decided when output begins

Use the [shared writer contract](../../shared/design/hld/writers.md).
Part 1 consumes a single selection including exported cleanup, driver
demand and callable suppliers. The writer emits selected bodies, including
structural copies with no source declaration. Parts 2–5 own CLR forms
and control. Part 10 maps selected attributes and low-level access.
[Part 11](hld/11-machine.md) owns the only machine-call target. Missing
evidence never permits a narrower form or an omitted end. Refuse an
unavailable capability at its first selected use before writing files.

Only a project with a `launch` input has a private driver module. Enter
through the selected synchronous start or directly through synchronous
main. For a library preserve the exported signature and caller executor.
Use the closed hidden-argument decisions of [part 5a](hld/05a-executor-boundary.md).
The driver package owns waiting, thread services and shutdown.

Use `foreach` for unchanged elements needing no reference. Otherwise
retain the backing and select each location in request order. For
`s = s + part()`, grow in place only if `Event.giveTo` identifies this
store. Preserve the old value until the right operand succeeds.

## 4. Native forms and necessary differences

| Area | Choice and reason |
| --- | --- |
| Calls | Static closed C# methods and direct calls where known. Type numbers and switches only for closed sets with different environments or suppliers. At the boundary use delegates and CLR interfaces where their lifetimes are representable. |
| Values | Primitive CLR widths, in-place structs, explicit discriminants and typed payloads. Use distinct fields for union arms and a managed link for identity, large values or recursion. Preserve independent mutable copies. Use bits for bfloat16 where the SDK has no exact primitive. |
| Storage | Managed arrays with logical counts, managed objects for reference identities and retained cells, ordinary references to CLR objects. Captures use the same locations as their defining activation. |
| Errors | C# exceptions and protected regions. Filter out internal close signals. Preserve pending exits so an error or throwing call in a source finalizer replaces a pending return, break or continue and releases a displaced owner. A return, break or continue cannot leave a finalizer. A yield in a finalizer is refused unless it belongs to another function. Every source finalizer is a native CLR `try/finally`. Every release runs in the verified order. |
| Iteration | Use C# iterators where their deferred entry, legal yield sites and disposal match. A producer with suspension in a handler or an interruptible wait needs the protocol of part 5. |
| Threads | Preserve the selected transfer, callback and executor at each call. Thread creation and joining belong to the called package. |
| Tasks | Keep native .NET 11 runtime async and immediate close. Resume on the owning executor. Background transfers a task once. |
| Shared storage | Use stable managed locations. `Word` uses indivisible operations with at least the checked memory order. A cell alone gives no permission to share. |
| Text and package types | Preserve primitive text and scalar traversal. Containers, synchronization classes, parsing and matching use ordinary layouts, selected methods and ends. |
| GPU | No C# device provider. Use [part 9](hld/09-kernels.md) for reached execution. |

### Observable differences

“Where targets may differ” in the checked program limits the choices below.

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

The hand-written CLR trials measure individual representations.
Measure the generated program separately. Keep the NativeAOT comparisons against ordinary C# and measure
the generated command itself. Report time, space, allocation and pauses
on the same machine and toolchain. Preserve failed comparisons. A missed
budget requires investigation and a decision by the project owner.

Use the platform representation directly wherever it preserves the
language contract. A list lending an element needs addressable storage.
A text append can reserve an unpublished tail only if every published
range stays immutable. Finalizers never run language ends.
Recheck the SDK pin, runtime async, generator restrictions and native
publication with each toolchain upgrade.

## 6. Organization and release

Use one subject per file, at most 1,050 lines, preferably 500. At most 20
direct units per folder, preferably 15. Exclude one public library entry file per module name. Same-stem native companions and
facts count together. Group by subject, omit repeated prefixes, and keep
tests in their subject folders. No numbered source shards. The numbers
on design parts are navigation. Part 1 defines how to check the file inventory.

Shared cases have one expected result and no target exemptions. Native
behavior belongs in target cases. A complete target has no unfinished
refusal, passes the self-build and packaging checks, and documents the
scope and platform exclusions of [each library](../docs/libraries.md).
No test, binary, package or supported-hardware result is implied by this
design.

## 7. Target access

The [shared launcher](hld/07-command.md) selects native commands on Linux x64
and macOS on Apple silicon. The C# binary packages still require validation.
The [task design](hld/05-tasks-and-threads.md) uses .NET 11 async.
Part 5 covers background work and immediate close.
[Part 10](hld/10-target-access.md) maps `Attribute`, `Bound` and linked
package operations to CLR metadata, checks and native adapters. A C#
`unsafe` block grants no language permission. The command supplies the
project context. Editor types grant no rights.

## 8. Managed storage and safety

An ordinary program compiles without AllowUnsafeBlocks. The selected runtime, generated C# and helpers have no unchecked access or C imports. A source acknowledgement never grants unsafe C#. Apply the [dependency policy](#9-dependencies) to every service. Document unsupported options. The signed C# exception list is empty. A raw memory package would need separate approval for any unchecked operation, including real addresses and absolute alignment. Each such use records layout, extent, access rights, proof of lifetime through the last foreign access on every exit and exactly one release. [Part 8](hld/08-tests.md) checks these boundaries.
A provider’s project settings do not propagate to the caller.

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

Every source finalizer is a native CLR `try/finally`. For
`try{return f()}finally{g()}` it implements every checked transfer,
including loss of a held owner when `g` throws. Where residual work
after the finalizer differs by incoming reason, it selects the native
waiting context. A return, break or continue cannot leave the
finalizer. A yield in a finalizer is refused unless it belongs to
another function. An error or throwing call in the finalizer replaces
the pending return or loop transfer. An await in the finalizer keeps
the ordinary CLR continuation under CLOSE01. For `await f()` use the
CLR continuation for timing and the checked frame for values, result,
failure and disposal. A ready result takes the same delivery edge. No
second flow analysis lives in the emitter.

## 9. Dependencies

This rule covers every direct and indirect dependency we ship in the
compiler, runtime, generated project and libraries. A user's own additions
to a project are independent of this rule.

1. Use the target's own services first. For C# this means .NET, its SDK
   and packages maintained by Microsoft. Verify each package individually,
   including those brought by an approved package. A name prefix is
   insufficient. The JavaScript bootstrap uses Node and our own code.
   The shared compiler uses TypeScript 6.0.3 for development. The JavaScript
   reader uses the same version. Neither adds it to C# output.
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
[Part 8](hld/08-tests.md#dependency-inventory) checks the actual closure.
