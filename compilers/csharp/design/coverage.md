# C# and the shared specification

This table maps the [shared specification](../../shared/design/HLD.md#2-folders-of-compilerssharedsrc)
to the [target design](HLD.md). Tsonic 0.3.0 includes JavaScript, Mojo,
C# and Rust. The rows below state the C# requirements and limits.
Shared language checks apply to all targets. A native operation also
needs a provider for the selected target. A design entry alone does
not establish that an operation is available.

## Shared boundaries

`LANGUAGE` and `VALUES` fix source behavior. `OWNERSHIP`, `RESOURCES`
and `GENERICS` fix what can be passed, kept, instantiated, finished or
released. `BOUNDARIES` and the shared HLD identify the layer that may
decide each question. `TESTING` gives the required witnesses. An existing
source refusal stays with the shared compiler. A CLR constraint on a
valid program needs an evidenced target refusal at a use. Missing support
for a required operation is a compiler defect. A pending case fails the run.

## Low-level design

| Shared subject | What is already known | Where C# acts and what to demonstrate |
| --- | --- | --- |
| Core and Program | Operation, place, reach, effects, live slots, exits and program roots | [1](hld/01-output.md), [3](hld/03-loans-and-releases.md), [4](hld/04-functions.md). Visit each reached operation in order. Honor `completes`, `spares`, per-place checks and `Background`. |
| Source to signatures | Valid names, headers, private members, signatures, origins, capabilities and limits | [1](hld/01-output.md), [6](hld/06-libraries.md), [7](hld/07-command.md). Hand descriptions to the common check. Escape names in C#. Preserve origins and visibility. |
| Functions | Place actions, parameters, receiver, selected overloads, operators, returns and loop destinations | [2](hld/02-values.md), [4](hld/04-functions.md). Test default, rest, mutable and owned arguments, labeled jumps, arithmetic shifts, power and constructors. |
| Ownership | Legal use, persistent storage, transfer, incomplete construction and release facts | [3](hld/03-loans-and-releases.md). Use stable projections and exact end lists. Test partially moved values, updates, failure of cleanup and visible identity. |
| Unions | Closed alternatives, absence, tests, remaining arms and narrowing | [2](hld/02-values.md), [3](hld/03-loans-and-releases.md). Distinguish absence from empty or zero payload. Check lent callable and interface arms and collapsed cases. |
| Generics | Template proofs, claims, defaults, higher-order and associated arguments, static and type arguments, inferred inputs, extents and closed instances | [4](hld/04-functions.md), [6](hld/06-libraries.md). Resolve instance ids once, including operator and interface requirements. Check CLR constraints separately. |
| Closures | Capture places, access, mutation, call target and retention | [4](hld/04-functions.md), [6](hld/06-libraries.md). Preserve a saved callee, exclusive mutation and environment lifetime. Test nested and retained callbacks. |
| Evaluation | Requested expressions, constants, static arguments, proofs and evaluation limits | [2](hld/02-values.md), [4](hld/04-functions.md). Preserve exact bits including sparse fixed arrays. Calls outside required evaluation keep their effects. |
| Failure | Possible failures, handlers, finalizers, continuation and pending result | [3](hld/03-loans-and-releases.md). Test errors observed only through cleanup, discarded returns, capture of message and last release failure. |
| Concurrency | Suspension facts, retention, send and share, background transfer, thread and closing edges | [5](hld/05-tasks-and-threads.md). Check at real waits, cross-thread arrival, reentry, executor propagation, rejected jobs and terminal release. |
| Self-build | Private platform declarations and generational comparison | [8](hld/08-tests.md). Run the catalog, compare three generated projects and verify the standalone backend. |
| Interface | Project, source ids, compiler demand and answer protocol, diagnostics and immutable result | [1](hld/01-output.md), [6](hld/06-libraries.md), [7](hld/07-command.md). Preserve module and package identity, missing answers and UTF-16 source coordinates. |
| Cases | Inputs, outcomes, runner, generated programs and whole-project comparison | [8](hld/08-tests.md). Provide the target adapter. Include every case and the shared comparison logic. |
| Modules | File selection, import names, headers, re-exports, access, reach and package rules | [6](hld/06-libraries.md), [7](hld/07-command.md). Use shared npm discovery and project references for native dependencies, inspect reached native files, check package grouping and output isolation. |
| Descriptions | Declared facts for operations and types, native obligations, omissions and preconditions | [6](hld/06-libraries.md) and [10](hld/10-target-access.md). Check the condition on the selected interface method independently of the implementation. Inspect real metadata. Verify selected overload and assembly, implicit uses, callbacks, spans, options, tuples and records of outputs. |
| Iteration and async | Indexed traversal, sequences, async entry, background transfer and ordinary cursor calls | [4](hld/04-functions.md), [5](hld/05-tasks-and-threads.md). Check early close, step failure, nested tasks and item lifetime. |
| Libraries | `js:`, `node:`, ordinary providers, ambient resolution and export limits | [Libraries](../docs/libraries.md). Compare both scopes, direct and ambient clients, JSON as a package and deliberate platform differences. |
| Arrays | Extents, bounds, growable and fixed storage, parts, exchange, spread and split | [2](hld/02-values.md), [6](hld/06-libraries.md). Test capacity, mixed ownership, bounds and visible array identity. A full native block still needs conversion. |
| Text and collections | Primitive text, Join and scalar traversal | [2](hld/02-values.md) and [4](hld/04-functions.md). Check supplementary scalars and calls into ordinary library bodies. |
| Regular expressions | Literal expansion before publication | [4](hld/04-functions.md). Emit ordinary constants and selected calls. |
| Records and patterns | Canonical fields, declared layouts, `has`, matched arms and written destructuring order | [2](hld/02-values.md), [4](hld/04-functions.md). One closed struct, direct or selected field access, list tails, skipped items, loop patterns and lowered switches. |
| Command | Shared words, fields, report, file ownership and replacement | [7](hld/07-command.md). Check both commands, installed prerequisites, assembly freshness, source-only projects and the printed SDK step. |
| AST | Quotations, typed inspection, splice and required execution | [4](hld/04-functions.md). Check expanded origins and constants. A published `Quoted` is a compiler defect. |
| Code | Checked construction, generated function and origin, bound names | [4](hld/04-functions.md). Use reached closed bodies. Exercise generated JSON readers. No runtime compiler. |
| Native targets | Selection, demand, calls, outside suppliers, placement, lifetime, release, ownership, public names and refusal queries | [1](hld/01-output.md)–[6](hld/06-libraries.md). Validate their use at real native boundaries. No duplicated semantic analysis. |
| Kernels | GPU package import refused during resolution | [9](hld/09-kernels.md). Refuse reached device execution in a published program at the first selected use. |
| [Public contracts](../../shared/test/cases/public-contracts.test.mjs) | Copy requests, projection origins, effects and machine actions | [3](hld/03-loans-and-releases.md), [5a](hld/05a-executor-boundary.md), [11](hld/11-machine.md). Check structural copies, typed orders, executor propagation and storage ends. |
| [Attributes](../../../docs/handbook/compile-time/attributes.md) | The frontend binds the subject and checks marker arguments. | [Part 10](hld/10-target-access.md) maps supported metadata to C# declarations. |
| [Access](../../../docs/handbook/collections/unchecked.md) | Acknowledgement applies to one access. | [Part 10](hld/10-target-access.md) follows the published bound and restores the comparison under `--test`. |
| [SIMD](../../../libs/packages/simd/design/LLD.md) | Vector and mask operations preserve lane order. | [Part 10](hld/10-target-access.md) defines storage and CPU operations for closed shapes. |
| [Memory](../../../libs/packages/memory/design/LLD.md) | Unfilled storage and raw addresses have separate contracts. | [Part 10](hld/10-target-access.md) requires native storage and an allocator that outlives its users. |

## Shared decisions

* The array model requires the right length, identity, retention and
  visible mutations. For a by-value conversion to a CLR array copy the
  live elements even when the native list is full. Use a handle for a
  retained foreign identity and a span for a synchronous borrow.
* Growth beyond a `uint32` count exhausts storage and ends the program.
  Exempt one public entry file per library module from the 20-unit count.
* The module contract puts local C# files in the same SDK project as the generated sources. The command reads
  metadata and reports missing or stale builds with the exact remedy.
* The external contract requires agreement with platform overload selection. A metadata
  reader without the SDK compiler in the checking process needs an exact
  supported subset and separate validation against the SDK. Do not guess
  at a binding the metadata cannot establish.
* The iteration contract specifies immediate close on C#, Mojo and Rust. See the
  [decision record](../docs/decisions.md) for project rules and release checks.

## Calling a Tsonic library from C#

[Part 1](hld/01-output.md#public-clr-signatures-for-030) defines the public
forms. A limitation here does not restrict a call between Tsonic functions.

| Boundary | Reason and usable alternative |
| --- | --- |
| Direct class with a drop hook or private field in its owned contents, no loans or finish obligations | The sealed handle owns one native value. Dispose it or transfer it. There is no finalizer to run a forgotten hook. |
| Nested owner, mandatory completion, loan in a handle | Copying duplicates a duty or outlives its source. Pass a separate handle, use a data snapshot or finish in a Tsonic wrapper. |
| Native provider type | The provider controls its representation. Keep it behind a function that returns ordinary data. |
| Recursive data, borrowed fields, mutable results | A copied CLR record cannot preserve recursive layout or a loan. Use IDs for links, pass fields separately and return owned values. A copied scalar read field is output only. |
| Slice result or bare absence | Return owned data or an optional value of a stated type. |
| A library class | Use its closed fields, lifetime and identity under the same rules as a user class. |
| Task or cursor input | Await the task or materialize the sequence as an array first. |
| Function or interface outside the supported delegate inputs | Dispatch or capture ownership stays in Tsonic. Return data or take an immediate callback. |
