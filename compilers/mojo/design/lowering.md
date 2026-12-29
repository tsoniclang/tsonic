# Lowering a checked program to Mojo

## 1. Choice of representation

Shared owns the type, order of uses, transfer, access, storage group, support, possible outcomes and cleanup. The Mojo writer chooses the native representation within those facts. Use a native expression when it preserves those observations. A change of representation needs a language feature or a measured cost. Cost gives no permission to bypass a native check.

A reference has a real origin, the storage that remains live for its use. A saved position identifies a projection of that storage. A typed store holds one concrete type. A generation distinguishes successive occupants of the same slot.

| Row | Checked fact or boundary | Required Mojo form |
|---|---|---|
| 1 | Read traversal with one named owner and no escaping item | `for x in xs:` with the owner live throughout the round. Preserve step, effects and close if explicit progress is needed. |
| 2 | Copyable union with distinct native alternatives | `Variant`. Select by the checked arm. Translate the choice when the destination alternatives differ. Distinguish coincident native types by typed wrappers. |
| 3 | Known present optional | `value()` on the same occupant. |
| 4 | Fixed function without captures | Direct call. No construction or disposal of an empty descriptor for that use. |
| 5 | Task or generator frame | Parameterize only by origins used in stored fields, including typed child storage and the delivery. |
| 6 | Ordered producers with shared placement permission | Nest at the granted read. Keep source names, conversions, preceding siblings and observable evaluation points. |
| 7 | Loan of a live place | `ref`, `Pointer(to=x)` or `Span` with the actual origin of the projection. |
| 8 | Two mutable places of one list, known function | Save both indices once. Prove or check disjointness and bounds before any movement. Use one list and both indices, or `swap_elements` for exchange. |
| 9 | Interface method | Typed receiver. A mixed set of deliveries selects the concrete receiver by tag. |
| 10 | Owned or borrowed alternatives requiring a distinct payload carrier | Tagged structure with typed optional fields. Only the selected field can be present. Transfer with `take()`. |
| 11 | Checked index | Source check first. Use checked native access, preserving the source failure location. |
| 12 | Present value to read or consume | `value()` or `take()` with the checked presence and ownership. |
| 13 | Shared owner | `ArcPointer` with typed contents. |
| 14 | Fallible last end | One shared cell with atomic strong count and value. Transition 1 to 0 claims the value once. Upgrade by compare-exchange only from nonzero. Stop overflow before the increment. Weak handles keep only the cell. Count protects lifetime. Changes still require their own rights. |
| 15 | Partial construction or growth | Separate variables first, `Optional.take()` for conditional presence, `reserve` and initialized append. Preserve partial ends in reverse acquisition order. |
| 16 | Mixed function and task types | Typed stores and one ordered queue of (kind, place, generation). Check generation before every use, including reuse, removal and cancellation. Never let an old generation recur for a live handle. |
| 17 | Worker handoff | Typed owned messages with one recipient and one release duty. |
| 18 | Bit representation of a number | Width-checked `bitcast` between numeric types. |
| 19 | Valid text range | `text[byte=a:b]` with the checked text, boundaries and order. Borrow only for the supported duration. |
| 20 | Foreign bytes | Validate once with `String(from_utf8=…)`. Use `StringSlice(from_utf8=…)` only for a read with unchanged backing through last use. |
| 21 | Explicit native request or exact required boundary | Isolate only the requested C call, real address, system or device access. Prove signature, extent, rights and lifetime at that boundary. |
| 22 | `unsafe(() => xs[i])` | Only that index can skip checking in an ordinary build. Test builds retain checks. Keep evaluation, order and every other guard. |
| 23 | Two mutable elements passed to an unknown function | Prove or check both indices and disjointness before moving anything. Only if no stable address is required, no reference remains to a moved element and neither input escapes, move the second out by swap and pop. Restore position on every exit without allocation. Preserve operand order. |
| 24 | Frame owns backing of a loan across a wait | Retain the owner and full position. The lending function supplies the position with its result. Keep owner choice, index, saved map slot, text start and length, selected arm and field as appropriate. Project again without repeating source work or observable checks. Numeric address differences require a known nonempty contiguous list and separate address permission. |
| 25 | Map and set | Ordered map with checked access. A replacement keeps rank. Removal and reinsertion put the key last. |
| 26 | Text assembled from parts | `String(a, b, c)` with one evaluation and conversion per part in source order. |
| 27 | Native threads, sleeping locks and system waits | Use the public Mojo library including experimental modules. For missing operations use the shared Tsonic Rust library under §8. |
| 28 | Host floating remainder | Reduce unsigned significands at the original precision in Mojo, as on device. Preserve truncating remainder, including `1e300 % 7 == 1`. |

Rows 21, 22 and 27 have narrow boundary cases. Row 28 needs no unchecked operation. Each exact use belongs in a small boundary with its proof beside it. A helper name, speedup, source proof of a different property or ordinary library use confers no permission. A missing safe representation goes to core with the source program, attempted Mojo and evidence. Keep the feature and its guarantees intact.

### Native idioms

| Fast Mojo idiom | How it is reached | Example |
|---|---|---|
| SIMD | User through an explicit native binding. Automatic lane selection for general expressions is missing. | `SIMD[DType.float32, 8]` |
| Compile-time parameters | Compiler for closed extents, user through native generics | `Array[Int32, 8]` |
| Span | Compiler for a supported slice | `Span(xs)` |
| Capacity reservation | User and compiler for known growth | `xs.reserve(32)` |
| Fixed array | Compiler for fixed extent | `Array[UInt8, 16]` |
| Inlining | User marker and compiler for native helpers | `@always_inline` |
| Explicit vectorized loop | User through a native function. Automatic explicit vectorization is missing. | `vectorize[body, 8](n)` |
| Value types | Compiler for classes and records | `struct Point(Movable)` |
| Ownership transfer | Compiler for an owned last use | `consume(x^)` |

## 2. Accounting for unchecked operations

`test/output/safety.mjs` reads Mojo source from the shipped runtime and supplied generated modules. Report every unchecked name by module, line, column, spelling, governing row and admission. Ignore comments and quoted text. Include imports. Distinguish numeric bit conversion from pointer reinterpretation. An unsupported spelling fails closed. An ordinary occurrence is a violation even if a different use of the same spelling has approval.

`test/output/safety.test.mjs` checks the inventory and its refusal of unexpected forms. The inventory command reports all remaining violations together and exits unsuccessfully if any exist. The tests and the command share one reader. No count, allowlist of existing violations or issue number can grant approval. Test fixtures cover comments, strings, repeated names, module paths and wrong boundary signatures.

### Inventory inputs and transition

The exception set in §1 applies equally to generated modules, runtime, packages and helpers. The four signed rows are a ceiling. Row 28 admits no foreign math call. The test reads the corresponding four Mojo entries of the supplied core table and rejects differences. A row number alone never authorizes a new operation.

`test/output/pending.tsv` records outstanding occurrences separately by area, module, rule, spelling, normalized source line and multiplicity. It grants no permission to ship. The focused comparison rejects additions and requires removal of obsolete entries in each area inspected. Ordinary test runs inspect the runtime and native helpers plus a generated example. Supplying the package root also inspects every native source of globals, node and the standard packages. The release check requires all areas and an empty pending list. The inventory of a separate generated project always reports each violation, including a site absent from the example.

## 3. Read rounds and presence (1, 3, 7, 12)

The traversal rules give one private source, the first request in a round, a position meaningful only for projection of that source and exclusion of mutation until exit. The target takes these facts from `request(loop)` and `Advance`. It does not rediscover a source loop from text.

* An immutable private loan of a named collection uses that name. Bind a computed place by `ref` at its installation. Neither form copies the collection or takes a pointer with an unknown origin. A stored source across a wait belongs to row 24.
* With an Element request for a read, no pause, no work before the request and only a local break on exhaustion, emit `for item in source:`. In this form the native item represents every element projection by that private position. Do not write out a count, advance or conversion to an index. For a direct, immutable scalar binding, the native item takes the source name. Retain a binding where the program owns a distinct value, changes it, destructures or converts it. Decide the representation before emitting any progress or body statement from the shared request, its exit routes and suspension facts, binding the native item directly to the private position.
* Keep the normal completed route, user body and every exit from the round. A request with extra work on exhaustion or a pause needs explicit progress. Only an ordinary iterator supplies the item directly. Entry still skips vacant keys in rank order, Scalar advances by character width and Produce uses the sequence protocol. Access to an entry key after the short-circuit range test uses checked indexing.
* An arm, request result or pending error whose presence was established on the selected edge uses `value()` to keep it and `take()` to consume it. Preserve the existing check and its position. A present outer item may contain an absent value. Native presence checks never stand in for a source branch or its failure route.

The native tree has a distinct iteration statement with binding, view and body. Its printer only spells the statement. The writer owns the decision and the binding of the verified projection. Tests exercise direct, nested, mutable-local, early-exit and optional reads.

## 4. Fixed functions (4)

The checked program publishes the called body and the supplier at an end. A direct call with no environment needs only its routine. The variable plan already excludes those callee reads and ends. After all other reads are known it may omit the empty build and its initial installation together. Require an empty capture list, one direct producer to installation edge, an unused whole local and no displaced value. A bare unread construction needs no installation. Run all edge actions in either case. Never erase argument work, a replacement end, the filling of a returned value or construction of a real environment.

A function type needed only for checking a direct call has no physical descriptor. The module linker records first use of each callable type while it assigns native bindings. Root the common declarations at actual uses in program and frame modules, exported aliases, native suppliers, public types, other stored types and end steps. Writing a descriptor can require another one through its signature. Follow those uses once per type, including cycles. Numbering of indirect calls and selected routines is unchanged. Omit an empty common module. No test of printed text participates in selection.

Output checks distinguish a local direct call from a function that leaves the body. A producer passed to unknown code must still supply its full value.

## 5. Ordinary control and results (6, R5, R6, R13)

The writer interface supplies the placement at each ordered read, with late operand reads in Mojo. Use it for an expression, including consecutive producers inside an argument. A direct return is the handoff of the already prepared result. Do not count its own Leave as a second consumer. Keep a saved result if any write cannot go straight to that return, if any other read or cleanup needs it, if it crosses a finalizer, or if the native result needs storage. Do not move evaluation past an end. Keep an explicit type where inference would change numeric or optional conversion.

Ask `guard(code, nesting, loop)` for an ordinary loop, using the same placement answers as the body. A Body answer permits spelling the existing first test as `while condition:` when the native block starts with only that exit. A Step answer leaves the test at the end. Mojo has no post-test loop syntax. Its continue executes the step too. Null grants no movement. Traversals use section 3. A body reached through a resume cannot repeat the original guard.

Select a single reached way without spelling a discarded boolean literal or an empty alternative. A discarded computation with effects still runs exactly once. A selected branch needs separate lexical scope only when flattening could change a declaration's lifetime. The tree represents a native `match` for a chain of distinct literal integer equalities on the same stable binding. Evaluate the subject once. Require at least two cases, no test work between them and no change of conversions, labels or exits. Retain a wildcard for the remaining path.

A single terminal return through a non-suspending finalizer with one returning continuation needs neither a one-trip loop nor a numeric selector. Keep the result before the finalizer. Emit the finalizer once, then perform its published resume actions and return. If the finalizer fails or replaces the result, the original loss and failure edges still apply. Distinct transfers, loops crossed by a jump, competing errors and pauses keep the saved control state. Tests require the old result after the finalizer changes its input, both branch outcomes, fall-through to the next iteration and one evaluation of an effectful operand.

## 6. Origins of stored fields (5)

Choose the parameters of each frame before emitting any module. Use the slot plan of the step. Count the delivered value inside `Base`, each slot actually stored by `Homes.field`, an environment kept inline, the pointer to a captured environment and each embedded child record. An unopened record contains only its input fields and any captured pointer. Neither the header nor the address of request storage is a loan parameter. A temporary used entirely within a step cannot contribute a parameter.

Use the same representation as the field. A scalar read passed by value adds no loan. A reference contributes its actual access and the parameters of its pointee. A captured pointer adds a change origin even if its environment has no parameters. Follow typed containment from the child to the parent, separately for request frames and unopened records. A traversal using only the unopened record brings no parameter from an absent request cell.

Use the resulting pair of read and change requirements at the declaration and every reference to that type. A step over a concrete frame can use `self` directly. Check a task with a local list and a child that returns a number, a frame storing a real loan and a synchronous generator with different input and step storage. Verify the delivered values and the order of ends.

## 7. Checked collection access and presence (7, 8, 11, 12, 22, 25)

A source bound runs at its operation, before any later operand. Use its published check with the build mode. An ordinary access is a Mojo subscript of the saved owner and index, including a proof of range and a device access conditional on a successful device check. A fixed array index outside its static extent must not produce a compile-time error in an untaken arm. Use a runtime integer operand for this case. Do not evaluate the index twice. A current item of the round needs no second projection.

Only a linked `Bound` with explicit acknowledgement in an ordinary build permits the dedicated element helper in `collections/slice.mojo`. The caller promises that this exact saved index is in the view. The helper changes no origin or access and returns just that element. Test builds retain the bound and use the ordinary subscript. The inventory admits the one annotated body only. Check an acknowledged access followed by an ordinary one, and both under test mode.

