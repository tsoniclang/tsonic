# Rust and the shared specification

This table maps the [shared specification](https://github.com/tsoniclang/tsonic/tree/main/spec/current)
to the [target design](HLD.md). The backend is under development and
is outside the 0.3.0 npm release. Each row describes a requirement.
Shared language checks apply to all targets. A native operation also
needs a provider for the selected target. A design entry alone does
not establish that an operation is available.

## Boundaries

The language and the high-level design define observable behavior.
The shared compiler selects declarations and types, verifies the program
and closes instances. Rust uses the published facts. Native capabilities,
valid links and representation limits are the backend’s concerns.
When a shared rule rejects a use, keep its finding. Do not turn it into a
Rust diagnostic. A valid program outside the platform's capabilities
needs a precise [refusal](HLD.md#5-limits-and-refusals).

The shared chapters on [values](https://github.com/tsoniclang/tsonic/blob/gpu/spec/current/VALUES.md),
[generics](https://github.com/tsoniclang/tsonic/blob/gpu/spec/current/GENERICS.md),
[ownership](https://github.com/tsoniclang/tsonic/blob/gpu/spec/current/OWNERSHIP.md),
[resources](https://github.com/tsoniclang/tsonic/blob/gpu/spec/current/RESOURCES.md)
and [native boundaries](https://github.com/tsoniclang/tsonic/blob/gpu/spec/current/BOUNDARIES.md)
apply together. The testing obligations include both positive executions
and deliberately rejected programs. Use the shared study for background.
A measured prototype cannot override a rule.

## Low-level design

The first column uses the numbers of the shared LLD. Rust numbers
refer to the following files.

| Part | Rust design |
| --- | --- |
| 1 | [Output, naming, selection and files](lld/01-output.md) |
| 2 | [Values and representations](lld/02-values.md) |
| 3 | [Loans and releases](lld/03-loans-and-releases.md) |
| 4 | [Operations, functions and control](lld/04-functions.md) |
| 5 | [Suspension, tasks and threads](lld/05-tasks-and-threads.md) |
| 6 | [Descriptions and native calls](lld/06-libraries.md) |
| 7 | [Command and packages](lld/07-command.md) |
| 8 | [Tests and evidence](lld/08-tests.md) |
| 9 | [Device kernels](lld/09-kernels.md) |

| Shared part | What the shared compiler settles | Rust owner and required outcome |
| --- | --- | --- |
| 00 Program | Entries, instances, operation order, exits, storage, effects, reached bodies and source sites. | 1 §§3,8, 3 §§6–8 and 4 §§2,4. Follow the selected edge and release list. Evaluate every operand once. |
| 01 Source to signatures | Tokens, names, imports, aliases, headers, fields, visibility, claims, constructors, method families, type domains and allowed decorators. | 1 §§5–6 and 2 §3. Name each resolved declaration once. Use actual layout and field names. Preserve reference identity even for empty objects. |
| 02 Functions | Expected types, argument matching, receivers, rest, defaults, calls, overloads, operators, results and failure. | 4 §§2–5,12. Emit the selected signature, value and operation. Keep conditional evaluation and short-circuit order. Preserve `void`, `never` and ordinary result types in their selected forms. |
| 03 Ownership | Access to places, origins, loans, last uses, disjointness, copy permissions, partial moves, construction, replacement and release obligations. | 2 §§3,10 and 3 §§2–10. Use the verified access through each projection. Track holes and conditional ownership. A borrowed place remains valid through its last cleanup use. |
| 04 Unions | Canonical arms, absence, narrowing, type tests and operations common to several arms. | 2 §4 and 3 §4. Use `Option`, enums and the corresponding borrowed forms. Keep active-arm identity through tests, writes and widening. |
| 05 Generics | Infer types and defaults, solve bounds and claims, expand packs, apply constructors and aliases, close type, static and quotation arguments, limit demand. | 4 §3. Emit each reached closed application and its constants. Only a native call may need additional Rust trait evidence. A missing witness gives RUST_LINK. |
| 06 Closures | Capture modes and acquisition order, mutations, escape and call effects. | 4 §§6–7 and 3 §§7–9. Use the selected environment, dispatch table or trait object. End owned captures in reverse acquisition order. Device function inputs use 9 §3. |
| 07 Evaluation | Constants, required static expressions, compile-time functions, valid values and limits. | 2 §11 and 4 §3. Use computed values. No native evaluation of a source expression at compile time. Ordinary function calls stay at runtime. |
| 08 Failure | Throw, handlers, finalizers, faults, non-returning operations and cleanup-only failures. | 3 §§7–8 and 4 §11. Use `Result`, preserve the exit through finalizers and release an abandoned result. Finish cleanup even if another error replaces the first. |
| 09 Concurrency | Task use, thread obligations, loans over suspension, closing edges, background statements, guards, sendability and sharing. | 2 §9 and 5 §§2–11. Pin frames, use the loop of the executing thread, close at the suspension and drain background work on normal exit. Native thread creation stays outside the language. |
| 10 Self build | Common generation and comparison rules, examples and coverage. | 7 §6 and 8 §§2,9. Build the command from the shared sources and compare successive output generations. Measure memory on the full build. |
| 11 Interface | Program construction, reporting declarations, findings and a successful checked program. | 1 §§2–3, 6 §11 and 7 §4. Use the public command boundary, with the documented shared core rows inside the backend. Never change the checked input on a retry. |
| 12 Cases | Corpus, generated sets, expected results, traces, refusal rules and whole packages. | 8 §§2–4,10. Emit every accepted entry, build and run calls and compare one common answer. Keep closing and native quirks in Rust tests. |
| 13 Modules | Discovery, target selection, package ownership, internal and ambient access, paths, re-exports, module identity and form checks. | 1 §§6,8–9 and 7 §§2–4. Ask Cargo about direct installed dependencies. Key modules by package instance. Use the logical output path and actual source site. No provider fallback after resolution. |
| 14 Descriptions | Declared effects, modes, callback paths through arguments and results, ownership, acknowledgement and native obligations. | 6 §§3–9. Consume named links, facts and native files. Preserve the condition on the selected interface method even if its implementation has none. An unsupported declaration retains its reason. LINK10 belongs to the shared use check. Missing, repeated or incompatible Rust links give RUST_LINK. |
| 15 Iteration and async | Iterators, async functions and methods, generators, delegation, background tasks, entry rules and opaque values. | 4 §9, 5 §§3–11 and 6 §10. Advance and close the correct source, including delegated sequences. Preserve the distinction between absent `Unknown` and outer absence. |
| 16 Libraries | Ambient names and common module contracts. | 6–7 and [libraries](../libraries.md). Resolve `js:`, `node:`, JSON and GPU through installed packages. Library rounding belongs there. No reserved path for a backend shortcut. |
| 17 Arrays | Extents, index proofs, checked access, spread, parts, splitting, exchange and structural changes. | 2 §§5–6 and 3 §6. Preserve the base, index and associated `Bound` identity, check before address formation, keep disjoint slice ranges and honor total requested capacity. |
| 18 Text and maps | Unicode, positions, number text, templates, key types, entry order, lookup and release. | 2 §§7–8. Use UTF-8, UTF-16 conversions at explicit boundaries and checked equal text for positions. Preserve insertion order, a single search per find and value-before-key cleanup. |
| 19 Regular expressions | Pattern grammar, literals, flags, captures, matches and replacement. | 4 §13. Use the shared reader for runtime construction and the UTF-8 matcher for search. Verify zero-length progress, invalid groups and Unicode tables. |
| 20 Records and patterns | Record layout, destructuring, rest, ordering, transfers and partial values. | 2 §3, 3 §6 and 4 §10. Compute expressions in source order before placing values in layout order. Move each selected part once and release the remaining parts. |
| 21 Command | Options, project creation, settings, source discovery, path checks, writes, diagnostics and exit codes. | 7 §§2–7. Same selection and inspection in check and build. Only the common writer installs output. Cargo builds the application separately. |
| 22 AST | Compile-time reflection, quotation identity, references and use restrictions. | 4 §3. AST values and quotation parameters never cross the runtime boundary. Emit resulting constants and remaining arguments in order. |
| 23 Code | Parse, scope, check, type references, identity, generated function and source location. | 1 §6 and 4 §3. Use that ordinary instance. No Rust parser for Tsonic, runtime compiler or interpretation. |
| 24 Native targets | Reach, caller and escape proofs, task makers, live slots, shared owners, cleanup, Unicode, interface requirements, supply and refusal shape. | 1 §§3,7–8 and 3 §§5–9. Preserve facts in layouts and access paths. Use one link per external id and the first refusal at the responsible site. |
| 25 Kernels | Admissibility, concrete function environments, guards, device instances, storage accesses and barrier uniformity. | 9 §§3–8. Emit selected variants, check actual aliases, limits and features before work, and report a device fault at a covering wait. Preserve KERNEL01–06. Use RUST_KERNEL for a proven provider limit. |
| [26 WGSL](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/26-wgsl.md) | Optional translation for the C# and Rust designs. | [Part 9](lld/09-kernels.md) supplies the provider profile and validates the resulting shader. Translation is planned. |
| [27 Attributes](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/27-attributes.md) | Checked attributes belong to source declarations and imported item identities. | 2 Target access. Bind in the reader, select by origin and emit Rust attributes. RUST_ATTRIBUTE names the unsupported request at the marker. |
| [28 Access](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/28-access.md) | Bound.check(test) chooses the comparison at a single acknowledged projection. | 2 Target access. Preserve the address and the checked failure path for test output. |
| [29 SIMD](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/29-simd.md) | Shared vector and mask package, contiguous lane order and scalar arithmetic semantics. | 2 Target access. Rust owns packed storage and primitive operations. |
| [30 Memory](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/target-access/30-memory.md) | Plain unfilled storage, pointers and selected allocators via library contracts. | 2 Target access. Use the storage and pointer providers selected for Rust. |

## Cross-cutting checks

- A source `unsafe` acknowledges exactly the operation permitted by the
  shared checks. It cannot establish a lifetime, initialize storage,
  transfer a resource, permit a different callback effect or remove an
  unrelated check. Rust `unsafe` in generated internals is a separate
  implementation responsibility. Test both sides of each boundary.
- A library without reachable exports still receives source checking.
  Do not invent an entry to force native emission. A wrong installed
  package, an unsupported declaration, a platform refusal and an internal
  defect have different owners. Retain the first responsible site.
- The [work plan](../work.md) gives the test order and dependencies.
  The [decision record](../decisions.md) distinguishes approval from
  proposals. Resolve open contracts before accepting the affected slice.
