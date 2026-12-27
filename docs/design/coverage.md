# C# and the shared specification

This table maps the [shared specification](https://github.com/tsoniclang/tsonic/tree/main/spec/current)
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

| Shared part | What is already known | Where C# acts and what to demonstrate |
| --- | --- | --- |
| 00 Core and Program | Operation, place, reach, effects, live slots, exits and program roots | [1](lld/01-output.md), [3](lld/03-loans-and-releases.md), [4](lld/04-functions.md). Visit each reached operation in order. Honor `completes`, `spares`, per-place checks and `Background`. |
| 01 Source to signatures | Valid names, headers, private members, signatures, origins, capabilities and limits | [1](lld/01-output.md), [6](lld/06-libraries.md), [7](lld/07-command.md). Hand descriptions to the common check. Escape names in C#. Preserve origins and visibility. |
| 02 Functions | Place actions, parameters, receiver, selected overloads, operators, returns and loop destinations | [2](lld/02-values.md), [4](lld/04-functions.md). Test default, rest, mutable and owned arguments, labeled jumps, arithmetic shifts, power and constructors. |
| 03 Ownership | Legal use, persistent storage, transfer, incomplete construction and release facts | [3](lld/03-loans-and-releases.md). Use stable projections and exact end lists. Test partially moved values, updates, failure of cleanup and visible identity. |
| 04 Unions | Closed alternatives, absence, tests, remaining arms and narrowing | [2](lld/02-values.md), [3](lld/03-loans-and-releases.md). Distinguish absence from empty or zero payload. Check lent callable and interface arms and collapsed cases. |
| 05 Generics | Template proofs, claims, defaults, higher-order and associated arguments, static and type arguments, inferred inputs, extents and closed instances | [4](lld/04-functions.md), [6](lld/06-libraries.md). Resolve instance ids once, including operator and interface requirements. Check CLR constraints separately. |
| 06 Closures | Capture places, access, mutation, call target and retention | [4](lld/04-functions.md), [6](lld/06-libraries.md). Preserve a saved callee, exclusive mutation and environment lifetime. Test nested and retained callbacks. |
| 07 Evaluation | Requested expressions, constants, static arguments, proofs and evaluation limits | [2](lld/02-values.md), [4](lld/04-functions.md). Preserve exact bits including sparse fixed arrays. Calls outside required evaluation keep their effects. |
| 08 Failure | Possible failures, handlers, finalizers, continuation and pending result | [3](lld/03-loans-and-releases.md). Test errors observed only through cleanup, discarded returns, capture of message and last release failure. |
| 09 Concurrency | Suspension facts, retention, send and share, background transfer, thread and closing edges | [5](lld/05-tasks-and-threads.md). Check at real waits, cross-thread arrival, reentry, weak upgrade and terminal release. |
| 10 Self-build | Private platform declarations and generational comparison | [8](lld/08-tests.md). Run the catalog, compare three generated projects and verify the standalone backend. |
| 11 Interface | Project, source ids, compiler demand and answer protocol, diagnostics and immutable result | [1](lld/01-output.md), [6](lld/06-libraries.md), [7](lld/07-command.md). Preserve module and package identity, missing answers and UTF-16 source coordinates. |
| 12 Cases | Inputs, outcomes, runner, generated programs and whole-project comparison | [8](lld/08-tests.md). Provide the target adapter. Include every case and the shared comparison logic. |
| 13 Modules | File selection, import names, headers, re-exports, access, reach and package rules | [6](lld/06-libraries.md), [7](lld/07-command.md). Use shared npm discovery and project references for native dependencies, inspect reached native files, check package grouping and output isolation. |
| 14 Descriptions | Declared facts for operations and types, native obligations, omissions and preconditions | [6](lld/06-libraries.md) and [10](lld/10-target-access.md). Check the condition on the selected interface method independently of the implementation. Inspect real metadata. Verify selected overload and assembly, implicit uses, callbacks, spans, options, tuples and records of outputs. |
| 15 Iteration and async | `Indexed`, sequences, async entry and arrows, background statements, `Unknown` and error text | [4](lld/04-functions.md), [5](lld/05-tasks-and-threads.md), [6](lld/06-libraries.md). Check close before first use, step failure, nested tasks and exact unboxing. |
| 16 Libraries | `js:`, `node:`, ordinary providers, ambient resolution and export limits | [Libraries](../libraries.md). Compare both scopes, direct and ambient clients, JSON as a package and deliberate platform differences. |
| 17 Arrays | Extents, `Index`, growable and fixed storage, parts, exchange, spread and split | [2](lld/02-values.md), [6](lld/06-libraries.md). Test capacity, mixed ownership, bounds and visible array identity. A full native block still needs conversion. |
| 18 Text and maps | Unicode, positions, number formatting, parsing, key types, absence and collection order | [2](lld/02-values.md). Check supplementary characters, joining, changed order after reinsertion and absence versus stored null. |
| 19 Regular expressions | Valid grammar, flags and match contract | [4](lld/04-functions.md). Shared reader, platform matcher and independent corpus, including lookbehind, zero width and capture reset. |
| 20 Records and patterns | Canonical fields, declared layouts, `has`, matched arms and written destructuring order | [2](lld/02-values.md), [4](lld/04-functions.md). One closed struct, direct or selected field access, list tails, skipped items, loop patterns and lowered switches. |
| 21 Command | Shared words, fields, report, file ownership and replacement | [7](lld/07-command.md). Check both commands, installed prerequisites, assembly freshness, source-only projects and the printed SDK step. |
| 22 AST | Quotations, typed inspection, splice and required execution | [4](lld/04-functions.md). Check expanded origins and constants. A published `Quoted` is a compiler defect. |
| 23 Code | Checked construction, generated function and origin, bound names | [4](lld/04-functions.md). Use reached closed bodies. Exercise generated JSON readers. No runtime compiler. |
| 24 Native targets | Selection, demand, calls, outside suppliers, placement, lifetime, release, ownership, public names and refusal queries | [1](lld/01-output.md)–[6](lld/06-libraries.md). Validate their use at real native boundaries. No duplicated semantic analysis. |
| 25 Kernels | GPU package import refused during resolution | [9](lld/09-kernels.md). Refuse reached device execution in a published program at the first selected use. |
| [27 Attributes](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/27-attributes.md) | The frontend binds the subject and checks marker arguments. | [Part 10](lld/10-target-access.md) maps supported metadata to C# declarations. |
| [28 Access](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/28-access.md) | Acknowledgement applies to one access. | [Part 10](lld/10-target-access.md) follows the published bound and restores the comparison under `--test`. |
| [29 SIMD](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/29-simd.md) | Vector and mask operations preserve lane order. | [Part 10](lld/10-target-access.md) defines storage and CPU operations for closed shapes. |
| [30 Memory](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/30-memory.md) | Unfilled storage and raw addresses have separate contracts. | [Part 10](lld/10-target-access.md) requires native storage and an allocator that outlives its users. |

## Shared decisions

* Shared part 17 §5 requires the right length, identity, retention and
  visible mutations. For a by-value conversion to a CLR array copy the
  live elements even when the native list is full. Use a handle for a
  retained foreign identity and a span for a synchronous borrow.
* Growth beyond a `uint32` count exhausts storage and ends the program.
  Exempt one public entry file per library module from the 20-unit count.
* Part 13 puts local C# files in the same SDK project as the generated sources. The command reads
  metadata and reports missing or stale builds with the exact remedy.
* Part 14 requires agreement with platform overload selection. A metadata
  reader without the SDK compiler in the checking process needs an exact
  supported subset and separate validation against the SDK. Do not guess
  at a binding the metadata cannot establish.
* Shared part 15 specifies immediate close on C#, Mojo and Rust. See the
  [decision record](../decisions.md) for project rules and release checks.

## Calling a Tsonic library from C#

[Part 1](lld/01-output.md#public-clr-signatures-for-030) defines the public
forms. A limitation here does not restrict a call between Tsonic functions.

| Boundary | Reason and usable alternative |
| --- | --- |
| Direct class with a drop hook or private field in its owned contents, no loans or finish obligations | The sealed handle owns one native value. Dispose it or transfer it. There is no finalizer to run a forgotten hook. |
| Nested owner, mandatory completion, loan in a handle | Copying duplicates a duty or outlives its source. Pass a separate handle, use a data snapshot or finish in a Tsonic wrapper. |
| Native provider type | The provider controls its representation. Keep it behind a function that returns ordinary data. |
| Recursive data, borrowed fields, mutable results | A copied CLR record cannot preserve recursive layout or a loan. Use IDs for links, pass fields separately and return owned values. A copied scalar read field is output only. |
| Slice result, text position, pattern or match | Return an owned list, scalar offset, pattern text or captured text. |
| Shared or weak owner, atomic or mutex | Keep synchronization and reference counts in Tsonic. Export operations on a handle. |
| Task or cursor input | Await the task or materialize the sequence as an array first. |
| Function or interface outside the supported delegate inputs | Dispatch or capture ownership stays in Tsonic. Return data or take an immediate callback. |