A range uses the checked endpoints on the same span. Native slicing keeps that span's origin. Exchange first checks both indices, does nothing when equal and otherwise uses `swap_elements`. Read runtime tables, bytes and count-limited columns by subscript. A present optional yields `value()` or `take()`. After moving the payload out of an optional with a required end, assert the container empty when consuming it. Absence still follows the original alternative.

Map probes, compaction and release index the original columns with checked access. The types of the key and value references carry the origin of the selected column element. A pending replacement borrows the selected optional, moves out its old payload once and installs the incoming one on success and failure. A checked optional remains in the column throughout. Neither a new row nor a second lookup can intervene. Removal leaves a gap and a later insertion appends. Check rank, gaps, missing keys, repeated replacement, error during the old end and clearing.

## 8. Host runtime boundary (21, 27, 28)

Use the public standard library of the pinned Mojo toolchain, including its experimental modules. For shared calculations compile our ets source natively for both targets. Only a missing platform service may use the shared ets implementation built with tsonic-rust. Use normal Rust standard library bindings and fixed exported names with `attr(cname("…"))`. A missing ets capability goes to core. The Mojo runtime, its helpers and our native libraries never call C or a system symbol directly. An explicit user declaration of a foreign function still names that exact function under row 21. Calling convention and choice of library are separate.

The shared library exposes individually listed operations. Give every input and result an exact width. Return explicit status and write outputs on success only. Prefer caller-owned buffers checked for size, range and aliasing. Borrow only until return. Use typed opaque handles for retained results. Check affinity, kind, generation and liveness on each operation. Close drains uses before freeing. Release each Rust owner once through its own library. No address as identity, foreign layout, unwind, entry into Mojo from a foreign worker or callback under a lock.

Contain panics at entry points and worker roots. Report an internal fault and retire affected state. An abort cannot be caught. Workers own requests and enqueue owned replies for the submitting executor. Cancellation and shutdown quiesce delivery before ending the state. No signature or call becomes admissible before its contract and inventory agree.

Use the standard sleeping mutex for supported payloads. Check reentry by current thread identity before any native lock unless the shared proof excludes it. Retain the owner until the guard releases, including unwinding. A shared wait service must retain a wake sent before the wait, release all waiters on shutdown and preserve a registration for the other direction on a partial cancellation. The Mojo loop still owns ordering, logical tokens and deadlines. Only the system wait, wake and thread services that lack a public Mojo primitive cross the boundary. See [part 5](lld/05-tasks-and-threads.md).

For remainder use a common exact reduction on host and device. Interpret the absolute significands as unsigned integers, align by the exponent difference and reduce modulo the nonzero divisor in shifts that fit the working width. Normalize the residue and restore the sign of the dividend, including zero. A zero divisor, a nonfinite dividend or a NaN divisor produces NaN. A finite dividend modulo infinity returns the dividend. Apply the same rule to both half widths. Check large finite inputs, subnormals, ties at exponent boundaries and negative zero against independent bit patterns.

A host Float64 fast path is permissible only for finite operands with nonzero divisor under round-to-nearest and gradual underflow. Require a measured improvement. Work on magnitudes. When the rounded quotient is below 2^53, truncating it gives the floor of the exact quotient or the next integer. Every integer in that range is representable. A rounded division cannot cross one without first rounding to it. Use a single fused multiply-add to subtract that integer times the divisor from the dividend. A negative residue identifies the one-step overshoot. Add the divisor once in that case. Both the difference and the corrected residue are integer multiples of the divisor's least significant place and smaller in magnitude than the divisor, hence exact. For a smaller dividend return it directly. Restore the dividend sign, including zero. Use the exact integer reduction outside the proved range. Compare both paths on bit patterns before admitting an optimization. A separate multiply and subtract is never equivalent.

## 9. Dependencies and handwritten runtime scope

This is the dependency rule for the compiler, generated projects, runtime, build helpers and our libraries. Use the target owner's library first. For Mojo that is Modular's public standard library, including experimental modules, at the pinned toolchain version. The Node bootstrap may use Node builtins. For shared calculation compile our own ets source to the target. For a missing native service use section 8, with the common ets library built for Rust on Linux x64 and Apple silicon. Its Rust dependencies are limited to the standard library and crates maintained by the Rust project. A missing ets feature goes to core. No third-party package or direct call to a C library becomes acceptable through another dependency. A package chosen by a user for that user's program is outside this inventory.

The architecture test lists direct and indirect package edges, including development, optional and peer dependencies and linked-package lock records. Check the actual package identity. A similar name or scope is insufficient. Scan native modules, the command and generated files for imports. Include our package trees and native dependency manifests in the release check. Reject a missing required inventory, unknown module, unsupported dependency declaration or outside package. Check the foreign operations separately under section 2. Compare every source runtime file with the following table in both directions. A file with no remaining consumer goes away with the use it served.

The table gives the operation that prevents simple substitution and identifies the replaceable part when only a portion belongs in Mojo. A replacement described here gives no permission for an unchecked operation.

| Runtime file under `src/runtime` | Why a platform call alone does not suffice, and what belongs elsewhere |
|---|---|
| `fault.mojo` | Language failure carries source position, notification and original error through cleanup. Native Error alone loses these fields. |
| `async/callback.mojo` | The loop calls a typed function with a captured context and the loop's failure convention. Generate the concrete call at the known type. |
| `async/epoll.mojo` | The logical watches need one-shot interest and wake delivery. The Linux system binding belongs in the shared wait service and leaves this target. |
| `async/events.mojo` | First-thread listeners must see the original failure once and preserve the prescribed exit priority. |
| `async/frame.mojo` | Step, close, pending delivery and typed child storage follow the emitted continuation. A system future cannot supply the programmed cleanup edges. |
| `async/inbox.mojo` | A reply is addressed to a live turn. Only that executor can deliver or discard it. Use standard locks and a shared wake service. |
| `async/kqueue.mojo` | Darwin's independent read and write events serve the same logical watches as Linux. The Darwin binding leaves this target with the shared wait service. |
| `async/loop.mojo` | The submitting thread owns turns, pending failures, timers and program state. Native sleep has no delivery or teardown semantics. |
| `async/poller.mojo` | Resolves readiness, cancellation and rearming against the current logical tokens. System waiting belongs across section 8. |
| `async/pool.mojo` | The loop must retain ownership and end discarded requests exactly once at shutdown. Worker creation and the worker queue belong with the host service. |
| `async/producer.mojo` | Maps synchronous visitor returns and early stops to a producer close, including a failing end. |
| `async/task.mojo` | Sender ownership and one terminal result per pending task are language obligations. Only typed result delivery belongs in the executor. |
| `collections/list.mojo` | UInt32 size limits, transfer of partially moved contents and reverse fallible ends remain after direct native operations. |
| `collections/map.mojo` | Replacement must preserve rank and install the new value even on a failed old end. Removal and reinsertion change rank. |
| `collections/slice.mojo` | Preserve source bounds faults, order and exact acknowledgement on the zero-copy native span. |
| `numbers/number.mojo` | Width, overflow, division, rounding and device subnormal rules differ from native operators. Keep only operations that differ. |
| `numbers/number_text.mojo` | Half rounding and shortest round trips need exact parsing. Pure conversion belongs in shared ets where it cannot use native conversion. |
| `sharing/block.mojo` | Recursive release needs a work list with a pending parent and a specific last failure. Typed stores replace anonymous addresses. |
| `sharing/count.mojo` | A last fallible end must be claimed exactly once against a concurrent upgrade. Ordinary reference counting belongs to the platform. |
| `sharing/futex.mojo` | Only served Linux contention. A public sleeping lock supersedes this system binding. |
| `sharing/mutex.mojo` | Same-thread reentry must fail before locking. A guard owns the release duty, including failure. |
| `sharing/shared.mojo` | Shared and weak ownership require checked upgrade and delivery of a failed final end. Use native ownership when no such end is required. |
| `sharing/unfair.mojo` | Only served Darwin contention. A public sleeping lock supersedes this system binding. |
| `storage/arm.mojo` | Transfers must distinguish arms with coincident native types. Generate typed arm selection and remove raw word carriers. |
| `storage/object.mojo` | Dispatch pairs the selected kind with its own capture or receiver. A typed store supersedes anonymous objects. |
| `storage/place.mojo` | Conditional initialization, change rights and explicit ends must agree at each join. Prefer a native reference or optional for each supported place. |
| `storage/unknown.mojo` | Preserve the exact numeric representation, distinguish absence and carry a library-owned handle with its own lifetime. |
| `text/pattern.mojo` | Native string search does not return the language's capture spans and text positions. Retain the target-facing values only. |
| `text/pattern_create.mojo` | A dynamic pattern must pass the very same reader as a literal. Include that generated reader only at this boundary. |
| `text/pattern_matches.mojo` | A match iterator implements the generated producer's close and delivery protocol. |
| `text/pattern_search.mojo` | Capture rollback and step order are language semantics. The search computation belongs in shared ets. |
| `text/pattern_steps.mojo` | Lower a validated pattern to ordered alternatives with the specified properties. The table computation belongs in shared ets. |
| `text/position.mojo` | Check that a position belongs to this text before using its byte boundary. A bare index does not establish that. |
| `text/text.mojo` | Preserve scalar ordering, selected Unicode version and failure sites. Use direct string calls and move pure missing transformations to ets. |
| `text/unicode.mojo` | Generated Unicode 17 data pins the lookup version. Count data lines separately from handwritten code. |

## 10. A checked index does not create a pointer (7, 11, 22)

An ordinary bound has two saved operands, index and length. Run the source check at that operation. Emit the native subscript only at the read, write, move or loan of the element. Use the original index slot. The bound has no other result. On device keep the published condition and guard the actual access. An acknowledged access follows section 7.

Do not inspect the following operation to construct an address at the check. A scalar read needs neither a pointer variable nor a type parameter for its lifetime. If a later call actually borrows the element, use its place and the original owner. Follow a local reference binding back to that owner for assignment order. There is no auxiliary table of checked pointers. Test neighboring accesses with different acknowledgement, index expressions that count calls, a handler, a store whose right operand can fail and an access into a fixed array.

## 11. Approval of handwritten native files

Only core (Jeswin, Claude and Ada together) may admit a handwritten Mojo, Rust or C# file, including a test. A decision identifies the path, purpose and why neither ets nor the platform library suffices. C is forbidden. A generated project outside the repository is not a handwritten file. Group any checked-in examples of expected output explicitly. Never add a handwritten native function in a test string to bypass this rule.

Use the shared compiler’s `test/architecture/native-files.mjs` and its `checkNativeFiles(root, approved, remaining)` for discovery, line counting and matching. The target supplies literal tab-separated rows of path, lines and SHA-256. Approved rows add a reference to the decision. Include all test files. Count a final line even without its newline. The approval list starts empty. The separate replacement list pins each unapproved file to its current content and line count. It may only shrink. The target compares paths and digests with the previous list when Git history is available. A removed file leaves the list in the same change. Fail on missing files, stale entries, duplicate classifications, new source and altered unapproved content. Keeping a file on the replacement list does not approve it. No release with an unapproved native file in a published package. The test inventory prevents additions but does not block publication on a file absent from the package.

## 12. Local references retain the owner (7)

A loan used only as a place stays a place. For a local or temporary initialized once by a nonfailing borrow, copy of a loan or installation of a loan, bind `ref name = place` at the first write if that is also the declaration. Use the actual reference as the variable. This includes the change in `xs[i] += 2`. Keep fixed projections direct. An inferred reference to an element uses the index already evaluated. Never evaluate it again after a later argument changes the index.

The variable plan knows the number of defining operations. It does not decide whether a loan is permitted. Use the shared choice for a copy whose caller only reads the original place. Close a preceding operation's private failure handler before binding a local reference. No `ref` may escape a generated `try`. Preserve the enclosing source handler and the first operation's failure route. Keep the reference's original base for assignment order. An ordinary reference needs no wildcard and does not force a loop to capture an address.

This rule does not bind a reference for a value representation, a result handed back to a caller, a slot needing storage across a join, or a field that survives suspension. Follow the storage rule for that location. Verify a changing index, a change through a named alias, a failing bound with cleanup and a read through a list owner by compiling and running ets applications.

## 13. One package set for both inventories

The dependency and unchecked-operation tests use the same roots. Require the two target packages and examine every immediate library directory. For a package, a manifest or a source tree requires both. Report a missing half. The shared private implementation at `libs/common/src` is a source root even without an npm manifest. Report its source and any package or native dependency metadata to both readers through the same root list. No other source-only tree is admitted. A directory for repository checks with neither is outside the package set. Keep the two checks independent after discovery. A new package must be scanned before the dependency rule can accept it.

## 14. Two distinct elements at a known call (8)

Pass one mutable collection and two saved indices for two directly borrowed mutable elements of the same list or fixed array. Shared access checking refuses overlapping loans, including two arbitrary dynamic indices without proof. Require two different constant indices in this form. No movement is necessary. Do not turn a declared unchecked subscript into a checked access. The indirect call and a loan returned through a result have their own rules.

