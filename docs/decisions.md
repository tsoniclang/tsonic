# C# design decisions

Dates below identify the decisions or the day a shared rule was recorded
here. The [coverage table](design/coverage.md) maps the shared design to
the target. A proposed implementation is subject to review. No proposal
changes a language guarantee or authorizes a release.

## Recorded rules

| Date | Rule | Design |
| --- | --- | --- |
| 2026-12-19 | One shared frontend. A new target consumes the closed program through the same interface as the others. | [HLD §§2–3](design/HLD.md) |
| 2026-12-20 | Preserve the real location of loans for change, avoid boxing ordinary language values and end owners deterministically. | [2 §§2–5](design/lld/02-values.md), [3](design/lld/03-loans-and-releases.md) |
| 2026-12-24 | Read inputs may use proved spare copies. Assignment, short circuit, switch, labels, loop steps, spread and replacement follow checked operation order. | [4 §§3–5](design/lld/04-functions.md) |
| 2026-12-24 | Constructors, methods, operators, default types, claims, rest arguments, type constructors and class constants resolve through closed identities. | [1 §3](design/lld/01-output.md), [4 §2](design/lld/04-functions.md) |
| 2026-12-24 | Use shared answers for loans, outside calls, retention, regions, release and confinement. Recursive release uses bounded native stack. A task close is a call. | [3 §§2–6](design/lld/03-loans-and-releases.md), [5](design/lld/05-tasks-and-threads.md) |
| 2026-12-24 | Native members correspond to the module path, carry platform state and use platform task forms. Preserve overloads, exact identities, input conditions and callback lifetime. | [6](design/lld/06-libraries.md) |
| 2026-12-25 | Return named records for tuples and combined outputs. Maintain absence of lent interfaces and functions, including through widening. | [3 §2](design/lld/03-loans-and-releases.md), [6 §4](design/lld/06-libraries.md) |
| 2026-12-25 | Uncaught language failure has the error line and status 1. A later cleanup failure replaces a pending one. Capture text before unwinding. | [3 §6](design/lld/03-loans-and-releases.md), [5 §5](design/lld/05-tasks-and-threads.md) |
| 2026-12-25 | Reference scopes own the portable APIs and intentional differences, including dates and closed pipe errors. Explain a missing platform operation at its scope. | [Libraries §§1–5](libraries.md) |
| 2026-12-26 | Emit C# for the .NET 11 SDK, with a managed library or NativeAOT application. Use native forms where they preserve the contract. Name an unavoidable platform restriction at compile time when possible. | [HLD §§1–4](design/HLD.md), [1](design/lld/01-output.md) |
| 2026-12-26 | Keep numerical behavior native within the selected type and policy. Shared rounding choices belong to the compatibility APIs. Interpolation has one specified result. | [2 §§3,6](design/lld/02-values.md), [Libraries §3](libraries.md) |
| 2026-12-26 | Required values accept evaluable expressions, including calls and fitting integers of any width, without a marker at use. Ordinary runtime calls stay runtime calls. | [4 §2](design/lld/04-functions.md) |
| 2026-12-26 | `Promise<T>` is a second source name for `Task<T>` on every target. The shared compiler resolves it. There is one type, one entry rule, one ownership rule and one C# representation. | [5 §§2–5](design/lld/05-tasks-and-threads.md) |
| 2026-12-26 | Use .NET 11 runtime async and the calling thread. Close by resuming the innermost wait with the private closing error. Allow nested tasks and ordinary `then` members. | [5 §§1–4](design/lld/05-tasks-and-threads.md) |
| 2026-12-26 | A call statement can hand its owned task to the thread. Drain background tasks after normal main or worker completion, close on entry failure and leave immediately on explicit exit. | [5 §5](design/lld/05-tasks-and-threads.md) |
| 2026-12-26 | Each common case has one expected result. Keep target-specific behavior in the target suite. Preserve release evidence only for identical inputs and outputs. | [8 §§2–5](design/lld/08-tests.md) |
| 2026-12-26 | Kernel checks and fixed functions belong to shared Core publication. Device access is checked by default. `unsafe` applies locally. The common GPU package owns core, math and algorithms. Matrix units come later. | [9](design/lld/09-kernels.md) |
| 2026-12-26 | `float16` and `bfloat16` are distinct language types. `Plain` permits storage. Copying silently requires independent permission. A read into an existing list takes ownership and returns it. | [2 §§3–4](design/lld/02-values.md), [9 §§5–6](design/lld/09-kernels.md) |
| 2026-12-26 | Keep the target structure and names aligned with the other backends. Explain platform differences. Limit files to 600 lines and folders to 20 direct units. | [HLD §§2,6](design/HLD.md), [8 §1](design/lld/08-tests.md) |
| 2026-12-26 | Install the launcher and C# backend separately through npm. Exact binary packages for Linux x64 glibc and macOS arm64. Linux arm64 follows later. Keep the SDK and application packages separate. | [7 §§1,5](design/lld/07-command.md) |
| 2026-12-26 | Both commands refresh a reached stale or missing native C# library in Release with `--no-restore`. Preserve SDK errors. Neither compiles the generated application. | [6 §3](design/lld/06-libraries.md), [7 §3](design/lld/07-command.md) |
| 2026-12-26 | Complete design before implementation. Keep portable work and cases with finished models separate from new lifetime, threading or representation decisions. Stop this phase after documentation. | [Work §§1–6](work.md) |

## Proposals requiring review

| Date | Proposal and decision needed | Design |
| --- | --- | --- |
| 2026-12-26 | Use Tsonic-owned native storage for lists, immutable texts and objects. Pending Jeswin's confirmation. Decide with the measured cost of managed conversion, memory pressure, final release and cross-thread reclamation visible. Start with direct allocation. | [HLD §§1,5](design/HLD.md), [measurements](design/measurements.md), [2](design/lld/02-values.md), [6 §4](design/lld/06-libraries.md) |
| 2026-12-26 | Validate the proposed inline array threshold, foreign signatures, dispatcher for hosted entries, supported overload expansion, exact assembly checks and native error reporting against the SDK and common command. | [1 §5](design/lld/01-output.md), [5 §5](design/lld/05-tasks-and-threads.md), [6](design/lld/06-libraries.md) |
| 2026-12-26 | Confirm the shared response to growth above `uint32` count. Resolve the 28 top-level Node entries under the 20-unit rule before selecting physical module paths. | [2 §5](design/lld/02-values.md), [Libraries §2](libraries.md) |
| 2026-12-26 | Evaluate native WebGPU with WGSL. Verify floating values, ordering, cross-group fence, uniformity and vendor extensions before committing to a complete provider. | [9 §§6–8](design/lld/09-kernels.md) |
| 2026-12-26 | Confirm NuGet ids, installed layouts, native dependencies and their licenses during package preparation. | [Libraries §§1–2](libraries.md) |
