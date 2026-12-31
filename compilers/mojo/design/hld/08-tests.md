# 8. Tests

[The checked program](../../../shared/design/HLD.md#5-core-program) defines meaning. [The target interface](../../../shared/design/hld/writers.md) supplies target queries.

The tests run after a piece of work is written, not after each change.

[Part 8A](08a-dependencies.md) owns the dependency, runtime and native safety inventories.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `<subject>/<group>.test.mjs` | one group of section 2 | |
| `test/*/*.test.mjs` with fixtures beside the runner | programs, expected results and packages for the groups that use fixtures | |
| `architecture/rules.ts` | folder order, dependencies and the inventory in [part 1](01-output.md#1-directory-structure) | the disk |
| `architecture/functions.mjs` | input count and line count in Mojo definitions | TypeScript checks |
| `support/adapter` | entries of a checked program and links of the shared tests | expected results |
| `support/boundary` | native operations used by shared cases and their links | outcomes and user libraries |
| `support/target` | checked boundary operations and the pending turn of a case | calls, outcomes, case names |
| `support/build` | `mojo build` with the limits of section 7 | |
| `support/darwin` | shared macOS slots, the process group and its limits | selection of tests |
| `support/program` | compiles the sources of a folder and writes the output | `mojo build` |
| `support/natives` | hand-written facts and links for the native files of test programs | the package reader |
| `support/client` | installation, build and execution of a library client, section 8 | clients and expectations |
| `support/command` | the command, built once, and packages that it builds | |
| `support/environment` | installed npm sources and native Pixi packages in a project | running installers |
| `support/emission` | outputs, missing entries and emission failures for accepted cases | building Mojo |
| `support/cases` | reporting the emission results, optionally for one prefix | running calls |
| `support/entries` | the groups of entries that a single output can export | what the shared case expects |
| `support/signatures` | the kinds of types, the places of a signature, and which pairs the language refuses | the emission |
| `support/join` | the executor, constants and measured calls of joined cases, including a single suspended entry | installed applications |
| `support/frames.mojo` | case driver tickets for joined calls | production scheduling |
| `support/immediate` | the package-free completed-task case | cases that need a pending task |
| `programs/installed` | common library cases, including eight completed-task checks, run through the installed driver with optimized and address-checked builds | package-free calls |
| `support/blocks.c` | counts live heap blocks or routes macOS thread checks through the system allocator | |

## 2. Groups

| Group | Proves | How |
| --- | --- | --- |
| structure | section 5 | reads files |
| selection | only selected functions require links, distinct module paths, native representations, requirements and refusals | calls the public emission API with checked programs |
| output | operator grouping, stack depth, literals, escaped names, fields, imports, constructors and the launcher | compare generated text and build selected examples with Mojo |
| runtime | native operations and process events, including status, output and error text | build every program in `test/runtime` at `-O3` and with the [host memory check](#memory-checks). Run `loop` and `shared` with `-O1 --sanitize thread` too. |
| programs | shared applications with native printing, tests of the selected driver and the foreign interface, checks for live blocks and sanitizer errors | `mojo build`, section 4 |
| lifetimes | holder and control path combinations, frame and worker lifetimes | section 10 |
| cases | the results of the shared cases | section 3 |
| libraries | package discovery, origins, declarations, omissions, calls and the list for Mojo's own library | small packages and recorded tool responses for incomplete or unsupported signatures |
| contract | the shared command cases with the invented target, and new applications and libraries with the real command | the command built for Node |
| command | what the command writes and says | runs the command in packages |
| self | native compiler platform, repeated self-builds, source literals and independence from Node | [part 7](07-command.md#6-how-the-command-is-built). The platform check always runs. With `TSONIC_MOJO_PREBUILT` pointing to a finished native command also check literal bits and an isolated PATH without rebuilding it. `TSONIC_SELF=1` adds the self-builds and the JavaScript target on the native host. `test/support/platform` supplies the compiler’s subset of `node:fs`, `node:path` and `node:process`. |
| cost | time and number of blocks against Mojo written by hand | section 6 |

**Ticket.** For an ordinary owner and one with a fallible end, use the actual selected body, point outcomes and projected cleanup. Supply the native facts from FunctionLinks. Keep the selected failure bounds when there is no native link. Run the ten traces as source through the installed command. Count live registrations at the entry and close of a suspended task. Use a queued delivery for success or failure and an unopened sequence for the failing end.

**What each kind of proof shows.** A test shows that a form works. That the design holds, and that a rule is checked in the right place, is shown by reading the source.

## 3. Shared cases

Run a partial unpack of owned texts with no requested skipped output and check native ends. Fail the incoming value and then the old end separately, observing which value a handler sees. Close a suspended body with a local catch inside cleanup and another around the suspension.

Pair projected exits with expected traces. For `if(c)break;else continue;` change only one emitted destination with equal work. Require the test to fail. Include empty root and finalizer, preconstruction failure, failed replacement with Install, interdependent action flags and an observable last-owner hook. Reject missing failure answers.

Exercise every selected statement and expression form and every family in [part 10](10-machine.md). Read source for exact types, arguments, authority and order, then compare native traces. Require one invocation with its selected target at each call. Check a made copy without a declaration, a hook that fails on the third clone, shrink with multiple failing ends, reserve with existing spare room, whole replacement with an old narrowed arm, scalar limits, Message without a site and unary operations without a failure branch. Check constructor and ordinary completion separately. Check Storage, Cleanup with each supplied part and a representation copy with NoEnd. Compare the evaluator only within its domain.

Use same-spelled classes and imported aliases alongside real package uses. Verify ordinary bodies, one cleanup projection per body layout and no name-based emitter, extra allocation or second cleanup. Read the emitted roots for a purely synchronous program, launch without independent worker demand, mixed suppliers with a release-only executor edge and an exported library callback. Check refusal of missing evidence before any module is written.

- Run Elements on an empty and an offset slice, ordinary user iteration with removal and reinsertion, Scalars over supplementary characters, Producer with and without waits including a null item. Nest two requests over one backing. Continue or break through finally using the current position. Exercise a user Indexed count and an unused at with side effects.
- At both optimization levels deliver and cancel 50,000 linked frames, close an untaken result once, replace a child close failure in parent cleanup and stop an indirect visitor early. Check the borrowed executor at each visit.
- Close an Offer before and after claim and for a constant. Close a Wait and a waiting producer request before and after arrival. Fail the first closed action and a later end. Require the supplied residual departure, one delivery at most and last error. End idle handlers that spawn tasks registering handlers. Verify drain or close to exhaustion.
- Grow text and lists through a conditional suffix and wait. Count bytes, elements and allocations. Check the count and order of owner ends. Fail before and after Replace and check old versus installed content. Require linear work only with `Event.giveTo` for the matching store. Test a finished read, a retained copy and one detachment, ordinary copies and sole-spread capacity.

- Check independent moves and views up to the shared sizes and checking limit. Compare `if(p) take(move(a)); if(q) take(move(b))` with native bits and ordered ends. Record native tests, flags and bytes apart from checked rows. Grow nested transfers and partial constructors separately. Never enumerate combinations.
- Swap the two granted roots in opposite arms and call a two-writer routine. Repeat after a loop and in a finalizer entered by fallthrough and by return. Both distinct orders pass. Two editors of the same list fail before writing. Check the actual stores through `p[]` and `q[]`. Never reproduce the checker’s pair analysis in the emitter.
- Build a partial object in both orders, then fail before the last field. Fail the first and both ends separately. Compare the trace of each remaining action and the error with the reverse arrivals. Compare replacing an occupied a with filling an empty a after b. Let preparation fail with a absent and with a present. Check the saved position through failure of the old end and the new position after a true take and refill. After the last required installation exercise the hook instead. Record field comparisons and generated code size separately from independent moves.
- For `try { return make(); } finally { xs.clear(); }` fail the first remaining end. Verify that the cursor advances before the call. Check the rest and the lost result once each, even if they fail. On success deliver the result once.
- Enter the same nested finalizer with a pending return or error. Pause at an await in the inner one under CLOSE01, then deliver immediately, deliver later, fail, recover locally or close in separate cases. Check payload consumption once and the exact recipient. Check that no pause occurs until the supplied arrival leaves closing.
- Repeat through generics, an empty block, an end-only catch and an overwritten callable. Check `Repeated` across name and id, and selected versus unused missing and duplicate links. Unpack a long String with a hooked owner. Count live allocations and hooks. Test copied `m.get(k)` after clear.

The Mojo client in `cases/concurrency/async/task-name.json` waits for a task returned by another task. JavaScript reports JS_ASYNC02 on this program. The shared client places the child in a record and checks the results of both waits.

- A case entry opens its own platform executor, enters the job on it and closes it on every exit. The frame driver stays responsible for the pending ticket. Joined callers construct each union input from the selected payload types and lend from its owner for the call.
- Use the same language imports as the published corpus for local cases unless a case supplies its own. Cases that use common library types, including Mutex, run as installed programs. Keep one source module per case. Check the original calls in order, including calls after a failure. A group may share one command build. Select each independent call by argument and check zero live blocks at exit in both builds. Calls sharing a boundary trace run together, through the read that consumes the trace. Check suspended storage in the emitted module of the same application.
- Emit and build every accepted entry. For each selection with any export outside the called root and names, hold and build all its exports even when the same case calls another entry. Use separate valid selections for colliding exports. Verify entry lists in order, explicit empty lists and `MOJO_EXPORT` on empty library selection. Keep stand-ins for emission alone. Compile the same native client before and after an earlier export. Check stable names across aliases, reexports, applications, module collisions and anonymous records.
- **Library attributes.** The shared declaration fixture `test/programs/cases/attributes.mjs` supplies a marker that has no Mojo implementation. The selection test requires shared acceptance, then MOJO_ATTRIBUTE at the actual request with the marker and subject names and no output. The shared execution corpus retains all of its emission and execution requirements.
- Run the shared strict operand pairs in one native program. Compare the exact observation trace on success and at each failing prefix, including a nested receiver save in a later argument.
- Build the signature matrix from `support/signatures` with every kind in every allowed position, including empty local delivery sets. Check every excluded slice pair with the shared checker. Require SIG11 on the exact offending type in each signature, before any target call. Call an exported function taking a native callable or interface with no local supplier. Verify selected executor forwarding and one owned end even on failure.
- The cases of the shared compiler that have calls are compiled, and their results compared. Compare every call in the ordinary build and in the build with the [host memory check](#memory-checks). No call may leave a block of the heap behind.
- In both builds reject a warning about an unused assignment of a generated function value. Require each requested deprecation warning once at its specified file, line and column with its exact message. Compare by case name so reordering the corpus leaves the expectations unchanged. Missing, duplicate and unexpected warnings fail.
- For a build error or unexpected warning that identifies a case, record the first message for that case, omit its calls and rebuild the rest. Fail the test on every recorded case. If no further case can be identified, report the build failure immediately.
- Many cases are joined into one program, to share fixed build costs (P13). Each case has its own folder of modules in it. The caller resolves aliases of the prelude in input and result types back to their names in the prelude. An alias is local to the module that imports it. Records and unions of each case are in a module of that folder. Rename only the module in an import and the type at its use in the driver. Write each argument character once, escaping control characters, quotes and backslashes. Neither naming nor escaping can change program text or argument values.
- Build both programs as in [part 1](01-output.md#9-files-of-a-build). Choose common floating-point examples whose results are independent of contraction.
- **No list of exceptions.** A refusal, a failure of `mojo build` and a wrong result always fail.
- **Native callback isolation.** Use one function type inside a class, a union, a list, a record and a capture beside a native call with that signature. The aggregate representation remains the same. A retained native owner must be consumed even on failure.
- **The boundary module.** Select its target file before the ordinary check of a project. Keep the public names, callers, calls and expectations of the shared suite. The Tsonic bodies in `boundary.mojo.ts` implement the operations whose declared shapes only the program can name. They link the same native operations for observed effects. The remaining operations use native links directly, including operations on handles, methods, state, generic classes and callback inputs.
- **Case driver.** Use the shared case frame before descriptions. One owner admits a poll and an end per ticket. Borrow the caller’s executor during registration. Store no executor in the ticket. Wake only marks it under the lock. Poll outside the lock, coalesce duplicate marks and defer a stop during a poll to its return. Retire before calling end. Give each later registration a new ticket.
- **A pending task.** Implement the shared later fixture with an ordinary package call confirmed pending at return. Require a later turn, preserving the result and close rights without imposing an order on independent waits. The one-turn fixture queues one delivery without an external subscription. Its stop action is empty and independent of every input. The frame retires the delivery right on close. Test nonempty stop actions separately in the installation cases. Use the shipped runtime unchanged. The joined caller borrows the selected executor, drives pending work through the package frame, and consumes the typed result once. Close the executor after the final call in its group, including failure.
- **Native calls.** `support/boundary` links each used declaration of the shared boundary module. Its native file declares a trait for the integer callback, just as a package would. A read invokes the function directly. A kept function runs in a zero-delay handler that gives its result to the waiting caller and ends the function on both exits. Use the generated type of a transaction. The two overloads, receiver, constructor and method all use ordinary links.
- **State between calls.** For several calls of a case using the boundary module, share one selected executor. Its state records numbers in order. `notes` moves the list out and leaves an empty one. `drain` takes the same list and adds its numbers. Compare all results and check the heap after the last call releases the loop. Other cases keep the per-call heap check. Print fixed arrays in the same order and format as lists.
- **List arguments.** The shared call supplies nested lists as arrays. Write the items in order with the element type of the declared `List`, recursively. An empty list still has its declared type. Give a mutable argument a variable of its declared type. For a list of owners that the call empties, let Mojo require explicit disposal of the list, and fail if any item remains. Reject a list where another input type is required.
- **Calls that fail before returning an object.** The driver must be able to call the function and report the failure even when the type of a normal result has no representation in the case format. A fallback printer reports an unsupported result only if it receives one. No printed result can count as an exception. Do not choose the printer from the expected outcome.
- **An ended task.** Mojo continues at once ([part 5](05-tasks-and-threads.md)). A failure in the finalizer is already held by the task. Dropping that task cannot run its finalizer again. `programs/installed` covers a task in a hook, a task in a container, replacement, a handler reached only on close, other drops during a failure, return or construction, a finalizer before release of the result, and an error in a finalizer replacing a pending return. `support/immediate` covers the close of a suspended sequence beside an ended task. Check the exact value, error and release trace in both builds, and count blocks after every call.
- **Generated sets.** Use the shared generators, including signatures. Measure each set before including it. Choose a fixed seed and an ordinary sample that keep the complete suite on the reference machine within about 25 minutes. The release run can increase the sample. Record counts of programs, calls and refusals. The adapter supplies choices and bindings to shared selection and Supply. It joins the outputs for each batch, decodes one result per call in order and reports the first diagnostic of each rejected output. Neither a missing output nor a failed build can count as a language error.
- **Loop exits.** Observe release order through break, return, throw, continue to an outer loop, failing advance and close, and a break across nested loops. Keep an owner live outside the inner loop. Compare synchronous and asynchronous sequences.
- **Early close inside a handler's protected body.** Exercise a return across a handler with a fallible release outside it. Close at a wait or yield before the return. Count the releases through nested finalizers, check the last failure and ensure the handler never runs on close. Also exercise the ordinary return.
- **Loop exits and close.** Run the shared `ownership/control/early-ends` and `ownership/control/jump-transfers` cases. Include two intervening loops, moves before a break or continue, a field, a refill, a failing call, suspension in a task or generator and a direct exit. Check that the direct exit still uses a local. In `test/programs/cases/concurrency/waiting/pending-ends.json` end a pending task at a catch or finalizer, then check every release and the last error. The memory check covers the same calls.
- **Closure environments.** Run the shared cases for a completed task, a real wait, repeated waits, handover to an awaited call, an object field and both kinds of generator. Include automatic text in a loop, a straight line and a branch with the call outside it. Compare the optimized result with the result of the memory check. Check that a transferred descriptor retains the captured block through its last call.
- **Four forms of a generic function.** `cases/cases.test.mjs` takes the first eight seeds, including the refusal at seven and the closure release at eight. `TSONIC_FULL=1` takes all 37 seeds. Each accepted program runs at both optimization levels with the same comparisons as the corpus. Repeat the forms that release a running task with the original task in the hook and the same trace comparison.
- **Construction of an error.** Check the out-of-line call with a literal and a computed message. Run the generated program and compare the message and original place. Inspect optimized loops on successful input for writes of the failure fields. Compare all cost pairs with their handwritten controls.
- **Package owners.** Compile the ordinary owner, observer and promotion bodies. Inspect the absence route and last end, including concurrent release of two owners under the thread checker. Assert one payload end per round, preserving the backing even if that end fails.
- **Nested releases and chains.** The ordinary run takes the first twelve nested release seeds, the first two tree seeds and both orders of the direct chain and the outside-first order for shared values, mutexes, interfaces and closures. The release run with `TSONIC_FULL=1` takes all 80 nested programs, 24 tree seeds and 18 chains. Both runs use the full depth of each chain. Run each set twice with the same seeds and expected results. The shared form releases a sequence after the boundary operation `started` takes one item. The Mojo form releases a task waiting for the next turn.
- **Loans of constants.** Compare each shared case in the optimized build and with the memory check.
- **Applications and commands.** For a complete program build the files with the linked native operations and pass the arguments to the resulting application. Return the exit code and both streams. For the [shared command cases](https://github.com/tsoniclang/tsonic/blob/main/cli/command/design/21-command.md#10-tests) provide the command with the invented target and the actual command with its environment and printed build line. The shared steps check the files, findings and recovery. Tests of the form of Mojo packages, the native files and the command building itself belong here.
- Run all nine shared applications and all program tests using the common executor through the installed command. Install the wrapper with its real common and platform dependencies. Use the generated service package from the common run. The application and wrapper resolve the same common instance. Keep the in-memory cases for core language inputs. Use the package timer, suspension, channel and thread operations for pending fixtures. A worker proof checks its actual thread through a thread slot, then joins before observing the output. Both paths compare status and both streams in every required build mode.

### Evidence for the backend

Run every shared rule and the common check of the forms reached from calls in [the evidence check](../../../shared/test/cases/evidence/check.mjs). The adapter does not sample the corpus. The exact pending list must be empty before release.

Apply the [shared observation rule](https://github.com/tsoniclang/tsonic/blob/main/tests/TESTING.md) to both the writer and the runtime. Keep tests for a promise, a known defect or an observable result. Remove unused runtime functions.

Check each boundary in its existing suite. Selection rejects entry numbers outside the unsigned 32-bit range. A recorded declaration of a read span with an extra type argument gives no form. The cost tests inspect the four checks of a nested list update with arithmetic in the subscript and the moves of two spread prefixes, including elements with cleanup. A call taking two loans and returning a slice must remain in the spread, even when its arguments start with a full slice of the destination. A local object that holds a slice of the destination cannot prove its data disjoint. Each process hook may be installed once. The runtime test attempts a second registration in its own process and checks the termination and its reason.

## 4. Native runs

For an open wait with no delivery, the test driver sets an outside deadline. Check output and the forced stop. An early success or a language failure fails the test.

The command on Node emits the Mojo compiler. Build that output with Mojo, run the resulting compiler on the same package and build the output again. Run this second compiler once more. Give each generation a fresh output directory. Compare each relative path, the raw bytes of files including the manifest and the runtime, and the targets of native symbolic links with the reference. A missing, additional or different entry fails the test.

The self-build test also builds the JavaScript target with this host. The executable runs the JavaScript command cases with `TSONIC_JS_NATIVE`. The checks compare both generations file by file. They normalize platform paths, source-map comments and tag numbers for the comparison with the installed compiler modules, and compare messages for a source with characters of different widths. With an empty tool path pure Tsonic still builds and a native JavaScript file gives one error naming the file.

| Programs | Built with |
| --- | --- |
| shared applications and local programs in `programs/programs.test.mjs`, and `holders` and `transfer` in `programs/lifetimes.test.mjs` | `-O0` and `-O3`, with native arithmetic. Check each result against its expectation and count live blocks at `-O3`. |
| all of these except `primes`, `nulls`, `early` and `fault` | also the [host memory check](#memory-checks) |
| `tasks`, `loops`, `holders` and `transfer` | also `-O1 --sanitize thread` |

- `blocks.c` intercepts `KGEN_CompilerRT_AlignedAlloc` and `KGEN_CompilerRT_AlignedFree` to count allocations and live blocks. It counts allocations through those two functions only. The address checker alone does not establish that all blocks have been freed.
- At program exit the test reads the count atomically. [Workers can still be releasing storage](05-tasks-and-threads.md). While the count is nonzero the test reads it again every millisecond for at most two seconds. It requires zero. A program that deliberately keeps one block checks that the test reports it. The loop itself never waits for workers at exit.
- With Mojo 1.3.0, `--sanitize address` missed the loan of an ended stack value in [P32](../measurements.md). Check the input of each address operation on the output tree as it is built for cases, generated sets and libraries. It must be a name with storage, a receiver, a part of a place or the place behind a pointer. Its Mojo type must already be the type being lent. A mismatch is an internal compiler error, as an implicit conversion would make a temporary. A literal, a conversion or a call returning a value has no such storage. A temporary may be read within a call if its loan ends there.
- Apply one warning policy to every build. Allow only documented source-caused warnings with a verified category and location, and the exact requested deprecations. A generated unused function assignment always fails, including one named `b`. Never remove a line from the application's output because it resembles a tool diagnostic.
- Run forwarded applications in the same required modes as direct cases. Include both kinds of scalar assignment, Set and Match signatures, fixed Bool arrays, all operator pairs, slow fixed patterns, invalid even-length hex and early close with a failing async cleanup. Record both binary sizes separately. Reject a mismatched fixture that expects a native file solely from a dead use.

## 5. Structure

- Use the shared architecture inventory to reject proof-body imports in target sources and the CLI, including operation, slot and block identities, verified bodies, step readers and indirect exports. Check the public shared export list independently. The [body entry map](writer.md#body-entries) applies equally to host and device. Include generated copies, hooks, executable constants and program adapters in the same coverage as functions.
- Compare the declaration tree against part 1 and check the corresponding implementation once present. The post-change writer must have a single executable entry through the selected body. No file that reconstructs structure from verification steps may remain.

- Check the part 1 inventory both ways, folder entries, duplicates, runtime imports, Unicode and loan creation. Apply the import restrictions through aliases, relative and type-only imports, reexports, generated and transitive sources. Compile allowed readers. Reject forbidden imports, members, constructions, writes, hidden tables, fabricated proofs, false in place of a missing answer and a second route selector by equal work.
- Check TypeScript source dependencies and unused declarations under `src`. Allow imports within one layer or into an earlier layer. Reject file cycles. Check cross-folder imports against the public entries in [part 1 §2](01-output.md#2-imports). Require a row for each source module and an existing file for each named entry. Count at most 20 direct units per folder with the same helper as JavaScript, including every same-stem companion in its unit. Check JavaScript, TypeScript and Mojo functions for 120 lines and five inputs. The whole-tree pass uses the full name `src/index.ts`, so the shared checker’s exception for the exact name `index.ts` does not apply. Prefer fewer than 40 lines.
- No authored file has more than 1,050 lines: TypeScript, JavaScript, Mojo and C, also in `test`. A last line without a line break counts once. The number replaces no review of what a file owns.
- Check the local Markdown links and anchors in `README.md` and `docs`. Limit each page to 1,050 lines.

## 6. Cost

Apply the [fourfold limit](body-readings.md#line-charges) independently to every emitted routine and its attributable helpers. Record lines and bytes of the actual generated modules, including frames and wrappers. Exercise all fourteen readings through the real compiler. A design listing alone supplies no release result.

Each backend times the same function in Tsonic and by hand in the target language, with the same checks. Read the five shared inputs from the [compiler cost suite](https://github.com/tsoniclang/tsonic/tree/main/tests/cost). Keep the native controls and limits with the target. Report each ratio as generated time divided by hand time. Apply the [shared cost rule](../../../shared/design/hld/verification.md#cost-on-each-target). The default is 1.1. The exceptions below apply only to these Mojo comparisons. A ratio above its own limit is a defect. Check results and allocations even when timing passes.

- For scalar unions check the two assignments of the implicit copy. For a tagged union of a small struct, a scalar and absence, and for nested bitwise copies, check that Mojo supplies the copy. Neither form needs an explicit destructor. For two further text-bearing arms, count the tests for copying, copying a loan, lending and ending.
- The cost suite counts the emitted release steps and the size of the body per failure site for 10, 20 and 40 owners. A run cannot place a release tail inside a Mojo `finally`. The shared program fails after each of 40 acquisitions and checks the complete release order and which failure arrives. See the [build measurements](../measurements.md#4-release-runs-in-a-fetch-client). For maps alternate remove, replacement and reinsertion for a long run. Check order and reclamation of gaps. For each array form compare the public signature with literal construction, unfilled storage and the view used by an imported synchronous reader.
- Grow a local String and a field by ten bytes ten million times with `Event.giveTo` for the matching store. Check emitted writes first. Compare bytes, allocations and time with Mojo.
- Use 1.1 for basic operations, lists and sequences. Keep 1.2 for exchange index checks and text growth. Compare a sequence with a struct whose next stays a call. Compare five nested awaits with hand-written frames under equal containment. Allow 1.5 for scheduler, cancellation and failure.
- In the waits group use the shared waits, clock and tick facts of the shared test plan. Use the installed tick implementation. Require a pending result on return. Count each such start on each side. At 100,000 inputs check the sums and 0, 98 and 65 turns respectively for asyncReady, asyncWaiting and bodyWaiting. Use a native cursor with the same filter. Advance the loop on the clock only where the matching producer or consumer must wait. Record time and allocations for these three without a ratio limit. Measure each inlining change separately and compare the other pairs. Check all async groups with the memory checker. Keep growth of generated code below 2% for the compiler and the common programs.
- Compare delegated with a forwarding cursor, tree with a stack of split ranges and a leaf cursor, passed with an owned cursor parameter and stored with a cursor field taken by value. In repeated leave the first traversal on the break and start another cursor. Keep the same 1.1 limit as items. Count blocks on both sides and report each difference with the ratio. Never count a second call as reuse of a closed sequence.
- Allow one extra block per invocation of items, nested or passed. In passed, numbers(count) leaves its caller as an owned argument to consume. The writer interface gives no local storage grant. Its independent input record holds the arguments once for the traversal, with no allocation per item. All other timed comparisons with a limit allow no extra block. Count allocations for local versus escaping closures, objects and frames. Compare local and exposed counts and cells. Test reentry and last upgrade.
- Resolve the shared cost sources through the installed command. Count a pending turn after the checked subscription has suspended and before delivery.
- For the [paired functions](../../../shared/design/hld/verification.md#cost-on-each-target), compare the best of 15 times on each side and the result and allocation count of the final iteration. Pass integer inputs through an external function. Separately compare a 100 MB spread with allocation and `memcpy`. Check equal bytes in all 15 rounds and require the best spread time to be at most 1.1 times the best native time.

- The `operations` pair in `test/cost` measures a call through an interface, a function taking a closure, joining 100,000 parts, finding and cutting text in short inputs and in one million bytes, comparing text, spelling a number, a list of records, counting words, removing map entries, a union, an optional, a caught error and a shared owner. `lists/counted` already measures number keys. Use the same operations, inputs and answer with ordinary Mojo traits, closures, collections, `Variant`, `Optional`, errors and `ArcPointer`. Build at `-O3` and compare answers before timing and allocation limits. Repeatedly choose a shared owner by the preceding result so that the calculation cannot reduce to multiplication.
- For a labelled break, copy one shared owner per row and use it in an inner loop. Vary the stop across all cells and past the last cell. Release the owner on the jump and on ordinary completion. Compare with a hand loop that leaves both loops with a flag. The `Space` for the owner must add no allocation. The time limit is 1.1.
- Keep 1.5 for map removals, which preserve insertion order and maintain the gaps in the entry arrays. Use 1.5 for short cuts where each position keeps the source text and the byte index. Compare the long cut with a hand version that keeps both texts and checks that both positions belong to equal text and are in order. Also report the time against the raw byte offsets and check that answer. The raw loop does not incur the two retains and releases of the texts, so the checked function sets the limit. Use 1.1 for the remaining operations.
- For a size comparison build each operation twice at `-O3` with the same driver and one implementation at a time. Print the result. Record the byte counts of both executables alongside time and allocation counts. Use the same link options. The timed pair in one executable cannot give the size of either program on its own.

The [CPU vector measurements](../measurements.md#5-cpu-vectors) use
the library runner. All seven Mojo comparisons have the 1.1 limit.

## 7. Limits of a run

The default Linux test launcher caps each child at 600 seconds, six logical processors, 8 GiB of memory and 400 tasks with swap disabled. The inherited scope in section 8 can share its limits across clients. A limit must fail the run.

On Darwin the Mojo and library tests use one supervisor,
`test/support/darwin.mjs SECONDS MiB COMMAND ARG...`. Start an isolated
process group. Sample its aggregate resident memory every 100 ms.
Bound its elapsed time, resident memory and combined standard output
and error (256 MiB). On crossing a bound, stop the whole group and
report the first failure and keep its exit status. If the leader exits
while descendants still run, keep the deadline and the slot until the
last live descendant exits, even if it redirected both streams. Ignore
zombies when counting live processes and resident memory. Check that
a timeout gives one diagnostic and status 124 whether the leader waits
or exits first. On a normal exit preserve the command's output and status.
Keep the supervisor outcome separate throughout, including installed clients.
When using Darwin or inherited Linux timeout, give each launch a fresh
completion path in the runner's scratch folder. On Darwin pass it as
`--completed PATH` before the command. Only normal completion of the
supervised group writes the status there. Under GNU timeout the guarded
shell writes it when the command returns. Both runners fail before comparing
output if confirmation is absent or disagrees. Never infer expiry from a
stream or an exit code. Test a completed 124 and expiry with identical output.
Use 600 seconds and 8192 MiB by default.

Admit at most two simultaneous native builds and six runs of finished
programs across all worktrees on one Mac. A direct `build` subcommand
takes a build slot. For a build through another command, give `--build`
before the command. Keep the shared slot files under `~/tsoniclang/tools/slots`.
Acquire an exclusive descriptor lock before spawning the process group.
Waiting for admission does not count against the command's limit.
Release the lock when the group has ended, even after an interruption.
Leave the slot files in place. Run `caffeinate -i -s -w <supervisor PID>`
while the group occupies its slot, retry missed samples and report status
125 if 30 seconds pass without a measurement.

### Thread checks

The groups in sections 2 and 4 use `threadCheck` in `test/support/build.mjs`
to build with `-O1 --sanitize thread`. On Linux use the ordinary allocator.
On macOS Mojo 1.3 uses TCMalloc. The Apple thread checker can see two
workers writing to an address without seeing the release and allocation
between them. For macOS thread checks only, compile `blocks.c` with
`TSONIC_THREAD_CHECK`. The two allocation hooks in section 4 then call
`malloc` or `posix_memalign` and `free`, preserving the requested alignment.
Set `TSAN_OPTIONS=ignore_interceptors_accesses=0` so the checker also
observes accesses by `free`. Keep every report enabled.

In the macOS program tests, run the same check on two faulty controls.
Require a nonzero exit and the specific thread diagnostic in each case.
Two unsynchronized writes to one block must report a data race.
A worker reading the block after its release must report a heap use after free.

### Memory checks

`memoryCheck` in `test/support/build.mjs` selects the check for the host.
`test/support/client.mjs` exports the same function for library runners.
The runtime, shared cases, native programs, command tests and
installed library clients use it. Report which check runs. Keep the
ordinary checks of output, exit status, release order and live blocks.
The thread checks in sections 2 and 4 remain separate.

- On Linux build with `-O1 --sanitize address`. Run programs that deliberately
  make an invalid access only on Linux and say so in the test output.
  Require the checker to diagnose the invalid access.
- On macOS the Apple address sanitizer runtime is incompatible with the
  one Mojo expects. Build with `-O1` and run the program directly under
  the supervisor. Keep the status and both streams from this first run.
  Only if it exits with status zero, run it again with `--leaks` before
  its name in the supervisor command. Use a run slot and the same group
  limits. The supervisor runs `/usr/bin/leaks -quiet --atExit --` with
  `MallocScribble` and `MallocStackLogging` set to 1. Require a successful
  exit and a report of zero leaked blocks and bytes. A missing report
  fails the check. A program expected to exit with a nonzero status
  still has its status and output checked, without a leak report.

The Mac check detects unreachable allocations at exit. Overwriting freed
storage and recording allocation stacks help diagnose failures. These
checks cannot establish that every read and write stayed in bounds.

## 8. Clients of installed libraries

The reference package owns the clients, data, servers and comparisons in `test/support/run.mjs` and its helpers. Each provider’s `test/support/language.mjs` supplies the driver and provider paths together as `TSONIC_DRIVER` and `TSONIC_PROVIDER`. Run every shared client in the group. Any unexpected result or build failure fails the group. The driver knows no client names.

- Resolve the compiler for the installed fixture from `TSONIC_MOJO` or the first executable `mojo` on PATH. Use that same installation for the standard library and command wrapper. Check both forms.
- `await runClient(folder, provider, options = [])` takes two absolute paths and optional arguments for the printed Mojo build line. The ordinary build needs none. For a memory check use the [same selection as the runtime](#memory-checks) in a second fresh folder. The runner has written `src/main.ts` and the data of the client in a fresh folder. The driver writes the package description and creates an environment there with `support/environment`. It installs the provider by its npm name and version under `node_modules`, including `package.json`, `tsonic.json`, `src` and any `pixi.toml`. Native tools and package records belong to the Pixi environment. A client can live under the provider's own temporary folder.
- For a group of clients, `TSONIC_MOJO_COMMAND` names the absolute path to the command built once for the group. On Linux under `TSONIC_MOJO_SCOPE=inherit` all child processes stay in the same guarded user scope, sharing its processor, memory, process and time limits. Require at most 14 GiB, zero swap, a finite task limit and either an affinity or a quota of at most eight logical processors. Each child also has the time limit of section 7. Without these settings the driver builds its command and gives each child its own scope.

- The driver uses the command of `support/command`, built once. It runs `build`, the build line that the command prints and the resulting application in the client's folder. These steps are asynchronous so a local server in the runner can answer the client. Each has the limits of section 7.
- The result has `ok`, `code`, `output` and `errors`. A successful build also gives `command`, the absolute application path in an argument list for another run of that installed client. A normal exit gives `ok: true`, the numeric exit code, standard output and standard error, including line breaks. A build failure gives `ok: false`, code `"build"`, the numeric exit status of the failed command in `buildCode` and the diagnostics. Failure to execute or a limit also fails the run. Only an application exit can satisfy a test of an error exit.
- Before choosing the number of concurrent builds, measure elapsed time and peak memory of one client at low optimization and at `-O3`. Keep simultaneous builds within the available memory. Run the affected group during work and the complete set at the end of the group.

The command fixtures exercise imports from installed npm packages with
native files and reject dependencies visible only to the application.
The library fixtures check target selection, native version comparisons,
unsupported ranges with source locations and one ordered `pixi add` command
for missing or incompatible packages. An unused library contributes no
requirements.

## 9. Handbook examples

[Handbook examples](../../../../tests/TESTING.md#handbook-examples) describes the check. Set `TSONIC_MOJO_COMMAND` to the command compiled for Node. The client environment is that of section 8, from `support/environment`. Run the printed `mojo build` line with `-O1`. The Pixi commands of a page run in the prepared environment. The real npm and Pixi trial is separate ([part 7](07-command.md#release-archives)).

In the test environment, link
`std.mojoc` from the selected compiler and `max.mojoc` from the same
folder when present. A compiler installation without MAX can still run
the ordinary handbook projects. The GPU examples use the installation
with MAX and share the card lock with the kernel tests.

## 10. Combinations and lifetimes

**Where a value is held.** Run both sets of the shared `generated/combinations`
with the adapter of section 3. A function that borrows, one that owns, a loan,
an owner, an interface value and a guard each occur in an `if` arm, a `switch`,
a loop with `break` and `continue`, a `try` with `catch` and `finally`, across
`await`, across `yield`, in a task and at a thread boundary. Check all 48 pairs.
Keep supported grants, including those inside values. Reject synchronous guards
and unsupported grants at suspension. Exercise the separate thread restrictions. For each of the six task programs, close the pending task on leaving the scope and check that it never constructs the holder. A program in
`test/programs` also runs the legal forms on a worker with its own executor.
Only the input and the result cross threads. Compare the values and the
observed releases, including a second lock after releasing a guard.

**What Mojo cannot check.** Use the [rules of part 3](03-loans-and-releases.md#5-rules-for-loans)
and [frame layout](05-tasks-and-threads.md#2-the-frame). For each rule name
the operation, its owner and a program with a result, trace or refusal that
distinguishes a broken implementation. Reuse existing programs. Spread the
different storage layouts over the pairs and the lifetime tests.

- Check wildcard origins through local and projected places, weakened access,
  disjoint inputs, optional and tagged loans, a captured loan and a call
  through an interface. A conflicting write, escape or overlapping loan must
  fail in the shared compiler.
- A move through a pointer leaves an empty place. Fill it, then check that
  both owners end exactly once and in order. Exercise `placeas` on a struct
  with origins and a frame that resumes or closes. Check both the value behind
  the loan and the cleanup of its owner, including an unreceived result.
- Run the shared loan crossing tests. Compare named and inline owners across
  a real wait. Check reassignment, callback exclusion and environment lifetime.
  Test immediate close and Background separately. Verify refusal of an unsupported caller loan,
  normal entry return before completion and one result end. Run the shared shutdown cases with node-mojo.
  Accept or refuse a failure of main, a task or an end. Check the saved file,
  status and native close trace, including refusal while main waits.

Run the accepted cases as in section 3 and the programs as in section 4.
A diagnostic, an exact release trace and the count of live blocks cover
errors the address checker alone can miss, in particular P18 and P32.

Use the common package set in [part 8A](08a-dependencies.md#package-roots). Require a source tree for each package manifest. Exercise the private common root both with and without a manifest.

### Selected rights at union and optional boundaries

- For a read through a narrowed union, check that the next read receives the same borrowed arms. Require a copy for an owned result from the loan.
- For the installed optional owners in a suspended or stepped frame, check the single selected extraction on delivery to the owned parameter, including text and record payloads. Keep the native close, resume and allocation checks.
- For an exported union, check the declared alias in its source module. Resolve the distinct index imports there and verify that both extents survive together with the number and absence.

- Compile and execute a list wrapper through two element types, including its constructor, factory, append and count. Require a single declaration for equivalent closed layouts and a distinct specialization at each factory call. Check the result of both lists.
- Check a chain of local reads from an ordinary field. An owned result still copies its text. A blank line separating source statements survives in the generated function.
