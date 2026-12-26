# Rust design decisions

The [coverage table](design/coverage.md) maps shared rules to the target design.
These requirements describe a backend under development.

## Agreed rules

| Rule | Design |
| --- | --- |
| Use native Rust constructs whenever they meet the contract. Justify each runtime substitute. No JavaScript compatibility layer. | [HLD §§1–4](design/HLD.md) |
| Expose an unavoidable platform limitation as a precise refusal where detectable. Document unavoidable runtime differences. Keep language guarantees intact. | [HLD §5](design/HLD.md#5-limits-and-refusals), [libraries](libraries.md) |
| Keep the common backend outline and names, with a reason for each departure. Use at most 600 lines per file and 20 direct units per folder, including tests. | [HLD §2](design/HLD.md#2-from-program-to-the-native-program), [1 §§1–2](design/lld/01-output.md), [8 §5](design/lld/08-tests.md#5-structure) |
| Each common case has a single expected outcome across targets. Native quirks, exact closing traces and native memory evidence belong in target tests. | [8 §§3–4,10](design/lld/08-tests.md) |
| Preserve native numeric behavior where permitted. Implement the specified number text at every width. The common libraries own their rounding decisions. | [2 §7](design/lld/02-values.md#7-text-and-positions), [4 §12](design/lld/04-functions.md#12-numbers), [libraries §8](libraries.md#8-common-library-contracts) |
| A required compile-time argument or extent accepts any computable expression of the permitted type. A fitting integer need not have a particular source width. Ordinary calls remain runtime calls. Conditional literals receive context or the numeric peer type. | [HLD §1](design/HLD.md#1-task), [4 §3](design/lld/04-functions.md#3-instances) |
| Use native Rust async and futures. Start an async task immediately. An awaited task can give another task or a value with an ordinary method named `then`. | [5 §§2–4](design/lld/05-tasks-and-threads.md) |
| A standalone call returning an owned task starts background work. The thread takes it without outstanding dependencies on borrowed locals. Release its result and deliver uncaught errors to the hook, otherwise status 1 at program level. | [5 §§3,11](design/lld/05-tasks-and-threads.md) |
| Closing an unawaited owned task or sequence is immediate. Resume the innermost suspension with the closing mark, bypass surrounding catches and run applicable finalizers. | [3 §§7–8](design/lld/03-loans-and-releases.md), [5 §6](design/lld/05-tasks-and-threads.md#6-closing) |
| Drain background work after normal entry, worker or thread completion. On failure close remaining work. An explicit process exit ends immediately. | [5 §§5,10–11](design/lld/05-tasks-and-threads.md) |
| Kernel legality and specialization belong to the shared compiler. Use an ordinary function with its position input, checked access by default and local acknowledgement only. A device fault is observed at a wait. | [9 §§2–6](design/lld/09-kernels.md) |
| `float16` and `bfloat16` are separate language numbers. `Plain` states storage eligibility. Silent copying requires its own capability. | [2 §2](design/lld/02-values.md#2-the-form-of-each-type), [9 §5](design/lld/09-kernels.md#5-storage) |
| Preserve the check attached to each element projection. After a failed device check keep execution convergent and isolate any invalid loan in zeroed scratch. | [3 §5](design/lld/03-loans-and-releases.md#5-rules-for-loans), [9 §6](design/lld/09-kernels.md#6-device-execution-and-failure) |
| The shared GPU package owns core, math and algorithms. This wave includes shared GPU rules, Mojo execution and JavaScript host support. Rust includes a design only. Defer hardware matrix units. | [9 §§1,7–8](design/lld/09-kernels.md), [libraries §8](libraries.md#8-common-library-contracts), [work §2](work.md#2-slices) |
| Install the shared npm launcher and the Rust backend separately. Select exact native binary packages by host, without a download script. Cargo remains the application builder and source package manager. | [7, Distribution](design/lld/07-command.md#distribution) |
| Start with Linux x64 on glibc and Apple silicon macOS. No Intel Mac binary. Linux ARM64 follows as a separate row of the shared host table. | [7, Distribution](design/lld/07-command.md#distribution), [work §6](work.md#6-risks) |
| Both commands acquire missing or stale crate and reached native signatures automatically through Rustdoc. Use locked offline inputs and `target/tsonic/read`. Warn about build scripts and macros. No project compilation or separate preparation step. | [6 §3](design/lld/06-libraries.md#3-reading), [7 §4](design/lld/07-command.md#4-check-and-build) |
| Keep source settings, file names, output and codes aligned with the handbook. Examples and comparisons must distinguish plans from executed evidence. | [1 §9](design/lld/01-output.md#9-files-of-a-build), [7](design/lld/07-command.md), [8 §9](design/lld/08-tests.md#9-handbook-examples) |
| Complete design and documentation before dependent code, work in slices and run checks after substantial changes. This round ends with the documents. | [work §§1–2](work.md), [HLD §6](design/HLD.md#6-state) |
| Separate portable and thin library assignments from work on lifetime, waiting, native state and protocol behavior. Include declaration, platform operations, cases and example for each easy assignment. | [work §9](work.md#9-assignments-for-library-and-test-work) |

## Coordination across targets

| Rule | Design |
| --- | --- |
| Use `exports` in the output manifest. Keep the Rust selection diagnostic family RUST_EXPORT. | [7 §§2,5](design/lld/07-command.md) |
| Keep Rustdoc and the .NET native project build under the same inspection rule. Neither runs the generated application compiler. Platform tools and caches remain separate. | [6 §3](design/lld/06-libraries.md#3-reading), [7 §4](design/lld/07-command.md#4-check-and-build) |
| Check Rust behavior against the shared specification and document differences required by the native platform. | [HLD §2](design/HLD.md#2-from-program-to-the-native-program), [work §7](work.md#7-shared-specification) |

## Implementation decisions

| Rule | Design |
| --- | --- |
| Pending Jeswin’s decision on Rust GPU support. The proposed wgpu provider uses WGSL device arithmetic for f32 and supported f16. Preserve range checks and refuse unsupported operations including cross-group synchronization with RUST_KERNEL. | [9 §§6–8](design/lld/09-kernels.md) |
| End the process as exhausted storage on growth past a representable `uint32` count. Native containers can exceed that range. A wrapping count would invalidate checked access. | [2 §6](design/lld/02-values.md#6-lists-and-slices) |
| Exclude one public entry file per library module from the 20-unit count. Preserve the public spellings on every target. | [libraries §2](libraries.md#2-the-crate-of-a-library) |
| Check toolchain and Rustdoc versions, native library choices and host availability against the first working builds. No prototype proves coverage on both hosts. | [HLD §§1,5](design/HLD.md), [libraries §4](libraries.md#4-what-stands-behind-the-native-part) |
| Promise<T> means Task<T> at every use. | [5](design/lld/05-tasks-and-threads.md) |