Select the form from the two temporary borrows in the verified body. Use the shared producers and steps, including a leading dereference of a borrowed collection. Preserve the two checks and their failure routes in input order. Keep each index where the source computed it. Neither temporary needs an address. At the call supply the owner once before the first index. The indices take the positions of the original element parameters. Preserve other inputs, including the loop if present.

In the owning module, write one form for the target, the two argument positions and the collection type. Bind its two original inputs to native subscripts of the mutable parameter. Use the same body writer, outcomes, release plan and calling module import rules. A second ordinary use or public entry keeps its ordinary declaration. A private free function reached only through that pair needs no ordinary copy. Do not duplicate an exported symbol on a specialized declaration. Verify in-place updates in both index orders, a failure before the call, a failure inside it, an ordinary use beside a pair and a second module.

## 15. Host unions of distinct scalar types (2)

A union of two or more different numeric or Boolean types uses a Mojo `Variant`. Include `NoneType` when absence is also possible. Keep the ordinary optional for one type and absence. A nominal shell with one payload preserves the shared type name and implicit copy convention. The only discriminator is the one in the payload. No second tag, word buffer, erased loan, ownership method or fallback conversion to bytes is part of this form.

Use the exact native type of the arm, including the width of a literal, on construction. Select with `isa[T]()` and access with `[T]` on the same payload. A multi-arm test evaluates its source once. Reading a scalar union by loan gives the value. Rebuild a different union by selecting the shared alternatives and constructing the destination with each possible payload. Evaluate a call or removal only once, including inside a conditional. A conversion that follows a narrowing may read only the alternatives allowed by the shared conversion. The last remaining alternative needs no test.

A device capture retains this type when its alternatives need no projection. Section 19 covers coincident representations. Keep explicitly declared native boundaries unchanged. Check both orders, a changing producer, a list removal, adding and removing absence, and an ordinary scalar use with no erased import.

## 16. Shared native providers (21)

The shared command owns editor paths under part 21 §§8 and 12.
It uses the import names of compatible direct installations in their
installation order, with declarations before source. The target
supplies `mojo` as its name and `.mojo` as the module suffix. It
does not choose an editor package from a target suffix. Check both
application and library creation with no platform installation. Neither `@types/node` nor `undici-types` is a dependency or an exception to section 9, including in linked lock records.

## 17. Declarations at a private handler (6)

Decide the two parts of a local binding when writing it. A private handler protects an operation or translates a native failure. Its top-level typed locals belong to the surrounding block. Start a declaration list before writing the operation. Send the typed declaration there and only the initializer assignment to the protected body at its evaluation point. An uninitialized binding contributes no statement to the body. Do not inspect a completed body to turn declarations into assignments.

Nested handlers at the same block depth share the outer declaration list. A branch, loop body or other lexical child keeps its own locals. A private handler there uses that child's scope. The extent of a handler does not change the stack of pending expressions. Complete expressions at the existing failure boundary. The handler and success route see the same bindings. Never evaluate an initializer on both paths. Check the value after a successful call, the order of ends when it fails and a native error translated inside a cleanup handler.

## 18. Ordered cases from the shared choice proof (6)

Ask the writer interface, `chain(program, code, nesting, choice)`, before writing the alternatives. The proof owns equality, order, distinctness, stability and the right to omit intermediate observations. Use the initial checked comparison's nonliteral operand once, on either side of an integer literal. Keep ordinary control on a missing proof, a noninteger label, an already selected branch, a device specialization or a resume point. The target must not infer a chain by scanning completed statements.

For each supplied branch use its original choice, yes edge and body. Retain the last no edge and the whole remaining block as the default. Preserve the original starts, exits and ends. A branch carrying a pending value assigns the same typed result binding before it exits. Empty cases have their usual statement block. The tree records a subject expression, an ordered run of literal and block pairs and a default. The printer spells this decision without inspecting conditions. Check ordinary and reversed operands, duplicates, a changing subject and an effect in the default.

## 19. Scalar alternatives with the same representation (2)

Use section 15 for every tagged union of scalars. Mojo selects a `Variant` alternative by its type. In `Index<2> | uint32 | Index<4>`, the three values all use `UInt32`. Keep the plain number. Give each index its own named struct with a single `value` field. Two distinct entry types with native type `Int` need the same distinction. Without a collision keep the plain scalar. An index outside such a union still has its ordinary native type.

Select this representation from the full set of alternatives in each union. Reserve source names before naming these structs. Share each required struct across modules and unions. Construct it at insertion and read its field after selection. Widening reads with the source type and constructs with the destination type, including when only one side needs the distinction. Never select by numeric value. Ordinary device captures of scalars keep the same typed payload after unpacking.

Check equal values in distinct alternatives, both directions of conversion after narrowing, absence, reuse of one index in two unions and a spelling already used by a public type.

## 20. A selected failure report and the private Rust service (21)

Use the shared failure report of the library contract throughout a program. Request its factory at the sites in the writer interface. Close these requests with the other roots. Take the factory from the selected instance. Its result identifies the report. Verify identity before writing any file. Status decoding belongs to the checked reader in the service package. No search by class spelling, assumed type position or path suffix can establish it. Keep private support out of the list of application exports.

Use that record as the type of an error. Every generated routine, handler, pending transfer, cancellation, listener and task answer must agree on the type. The generated fault module names the selected type and calls the checked factory. Do not copy a competing definition from the runtime or rewrite native source. A plain error has null detail. A host failure with no code still owns a detail. Reading that detail copies the immutable value and leaves the error unchanged. Transfer the complete report through handling and replacement. Text and place alone cannot reconstruct it.

