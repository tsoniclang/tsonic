# Rust and the shared specification

This table maps the [shared specification](https://github.com/tsoniclang/tsonic/tree/main/compilers/shared/design)
to the [target design](HLD.md).
Each row describes a Rust requirement.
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

The shared chapters on [values](https://github.com/tsoniclang/tsonic/blob/main/docs/language/VALUES.md),
[generics](https://github.com/tsoniclang/tsonic/blob/main/docs/language/GENERICS.md),
[ownership](https://github.com/tsoniclang/tsonic/blob/main/docs/language/OWNERSHIP.md),
[resources](https://github.com/tsoniclang/tsonic/blob/main/docs/language/RESOURCES.md)
and [native boundaries](https://github.com/tsoniclang/tsonic/blob/main/docs/language/BOUNDARIES.md)
apply together. The testing obligations include both positive executions
and deliberately rejected programs. Use the shared study for background.
A measured prototype cannot override a rule.

## Rust design

The [signature tree](lld/src) is the low-level design. The chapters below describe the native contract. Use [the writer](hld/writer.md), [answers](hld/body-answers.md), [output examples](hld/body-readings.md) and [file changes](hld/files.md) together with the [common outline](../../shared/design/hld/writers.md#common-writer-outline).

The first column uses the numbers of the shared LLD. Rust numbers
refer to the following files.

| Part | Rust design |
| --- | --- |
| 1 | [Output](hld/01-output.md) |
| 2 | [Values](hld/02-values.md) |
| 3 | [Loans and releases](hld/03-loans-and-releases.md) |
| 4 | [Functions](hld/04-functions.md) |
| 5 | [Tasks, sequences and threads](hld/05-tasks-and-threads.md) |
| 6 | [Libraries](hld/06-libraries.md) |
| 7 | [Command](hld/07-command.md) |
| 8 | [Tests](hld/08-tests.md) |
| 9 | [GPU support](hld/09-kernels.md) |
| 6A | [Foreign calls](hld/06a-foreign-calls.md) |
| 6B | [Native bindings](hld/06b-runtime-roles.md) |
| 6C | [Crate declarations](hld/06c-rustdoc.md) |
| 10 | [Machine operations and driver](hld/10-machine.md) |

| Shared subject | What the shared compiler settles | Rust owner and required outcome |
| --- | --- | --- |
| Program | Entries, instances, operation order, exits, storage, effects, reached bodies and source sites. | 1 §§3,8, 3 §§6–8 and 4 §§2,4. Follow the selected edge and release list. Evaluate every operand once. |
| Source to signatures | Tokens, names, imports, aliases, headers, fields, visibility, claims, constructors, method families, type domains and allowed decorators. | 1 §§5–6 and 2 §3. Name each resolved declaration once. Use actual layout and field names. Preserve reference identity even for empty objects. |
| Functions | Expected types, argument matching, receivers, rest, defaults, calls, overloads, operators, results and failure. | 4 §§2–5,12. Emit the selected signature, value and operation. Keep conditional evaluation and short-circuit order. Preserve `void`, `never` and ordinary result types in their selected forms. |
| Ownership | Access to places, origins, loans, last uses, disjointness, copy permissions, partial moves, construction, replacement and release obligations. | 2 §§3,10 and 3 §§2–10. Use the verified access through each projection. Track holes and conditional ownership. A borrowed place remains valid through its last cleanup use. |
| Unions | Canonical arms, absence, narrowing, type tests and operations common to several arms. | 2 §4 and 3 §4. Use `Option`, enums and the corresponding borrowed forms. Keep active-arm identity through tests, writes and widening. |
| Generics | Infer types and defaults, solve bounds and claims, expand packs, apply constructors and aliases, close type, static and quotation arguments, limit demand. | 4 §3. Emit each reached closed application and its constants. Only a native call may need additional Rust trait evidence. A missing witness gives RUST_LINK. |
| Closures | Capture modes and acquisition order, mutations, escape and call effects. | 4 §§6–7 and 3 §§7–9. Use the selected environment, dispatch table or trait object. End owned captures in reverse acquisition order. |
| Evaluation | Constants, required static expressions, compile-time functions, valid values and limits. | 2 §11 and 4 §3. Use computed values. No native evaluation of a source expression at compile time. Ordinary function calls stay at runtime. |
| Failure | Throw, handlers, finalizers, faults, non-returning operations and cleanup-only failures. | 3 §§7–8 and 4 §11. Use `Result`, preserve the exit through finalizers and release an abandoned result. Finish cleanup even if another error replaces the first. |
| Concurrency | Task delivery, thread rights, excluded suspensions and cleanup. | 5 and 10 §2. Keep the caller executor, publish once and revoke before close. |
| Self build | Common generation and comparison rules, examples and coverage. | 7 §6 and 8 §§2,9. Build the command from the shared sources and compare successive output generations. Measure memory on the full build. |
| Interface | Program construction, reporting declarations, findings and a successful checked program. | 1 §§2–3, 6 §11 and 7 §4. Use the public command boundary, with the documented shared core rows inside the backend. Never change the checked input on a retry. |
| Cases | Corpus, generated sets, expected results, traces, refusal rules and whole packages. | 8 §§2–4,10. Emit every accepted entry, build and run calls and compare one common answer. Keep closing and native quirks in Rust tests. |
| Modules | Discovery, target selection, package ownership, internal access and automatic imports, paths, re-exports, module identity and form checks. | 1 §§6,8–9 and 7 §§2–4. Ask Cargo about direct installed dependencies. Key modules by package instance. Use the logical output path and actual source site. No provider fallback after resolution. |
| Descriptions | Declared effects, modes, callback paths through arguments and results, ownership, acknowledgement and native obligations. | 6 §§3–9. Consume named links, facts and native files. Preserve the condition on the selected interface method even if its implementation has none. An unsupported declaration retains its reason. LINK10 belongs to the shared use check. Missing, repeated or incompatible Rust links give RUST_LINK. |
| Iteration and async | Iterators, async functions and methods, generators, delegation, background tasks, entry rules and opaque values. | 4 §9, 5 §§3–11 and 6 §10. Advance and close the correct source, including delegated sequences. Preserve the distinction between absent `Unknown` and outer absence. |
| Libraries | Package resolution and common declarations. | 6 and 7 §10. Bind actual installed sources by instance. |
| Arrays | Extents, index proofs, checked access, spread, parts, splitting, exchange and structural changes. | 2 §§5–6 and 3 §6. Preserve the base, index and associated `Bound` identity, check before address formation, keep disjoint slice ranges and honor total requested capacity. |
| Text and collections | Text order, joins and checked library bodies. | 2 §§7–8 and 4 §9. Preserve scalar boundaries, carried origins, order and ordinary calls. |
| Slash expressions | Select the package factory and evaluate the expression. | 2 §11 and 4 §13. Emit its constant data and the selected calls. |
| Records and patterns | Record layout, destructuring, rest, ordering, transfers and partial values. | 2 §3, 3 §6 and 4 §10. Compute expressions in source order before placing values in layout order. Move each selected part once and release the remaining parts. |
| Command | Options, project creation, settings, source discovery, path checks, writes, diagnostics and exit codes. | 7 §§2–7. Same selection and inspection in check and build. Only the common writer installs output. Cargo builds the application separately. |
| AST | Compile-time reflection, quotation identity, references and use restrictions. | 4 §3. AST values and quotation parameters never cross the runtime boundary. Emit resulting constants and remaining arguments in order. |
| Code | Parse, scope, check, type references, identity, generated function and source location. | 1 §6 and 4 §3. Use that ordinary instance. No Rust parser for Tsonic, runtime compiler or interpretation. |
| Native targets | Reach, storage, crossing, effects, demand and supply. | 1 §§3,8 and 10 §2. Use one selection including its driver, clone calls and element ends. |
| Kernels | GPU support | [9](hld/09-kernels.md). Rust refuses the GPU package at compile time. |
| [Public contracts](../../shared/test/cases/public-contracts.test.mjs) | Carriers, static orders, copied views, projected methods and iteration. | 2 §§8–10, 4 §3 and 10 §§1,4–5. Inspect generated methods, typed actions and negative raw boundaries. |
| [Attributes](../../../docs/handbook/compile-time/attributes.md) | Checked attributes belong to source declarations and imported item identities. | 2 Target access. Bind in the reader, select by origin and emit Rust attributes. RUST_ATTRIBUTE names the unsupported request at the marker. |
| [Access](../../../docs/handbook/collections/unchecked.md) | The typed access carries the test policy of the single acknowledged projection. | 2 Target access. Preserve the address and the checked failure path for test output. |
| [SIMD](../../../libs/packages/simd/design/LLD.md) | Shared vector and mask package, contiguous lane order and scalar arithmetic semantics. | 2 Target access. Rust owns packed storage and primitive operations. |
| [Memory](../../../libs/packages/memory/design/LLD.md) | Plain unfilled storage, pointers and selected allocators via library contracts. | 2 Target access. Use the storage and pointer providers selected for Rust. |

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
