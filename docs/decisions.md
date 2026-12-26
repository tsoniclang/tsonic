# Rust design decisions

The date is the day the rule was recorded for this design. Linked
sections own the details. A new decision changes its section first.
The [coverage table](design/coverage.md) maps the complete set of
shared LLD chapters to those sections.

## Agreed rules

| Date | Rule | Design |
| --- | --- | --- |
| 2026-12-26 | Use native Rust constructs whenever they meet the contract. Justify each runtime substitute. No JavaScript compatibility layer. | [HLD §§1–4](design/HLD.md) |
| 2026-12-26 | Expose an unavoidable platform limitation as a precise refusal where detectable. Document unavoidable runtime differences. Keep language guarantees intact. | [HLD §5](design/HLD.md#5-limits-and-refusals), [libraries](libraries.md) |
| 2026-12-26 | Keep the common backend outline and names, with a reason for each departure. Use at most 600 lines per file and 20 direct units per folder, including tests. | [HLD §2](design/HLD.md#2-from-program-to-the-native-program), [1 §§1–2](design/lld/01-output.md), [8 §5](design/lld/08-tests.md#5-structure) |
| 2026-12-26 | Each common case has a single expected outcome across targets. Native quirks, exact closing traces and native memory evidence belong in target tests. | [8 §§3–4,10](design/lld/08-tests.md) |
| 2026-12-26 | Preserve native numeric behavior where permitted. Implement the specified number text at every width. The common libraries own their rounding decisions. | [2 §7](design/lld/02-values.md#7-text-and-positions), [4 §12](design/lld/04-functions.md#12-numbers), [libraries §8](libraries.md#8-common-library-contracts) |
| 2026-12-26 | A required compile-time argument or extent accepts any computable expression of the permitted type. A fitting integer need not have a particular source width. Ordinary calls remain runtime calls. Conditional literals receive context or the numeric peer type. | [HLD §1](design/HLD.md#1-task), [4 §3](design/lld/04-functions.md#3-instances) |
| 2026-12-26 | Use native Rust async and futures. Start an async task immediately. An awaited task can give another task or a value with an ordinary method named `then`. | [5 §§2–4](design/lld/05-tasks-and-threads.md) |
| 2026-12-26 | A standalone call returning an owned task starts background work. The thread takes it without outstanding dependencies on borrowed locals. Release its result and deliver uncaught errors to the hook, otherwise status 1 at program level. | [5 §§3,11](design/lld/05-tasks-and-threads.md) |
| 2026-12-26 | Closing an unawaited owned task or sequence is immediate. Resume the innermost suspension with the closing mark, bypass surrounding catches and run applicable finalizers. | [3 §§7–8](design/lld/03-loans-and-releases.md), [5 §6](design/lld/05-tasks-and-threads.md#6-closing) |
| 2026-12-26 | Drain background work after normal entry, worker or thread completion. On failure close remaining work. An explicit process exit ends immediately. | [5 §§5,10–11](design/lld/05-tasks-and-threads.md) |
| 2026-12-26 | Kernel legality and specialization belong to the shared compiler. Use an ordinary function with its position input, checked access by default and local acknowledgement only. A device fault is observed at a wait. | [9 §§2–6](design/lld/09-kernels.md) |
| 2026-12-26 | `float16` and `bfloat16` are separate language numbers. `Plain` states storage eligibility. Silent copying requires its own capability. | [2 §2](design/lld/02-values.md#2-the-form-of-each-type), [9 §5](design/lld/09-kernels.md#5-storage) |
| 2026-12-26 | Preserve the check attached to each element projection. After a failed device check keep execution convergent and isolate any invalid loan in zeroed scratch. | [3 §5](design/lld/03-loans-and-releases.md#5-rules-for-loans), [9 §6](design/lld/09-kernels.md#6-device-execution-and-failure) |
| 2026-12-26 | The shared GPU package owns core, math and algorithms. This wave includes shared GPU rules, Mojo execution and JavaScript host support. Rust includes a design only. Defer hardware matrix units. | [9 §§1,7–8](design/lld/09-kernels.md), [libraries §8](libraries.md#8-common-library-contracts), [work §2](work.md#2-slices) |
| 2026-12-26 | Install the shared npm launcher and the Rust backend separately. Select exact native binary packages by host, without a download script. Cargo remains the application builder and source package manager. | [7, Distribution](design/lld/07-command.md#distribution) |
| 2026-12-26 | Start with Linux x64 on glibc and Apple silicon macOS. No Intel Mac binary. Linux ARM64 follows as a separate row of the shared host table. | [7, Distribution](design/lld/07-command.md#distribution), [work §6](work.md#6-risks) |
| 2026-12-26 | Both commands acquire missing or stale crate and reached native signatures automatically through Rustdoc. Use locked offline inputs and `target/tsonic/read`. Warn about build scripts and macros. No project compilation or separate preparation step. | [6 §3](design/lld/06-libraries.md#3-reading), [7 §4](design/lld/07-command.md#4-check-and-build) |
| 2026-12-26 | Keep source settings, file names, output and codes aligned with the handbook. Examples and comparisons must distinguish plans from executed evidence. | [1 §9](design/lld/01-output.md#9-files-of-a-build), [7](design/lld/07-command.md), [8 §9](design/lld/08-tests.md#9-handbook-examples) |
| 2026-12-26 | Complete design and documentation before dependent code, work in slices and run checks after substantial changes. This round ends with the documents. | [work §§1–2](work.md), [HLD §6](design/HLD.md#6-state) |
| 2026-12-26 | Separate portable and thin library assignments from work on lifetime, waiting, native state and protocol behavior. Include declaration, platform operations, cases and example for each easy assignment. | [work §9](work.md#9-assignments-for-library-and-test-work) |

## Coordination across targets

| Date | Rule | Design |
| --- | --- | --- |
| 2026-12-26 | Use `exports` in the output manifest. Keep the Rust selection diagnostic family RUST_EXPORT. | [7 §§2,5](design/lld/07-command.md) |
| 2026-12-26 | Keep Rustdoc and the .NET native project build under the same inspection rule. Neither runs the generated application compiler. Platform tools and caches remain separate. | [6 §3](design/lld/06-libraries.md#3-reading), [7 §4](design/lld/07-command.md#4-check-and-build) |
| 2026-12-26 | Compare the Rust column with the other targets during documentation. Leave cross-target implementation review and product changes for separate assignments. | [HLD §2](design/HLD.md#2-from-program-to-the-native-program), [work §7](work.md#7-shared-specification) |

## Implementation decisions

| Date | Rule | Design |
| --- | --- | --- |
| 2026-12-26 | Use wgpu and WGSL first for Rust on both hosts. Require a faithful native route for cross-group synchronization and the language's floating guarantees before declaring full support. Preserve RUST_KERNEL at a proven platform limit. | [9 §§6–8](design/lld/09-kernels.md) |
| 2026-12-26 | End the process as exhausted storage on growth past a representable `uint32` count. Native containers can exceed that range. A wrapping count would invalidate checked access. | [2 §6](design/lld/02-values.md#6-lists-and-slices) |
| 2026-12-26 | Exclude one public entry file per library module from the 20-unit count. Preserve the public spellings on every target. | [libraries §2](libraries.md#2-the-crate-of-a-library) |
| 2026-12-26 | Check toolchain and Rustdoc versions, native library choices and host availability against the first working builds. No prototype proves coverage on both hosts. | [HLD §§1,5](design/HLD.md), [libraries §4](libraries.md#4-what-stands-behind-the-native-part) |
| 2026-12-26 | Promise<T> means Task<T> at every use. | [5](design/lld/05-tasks-and-threads.md) |
