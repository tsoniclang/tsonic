# 8A. Dependencies and native safety

## Safety inventory

Use the native representation when it preserves the checked observations. A measured cost can justify a different representation. It cannot authorize a new unchecked operation. A missing safe form goes to core with the source, attempted form and evidence. Only the exact declared boundary may carry its exception.

| Core row | Scope |
| --- | --- |
| 21 | An explicit device operation, checked raw address operation or declared foreign call in [6A](06a-boundaries.md) or [9](09-kernels.md). Prove signature, extent, permissions and lifetime for the exact use. |
| 22 | Only the [acknowledged index](02-values.md#6-lists-and-slices) in an ordinary build. Retain every other check. Test builds check that index too. |
| 27 | Missing system operations for threads, locks or events are confined to the signed platform boundary. No scheduler or package operation gains this permission. |
| 28 | Use the native numeric reduction in [part 4](04-functions.md#12-numbers). It needs no foreign operation. |

The slot invariants of [part 10](10-machine.md#4-closed-selection-and-instruction-dispatch) constrain each carrier. They do not admit an unchecked spelling by themselves.

`test/output/safety.mjs` reads Mojo source from the shipped runtime and supplied generated modules. Report every unchecked name by module, line, column, spelling, governing row and admission. Ignore comments and quoted text. Include imports. Distinguish numeric bit conversion from pointer reinterpretation. An unsupported spelling fails closed. An ordinary occurrence is a violation even if a different use of the same spelling has approval.

`test/output/safety.test.mjs` checks the inventory and its refusal of unexpected forms. The inventory command reports all remaining violations together and exits unsuccessfully if any exist. The tests and the command share one reader. No count, allowlist of existing violations or issue number can grant approval. Test fixtures cover comments, strings, repeated names, module paths and wrong boundary signatures.

The exception set above applies equally to generated modules, runtime, packages and helpers. The four signed rows are a ceiling. Row 28 admits no foreign math call. The test reads the corresponding four Mojo entries of the supplied core table and rejects differences. A row number alone never authorizes a new operation.

`test/output/pending.tsv` records outstanding occurrences separately by area, module, rule, spelling, normalized source line and multiplicity. It grants no permission to ship. The focused comparison rejects additions and requires removal of obsolete entries in each area inspected. Ordinary test runs inspect the runtime and native helpers plus a generated example. Supplying the package root also inspects every native source of globals, node and the standard packages. The release check requires all areas and an empty pending list. The inventory of a separate generated project always reports each violation, including a site absent from the example.

### Handwritten native files

Only core (Jeswin, Claude and Ada together) may admit a handwritten Mojo, Rust or C# file, including a test. A decision identifies the path, purpose and why neither ets nor the platform library suffices. C is forbidden. A generated project outside the repository is not a handwritten file. Group any checked-in examples of expected output explicitly. Never add a handwritten native function in a test string to bypass this rule.

Use the shared compiler’s `test/architecture/native-files.mjs` and its `checkNativeFiles(root, approved, remaining)` for discovery, line counting and matching. The target supplies literal tab-separated rows of path, lines and SHA-256. Approved rows add a reference to the decision. Include all test files. Count a final line even without its newline. The approval list starts empty. The separate replacement list pins each unapproved file to its current content and line count. It may only shrink. The target compares paths and digests with the previous list when Git history is available. A removed file leaves the list in the same change. Fail on missing files, stale entries, duplicate classifications, new source and altered unapproved content. Keeping a file on the replacement list does not approve it. No release with an unapproved native file in a published package. The test inventory prevents additions but does not block publication on a file absent from the package.

## Package roots

The dependency and unchecked-operation tests use the same roots. Require the two target packages and examine every immediate library directory. For a package, a manifest or a source tree requires both. Report a missing half. The shared private implementation at `libs/common/src` is a source root even without an npm manifest. Report its source and any package or native dependency metadata to both readers through the same root list. No other source-only tree is admitted. A directory for repository checks with neither is outside the package set. Keep the two checks independent after discovery. A new package must be scanned before the dependency rule can accept it.

## Dependencies

This is the dependency rule for the compiler, generated projects, runtime, build helpers and our libraries. Use the target owner's library first. For Mojo that is Modular's public standard library, including experimental modules, at the pinned toolchain version. The Node bootstrap may use Node builtins. For shared calculation compile our own ets source to the target. For a missing native service use the platform boundary below, with the common ets library built for Rust on Linux x64 and Apple silicon. Its Rust dependencies are limited to the standard library and crates maintained by the Rust project. A missing ets feature goes to core. No third-party package or direct call to a C library becomes acceptable through another dependency. A package chosen by a user for that user's program is outside this inventory.

The GPU package uses Modular's device operations for memory, execution and synchronization. As specified in `libs/packages/gpu/design/LLD.md`, only `@tsonic/gpu` may declare `max-core`. Its manifest must pair `max-core ==26.8.0` with `mojo-compiler ==1.3.0`. Only `@tsonic/platform-mojo` imports MAX modules. The complete list is `max.gpu`, `max.gpu.host`, `max.gpu.host.device_attribute`, `max.gpu.host.device_graph` and `max.gpu.primitives.warp`. No other MAX modules are admitted.

Only the host and JavaScript development tools may depend on TypeScript 6.0.3. The command ships none of it. Check the named common, platform, globals and service packages like every other internal dependency.

The architecture test lists direct and indirect package edges, including development, optional and peer dependencies and linked-package lock records. Check the actual package identity. A similar name or scope is insufficient. Scan native modules, the command and generated files for imports. Include our package trees and native dependency manifests in the release check. Reject a missing required inventory, unknown module, unsupported dependency declaration or outside package. Check the foreign operations separately under the safety inventory. Compare every source runtime file with the following table in both directions. A file with no remaining consumer goes away with the use it served.

The table gives the operation that prevents simple substitution and identifies the replaceable part when only a portion belongs in Mojo. A replacement described here gives no permission for an unchecked operation.

The test in `test/architecture/dependencies.test.mjs` reads the Runtime files table in `design/hld/08a-dependencies.md` in both directions. Keep one row per shipped Mojo module. The catalog and TypeScript file list are checked under part 1.

## Runtime files

| Runtime file under `runtime` | Why a platform call alone does not suffice, and what belongs elsewhere |
|---|---|
| `fault.mojo` | Language failure carries source position, notification and original error through cleanup. Native Error alone loses these fields. |
| `async/frame.mojo` | Step, close, pending delivery and typed child storage follow the emitted continuation. A system future cannot supply the programmed cleanup edges. |
| `async/inbox.mojo` | Provide the native lock and condition for worker notification. |
| `async/pool.mojo` | Preserve transferred job ownership, thread-local state and join on every outcome. |
| `async/producer.mojo` | Maps synchronous visitor returns and early stops to a producer close, including a failing end. |
| `async/task.mojo` | Keep a single typed outcome and a revocable continuation until transfer or close. |
| `collections/list.mojo` | UInt32 size limits, transfer of partially moved contents and reverse fallible ends remain after direct native operations. |
| `collections/slice.mojo` | Preserve source bounds faults, order and exact acknowledgement on the zero-copy native span. |
| `numbers/number.mojo` | Native division, remainder, shifts and conversion differ at the domain limits or round differently. |
| `numbers/number_text.mojo` | Interpolation requires shortest round trips at the actual numeric width. |
| `sharing/block.mojo` | Recursive release needs a work list with a pending parent and a specific last failure. Typed stores replace anonymous addresses. |
| `storage/arm.mojo` | A carrier must distinguish coincident native alternatives and support consuming one typed field. |
| `storage/end.mojo` | A generic body must end each value once under its selected failure contract and preserve its read origin when lending, copying or comparing. Native destruction alone cannot implement a planned end. |
| `storage/object.mojo` | Retain a typed environment or receiver with its delivery tag across calls and the last end. |
| `storage/place.mojo` | Conditional initialization, change rights and explicit ends must agree at each join. Prefer a native reference or optional for each supported place. |
| `storage/packed.mojo` | Project packed fields at checked byte offsets without lending a temporary or assuming the enclosing alignment. |
| `storage/slots.mojo` | The checked caller owns an arbitrary live set. A contiguous initialized prefix cannot represent a Block with holes. Interior grants project the actual contained field. |
| `text/text.mojo` | Native scalar extraction and conversion preserve the source width, checked faults and byte progress at a character. |

## Platform boundary

Use the public standard library of the pinned Mojo toolchain, including its experimental modules. For shared calculations compile our ets source natively for both targets. Only a missing platform service may use the shared ets implementation built with tsonic-rust. Use normal Rust standard library bindings and fixed exported names with `attr(cname("…"))`. A missing ets capability goes to core. The Mojo runtime, its helpers and our native libraries never call C or a system symbol directly. An explicit user declaration of a foreign function still names that exact function under row 21. Calling convention and choice of library are separate.

For the process hash seed, use the standard Mojo file API to read eight bytes from `/dev/urandom`. Close the file and combine the bytes in little-endian order. A short read or an I/O error leaves the seed absent. Never substitute a fixed seed.

The shared library exposes individually listed operations. Give every input and result an exact width. Return explicit status and write outputs on success only. Prefer caller-owned buffers checked for size, range and aliasing. Borrow only until return. Use typed opaque handles for retained results. Check affinity, kind, generation and liveness on each operation. Close drains uses before freeing. Release each Rust owner once through its own library. No address as identity, foreign layout, unwind, entry into Mojo from a foreign worker or callback under a lock.

Contain panics at entry points and worker roots. Report an internal fault and retire affected state. An abort cannot be caught. Workers own requests and enqueue owned replies for the submitting executor. Cancellation and shutdown quiesce delivery before ending the state. No signature or call becomes admissible before its contract and inventory agree.

The package controls service lifetime and order. Retain a wake that precedes a wait. Release all waiters during shutdown. Cancelling one direction must preserve registrations for the other. No callback or end under a lock.