Use the ordinary reachable reader and [part 6 §13](lld/06a-boundaries.md#13-selected-archive-calls). Status interpretation stays in that reader. Only the checked failure.host operation constructs a host failure. No operation-specific symbol or status type belongs to this target.

## 21. Text path arguments and owned native handles (21)

Ask the package reader for the actual trait, argument and result identities.
A text path is a Mojo String satisfying the documented PathLike bound.
Two path inputs can use different parameters. Each must be inferable
from an argument that remains present. Leave every other bound to its
own rule. A type called PathLike in a different package proves nothing.

A factory can return an opaque movable value owned by the caller. Describe
the type once where it is defined. Read its methods from the same document
and distinguish a read, a change and a consuming call. The latter transfers
the receiver even on failure. Do not supply an implicit constructor, copy,
field accessor, second close or separate handle table. Use the ordinary
native call and the original source place. See [part 6 §14](lld/06a-boundaries.md#14-path-arguments-and-owned-handles).

A new form in the reader is independent of proof that a call needs no
acknowledgement. Preserve the existing condition and thread defaults
until §6 establishes the relevant facts. A type, name or successful
compilation cannot establish them.

### 21.1. Reading native declarations

A document owns its types and inputs. The table of descriptions
owns its handles. Borrow each record for the scope of a comparison
or while reporting it. Retain only the matching index across a scan,
then borrow from the original collection. No copied document or
handle can stand for an entry in that collection.

## 22. Checked runtime bindings

Use the external contract and the library contract. The shared checker publishes the
operation key in `rules.effects.runtime` and the type role in
`classLayout(type).form.runtime`. The declaration still has its own
identity. A spelling, module prefix, path or package never selects the
operation. Keep the order of first use for every kind of provider.

1. The command asks the native package reader only about declarations
   without a runtime role. Never look up a companion file for a role.
2. Selection binds each reached operation once, directly to a checked
   runtime operation or to the ordinary provided link. Refuse a second
   provider, unknown role or missing implementation at the source use.
   A runtime operation has no fictitious provider module, conversion
   offset or callback trait. Use the same selection for calls through
   values and for direct calls.
3. Use the selected operation's requirements when computing whether
   the caller needs a loop and whether the native call can raise.
   Supply arguments in the evaluated order. A runtime operation and
   an ordinary native call cannot both convert or consume an input.
   Keep closed nominal types distinct in the program even if two
   declarations have the same machine layout.
4. Build typed expressions and types. Use the existing import manager.
   Resolve `target.linux` as `CompilationTarget.is_linux()` on the
   selected CPU target. No library state, hidden argument or failure
   belongs to this query. The shared selector owns inactive uses.

### 22.1. Raw addresses

Use the immutable role `pointer.Pointer` for an implicitly copied
`Pointer[T, MutUntrackedOrigin]`. Keep each pointer's actual closed
element type. Do not substitute a host integer or a pointer to a
temporary. The caller holds the memory contract obligations in every mode.

- `pointer.read` reads p[] once. Copy the whole representation while
  the address is live. `pointer.write` passes an independent complete
  value to p.write. Use this projection only for a Plain value with
  the required copy and trivial destruction. No prior element is read.
- `pointer.offset` applies unsafe_offset once using the signed element
  displacement represented as Mojo Int. Width and provenance are
  caller obligations. An empty or one-past location remains unread.
- `pointer.heapAllocate` validates the count times the closed stride
  before storage is acquired. Use the aligned empty sentinel for zero
  bytes. A positive allocation uses unsafe_alloc. That allocator aborts
  on exhaustion. A size error must precede it. `pointer.freeBlock` uses
  the paired unsafe_free once only on a positive allocation.
- `pointer.copyPrefix` uses unsafe_memcpy once on the live disjoint
  initialized prefix. Zero count touches no memory. Do not scale an
  element count twice. Keep these four bounded forms within A-2327.

Check independent names for a role, identical names without a role,
duplicate provision, unavailable roles, function values, the inactive
OS branch, signed offsets, empty storage, aliased write input, fixed
aggregates and unsupported layouts. Check resulting Mojo and the
shared command together. A successful source read is insufficient.


### 22.1.1. Change the element type of an address (21)

Only the checked `pointer.cast` method selects this conversion. Use
the element type of its closed result `Pointer<U>`. Evaluate the read
receiver once. Apply Mojo's `unsafe_bitcast` with that element type,
without a load, store, copy of the element, integer or change of origin.

Mojo 1.3 declares this operation with no access to the origin. Its
result retains the address space and origin. Therefore the conversion
itself needs no claim of size, alignment or initialization, including
at the end of storage. It grants no access. Each later operation still
requires its own [the storage contract](../../../libs/packages/memory/design/LLD.md)
acknowledgement and facts for the new element type. Free only through
the original allocation contract. Check a round trip, a changed
element stride and conversion without access at the end of storage.

### 22.1.2. The first address of a slice

For the library and memory contracts select `pointer.address` by its checked
role. Use the supplied span once. Its `unsafe_ptr` already includes
the offset, even at the end. Never take the address of the span
itself, index it, copy elements or make an exclusive loan for a read.

Convert the returned pointer to §22.1's untracked representation.
Mojo 1.3 requires equal mutability on both sides of `unsafe_origin_cast`.
For a read span only, use `unsafe_mut_cast` on the raw pointer before
that conversion. This changes the carrier. It gives no permission to
write. A mutable span needs only the origin conversion. The caller
acknowledges lifetime, stability, access and bounds. No use may write
through a read address, including after a cast or onward transfer.
Empty and one-past pointers cannot be dereferenced.

Check both modes at nonzero offsets, a write visible through the
original storage, an empty suffix and both missing acknowledgements.

## 23. System calls from checked archive declarations

### 23.1. A call to the checked symbol

Use a distinct selected archive binding for the reached external.
Require the link verified under [part 6 §13](lld/06a-boundaries.md#13-selected-archive-calls).
A runtime operation and a named module binding cannot supply this call.
Keep the shared declaration as the only authority for the symbol, result,
input types and the count for each span. Require system ABI and a fixed
argument list. An archive function never unwinds, reenters or retains
an address. The result is an ordinary fixed-width scalar or void.
The generated reader handles a status exactly as it handles any other
integer value. The writer never infers a status from its width.

For each distinct used external in a module generate one private typed
function. Pass the original operands to it once, in order. Direct calls
and function values use the same projection. Fix every scalar width at
the parameter boundary, including literal arguments. Project a byte
slice as a span of the same access and origin. Before obtaining any
address, compare its actual length converted to UInt64 with its paired
argument. A mismatch violates the boundary. Stop with a diagnostic
even in an optimized build. Never substitute a truncated length.

Use the static text parameter of std.ffi.external_call for the checked
symbol and the exact native result type, including NoneType for void.
Use Span.as_ref (std/collections/span.mojo lines 791–803) only as an
argument to that one call. It preserves the origin and access of the
span. Never load through an empty address. The provider must ignore it
for zero length. Keep the owners live and the mutable loans exclusive
until return. No pointer escapes and no copy or added byte is needed.
This is the single declared C call of exception 21. An unsupported
projection is a source refusal before writing any output.

### 23.2. The shared command and damaged installations

Consume the archive identity and symbol supplied by shared part 21 §6
for the checked declaration. Never open a local companion file or use
a module binding to satisfy a missing archive. Pass each verified path
once to the Mojo driver as a separate -Xlinker argument. Use the normal
argument quoting for the whole command. A missing selection stops at
the original use. Leave applications without an archive unchanged.

Use the checked failure.damaged role for the reader's explicit stop.
Also use this stop when an argument count disagrees with a span length.
The ordinary std.os.abort overload taking a String reports the reason
and traps on the CPU. Never raise a catchable error or substitute a
default value. This call terminates and cannot acquire a failure handler
even when called through a function value. Check a corrupted count and
a reader rejection inside a catch. Neither may reach the catch body.


## 24. A common failure report

### 24.1. Selecting the factory

Use shared part 21 §§5–6 and the writer interface. The installed runtime supplies
its private import and export. Resolve that import from its wrapper
with the ordinary provider request. Accept only the exact private
export at that resolved package instance and module. A public export,
a name match elsewhere or the first matching class proves nothing.
Keep the requested source out of application exports.

Build a local Providers table in one routine. Register the failure
factory, executor and idle adapter there in that order. Expose the
completed table for selection by read loan only. Keep the failure
request numbers separate from the executor and idle requests.

Before selection, register the resolved instance with Providers at
each external adapter that can introduce a failure, including
`failure.host`. Consult delayed failure or close facts only for results
that have that work. Use BodyList to register the constructor operation
of a source Error. Selection alone activates those requests. Read each
reached use by request number and check identity again. Report a missing
or incompatible provider and a dependency cycle at the requesting use,
preserving the ordered path. An unreached provider adds no output code.

Require an ordinary, nonfailing, receiverless function taking two read
strings and one read optional detail and returning an owned record.
Check the actual field types, access and order. The record contains
immutable text and place, a mutable offered flag and the same immutable
optional detail. Its payload has an immutable closed kind and an immutable
code with exactly the alternatives int32, string and null. Every kind
is a distinct closed empty value. Resolve ordinals only from the
matching checked description. Never equate their order with an internal
tag number. The selected source supplies construction to all users.
Keep the ordinary report without detail distinct from a present Other
with a null code.

Check an unused request, private and public names that coincide,
a second package, a failing factory, wrong field mutability, a missing
code case, an accidental cycle and two callers of the same implementation.

### 24.2. The runtime type and constructors

Use the result of the selected report factory as Failure in every module
of the program, including the runtime. In the emitted project supply
the fault module as a typed tree. Its Failure binding names that one
result. Never patch an installed file. The command must not then copy
a second fault module to the same path. Keep a single source of truth
for the output file list. Preserve the existing runtime entry names
for operations with a static source position. Convert that position
to owned text when making the report. Never convert a dynamic place
to a literal. A plain error calls the factory with absent detail. Use
the same factory for the two-input constructor used inside the runtime.
A handler moves the existing report, including its offered flag.

Write the host operation as a typed function accepting the original
four arguments in order and raising that same report. Validate the
optional kind, require absence of a code if the kind is absent, and
preserve the distinction between absence, integer zero and empty text.
Use the checked host description's member order, the same ordered
member query used by the supplier. Construct the selected nominal arm
through the ordinary union operation. Never take the internal tag for
an ordinal. Copy the borrowed code before the call returns. Invalid
answers stop under §23.2. The function cannot return normally.
The outer handler already receives the program's report. Do not turn
it into a second native error or replace the original place.

Check a plain error, a typed detail with no code, both code alternatives,
a mismatched kind and code, an invalid ordinal, a caught and rethrown
failure and an uncaught failure. Check a fixed result, a reply held
under a ticket and a failed call against the same selected archive.

### 24.3. Native errors and host kinds

Use one binding for all overloads of a generated function. Declare
it once before printing the bodies. Only identical binding ids share
a name. Unrelated functions with the same spelling stay distinct.

An external call may raise the report itself. Return it by transfer.
For any other movable, destructible error, use its text when the type
can write itself. Otherwise use the native name of its type. Select
between the two at native compile time. Pass the message and source
place to the ordinary factory. Use a typed conjunction for the two
requirements. Keep this translation out of calls to the host raise.

Decode an ordinal in a separate total function from an unsigned
integer to the checked kind union. It returns one nominal arm or
stops on an unknown ordinal. The raise path then has one place to
copy the native code and build the optional detail. A missing kind
takes the separate checked path of §24.2.

Check a forwarded report and both native forms. Verify that the
generated module exposes both overloads under the same name, and
that an unrelated binding cannot join them.

### 24.4. Installed command

Use the shared failure plan from part 21 §6 and the writer interface. The
command borrows plan.failure for selection and output. A direct caller
supplies the same checked object with the output options. An absent
plan registers no provider. Resolve no export, shape or kind order in
the writer. Use the plan's factory for registration, its report and
detail ids for construction, and kind(i) for ordinal i below count().
Only reached requests activate the fault module. Check that the reached
provider agrees with the plan before emitting the first file.

Select the program once. Use that selection for the checked archive
requests in §23.2 and for output. If the shared command refuses an
archive or the installation, do not emit a build command. Test the
installed wrapper with the service fixture, including an unused symbol,
a missing archive and a private factory with the wrong module.

## 25. Text from ordered parts (26)

Use the standard variadic String constructor for a Join. The argument
order is the order of the source parts. Each argument has one read
and one conversion. Keep saved operands where shared placement requires
them. Use the ordinary string or literal directly. Use integers at their
checked width, including the least signed and greatest unsigned values.
Select the lowercase literals for a boolean with one conditional read.
Render a float once with the existing width-specific operation before
handing it to the constructor. The native boolean and floating spellings
are not the language contract.

When a proven append needs one converted suffix, use the same rule.
Evaluate all possibly overlapping or effectful suffixes before the first
mutation. For a replacement that reads its own target, preserve the
ordinary saved value before assigning. A constructor that has already
produced an owned string retains no loan of its parts. No private byte
allocation, size pass or write through a pointer is needed.

Check mixed literals, Unicode, both booleans, limits of the integer
widths, negative zero and a changed source used twice. Also check a
failed later operand, append to self and a field of a receiver.

## 26. Empty types (R8)

A class or record with no fields has an empty field list. Keep its
nominal type, traits and methods. Use the native fieldwise constructor
when the source has none. Print an empty statement in a body with
no members. Supply zero field arguments at a construction, including
when building an arm of a union. Entering an explicit constructor still
checks the selected output slot. With no fields that step writes
nothing. Constructor effects, failure, cleanup and the selected arm
remain observable.

An object's identity belongs to the source reference owner. Empty
values need no artificial field. Check two empty nominal types in a
union, a constructor with effects and repeated storage in a list. No
union discriminator may depend on the payload's size or address.

## 27. Output system (21, 27)

The native command builds for its machine. Resolve the output system
once in configure. Supply linux for Linux x64, macos for Darwin arm64
to the shared plan before collection. An unsupported build machine
cannot supply an archive. Never guess its system. The command uses the
same plan for native name collection and for the archive table. The
shared question chooses active names before the reader sees them.
Keep the ordinary target query in generated code. Do not repeat the
branch analysis in the writer.

Exercise a missing native name on the inactive side, and its rejection
on the active side. Build the installed command with the runtime wrapper
and an actual package for its private report. Compare the bytes of
copied runtime files. When the plan activates a generated fault module,
check that its report refers to the selected type and that there is
only one such file.

## 28. Text ranges and foreign bytes (19, 20)

Use a typed byte range expression containing the string, the first
byte and the exclusive limit. Print `text[byte=first:limit]`. The
result borrows from the string. Only emit this access inside a
checked range operation. It receives the original arguments once
in source order. A Position comes from a character boundary of its
text, including its end. Require equal text for the start and then
for the optional end. Only after both checks compare offsets and
raise the ordinary order error at the original source location for
a reversed range. A suffix uses the byte count of the receiver as
its limit. Build the owned result directly from the borrowed range.
Never form a pointer or assume a foreign offset is a boundary.

For `string.fromBytes` take a read span for the duration of the
call, with the actual origin. Construct `String(from_utf8=bytes)`
once and return it as present. Catch only the decoding error and
return absence. No text may retain a mutable byte source. A borrowed
decode needs a read result and shared evidence that the bytes stay
live and unchanged until its last use. The ordinary operation returns
an owned optional string. Its backing can change immediately.

Generate each helper at most once per module and only on demand.
Use existing position and fault entries for the same checks as
other text operations. Test empty and multibyte ranges, an equal
copy, a foreign end before the start, reversed positions, valid and
invalid UTF-8, and mutation of the original bytes after conversion.

## 29. Typed interface receivers (9)

### 29.1. Interfaces supplied by read loans

Choose one representation for each selected closed interface. Read
the reached InterfaceBuild operations and their deliveries from the
same selection used for dispatch. A nonempty set of local read
deliveries with read receivers, no owner and no incoming native case
needs only a typed view. Resolve it once before output. Keep the
source owner live through every read. Never take the address of a copy
of an object or of a temporary slice descriptor.

One delivery needs just its receiver. Store a typed read pointer to
the existing object with the receiver origin, or the read span itself
for a slice. Use the ordinary checked pointer constructor. For several
deliveries keep the existing dispatch number with one optional typed
field per delivery. The constructor sets exactly that field and leaves
the rest absent. Select a field only in its matching arm. Read the
concrete object through the typed pointer. A slice already carries
its element type, length and origin. Keep one evaluation of the source
and the existing requirement order. No untyped address, cast, backing
allocation or separate count belongs to this view.

A loan of an owner still needs to represent the live owner. Do not
apply this representation to an ownership transfer, a mutable
receiver, or a separately supplied native implementation. Test a
single receiver, two unrelated receivers, two generic applications
and a slice, with calls across a module boundary and on failure.

## 30. Owned and borrowed alternatives (10)

### 30.1. Host storage with native destruction

For a host union with several payload types, first apply §15 for
scalars. If Mojo can destroy the whole value at the checked end and
no arm needs a recursive box, store a UInt32 tag and one Optional of
the exact stored type per nonempty arm. The layout of a device argument
is separate. Use the original arm number even when the native types of
two arms coincide. Zero means absence, with all fields empty. Otherwise
exactly the named field is present. A zero-size object is present too.
The ordinary one-payload optional keeps its own representation.

The companion for a read has that same tag and one Optional per arm,
this time of its read form. Give it a fresh name after public names have
been reserved. It owns nothing. Lend from the active field in place.
Keep the origin of the backing object on the loan, the element origin
on a span and the original receiver on a call. A mutable view stays a
reference to the whole owner. A field read follows the selected tag.
Never convert a loan by copying its owner.

Construct from one evaluated argument. To widen or narrow, bind the
source once, test only the possible arms in the verified conversion,
and form only the selected destination. This also governs conversions
to and from a scalar choice or single optional. A conditional removal
from a collection remains inside its present branch. For a move, consume
the source and take only that field. For a copy, duplicate only the
selected, copyable field. The empty shell and the remaining optionals
end by Mojo's ordinary destruction. No word array, bit transfer or
conversion of an address belongs to these host operations.

Check a move-only class beside a string, a loan into the class, null,
a copy, a change, narrowing, widening, a removed element and failure.
A payload needing ordered cleanup or recursive destruction has its
own release path. Do not discard its plan by applying this case.

#### 30.1.1. Origins of optional payloads

Mojo 1.3 gives each optional's interior a distinct origin. A reference
to that value cannot claim the origin of the entire receiver. Use one
read origin parameter for each field whose read is a pointer. For a
read of stored fields, name each exact origin from the type of a pointer
to the corresponding value. These are compile-time queries. Only the
live branch may call the value accessor at run time. When there is only
one supplied backing origin, all inactive fields can use it too. A
pointer already in the view passes on unchanged. Neither an origin
cast nor a second backing copy is part of the conversion.

### 30.2. Explicit cleanup of an alternative

Use the fields of §30.1 also when a nonrecursive owner has a release
plan. Keep its explicit end, failure type and loop input. It cannot
be destroyed implicitly. A transfer consumes the chosen optional,
takes its value once, and ends the empty shell. Each other optional
which needs explicit destruction must be empty. End it as empty.
A transfer of absence consumes the shell too. It gives the destination
its absence, with no payload to end.

For release, test the tag before taking anything. End the unselected
explicit fields before invoking the checked end of the chosen value.
An exception from that end must propagate once, after all the shells
have ended. Use the existing ordered release for the value. Never
replace it with a native copy, implicit destruction or a cleanup on
the success path alone. Keep the separate work list for recursive
owners. Test two different destructors, a transfer, absence, a throw
during a call and a failing end.

### 30.3. Typed fields in a release traversal

A release traversal may reach the same union again through a list
or another independent allocation. This is not a cycle of inline
fields. Use the same typed optionals when no arm needs a recursive
box. Keep the existing release work list and the checked branch order.
A step borrows the owning storage until the nested step completes.
Select with the tag and give that step the live optional value in
place. A direct end may take it instead. Absence adds no work. There
is no separate allocation for a union payload to free. Do not emit
a recursive release method beside this traversal. Check the order
of drops on multiple levels, a native payload and absence.

## 31. Process storage

The shared compiler checks the factory and the two transfer bounds
under shared LLD 16, Process storage. A selected `process.slot` needs
one strongly owned value per closed type across all executors. Its
lifetime extends beyond shutdown of any individual executor. Never
supply this with an executor cell, thread-local value or private
global address. In Mojo 1.3 an immutable global constant cannot hold
a mutable, fallibly initialized owner. Reject this selected role in
link selection at its use site before emitting files. An unused
declaration has no effect. Only the checked declaration identifies
the role. Signal handling belongs to the service.

### 30.4. Recursive owners with inline fields

Use the shared recursive ownership groups and the inline storage
edges. When a closed group consists of ordinary classes or records
and tagged unions, a cycle through a union needs a finite size. Store
the inline recursive arm as an Optional of OwnedPointer to its actual
type. Read through that owner. Its read origin is the interior of
the pointed-to value. Transfer the arm with `into_inner` exactly once.
Never separate the allocation from its owner.

For a group with no borrowed fields, no failing end, and no other
planned work entering or leaving it, the release traversal can own
all pending values. Use one stack of type numbers and one stack of
typed values per member. Each number corresponds to exactly one
unconsumed owner in its stack. Pop a number, consume its owner, run
the hook before touching fields and put the owned children on the
stacks in declaration order. The last field therefore ends first,
including its descendants. A union sends only its selected child
onward. Absence and native leaves schedule nothing. Preserve the loop
argument if the hook needs it.

Each entry gives the traversal one owner. No recursive native call,
saved address, untyped payload or delayed free is needed. Consume each
empty stack after the last number. The enclosing type cannot end the
same child a second time. Do not split a group between this traversal
and an enclosing release that still depends on stable addresses.
Check a chain, siblings, taking an arm, and a read before the end.

### 30.4.1. Pass a typed union read by value

A read of a stored union is a small copyable view. Pass that view
by value at a call. Its tag and the selected loan travel together.
The callee owns only the view and never the value it names. Retain
the origin and read-only rights of the referenced arm. A stored
view can be used again. Do not change a mutable or owning input.

Mojo 1.3 can report an abandoned owner when a temporary read view
is itself borrowed by a call, the owner is consumed and an unrelated
operation returns a pointer with an unrestricted mutable origin.
This occurs even with a single integer and no recursion. Giving the
callee its own view ends that temporary at the call. Check a read,
transfer and subsequent state access in that order. Do not extend
the owner lifetime, cast a loan or add a heap allocation.

## 32. Shared owners and weak observers (13, 14)

### 32.1. A value with native destruction

Decide once from the closed payload type for both `Shared<T>` and
`Weak<T>`. If the payload needs no planned end or explicit storage
release, use `std.memory.ArcPointer[T]` and
`std.memory.arc_pointer.WeakPointer[T]`. This includes values of
ordinary classes and strings. An observed owner still ends at the
point chosen by the shared release plan. A copy acquires a strong
reference. Moving transfers one. A copied weak observer never keeps
the value alive.

Move the input into the native constructor once. Read the payload
through `ptr()`, whose immutable origin comes from the owner. This
operation cannot give the caller a right to change the payload. A
separate atomic or lock inside it retains its own access rules.
Construct the weak pointer with the named `downgrade` input. Use
`try_upgrade` directly for the optional strong result. Its atomic
compare and exchange cannot raise a zero strong count. There is no
check of the count followed by a separate increment in the writer.
Native destruction at the last owner releases the payload. Storage
stays with the observers until the last one ends.

Check a read through a copy, a successful upgrade that outlives the
original, repeated attempts after the last owner, and an observer
returned from a different function. Check that generated code for
these operations does not import the runtime's raw counter or access
a private member of the standard library.

### 32.2. Explicit end without failure or an executor

Use the same native strong and weak pointers for a payload with a
standalone consuming release method that cannot fail and needs no
executor. At an owner end pass that method to `ArcPointer.deinit_with`.
The public operation consumes one strong pointer. It calls the method
with the payload exactly when that strong pointer is the last. The
method already owns the hook and field order. No load of a count,
manual increment or separate storage release belongs in the writer.

Use the same call inside the checked release of a surrounding value.
A method requiring another argument, a traversal or an error channel
does not meet this callback signature. Do not discard the method's
result or supply a fresh executor to adapt it.

Check an observable nonthrowing drop with more than one strong owner,
a surviving weak pointer and an upgrade both before and after release.

### 32.3. An end that can fail or needs the current executor

For a nonrecursive structure with an explicit end outside §32.2,
generate one cell and one strong handle per closed payload. Store
an atomic UInt64 count and an Optional of that payload together
in the cell. Allocate it once with ArcPointer. The strong handle
owns one such pointer. The weak observer is a pointer to that same
cell with no claim on the payload. Native pointer ownership keeps
the cell alive during each operation, even after the payload leaves.
The cell's destructor consumes the empty optional. The strong handle
requires an explicit end.

1. Construction transfers the initialized payload and starts the
   count at one. Moving a handle transfers a claim. Downgrading copies
   only the pointer to the cell. Read through the immutable pointer
   while the caller holds a strong claim.
2. A copy and a weak upgrade use the same operation. Load the count.
   Return false at zero. Stop on the maximum before adding. Otherwise
   compare and exchange the observed value for its successor. Retry
   with the observed value returned on a miss. Only success creates
   another strong handle. A failed upgrade returns absence. A failed
   acquisition from a live strong handle signals a broken invariant.
3. Each consuming end subtracts one exactly once. Only the transition
   from one to zero takes the payload. Use the public atomic
   operations with sequential consistency. Zero cannot be raised
   again. The count protects the lifetime, never writes to the value.
4. End the moved payload with the original release plan and executor.
   Its cell is already empty. A failure travels out on the normal
   failure route, without a second end. A surrounding work list
   consuming a handle uses the same method. A recursive group needs
   its own traversal and cannot be treated as a standalone callback.

Check a copy, an upgrade holding the last claim, expiration after
failure, a cleanup that uses the executor and survival of an observer
past the cell's last payload. Use only public library operations.

### 32.3.1. Origin parameters in a shared cell

Apply the ordinary field layout of the payload to both the cell
and its strong handle. If the payload names read or mutable origins,
declare the corresponding parameters in the same order on both.
Use those parameters for the optional item, the pointer in the
handle and the initializing argument. This includes an owned job
with a callable field, even when the job borrows no user data.
Mojo disallows a wildcard origin in a stored field.

At each use, specialize both names with the enclosing field's
parameters or the ordinary function origins. Weak handles, upgrades,
copies and final releases use the very same cell. Leave payloads
without such fields unparameterized. Check both forms and a callback
inside a shared owner held by another record.

## 33. Loans across waits

### 33.1. A projection made in this body

A suspended frame may move. An address into its old fields cannot be a
frame field. Keep the owner and the selected position. Rebuild the
reference in the current frame where the program reads or changes the
place, including in cleanup. This is the same place naming operation
as for a short loan. A scalar read already represented by its value
needs no address.

Use the writer interface. At a possible suspension the live
support gives the granting operation. For a direct borrow of a whole
owner, a field or an element, use that borrow's checked place. Follow
the unique initialization through the temporary to the named loan.
A copy of the right gives no permission to choose a different grant.
Only omit a binding when its one producer supplies this exact path.
The owner and each saved selector remain live by the frame answer
at that suspension. Keep those variables in storage even when the
loan itself has no storage.

Keep index evaluation and the checked bound at their original points.
Use the saved index on every path out of the wait. A mutable source
variable is never a substitute for that saved value. Use the same
rule for a temporary argument and a local. A call result requires the
selection made inside that call and is outside this direct case.

Check a field, an element chosen by a call with an observable effect,
a change through a loan and a failing bound before the wait. Inspect
the frame fields as well as the result after a pending turn.

### 22.2. Local platform operations in the output

A runtime role may need a statement before its value. Build an ordinary
typed routine in the calling module, once per closed external. The
module's binding table decides names. Use the same call on the path
through a function value. Keep the selection and requirements of §22.
The routine receives already evaluated arguments. Pass the current
loop only to operations needing the executor.

For §22.1 allocation, free and prefix copy, take the element type from
the closed Pointer. Ignore an empty count or zero element size before
any access. For positive allocation check the count against the
largest signed native byte count divided by the element size. A
size failure is a Tsonic failure at the call. Copy and free are
nonthrowing. Their caller already guarantees valid allocations of
the same element type large enough for that count. The byte bound
therefore holds for those prefixes too.

For `diagnostics.stack` collect the target's own Error trace at this
operation. Return its complete text or an empty string when disabled.
For `loop.idle` use the common counter in §34.4. Return cumulative
nanoseconds as Int64. Never sum per-task clocks or reset a measurement.

Check all six service-independent platform modules in one Release
application. Use two distinct allocations with finally cleanup,
a displacement, an element type round trip and a one-element copy.
Check the target flag, all numeric results and the local operations.

### 22.3. The executor's shared slot

Use the executor state store already used by native libraries. Allocate
a distinct state index for each reached `loop.slot` payload type under
the library contract. Intern it with the other state requests in a namespace that
cannot be a module name. Constants precede these slots and the callback
table follows them. One program can have many executors. No executor's
state is reachable through another executor's slot.

Store a typed optional of an optional shared owner. An empty outer
value has never succeeded. A present outer value with an empty inner
value means initialization is running. A present owner is the published
value. Test in this order. On a first call mark initialization, invoke
the ordinary owned factory synchronously and store one shared owner.
Release the factory on every route including a hit and a recursive
call. A recursive call fails without clearing the original attempt.
A failed attempt clears its own mark. Never keep a borrow of the
executor over user code. Look up the typed cell again afterwards.
Return a fresh strong claim each time.

Use the ordinary automatic last-owner end for state held in a native
executor block. A state needing an explicit or failing end needs
the corresponding executor shutdown action before its block goes
away. Never silently discard that end. Check a hit with a different
factory, independent nominal types, recursive initialization, retry
after a failure and an owner still present after a wait.

### 22.4. A stored owner with its own last-owner action

A slot takes one claim. When Mojo can release that claim itself,
keep §22.3 unchanged. For a claim with a planned end, generate a
movable slot value for the closed type. Its single field is the
ordinary checked Optional of the shared owner. Carry the payload
origins as in §32.3.1. The executor holds an Optional of this slot.
Absence means unused. A slot with no owner is the initialization
marker. A slot with an owner is ready.

Install the marker before invoking the factory. Replace the whole
marker with the completed slot only after the fresh owner exists.
On failure remove the marker. Neither operation assigns over an
unreleased owner. Read the owner through the checked field and use
the same shared copy as a direct hit. A structurally identical
nominal type has a separate slot and last-owner action.

For §32.2 the generated destructor takes the owner if present and
runs its existing nonthrowing end. Consume the empty field through
the native checked empty operation. This uses the executor's
ordinary block destruction order. An end that can fail or requires
the executor must instead run before the executor goes away, as
§22.3 requires. Never substitute the nonthrowing form for it.

Check a throwing first factory, retry, reuse and final release with
an observable nonthrowing drop. Check the installed terminal token
and repeat the §22.3 cases with an ordinary payload.

### 22.5. End an executor claim while the executor is live

Use the same slot as §22.4 for the strong handle of §32.3. Its
destructor consumes only an empty item. The generated executor end
owns the release of every initialized claim on both exits. Emit this
end alongside the loop constructor only when a selected slot requires
it. The program exit gives it the loop and any incoming failure.
The common driver has already finished dispatch before the program
retires its storage.

Visit each distinct slot requiring this end once, in reverse slot
number order. If the slot was never filled, leave an empty marker.
If ready, take the claim into a local first. The empty slot now blocks
reentry during and after release. No reference into loop storage
crosses the release call. A release may still use a slot that has
yet to retire. Even a first initialization there will be visited.
Do not invoke user factories just to end a slot.

Apply the ordinary release plan to each taken owner. Keep the incoming
failure unless a later release fails. Continue with the remaining
slots in either case. Hand the loop and the last failure, if any,
to the normal program end exactly once. The remaining empty markers
have no action on the payload. Ordinary automatically released claims
retain the native block lifetime of §§22.3–4.

Check a release that needs the loop, two failing ends, unused and
reentered slots, an incoming failure, and both success and failure
of a one-turn main with the installed common driver.

### 33.2. A function returning an element of one input

For a direct call granting a loan across a wait, inspect the support
of the actual return operand in the called instance. When every
reachable return grants one element of the same collection input,
the only runtime choice is the position. Use a form of that function
returning the saved UInt32 index instead of the element address. Each
return uses its own checked selector. Calls with other requirements
retain the ordinary form. Share the form selection, naming and
ordinary-call accounting of the element routines. Never specialize
an external or an indirect function by inspecting a sample caller.

At the crossing call, pair the selected input with its actual argument
by position. Require the grant to supply that same backing. The direct
case here has one whole frame-owned collection and one initialization
of the returned loan. Use its field to store the position. The call
runs once with every original argument. It can still fail. Only a
successful return installs the position. All uses of the loan address
the element in the current backing. Keep the one bound in the producer,
including its original failure path. Neither side needs pointer
arithmetic. A saved position cannot stand for a choice of owners.

Check a selector with a side effect, several return sites, ordinary
and suspending users of the same function, a wait that really yields,
and an out-of-bounds failure. Check the field type and the location
of the bound in addition to the runtime values.

### 33.3. Forwarding an element position

At a return whose grant is another direct call, compose the callee's
selected input with that call's actual argument. Match the latter
to the return's backing in the forwarding body. An input may change
its parameter number at every hop. The number never crosses the
call as a slot identifier. The index is the runtime value.

When the call's temporary goes directly to the returned loan, pass
on the UInt32 produced by the matching position form. Preserve all
argument effects, failure edges and return cleanup. Use this form
only along the selected return path. Other calls made by the
forwarder keep their own results. The ordinary form of the same
function still returns its ordinary reference. Share each needed
form across callers. Follow only established chains ending at
element grants. Reentering a body while tracing the chain supplies
no evidence for a choice of origin.

Check reordered arguments and a changed index at a forwarding hop,
an independent synchronous call, the actual element after a wait
and the failure of the producing bound. No second call or conversion
from an address can supply the position.

### 33.4. Choosing a backing and a path

A result supported by either of two inputs cannot use the first
support as its owner. Apply the writer interface at both ends of the
call. Give each distinct path from an input a small tag in the
position form. A path starts at a parameter and names the fields,
union arms and at most one selected element in order. Two paths
that differ only in the evaluated index share a tag. One path
without an element needs no index. A whole input is the empty path.

A return emits its own tag. For paths without indices use UInt32.
Keep the single path with an index as UInt32 too. Where both a tag
and an index are needed the UInt64 position holds the tag in the
high 32 bits and the index in the low 32 bits. The two values fit
by construction. No address contributes a bit. The position form
of a forwarder can pass the result unchanged when the same ordered
paths map through its actual arguments. Parameter numbers are
translated at each call. A tag does not name a local slot.

In the waiting caller require a single initializing call and match
each path's actual input to a live support with that grant and
holder. Require its backing to be a whole owned slot. Keep all
required backings. At a use, choose the path with the saved tag
before accessing any element or arm. An unchosen array may be
empty. A conditional reference uses the current frame's origin
and is consumed at that use. Never put it in a field. The original
producer still owns evaluation, failure and cleanup.

Check both choices after a real wait, including an empty unchosen
input, two fields of one owner, a forwarding call that swaps the
owners and ordinary calls to the same function. Check the saved
field and the absence of stored addresses as well as the values.

## 34. Driving one coroutine from the common executor

### 34.1. Select the private driver

The concurrency, command and writer contracts give the installed compiler a checked
executor plan. Request the executor through the installed Mojo
wrapper. This request includes the broker and the failure factory.
Register the plan with the same provider selection as failure
reports before walking bodies. Check the failure factory by its
own requests. The first provider need not be a failure provider.

Use the shared selection of the five private roots. Only emit an
entry driver when the selected body index contains the plan's run
instance. A configured wrapper alone selects nothing. Keep the
callback and port types from that same plan for the adapter. Apply
normal body selection, dependency order, naming, linking, release
and failure rules. A private root gives no public entry, symbol
alias or native requirement of its own. Generated code uses the
selected instance and type names. It never searches for an export
by spelling. The direct compiler interface without a wrapper has
no installed driver to request.

Check a program with no explicit call to the loop. Its selected
driver and dependencies must reach Mojo even when application
code names none of them. Check the public entry list separately.

### 34.2. The one-turn coroutine at the entry

The first binding is an async main that needs one turn. It has
no inputs, no reached suspension, sequence advance or independent
task and returns void. Use the common driver when it is present.
The generated entry registers one main, then calls the selected
run function. Ordinary calls to the source function retain the
ordinary task result. Keep the existing launch for forms whose
wake and close paths still belong to the native loop. Do not run
both schedulers to advance one task.

Use two private, zero-capture function values of the exact
incoming types in §34.1. In each type take the next local number
after the selected program suppliers, before native dispatch.
There is no object to recover from an address. Invocation and
release use the ordinary function table. The incoming answers
supply the loop and the physical failure channel even when the
source supplied no function of this type.

Resume constructs the checked main frame and steps it once with
the owning loop. Its typed result and storage stay local to the
turn. On normal completion reclaim the void result. Propagate a
body failure through resume. No frame exists before invocation
or survives its return, so end has no captured value to release.
Cancellation before the first turn must not execute main.

Call the selected `run()` without a listener argument. The common
loop owns listener delivery and its result. It propagates the complete
unaccepted report on the ordinary failure exit after shutdown.
Forward that report unchanged to the program's final sink. No extra
callback, copy, second offer or refusal slot exists in the adapter.
Propagate startup failure without reporting completion. On normal
return keep the status from the driver.

Check a successful and a failing main through the installed
wrapper. Check that no source call is needed for the callback
types to receive the owning loop. Check a normal caller of the
same callback type. The common loop alone controls admission,
dispatch and retirement.

### 24.5. Reading a host detail in the executor

A read of `failure.detail` needs the checked report even when no
selected function creates a new error. Request its factory for
that operation. Refuse an unbound read just as for `failure.host`.
The shared plan checks that the read returns the same optional
nominal type as the report's immutable detail field.

Copy that field once from the supplied error. Keep the optional
value intact, including an absent detail and a present detail
with no native code. Never reconstruct the detail from text or
consume the error. The broker may inspect it and then throw the
same error. Check an absent detail on a plain error and inspect
one produced by the service twice across a rethrow.

### 34.3. A returned owner while the broker ends its guard

Returning the wake capability in `arm` first ends a guard and then
releases the broker owner. The first action cannot fail. A later
one may fail and discard the return value. The shared projection's
failure fact describes one action. It cannot answer for the tail.

At slot planning read the projected `Lose` actions, the actions
that discard a pending result. When one needs an owned value,
give that result a home before deciding which returns can stay
as expressions. The write evaluates it once. A successful exit
transfers it. A failing cleanup releases that same occupant.
Preserve the existing evaluation and transfer order for returns
with no remaining disposal. No second failure analysis or scan of
the possible tails is needed.

Check a nonfailing inner cleanup followed by a failing outer one
on return, including exactly one discard and the successful path.
Exercise the broker's own return in the installed application.

### 24.6. Claim an owned failure before the first offer

For the checked `failure.claim` role select the report factory as for
`failure.detail`. Generate one ordinary local routine with the checked
mutable argument. Read the report's `offered` field. Return false if set.
Otherwise set it and return true. The checkout and update take place
during one exclusive call with no failure, listener, copy or new task.
Neither the text, location nor optional detail changes. No atomic
operation is needed. The common owner dispatches listeners only after
the exclusive call returns.

Check two claims on the same report through a rethrow. The first
succeeds, the second does not, and the message and detail survive.

### 34.4. The common loop and its idle counter

The concurrency, command and writer contracts supply the broker and executor through the
same wrapper. Register the checked executor at selection. Use the
broker's selected `idle` function for `loop.idle`. It has no source
arguments and returns Int64. Apply ordinary loop and failure passing
to that instance. Read no separate native poll counter. Keep the
identity in the output names alongside the executor plan.

Check a program with no executor operations, one reading only idle
time, a successful and a failing immediate main and an ordinary
callback sharing the resume type. The installed command must still
report only one final failure and must select no private driver for
a synchronous main without executor work.

### 14.1. Two temporary changes through a function value (23)

At an indirect call apply §14's two checked, distinct constant
subscripts to a single direct, exclusive list root. Require exactly
these two mutable inputs and an ordinary synchronous scalar or void
result by value. The arguments must be temporary loans used only
at this call. Accept a local owner or a mutable list parameter
with no other loan of that root in the body. Exclude a retained
address or a pin of an element. A pin of the collection during
index evaluation does not move any element. Use the verified
producers, access modes and uses. Never infer that a third element
is free to move from the difference of the first two indices.

Keep the function value, original bounds and argument order. At
the call, save both indices and the last index. Exchange the second
element with the last and pop it into a local. If the first index
was last, the first element now occupies the second index. Pass the
list element there or at its unchanged position, and the local,
to the original function value. No reference to either moved
element may survive the exchange. Keep the incoming loop argument
and ordinary failure channel.

In one finally block append the changed local and undo the
exchange. Pop keeps capacity, so append cannot allocate. Restore
the list before exposing the result or the failure to the caller.
Do not copy the elements or shorten the list during input checks.
Check each order, neither index last, a mutation followed by a
throw, a failed second bound and a returned value. A live loan
of element two at a call with zero and one in a three-element
list excludes this form even when the two arguments are disjoint.

### 34.5. An entry that waits for a common subscription

Use §34.2 for an immediate main. When the selected program reaches
`task.suspend`, bind the waiting entry to the same checked executor.
Use its private resume and end suppliers. Give their shared routine
one extra Boolean indicating close. Admission still precedes the
first step. Ending an unstarted entry does nothing.

There is one entry per executor. In §22.3 storage reserve one
optional `OwnedPointer` of the concrete entry frame at a private
position. Create the owner on first resume. Move the owner out
before calling the body and put it back only on suspension. Moving
the owner preserves the locations of the fields. No reference into
executor storage crosses a call. In particular a nested slot
initialization may grow the executor's storage. Recover the slot
again for the write.

On a normal end or a throw there is no parked owner. Close of a
parked owner first consumes the outstanding subscription, then sets
the frame's closing flag and steps its checked close continuation.
Pass a failed cancellation through the frame's pending failure.
The continuation owns the remaining ends and their replacement
errors. Neither a failed step nor a second end can run the frame
again. The common loop alone decides when to invoke the suppliers.

Check two waits in one entry, a local across both, normal and
throwing completion, and disposal of an unreferenced pending wait.
Keep the ordinary one-turn entry free of this storage.

### 34.6. A subscription and its delivery

Select `task.suspend` through the checked executor plan of shared
the concurrency, command and writer contracts. Use its current, subscribe, cancel, port and
post instances and the published incoming callback types. Never
look up a library function by spelling. Both source overloads
consume register and detach once. Supply an absent live question
for the two-input form, otherwise transfer the question into the
selected optional type. Subscribe owns registration, readiness,
the live question, detach and its failure, and cancellation. A
throw from subscribe returns no task. A timer is ordinary library
code above this operation.

For a single entry coroutine whose void waits come from this
provider, use a move-only pair of numbers for each delivered task.
One is the cancellation ticket returned by subscribe. The other
identifies its result, which needs a name before subscribe can
take the delivery function. Issue increasing nonzero UInt64 names
within this executor. Stop before reuse. Only the checked delivery
function type needs a field for this number. Ordinary suppliers
store zero. Use a private supplier number after the ordinary ones.
Its only capture is the number. It owns no native address.

Keep completed answers by result number in executor storage.
Presence means delivered, including a successful absent error.
A pending entry has one current wait. Store its result number and
the consumer ticket from current. A delivery puts the owned error
or absence into the table before posting that ticket through the
checked port. Never post for a different result. A completed
unobserved task can be awaited later without a second post.
The common subscription is taken before delivery and cancellation
removes it before calling detach, so no callback can repopulate
a retired answer. None of these records schedules a turn.

Consume the task into the entry's pending position on await.
Save the checked continuation before suspension. On delivery take
the answer once and raise its error at the original await site.
On abandonment discard any stored answer and cancel the matching
ticket. Clear the pending position before any reentrant close.
Use the same disposal for a task dropped before await. Select no
native pending frame for a suspension. Do not substitute this
representation for other task producers or other result types.

Exercise an installed program with two timer waits, synchronous
notification, a failure through delivery, close before completion
and a wait with no live claim. Inspect the checked entries and the
user callback using the same type. Check that an empty entry and
a program without subscriptions acquire none of this machinery.

### 34.7. Worker claims

Bind `worker` through the checked executor manifest of shared
LLD 9. A reached `task.spawn` selects this procedure and `current`.
Once a worker has a result cell and owes the owner a post, call
`worker()` on the owner before returning pending. Make no claim
for a start that failed or a poll that already has a result.
Deliver through the same port and post as other completions.
The common executor counts these claims. Keep no target counter.

Supply the field even in a private provider used by an application
without workers. The immediate one-turn test provider raises on
any worker claim. Check that it links an immediate program without
making one. This fixture cannot check a real worker completion.

### 34.8. Mixed producers and weak-only library layouts

Use this form when the checked subscription provider and a task
body other than the entry both occur. A result type alone cannot
select its producer. The same void handle can come from subscribe,
a local function, a method, or an arrow. Nonvoid children can await
those handles and deliver their own values to void callers. Use the
same form across calls, returns, lists and interfaces. A native
pending operation with its own completion contract still needs its
own adapter.

Keep the checked resume, end and delivery callback types. Reserve a
distinct local supplier for each selected coroutine after the entry
supplier. Its only capture is a nonzero result number from §34.6.
An ordinary callback or the entry carries zero here. Never reuse a
number in the executor. Index each coroutine's parked owners by
this number in a separate typed table. Take the owner before
stepping or closing. Look up the table afresh before parking it.
An obsolete end has no owner. The number cannot address a later
occupant. The common executor owns the only ready queue and all
admission, liveness and retirement decisions.

A call builds a concrete frame in an `OwnedPointer`, moves the
inputs into its fields and steps immediately. This is the fixed
place for a coroutine admitted separately by the common executor,
including one whose caller could otherwise supply space. No
caller address survives in the admission record. Apply the same
placement decision when deriving origins, declaring the maker and
passing its arguments. Sequence request storage is unchanged.

A frame owns at most one awaited handle. Move it into the frame
before testing readiness. Save the checked continuation on absence.
Admit a pending child with enter and both claim flags false. Remember
its ticket in its returned handle. When a frame parks, associate
its awaited result number with that frame's ticket. A resumed
frame rechecks readiness. A delivery publishes its value or failure
before removing the single waiter and posting through the checked
port. A delivery without a waiter needs no post. The entry keeps its
main claim. No child inherits the entry's waiting position.

A handle identifies the result, the kind of cancellation and the
ticket. Store an owned success value in the table for its exact
result type. Use presence in the answer table for completion as in
§34.6. Take the awaited handle, answer and value once. Deliver a
failure at the original await. Release an unread successful value
with its selected end. On close take the waiting handle and remove
its waiter before calling cancel for a subscription or stop for a
coroutine. Pass a failed cancellation to the checked close path.
A failed body is an answer. A failure while closing is an end
failure. A terminal frame cannot be stepped or closed again.

A weak field can require the physical shared cell even if no strong
owner is ever destroyed in the program. Emit the payload end in
the strong owner only under the same selected release demand as the
payload's own end. A constructor signature alone cannot introduce a
call to an absent release routine. Keep the cell layout identical
for all views of that payload.

Exercise node:dgram, both node:readline modules, node:stream and
its consumers and promises modules, and node:perf_hooks with the
installed libraries. Check emission, native compilation and exit
for all seven together.

#### Adapter contract

Select the common driver when any of `task.suspend`, `task.background`
or `task.spawn` is reached. Start it also for a synchronous main.
For this path `valueType` of each checked `Task<T>` is the move-only
`tsonic_types.SubscriptionTask(answer_key: UInt64, ticket: UInt64,
kind: UInt32)`. Zero kind is a subscription. Other kinds identify
typed result stores. Ticket zero means the result is already stored.
`release(deinit self, mut loop: Loop) raises Failure` consumes the
owner. No caller uses `leave` or accesses a native address.

The following generated operations belong to this adapter.
`background_task(mut loop: Loop, var task: SubscriptionTask)
raises Failure -> UInt64` transfers the handle to one checked
`enter(resume, end, False, False)`. The returned ticket is the
cancellation right. The void end callback supplied to the caller
captures only that number and calls checked `stop(ticket)` on the
owner. Stopping, releasing the callback and completing the task
are three different operations. An ordinary Background transfer
discards the number. A background poll takes the answer or installs
its own waiter. Background end takes and releases any remaining
handle. The common executor reports a failing poll or end.

`enter(resume, end, True, False)` owns the entry. Invoke `run()`
once, after admission. All callbacks, including those from
synchronous main, use this executor. Only the owner takes a native
completion. The native side publishes the typed outcome before
`post(port, ticket)`. No second ready queue, borrowed frame or
invocation of user code on the posting thread. Use the worker
claim of §34.7. Closing removes the wait before cancel. Reject a
missing post path at selection. The old inbox alone cannot wake
the common port.

Writer calls in `emit/adapters/mixed.ts`

- `backgroundTask(link, loop, task): ExpressionId` builds the transfer
  call and returns the cancellation ticket expression.
- `nativeTask(link, loop, result, work, place): ExpressionId`
  takes the closed Task type id, an owned Transfer expression and its
  source location. The result
  expression owns one mixed handle.
- `callbackWithKey(link, type, number, key): ExpressionId` in
  `emit/types/dispatch.ts` supplies the checked callback. The
  additional capture field is `answer_key: UInt64`. The entry uses
  the first number after the ordinary suppliers. The next number
  is reserved for the background stop callback. Other generated
  actions follow. No user callback acquires a stop right.

#### Native completion on the common port

`FinishedJob` requires `Movable`, `Deinitable` and
`finish(deinit self, worker: Bool)`. The existing `Job[W]` and the
generated typed job both satisfy it. `Loop.submit(job)` and
`PoolShare.submit(job)` transfer a finished job into the same pool.
`PoolShare.add(work, sender)` submits the existing job. Keep one
allocation per order. Specialize the allocation, take, drop and free
with the same closed job type. The queue owns that block until a
single take or destruction. Never carry a reference through unlock.

A generated job owns its Transfer input, a shared typed outcome cell,
the checked port and its consumer ticket. Publish the result or
failure under the cell lock before posting outside the lock. This
includes failure to start a worker. The consumer takes the outcome
on the owner or retires the claim on close. Posting after retirement
cannot resume it. When the pool is closed the executor has already
retired the waiters. Dropping a job still in that queue therefore
requires no post and must release its input exactly once. Do not
publish through the old native inbox on this path.

### 34.9. Sequence requests, admission and worker ownership

The checked point chooses the wait. A task body may contain both
`Await` and `Advance`. Only `Await` owns the handle in `awaited`.
For `Advance` retain the checked sequence request and test its
answer in the producer head. A ready item or end continues directly
through `arrived`. Do not read an empty task slot at an advance,
on a wake, or during cancellation. A suspended sequence request
cannot be resumed by a task ticket without its own producer adapter.

Distinguish the core `Background` transfer from the callable
`task.background`. The former has no failure edge. Keep a failed
admission or its replacing end out of the caller's catch and offer
it through the checked uncaught entry. A task failure after transfer
remains a task failure in the common executor. Take the failed
handle once. On success let its consumed release discard any unread
typed result. The callable operation still propagates an admission
failure to its caller and returns a stop right only on success.

At worker entry take the transfer once as in §34.10. Return the
original Failure in the outcome of LLD 5 §13. Preserve the source
place, attached detail and listener state across publication.

Run the two stream cases, HTTP/2, console, both DNS programs and
filesystem promises with the compiled command and its corresponding
runtime. Include worker refusal, failure, late success after
cancellation and close with work still queued.

### 34.10. Owners across worker failure and traversal exits

The pooled job holds one full `Optional[Transfer_N]`. Its consuming
`finish` takes the work into a local before branching. The worker
runs it once or the refusal path discards it once. Keep the port,
cell, ticket and place on the intact receiver through publication.
The empty optional and those fields end with the job. A job dropped
before entry still owns the full optional and releases its work
without publishing. Neither path copies work or shares the job.

An element traversal can leave its loop by a handler that consumes
the list, or keep borrowing it through another iteration. If the
source owns a list with manual cleanup, use the existing `Space`
for that source. Fill it at initialization, borrow from it for
iteration and take it only on the selected release path. A later
throw then leaves the empty storage. The checked release actions
still decide the order and which failure escapes. A borrowed list
or a list with automatic destruction needs no such storage.

Exercise both paths with console, filesystem promises, both DNS
programs, HTTP/2 and the four worker programs of §34.9.

### 34.11. The source and the item of an element traversal

The loop keeps a loan even for a list that a call just returned.
To apply §34.10, follow that loan through its unique assignment
with `Fillers.lent`. For a loan of a whole temporary put the
owned temporary in `Space` when its release is planned. Never
transfer the obligation to the loan or end a caller's list.

Mojo's `List` iterator requires a copyable element. Use the
native loop only when the program permits copying the element
and the existing exit and suspension conditions hold. Otherwise
use the checked index and the original element access, including
for an immutable loan. Never add a copy operation to a ticket.

Run console and the HTTP/2 server, including their common executor.
For worker refusal, allow native startup to finish before limiting
thread creation in the example. Require the worker's failure text
in the caller. A failure during native startup proves nothing about
the refusal path.

## 35. Mixed functions and tasks (16)

### 35.1. Function alternatives without captures

A function value with only local suppliers and no captures stores
only its existing dispatch number. A function declaration, an
imported routine taken as a constant and a capture-free arrow all
qualify. A direct call still follows §4. Do not allocate a place,
supply a placeholder address or introduce an origin for the tag.
A value copied or moved into a list or another record has the same
representation. No separate lifetime or generation exists for a
number carried in the value itself.

Compute the need for an environment with the other closure storage
facts. Count every selected creation with captures, even when the
environment stays local. Use the shared outside answers for incoming
function values. If either kind can supply the type, preserve room
for the environment for every alternative of that type. An
interface uses its receiver layout, independently of this rule.
Spread origin requirements from the actual fields, including the
fields of containing types. Use the same answer at declaration,
construction and call. Do not change release duties.

Check a returned function, a choice between local suppliers through
a record, and a function type with both a captured and an empty
alternative. Inspect the generated types and run the chosen calls.

## 36. Checked forms in the host writer

These rows refer to the decisions of core. The left column describes
the writer at `7a0cbdf`. A fact belongs to the closed program, before
the printer sees it. Never infer access rights from the spelling of
an emitted name. No change here adds a native operation.

| Row and present limit | Mojo to write and the condition for it |
|---|---|
| 2. Only scalars select a native union. | Extend `Variant` to copyable alternatives that need no manual end. Select by the closed Mojo type. Preserve nominal wrappers for coincident index types. A value with a selected owner to transfer still needs §30. The native variant has no consuming `take` for such an owner. Do not turn that move into a copy. |
| 6. Constructors are methods but ordinary receiver calls still use a module name. | Define a direct synchronous receiver method in the object's own struct. Bind the first input to `self` with the original access, then pass the other inputs in order. Keep the source name in that scope. Exclude published functions, specializations, callbacks, hooks and receiver types whose native declaration belongs elsewhere. Do not emit a second forwarding function. |
| 7. A loan with an identity beyond a local expression can still lose its origin. | Keep a local reference as `ref`, including a direct receiver. For a projection needed after suspension keep the owner and path of row 24. A saved path is a value and contributes no origin parameter. An unproven returned origin cannot be replaced with a guessed input. |
| 8. A direct change of two elements excludes every method. | Apply §14 to the ordinary synchronous method too. Keep the receiver and pass the collection once with the two checked positions. Exclude receiver aliases and preserve the normal entry for any ordinary call. |
| 9. Interface delivery only gives a typed receiver to a closed set of local reads. | Use the receiver's actual pointer or span and origin for local views. Keep a typed field per delivery and the existing tag for alternatives. A mutable method needs an exclusive source for its entire call. A pointer to a loan cannot implement owning transfer or an incoming native object's destruction. |
| 10. Host recursive groups can still select word storage. | Keep the tag and typed optionals of §30. A recursive field uses `OwnedPointer`. A group containing different owning operations needs to preserve their order on one pending work list. Never inline through a cycle. A device value cannot import a host allocation or destructor. |
| 13. Only payloads with a standalone destructor get the ordinary shared owner. | Keep `ArcPointer[T]` and its native weak handle for payloads with a complete nonthrowing native end. Select strong and weak representations from the payload alone. A planned aggregate follows row 14 even when only a weak handle is used. |
| 14. The typed last-owner cell is restricted to local structs. | Admit acyclic containers with an existing complete release operation. The last claim takes the entire optional payload before invoking that operation, with the current loop if required. The weak observer sees zero even on failure. An edge back into this release group must be scheduled, never a recursive call to release. |
| 15. Some whole slots and field unpacking still use raw storage. | Use `Optional[T]` for a whole saved position that can be vacant. Initialize once, project only while present and take or clear at the checked end. Keep native field moves for a complete decomposition with ordinary destruction. A partially moved aggregate is not a full optional. Its remaining fields still follow the checked plan. |
| 16. The old progress sheet predates mixed tasks. | Use the typed tables of §34.8. The nonzero UInt64 key is the generation. A key is never recycled and allocation stops before wrap. Remove the entry on take. No callback can use the slot for a different generation. The result type chooses its table. Only the common executor orders callbacks. |
| 17. The old progress sheet predates worker publication. | Use one concrete finished job and one cell per result type as in §§34.8–10. Transfer work exactly once. Extract a result under the lock and release the lock before any callback. A late post cannot restore a cancelled claim. |
| 18. The old sheet has no width evidence. | The number operation uses `bitcast` only at equal bit widths. A different width, address or aggregate is not a numeric bit transfer. Keep the pinned shared declaration and Mojo's checked scalar width. |
| 21. The native inventory alone does not establish call rights. | Keep archive resolution on the selected system, export and checked signature in §§21–24. Ordinary value operations must not acquire a raw boundary. Leave a native binding out without its declaration, access and failure facts. |
| 22. The sheet records only selection. | An acknowledged subscript uses `acknowledgedindex` only for its own possible bound failure in ordinary mode. Test mode checks the bound then uses ordinary subscripting. Evaluate the position once in both modes. |
| 23. The indirect pair can move a third item. | Keep §14.1 only for a temporary exclusive pair. Without a fact allowing the last element to move past every other outstanding loan, the general indirect form stays out. A live loan of element two during a call with elements zero and one is enough to forbid that swap. |
| 24. The position result only represents a single input and index. | Implement §33.4 with a route per checked return. Map every input through each forwarder. Save one UInt32 tag or position, or a UInt64 for both. Evaluate only the selected field, arm or subscript after the wait. Keep all selected owners and never rebuild a bound or rerun the producer. |
| 25. The alternative map walk did a checked lookup on every step. | Keep `OrderedMap`. Its cursor traverses the original key slots in order and skips vacant entries. Use the same position for key and value. Replacement keeps its slot. Reinsertion after removal appends. No second map implementation is needed. |

Exercise the selected forms with ordinary calls and failures, both
choices of a saved path with an empty unchosen list, the two modes
of acknowledged access and the full set of 53 installed modules.
Record a missing shared fact rather than accepting a weaker condition.

### 36.1. The owner at a complete transfer

The 19 installed failures all concern a list whose element carries a
read origin. The cell's method has the origin of its receiver. The
standalone work list accepts one closed type. These are different
Mojo types. Select the typed cell for a container only when its whole
end accepts the payload as stored. Where the container has a free
origin and requires a closed step, keep the existing scheduled owner
until the step can accept that origin. Apply this choice to weak and
strong owners together. Never cast the origin to force the call.

Mojo rejects field moves out of a local even when every field moves.
For a checked complete unpack with ordinary destruction and no
interior loans, give the declaring struct one consuming method if a
field needs to move. The method takes `deinit self` and returns the field
or a tuple of the fields in layout order. Mojo permits only one
`out` parameter. Bind all tuple members in one declaration before
giving any one of them to the checked destinations. Reserve the method
name in the same scope as the user's methods and fields. Plain scalar
reads and the separate plan for explicit ends stay as in §36. Only a
complete unpack may call the consuming method.

### 36.2. Containers and saved owners

A list literal needs the declared element type before it enters the
optional cell. Evaluate the literal once in a typed local and move it
into the cell. At a returned loan call, the owner table grows by the
number of distinct paths, independent of the number of slots. Save
the complete mapping or roll back the tentative entries. The tag
continues to select exactly one owner after suspension.

### 36.3. Closed host operations and worker start refusal

Use the checked program's original slot, type arguments, access and
release group at every decision. These rules apply to the host writer.
A device kernel retains its separate by-value ABI.

* **2 and 10.** Admit native copyable text to the same distinct
  `Variant` alternatives as scalar and nominal copies. Match the
  closed representation. A tag and typed optional fields store a
  noncopyable host choice, including a recursive choice. For a
  recursive field on a typed pending list use `OwnedPointer`. For one
  on the mixed release stack use its existing typed `Box`. Take that
  box when moving the payload. On a stacked end queue the free and
  the child in that order, so the child runs first. The read type
  follows the actual field through the same projection. Device words
  carry only the approved device layout.
* **6, 7 and 24.** Discover position producers and their forwarders
  before marking ordinary entries. A call used only by a position
  forwarder does not require an ordinary body. Retain ordinary demand
  from other callers, callbacks, exports, methods used for delivery and
  address-taken functions. Propagate it to their forwarded callees.
  For each return map each nested alternative to a route of the caller.
  Keep every selected element index in producer order, also through
  reordered and differently sized choices. Keep one UInt32 for one
  component and the compact UInt64 for a tag plus an index. For longer
  paths return a fixed array of UInt32 with the tag first and a slot
  for each index. Unused components are zero. Save it in the frame
  once. Evaluate only the selected route on resume. No repeat of the
  call, the bounds check, an index expression or a map lookup. Use
  this form for a synchronous method whose proved root is an input
  too. An unknown backing, recursive producer, unrepresented map
  slot or text range cannot select an element path.
* **8 and 23.** Use only proved distinct element positions. A constant
  stored in a temporary is usable through its unique initialization
  as well as directly. Preserve the original evaluation and the
  shared joint activation requirement. Neither two distinct variable
  names nor two active loans permit moving a third element. Keep the
  indirect rule of §14.1.
* **9 and 16.** A closed local read view needs only the selected typed
  arms. A concrete value cannot enter a mutable interface slot by
  conversion (the generic contract). An existing interface keeps its own
  access. Never turn an incoming or owning receiver into a read.
  Preserve the storage of each consuming capture and its zero-call
  end under part 5 §13. A temporary callable used only in a known
  call can pass its environment directly when no owner or published
  callback retains it.
* **13 and 14.** Use the payload alone to choose the strong and weak
  representations. Keep §32.1 for complete native destruction. For
  an acyclic scheduled payload, move the claim from the receiver into
  a module routine whose cell and release operation have the same
  closed origins. There, decrement the claim count and take the
  payload only on the last claim. Use the existing typed release step
  even if it needs the loop or can fail. No origin conversion. A
  recursive group keeps the single scheduled traversal.
* **15.** Whole slots keep a single state of presence. A take makes
  the slot vacant. A present unit value is distinct from vacancy.
  An explicitly ended item must be taken by its checked release
  before destruction of the slot. For native destruction take a
  present item and end it first. In either case explicitly retire
  the empty optional before replacing its storage or ending the slot.
  Partially constructed storage still needs its field plan.
* **21.** Resolve each selected native operation by its own checked
  declaration. Require the archive and system proof for a C symbol
  and a linked trait per callable device input. Runtime roles never
  supply either proof. Apply the cancelled-work and undelivered-result
  end requirements only to a present thread or pool creation role.
  Store the worker result and the final delivery error separately.
  Keep foreign and device entries separate from the closed host
  optimizations.
* **Pool, part 5 §13.** Count active workers and outstanding starts
  together under the pool lock. If a refused start cancels the last
  reservation, detach the entire unclaimed suffix while still holding
  that lock. Reset the live queue before unlocking. Finish every
  detached order as refused in queue order after unlocking. The
  first of two simultaneous refusals may leave the other reservation
  responsible for both orders. A later submitter can start a fresh
  worker independently. Close takes the same queue but discards its
  orders after their waiters retire.

  In runtime/async/pool.mojo a claim takes one order, leaving an empty
  slot. When the empty prefix is at least as long as the live suffix,
  move each remaining order once, in order, into the empty prefix.
  Shorten the list to the live count and reset the head. The source
  and destination ranges are disjoint. Only empty slots are discarded
  under the lock. A claim returns its order to the worker for execution
  after unlock. Each moved or discarded slot costs at most constant
  work per preceding claim on average. List length stays below twice
  the pending count when nonempty. Capacity follows peak demand.

  In the runtime loop case keep two orders pending during a long
  sequence of claims and submissions. Check storage, execution order
  and single retirement of the remaining orders on refusal and close.

Exercise two reservations refused in succession, the changed forms,
thread contracts and the installed modules in the same run.

## 37. Native inputs, storage and scalar operations

Use the checked claims from shared LLD 14 §4 and the lifetime rules
in Mojo LLD 5 §14. The source marker's `binds` selects a reader export
by explicit import identity. Retain its stable id through command
linking. The reader verifies the ABI against its declaration. The
author supplies its contract only. A fresh read callback takes the
provider token through its documented callback trait. For a receiver
grant pass a dedicated transfer instead of an executor delegate.
Derive the closed transfer once per input binding. On an exclusive
guard grant preserve the guard and its pending end. Use the existing
mutex loan when passing a mutex to the factory. No lock operations
are inferred from module paths or source names.

### Thread storage

Shared LLD 16 assigns `thread.slot` one installation per native thread
and closed payload. One thread key owns a registry, independent of
loop changes. Identify a cell by its checked closed type. Enter an
initializing state before invoking the synchronous factory. Reject
recursion, remove a failed attempt, and permit a retry. Retire an
unused factory on the caller. Retain a share of the installed result
and return a separate claim. Do not hold references into a growable
container across a factory call. Publish in completion order.

Close admission before retiring shares in reverse publication order.
A thread started by the runtime closes its registry before returning.
The main entry does this on normal and exceptional exit. A native
caller uses the key destructor on thread exit. Keep the key valid
through all such calls. The checked contract excludes a failing or
executor-dependent end. Never substitute an executor slot for a
native thread. Check a failed factory followed by retry, recursion,
two executors on one thread, reused workers and independent threads.

### Wide integers and storage

Use shared LLD 1, details 01 §§1–3. Map the two integer domains to
Mojo Int128 and UInt128, including DType selection and the native
reader. Publish the four words most significant first. Form a wide
scalar from two exact unsigned halves and cast at the destination
width. For narrower negative values sign-extend from the declared
width. Floating values, characters, booleans and indices use only
their checked low words. Do not truncate through a machine Int.

Keep signed division and remainder on magnitudes. Check overflow
before narrowing. Preserve the complete width through shifts, checked
power, parse, formatting and conversion. Round once. Require matching
size, alignment and domain for a foreign scalar. A typed bridge uses
all sixteen bytes, low byte first.

Check the extrema, high-only words, signed shifts and exact midpoint rounding.

### Packed value classes

Shared LLD 1 §3 admits `packed(n)` on a Plain value class. Each
closed class has one layout. Query `program.packed(type)` with its
closed TypeId. Ordinary classes and structural records retain their
ordinary representation. A marker on a record is invalid in shared.

Use `count()` and `at(physical).logical` for the physical field order.
Select each field by its logical position in the class. Use the
plan's offset, size and capped alignment for storage. Preserve logical
positions in all expressions, initializers and deprecation labels.
Evaluate each receiver, index and value once in source order.

Mojo 1.3 can raise alignment with `@align` but cannot lower it.
Keep each naturally placed field typed. For a field whose required
alignment exceeds the placement guarantee, store its exact extent
in units of the capped alignment. Use native byte order. Transfer
scalar values through initialized bytes. A nested Plain value retains
its field offsets and tail padding. A fixed array retains its element
stride. Transfer only initialized leaves. Never read padding or expose
a reference to an underaligned value. Set the class alignment from
the plan, including any stronger outer alignment. Check that Mojo
can represent every offset, extent and stride at the selected native
or device boundary. Refuse incompatible storage at the requesting use.

For scalar values bitcast between register values of the same width.
For a whole nested value, walk only numeric leaves using the native
field offsets and array strides. Start the destination bytes at zero.
Recover the value in naturally aligned local `MaybeUninit[T]` storage
only after initializing each leaf. Keep an offset into the original
units for field and element projections. Apply `placeas` at byte
alignment for a byte view and at the checked leaf alignment for
a loan. Never reinterpret an intermediate unaligned aggregate.

For a value read or assignment use the complete projection to the
leaf. A loan or pointer must use the original storage and the shared
alignment proof through the full field and index path. A temporary
cannot serve a loan. In particular a first field at zero can be
borrowed when the class alignment is sufficient, even with cap one.
Check offsets 1, 2 and 4 after a byte, a stronger outer alignment,
an aligned loan, a rejected underaligned loan and an array of nested
values with unchanged neighboring bytes.

### Ordered atomic calls

Use shared LLD 9 §7 and the checked orders on the operation. Orders
are static arguments. Emit no runtime argument or selection for
them. Use matching native load, store and fetch-add, and a strong
compare-exchange returning its observed value on either outcome.
Exchange also returns the prior word. Evaluate each operand once.
Keep boolean storage at one byte. A pointer update preserves its
bits without gaining access to the pointee. Use the local form only
after the shared exposure proof. Its ordinary updates have the same
return values and wrapping width. Check the default and every legal
order pair, including mismatch and overflow of the smallest payload.

Mojo 1.3 has no public scalar swap. Implement exchange by a relaxed
read followed by strong compare-exchange with the requested success
order and relaxed failure order. Retry with the word returned on
mismatch. Only the successful update takes effect. Use the public
`Int(pointer)` and `Pointer(unsafe_from_address=...)` pair for one
nonnull native address on the supported 64-bit CPUs. Keep the
original pointer type and origin on return. Do no arithmetic on
that word. This operation neither reads a pointee nor validates it.
Use no hidden lock.

### Native reader bindings

For shared LLD 14 §4, derive a provider's calling convention from
its documented types, including the identities of the public
runtime mutex, guard, callback and transfer traits. Use the same
reader for all explicit native imports. Check the declared type
parameters and every input. Reject ambiguous owners and overloads.
Keep the native link id through import aliases and member selection.

Describe receiver escapes separately from written parameter zero.
Report a fresh callback, receiver handoff or exclusive guard on the
matching written parameter. No ordinary retention, callback or write
facts may stand beside a bound. The exclusive guard and mutex
borrows do not escape. The authored declaration remains a separate
contract. Preserve mandatory reader restrictions. Never infer
thread permission or absence of a safety condition from a signature.

At emission consume the checked provider id and the call input
including its receiver. Forward a bounded job in the same callable
representation through parameters and captures. Only the bounded
call wraps that callable for transfer. Shared verifies each possible
supplier through the join and accounts for thread exposure. The
writer does not reconstruct intermediate forwarding paths.

For a receiver handoff, resolve the actual argument with the shared
supplier table. A named function has no captured storage. A closure
with captures needs an owned block through join, even when a helper
or another closure carried the job. Locate that build in its supplying
body. A slot marked as carrying a job keeps the ordinary callable
type. A different use of the same named function remains independent.
Refuse a handoff with incomplete supplier evidence at its call site.
Construct the supplier table only for a selected receiver handoff.

### Writer inputs and construction

Use the published closed-type and provider queries before changing
the output tree. Copy a field number, count, binding or selected
operation out of its input table before a call that can mutate the
same owner. Keep a body on loan for its scan. Use a local mutable
table while collecting job storage and slot owners, then transfer
the complete table to its owner. Missing runtime names select no
runtime operation. For signed integers of up to 32 bits, extend the
declared sign bit in the unsigned low word before decimal printing.
