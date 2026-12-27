# C# target for Tsonic

[Shared part 0](../../../tsonic/spec/current/lld/00-core-and-program.md) defines meaning.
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

Tsonic owns native lists, texts, objects and capture environments.
Each closed type has one storage policy for the selected program.

## 2. Direction and owners

Use published identities and borrowed rows for one emission. A C# plan
is private to the output. The SDK project and provider metadata describe
the platform. Neither adds operations, permissions or exits.

[Part 1](lld/01-output.md#3-names-and-source-locations) groups generated
methods by source module and splits large files at member boundaries.
The compiler project disables the trim, AOT and single-file analyzers,
while NativeAOT publication retains the IL checks.

    project and installed assemblies -> descriptions -> shared compiler
    select(Program, choices) -> native bindings -> layout -> C# tree -> source files
    user project + generated and native sources -> .NET SDK -> application or library

The target uses the same source collection, compiler and command as the other
targets. There is no stage that calls the TypeScript checker or translates a
JavaScript program. The C# compiler is the only producer of managed code.
There is no second IL generator. C# can express the loans measured in
section 2 of the trials when the owner supplies a stable location.

For a CLR caller, [public signatures](lld/01-output.md#5-public-clr-signatures-for-030)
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
The project checks reference identities and contents before compilation
and publication. Part 7 defines inspection, trust and that comparison.

## 3. What is already decided when output begins

Part 1 reads the selection once. Demand includes hooks needed by outside
callers even when the returning method never ends the result. Parts 2–5
consume the selected layouts, bodies, proofs and routes. Part 10 maps
selected attributes. A missing required answer blocks publication.
Refuse an unavailable platform capability at its use before writing files.

For `for (const x of xs) use(x)`, `request(loop)` supplies the traversal.
An Element uses a C# `for` and a reference into xs. For `s=s+part()`,
`prefix(write)` permits growing a unique buffer at Replace only with
`canGive`. Without permission emit Copy and Join as supplied.

## 4. Native forms and necessary differences

| Area | Choice and reason |
| --- | --- |
| Calls | Static closed C# methods and direct calls where known. Type numbers and switches only for closed sets with different environments or suppliers. At the boundary use delegates and CLR interfaces where their lifetimes are representable. |
| Values | Primitive CLR widths, in-place structs, explicit discriminants and typed payloads. A default object representation or boxed union would lose stable writable payload locations and add allocation. Use bits for bfloat16 where the SDK has no exact primitive. |
| Storage | Use `NativeMemory` for addressable payloads, one native representation inside and outside containers and rooted handles only at the managed boundary. The GC still owns ordinary .NET objects, exceptions and async machinery. A raw address into movable memory cannot survive collection. |
| Errors | C# exceptions and protected regions. Filter out internal close signals. Keep pending exits where a source finalizer can replace a return, which a direct C# `finally` cannot express. Every release runs in the verified order. |
| Iteration | Use C# iterators where their deferred entry, legal yield sites and disposal match. A producer with suspension in a handler or an interruptible wait needs the protocol of part 5. |
| Tasks | Native .NET 11 runtime async. A thread-owned dispatcher resumes waits on their owner. Dispatch close to the paused frame and execute its route. Background hands its task to that thread. Keep nested tasks and results with a `then` method as values. |
| Shared state | Use the crossing and exposure facts to choose local or synchronized storage. Last-owner cleanup and weak upgrade stay explicit. |
| Text, maps and patterns | Use UTF-16 blocks, scalar positions and ordered live entries. Apply shared part 0, Results and Language faults and part 24 Unicode data. |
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
the SDK pin, runtime async, generator restrictions, and native publishing with each toolchain upgrade.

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

## 8. Native storage and safety

Use a checked CLR operation wherever it preserves lifetime, cost, order
and errors. A generated struct is storage. For `let y=copy(x)` emit
`var y=x.Copy();` if fields have claims. For `take(move(x))` emit
`Take(Detach(ref x));`. A plain bit transfer never creates a second
responsibility. Keep one representation per closed type. Public forms
and provider adapters convert at the boundary.

For `edit(n)` prefer `F(ref n)` while the reference stays managed.
If a capture can store a pointer to an array element, pin its actual
origin for the entire synchronous use, including reentry and cleanup.
Neither keeping a handle alive nor copying the element preserves that
address and its write-through semantics. Part 3 defines the proof.

For `try{return f()}finally{g()}` one native `try … finally` suffices
only if it implements every checked transfer, including loss of a held
owner. Otherwise store the waiting reason and run one shared finalizer
body. For `await f()` use the CLR continuation for timing and the checked
frame for values, result, failure and disposal. A ready result takes
the same delivery edge. No second flow analysis lives in the emitter.
