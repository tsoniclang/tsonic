# 8. Tests

Test after the whole change.

Build a synchronous application with a private `twice(n: int32)` and an exported main. Compile and run
the generated Rust. Checking `twice(21) !== 42` must give silent success. With only the comparison
changed to 41 the process must fail and report the uncaught error containing `answer`.
Use the compiler API and a real native executable for each case. An omitted main must fail the second case.

Exercise the shared applications through `tests/programs/applications/run.mjs`.
The Rust test places the binding facts before the unchanged console declaration.
The test function in `print.rs` writes one line to locked stdout. A write
failure makes the test process exit unsuccessfully. No exception escapes
into a cleanup hook. The fixture supplies the function shape and Rust link
through the compiler API.
No spelling in the writer selects this operation. Compile the resulting crate
and compare exit status, stdout and stderr to the shared expectations.

For the shared applications, follow the requests of the source collector
into the common and Rust platform packages. Use the package contracts
unchanged. Describe each requested Rust file with the same owner,
receiver, argument count and result conversions as its actual exports.
Supply only traits implemented by that type. In particular, exercise
`weak` and `deep` with the allocation from the Rust platform crate.
Stage its Cargo manifest and native sources with the same runtime path
as the application. Check all outputs including the order of the final
releases at the full depth chosen by the common test.

The default command covers native runtime tests, debug shared calls and
manual storage and simultaneous slice projections under both Miri models. Run additional modes
separately. Record the input revision, counts, ignored cases and failures
for each mode. A passing default run alone cannot establish full coverage.

- Set `TSONIC_RUST_CASE_RELEASE=1` for release shared calls and programs, including the Ticket client. Use Cargo’s
  `CARGO_PROFILE_RELEASE_PANIC` to select `abort` or `unwind`.
- Set `TSONIC_RUST_CASE_MIRI` to `stacked` or `tree` to interpret the joined
  clients after checking compilation. Set `TSONIC_RUST_RUNTIME_MIRI` to the
  same values for runtime unit tests. Both require a prepared nightly home.
- Cargo JSON errors and warnings identify a case by target and source path.
  The driver records its name and first diagnostic and retries the smaller
  group, including subsequent groups before reporting all rejected cases.
  Runtime or driver errors fail immediately.
- Record unused_variables and unused_assignments separately when rustc
  identifies the author's declaration or the author's write. Require the
  exact generated file, primary line, binding spelling and operation kind
  in RustFile.authored. Use the structured diagnostic code. Require a
  warning, never an error. Count a diagnostic once per program and
  source position across group retries. A compiler initializer on the
  same binding has no write record. Unknown codes, origins, ambiguous
  locations and compiler temporaries still fail the case. Test both
  positive and negative classifications, including an error on a line
  that also carries an authored warning. Run every accepted program
  and compare all results under the same rules.

### Safety checks

Apply [the safety boundary](#safety-boundary) to each generated project and the runtime. Compile each safe tree with the Rust lint enabled. Include a negative case in a descendant trying to lower the lint and perform an unsafe operation. The compiler must reject it for that reason. Check the separate boundaries separately, including an ordinary access beside the acknowledged one and a test build of the same source.

Compare the [approved cases](#approved-cases) with the shared register when available. Use the same table in a standalone checkout. Each approved site must name its exact row and case, have a proof at the isolated boundary and have a test of its limit. An empty set of isolated sites grants nothing. A source acknowledgement, helper or package name cannot stand in for a site.

Inspect the writer, emitted Rust examples, runtime, packages, platform and helpers, including embedded client Rust. Identify each unsafe declaration, block, attribute and raw pointer form by file, enclosing item and exact source line, counting repeated lines. Include the current line number in a mismatch. Reject an unexpected site, a missing listed site, a substitution at constant count or a site on both lists. For a linked unsafe function reject a missing premise, a missing acknowledgement or one for a neighbouring call. Inspect the wrapper and require that conversion, argument evaluation, result mapping and cleanup stay outside the unsafe invocation. During conversion only, keep the outstanding sites in a second register. Each change may remove rows only. Compare with the preceding revision where history is available. Delete the register at zero and keep the absence check. Require a forbidden tree root for each converted runtime module. Source checks cannot prove the safety of expanded code. The compiler check remains required.

In the task cases check that the first poll occurs at Call, a retained failure reaches its later wait and an unread success ends once. Check selection with and without a shared immediate grant. For a nested immediate wait require two direct awaits and an early failure observed inside the correct handler. For a named task with intervening work require a stored outcome and ordinary wait. A recursive call without a proof keeps its independent frame. A contained frame uses a local pin when no grant is available. Exercise a recursive wait, handoff, pending close and a move through a loop.

Check direct methods for list count, pop and emptying storage against a client, including an empty pop. A releasing clear still visits every element in reverse order. For the direct text predicates cover both char and string arguments, including empty, combining and astral inputs. Retain source identity checks on count of a selected range.

Test nested non-ASCII ranges, empty and full ranges, comparison with a different allocation, thread transfer and extending a prefix while an old result survives. Check out-of-range and non-scalar boundaries before copying. Check invalid bytes at entry, repeated growth and the size of an optional string. Verify split, trim and match groups after the source owner changes. Check that a position can be reused on any valid scalar boundary in another text. Verify that a read lends the original bytes and a move transfers its buffer.

Exercise the cursor with a match at an empty boundary and a native iterator. Check unopened close, a moved remainder after one item, early exit, exhaustion, exactly one adapter call on close and no call on ordinary completion. Exercise contained and stored suspension with close before the first item, before a claim, after a claim and while a child waits. Preserve the last error in delivery order. Inspect generated local and stored constructors for explicit lifetimes and safe calls.

Check pattern construction in the application fixture with the real common package. Test both repeated literals and
dynamic input, case folding and invalid syntax. Inspect the generated Rust for a private reader and misplaced lint
allowances. Compare the staged runtime to the exact source set, including its root.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `<subject>/<group>.test.mjs` | the group in section 2 in its subject folder in part 1, with its programs, expected results and packages | |
| `architecture/rules.ts` | the order of the folders and the reading of the list in [part 1](01-output.md#1-directory-structure) | the disk |
| `architecture/safety.test.mjs` | exact site comparison, emitted examples, lint coverage and negative controls | contract approval |
| `architecture/approved.tsv` | isolated sites tied to the approvals in this part and part 10 | blanket authorizations |
| `architecture/remaining.tsv` | outstanding source sites during conversion | approved cases |
| `output/projections.test.mjs` | checked indexed field reads and writes, lazy payload selection, complementary variants and guards retaining their original evaluation | |
| `output/places.test.mjs` | ordered integer, boolean, text and tag patterns, duplicate keys, changed places, effectful suffix and long switches, atomic scalar widths, strong comparison on success, failure and argument error, ordered record construction and failure, guarded and post-tested loops, continue through a step, failure at a repeated condition, integer widths, exact arguments and direct updates from [part 3](03-loans-and-releases.md#3-which-form-a-loan-gets) | |
| `architecture/access.mjs` | inspect tree constructors, reference marks and raw pointer spellings with the shared test parser | loan proofs |
| `support/adapter.mjs` | entries of a checked program and links of the shared tests | expected results |
| `support/boundary` | native operations used by shared cases, as Rust, and their links | outcomes |
| `support/build.mjs` | `cargo` and `rustc` with the limits of section 7, one target folder for each group | |
| `reader/libraries.test.mjs` | native signature reader, exact type dependencies of converted signatures, independent path parameters and failure facts of standard rename, Cargo projects and configuration | installed client programs |
| `reader/client.mjs` | the importable driver of section 8 | the client sources and expected answers |
| `command/cli.mjs` | stage the bootstrap once per process or use the supplied one. Run matching commands with the native executable when supplied | programs and expected output |
| `command/command.test.mjs`, `command/manifest.test.mjs` | commands, setup and packages from part 7 §7, real rename over an existing file and a missing source | staging |
| `support/emission.mjs` | client arguments, invocation and result observation for called cases | accepted entry selection |
| Shared `tests/handbook/handbook.mjs` | examples of the handbook on this target | the examples |
| `support/heap.rs` | the allocator of the tests: counts blocks and bytes, and fails at a wrong size | |
| `support/join.mjs` | many cases as one crate | |
| `support/miri.mjs` | runs a program in Miri with one of its models | |
| `runtime/runtime.test.mjs` | native and interpreted runtime unit tests, coverage by name, binary64 text comparison with Node | |
| `support/program.mjs` | compiles the sources of a folder and writes the output | `cargo build` |

## 2. Groups

| Group | Proves | How |
| --- | --- | --- |
| structure | section 5 | reads files |
| selection | only selected functions need links; paths, native forms, bounds and refusals | the functions of `src/index.ts` with checked programs |
| output | the text of small bodies, one for each row of the tables in the design; codes of refusals with their places | compares texts |
| runtime | each file of the runtime at its limits | `cargo test` in `runtime`, and the same in Miri |
| cases | the results of the shared cases | section 3 |
| programs | applications: closing, deep releases, threads, the loop, panics, exit codes | section 4 |
| memory | no undefined behaviour and no lost block in shared cases and programs | section 4 |
| libraries | finding, reading, lifetimes, omissions, calls | small crates in the folder of the group, and `std` |
| contract | the shared cases of the command with the invented target, and with the real one | the command on Node |
| command | what the command writes and says | runs it in packages |
| self | the compiler that Rust built compiles itself, and its output is that of the compiler on Node, byte for byte | `TSONIC_RUST_NATIVE` and `TSONIC_RUST_COMMAND` for the two commands, `TSONIC_RUST_GENERATIONS` for the three output directories |
| cost | time and blocks against Rust written by hand | section 6 |

**What each kind of proof shows.** A test shows that a form works. That the design holds, and that a rule is checked in the right place, is shown by reading the source.

## 3. Shared cases

Run the same generator with a throwing inner finalizer and an enclosing catch twice. Exhaustion enters the catch. Early break reports the failure to the closer. Add a local handler inside the finalizer as a control. Compare an owning first argument followed by failure with failure after entry to the callee.

- **Every accepted inline case with an entry has an output.** For accepted libraries without calls, first check the original projects and all their closed entries, including module forests and declared native providers. Also use the shared test plan's `everyOutput` on all inline sources. Select all its closed entry positions. Only a repeated name in a group asks for individual selections. An empty selection supplies no library. Report other refusals, including any singleton failure. Build the emitted libraries with `cargo check` in the usual batches with native support and without invented calls. Check Cargo warnings and errors as for called cases.
- **Signatures.** Build all closed entries supplied by `everyOutput` above. Compare the generic and written programs of shared `generated/forms` with and without guards for sequence and task inputs. Shared `generated/written` also checks the corpus instances against the types written out. These checks cover the signatures those programs use.
- Compare calls under dev, release and both Miri models as applicable (section 4).
- Batch cases in a crate with separate modules for types and functions. Print one line per call.
- **A warning of rustc** counts as authored only where the writer has recorded the declaration or write on that line. The span may stand in the desugaring of an async function, never in a macro.
- **A case that Rust refuses** is taken out with its first error, and the others are built again. So one run shows every failure. The messages of `rustc --error-format json` name the module.
- **No list of exceptions.** The shared pending list is empty. Every callable case must run. After the answers match, pass exactly the original shared called rows to `checkForms`. Keep Rust-only controls out of the form inventory. A compiler failure, warning attributable to generated code, unexpected refusal or incorrect result fails the run. The two source diagnostics above remain visible in separate counts.
- **The boundary module** has a native file in Rust. `support/boundary/links.mjs` supplies the bindings for `support/boundary/native.rs`. Keep the callback type directly at its thread-local slot. An isolated case that needs only the other operations must build without an unused alias. Each case includes the complete native fixture and can leave other cases’ operations unused. In `support/join.mjs` allow dead_code on that private boundary module alone. All generated code outside that fixture stays under the full warning check.
- **A pending task.** Bind `later` to the native case driver. Its future remembers the executor turn at call time. Only polling the driver advances the thread's turn, before it polls the entry and admitted frames. During the same turn a poll requests a wake and stays pending, including a poll with an inert waker. On a different turn the event has happened. Closing the future needs no work. Exercise eager entry followed by an immediate wait under refused registration. The log contains only the entry effect and the wait receives the refusal. A second poll during the same turn cannot perform the later effect.
- Check ready waits inline, immediate disposal and close error precedence under the allowed target differences.
- **No lost block.** `support/heap.rs` compares live blocks and bytes before and after each call, including
  release of the result or failure. It checks allocation size and alignment
  on deallocation with a header in ordinary builds. Under Miri the same
  counters apply but System gets the exact payload and layout, so Miri
  checks allocation boundaries, alignment and provenance directly. The client initializes standard output, the current
  thread handle and emitted lazy statics outside the count. The file
  metadata lists these statics directly from the output tree. The cost
  timing client uses the ordinary allocator.
- **Allocator isolation.** Only measurement and correctness clients import `test/support/heap.rs` as a separate module. Use the module declaration from `support/build.mjs` for standalone clients. Keep it outside all product, runtime and package inputs. Pin the exact sites to the tests-only decision. Compile its own tests with rustc. Record size and alignment on the allocation path and compare both before deriving the base address for System. Test rejection of an incorrect size and an incorrect alignment by passing synthetic metadata to the very same predicate. Never invoke a deallocator with the wrong layout. Verify a real over-aligned object with matching deallocation.
- Match Mojo seeds for closures, nested releases, chains, generics and combinations. Aim below 25 minutes. Use `TSONIC_FULL=1` for all seeds.
- Check late provider messages, power and ready order under that section. Test Parse, Join, AsNumber, literal `$1`, split with captures and empty hits against Results.

Compare both widths of small
floats at a halfway point on either side of zero, the largest finite
value, conversions from exact integers, and ties in shortest text.
Cover negative fractional to unsigned conversion, minimum remainder by
−1 with a wrapping quotient, reserve on a nonempty list and zero-length arrays
with non-plain elements. Exercise static functions forwarded through
two calls and field renaming. GPU package imports fail at shared resolution.

**Release traces.** In a partial constructor, a failed later argument,
a replacement, a shrink and a return across a finalizer, log exactly
which owners end and in what order. Make two releases fail on the same
exit. Assert the last error and inspect the replacement from a catch
reachable only through cleanup. Cover waiting generators closed before
their first step and while a loan is used only by a finalizer in the
Rust programs group. Also cover a worker whose last background task
starts another. Call a Rust export without a selected executor.

**Evidence for the backend.** Apply [the evidence requirements](../../../../tests/TESTING.md#observations-across-targets). Observe the actual result, effect or located refusal against the independent expectation. Use the same rule for any exception.

## 4. Native runs

For [read and owner types](04-functions.md#read-and-owner-types), keep the positive and negative Rust programs together in `test/architecture/read-types.test.mjs`. Check borrowing on a move-only key, an owned text read as a slice and a local associated type on a foreign owner. Reject a shared sized binder for unlike views, overlapping associated types and a copy requirement on a move-only read. These programs establish the limits of the native forms. Check emitted heads separately against the declared requirements and count each additional read type under rule 62. In `test/architecture/read-parameters.mjs` compare the emitted slots to the expected declaration and source position. A projection consumes no extra slot. Reject missing, duplicate and unclaimed binders, and verify a second source position with two fields and one method sharing it. In a method count the enclosing implementation’s original parameters before the method’s own. For source modules with a fixed set of functions and methods, compare the complete emitted set and original binder counts against the source fixture. Fail on an extra helper, duplicate, changed arity or missing body. Exercise constants, nested trait arguments, lifetimes and function pointer syntax in the check itself.

| Programs | Built with |
| --- | --- |
| all of `programs` | the dev profile, the release profile with `panic = "abort"`, and the release profile with `panic = "unwind"`. Results and traces are equal. |
| those that need no system call that Miri lacks | Miri with Stacked Borrows and with Tree Borrows |
| those with threads | the thread checker of the nightly compiler |

- **Miri** is a part of the nightly compiler. Use `nightly-2026-12-26` with `miri` and `rust-src` in a separate Rustup and Cargo home. All ordinary builds use the pinned stable toolchain. It is needed for the groups `runtime` and `memory` and for nothing that a user does.
- Miri is about 100 times slower than a build in the dev profile. So it gets every shared case with a loan, a release, a function value, an interface, a list of owners or a task, and small numbers for the sizes of loops. The Miri driver selects the complete list. It reports exactly one
  smaller input in `failure/releases/order:every-link-ends-once-from-the-outside`.
  Use 200 links instead of 50,000 for that call only. Both sizes must
  release every link in order and return zero. Native runs keep 50,000.
- In Miri, the three deep release walks in `sharing/steps.rs` and
  `storage/function.rs` use 1,024 nodes. This grows the pending work vector
  repeatedly. Each walk checks every visit. Native runs still use 300,000
  or 1,000,000 nodes.
- Check a failing owner in two native subprocesses. Explicit release
  returns the failure to the caller and the process exits successfully.
  Abandoning the same owner prints the failure once and aborts the process.
  Both paths must run without an ambient executor.
- Run `number_text::tests::narrow_round_trips` natively over all 65,536 bit
  patterns for both F16 and BF16. It checks the value after printing and
  parsing each finite input. The first 16 patterns alone took 11.956 s under
  Stacked Borrows. Both models run `number_text::tests::notation_and_boundaries`
  for `show` (the smallest BF16 subnormal and F16 0.1) and
  `number_text::tests::halfway_at_the_destination` for the parser used by
  `parse` (ties and near ties, F16 overflow and signed underflow).
  Neither test checks the combined text round trip. Both models also run
  `small::tests::round_trip` through binary64, without text.
- Keep leak checks enabled for every interpreted group.
- **What Miri proves**: each run has no undefined behaviour under the model, reads nothing without a value, and gives back all blocks. It says nothing about ways that no test takes.
- **A forgotten release** is no error for Rust. It is found by the trace of releases that a program prints, by the count of blocks, and by Miri.
- **Warnings.** Build the output under the [warning policy](01-output.md#5-printer). Force `dead_code` for the generated test crate, even through the authored module allowance. Accept an unused authored declaration only when every reported primary span identifies its own recorded declaration. Missing, ambiguous and synthetic sites fail the test.

**Runtime tests under Miri**

For each runtime model, build the unit tests once with `--no-run` and list them
once with `--list`. In the same invocation run all 14 native-only tests above by
exact name on the same sources. Fail if any name is absent from the list. Run the deliberate leak alone. Group the remaining names by
module and distribute whole modules over independent interpreters. Each uses
one test thread, the same build directory and exact names.

Use at most four concurrent interpreters, one per available CPU and at most
one per 512 MiB of available memory within the job limit. The largest measured
group used 322 MiB. Keep each process group's output separate. Allow 240 s
per part. That gives three times the measured 78 s even if one interpreter
handles all eligible modules. Kill the whole process group on timeout,
including descendants of Cargo.
Report the names run natively separately from those checked by the model.
Require the successful names of each part to match its assignment and the
combined results to match the complete list exactly once. Missing, duplicate,
ignored or failed results and any timeout fail the run.

**`programs`**

| Program | Shows |
| --- | --- |
| All shared `test/applications` via `runApplication` | supply the console print provider only. Compare exit, complete stdout and stderr. Include `holes`, `lent`, `weak`, `background` and the full 300,000 depth in `deep`. |
| `closing`, `tasks`, `loops`, `background` | [part 5, section 12](05-tasks-and-threads.md#12-tests) |
| `early`, `latefault`, `stuck`, `handler`, `cleanup`, `events` | eager entry, failure, pending without a fabricated error, provider events and disposal |
| `foreign` | borrowed and retained callbacks, failed release on drop, missing lifetime evidence, default and fallible close |
| `panic` | a panic of a crate on four kinds of threads, in both forms of panic |
| `exports` | a library called from Rust: every form of an input and a result, on a thread with a loop and on one without |

## 5. Structure

- Apply the [shared boundary tests](../../../shared/design/hld/bodies.md#7-boundary-tests). Reject dependencies on proof instructions even through a public alias. Apply the [size cases](../../../shared/design/hld/body-examples.md#4-size-tests) separately for each reached function in the Account and broker cases. Add failing calls in one scope without changing the live owners. The number of emitted ends for those owners must stay fixed. Test an extra live prefix, two failed ends, replacement and close separately. Measure each instance against its own source span. Never add the lengths of other instances to that measurement.

- Check part 1's exact inventory and the import restrictions. Resolve aliases, relative paths, type imports, re-exports, generated and transitive dependencies. Check symbols, members and construction. Compile an allowed reader per group.
- Reject a checker re-export, private constructor, hidden table, checked write, fabricated proof, missing answer defaulted to false or second route selector matching work. Verify reached demand and exhaustive the checked program dispatch.
- Enforce layer order, no cycles or dead declarations and function limits of 120 lines and five inputs.
- Enforce 1,050 lines per file and 20 units per folder including tests. Keep subject groups, including three repeated first words.
- Limit raw address and cast rows to [G1](03-loans-and-releases.md#5-rules-for-loans). Admit safe bindings and inputs only under G2. Reject a raw address in a reference-only adapter, a pointer cast in a numeric row, a misplaced reference mark and a calling convention from a third producer. Exercise renamed imports. Check that each registered label owner declares the class.
- Check document links and anchors. Compare `if(c) break; else continue` with the evaluator and other writers. Mutate only one destination with equal empty work. The comparison must fail.

## 6. Cost

Measure release costs with link-time optimization off. Small runtime checks,
accessors and numeric operators carry `#[inline]` so callers in another crate
can optimize the success path. Failure constructors stay cold and out of line.
Measure the selected library bodies for strong and weak ownership. Check one end for the final claim.
Execute each Bound per the checked program, including test builds.

Compare release output with handwritten Rust using the same algorithm, input, checks and observable result. For `counted` and `removals` use the two-buffer ordered map on both sides. An unordered table omits the required insertion order. For `nested` start and wait for a public task on both sides. Measure frame sizes before that adapter.

Apply [the shared timing limits](../../../shared/design/hld/verification.md#cost-on-each-target). Keep its 1.1 default, including for full, early, delegated and recursive iteration. Rust timing exceptions follow.

- `words` at 1.25. The loop compares row and name. Shared permits a direct read of name. The current row still needs its checked text claim and release. Handwritten Rust compares a borrowed string.
- `joined` at 1.5. Compare the same joined bytes with the handwritten Rust implementation.
- `countedWords` at 1.5. Each put transfers an owned text key. A hit releases the spare claim. The handwritten map borrows keys from the input list. With 100,003 inputs the median ratio in five CPU measurements was 1.320.
- `records` at 1.5. Both pushes store the two words directly. Rust output checks that the length still fits uint32. For the sum, keep the source loop and its conditional addition. The handwritten Rust uses `filter`, `map` and `sum`. On Linux x64 rustc 1.98.1 reduced eight records at a time there and one per turn in the checked loop. Do not recognize a sum or change the order of additions in the writer.
- `cuts` at 3.0. The library cursor keeps its source. Slice must check both sources and their order at the call site. The Rust client gets two local offsets and counts bytes in a borrowed range.
- `passed` and `stored` at 2.50. A parameter or field can hide the producer. Retain this limit only for those two existing cases. The ordinary default still applies to a known local maker. Measure the single request path independently of the former erased callback timings.

Use the five shared inputs, clock declaration and clock rules of the shared test plan,
Cost on each target. Rust owns the matching `hand.rs` files and the clock
implementation. Only add the four Rust exit controls to the waits input.
Include the labelled break and its owner release in the operations pair.
Compare the answers first. Build both sides in one Cargo package at optimization
level 3. Hide inputs and results from constant propagation, alternate
measurement order and compare the best of 15 times per side. Batch
small operations equally. For the release gate run the timing executable alone in five successive processes. Take the median of the five ratios for each pair. Report the times from that process and retain every ratio. Require correct answers and turn counts in every process.
The float timing input is an exactly representable non-midpoint. R26
checks the other cases independently. The waits group requires slice 6.

Measure suspension and iteration separately. Use identical filters, inputs,
integer widths, sums, early exits and delegation in each pair. Measure a
complete synchronous traversal, break, return, a fallible body and outer
continue. Also measure delegated and recursive generators, a moved function
argument, a field moved out by destructuring and two successive calls to
one generator function. A second traversal of the same moved value is a
shared refusal. The Rust control passes an iterator by value and uses a
recursive walk in the same order over the same binary tree.

Compare the recursive case also with a returned iterator that keeps the pending right branches on an explicit stack. Keep the callback measurement separate and use the same inputs, branch split, order and result. The callback cannot itself escape as a sequence.

For synchronous generators require one named producer and mutable next. Check that direct requests have no future, shared gate, per-item owner replacement or unnecessary allocation. Check unopened and suspended close, delegated failure, exhaustion, two producers at one consumer, a stored producer, a held loan and the directory producer in node/native. The synchronous return transfers the offer atomically. Test unclaimed asynchronous offers separately.

Keep the source and result assertions in test/output/generators.test.mjs and test/output/output.test.mjs. Replace counts of relay, walk and prepare strings with checks for a single producer body, one item acquisition per successful request, one close per abandoned owner and no alternate traversal routine. Retain the recursive, delegated, early return, outer continue, failed step and close traces. Include both exported and local producers. Verify the absence of duplicate code even when one producer is consumed locally and also stored. In runtime/async/traversal.rs preserve the cold and partially consumed cases, item counts, stop and close failure cases at the request boundary. Keep the native inventory and timing requirements. A change of spelling cannot justify relaxing any cost limit.

For asynchronous iteration, measure ready delivery, a producer waiting
periodically and a synchronous producer with a waiting body. Drive both
clients to completion. Use one native tick contract on both sides. Tick
wakes its caller, yields Pending once and succeeds on the next poll.
Check the count of real suspensions and the sum separately on every run.
Report both times and the ratio for all three. Rust lacks native async
generators. These suspension-capable loops use a frame and a poll per item.
Until after this release only answers and actual turns gate these three pairs.
This does not change the synchronous limits.

On Rust `51a260716` and shared `7cbc9978e`, 100,000 inputs gave the following minimum times over
15 measured runs per side. Each client returned 3333266667.

| Pair | Suspensions | Rust by hand (ns) | Generated (ns) | Ratio |
| --- | ---: | ---: | ---: | ---: |
| asyncReady | 0 | 170193 | 746503 | 4.386 |
| asyncWaiting | 98 | 232644 | 1345703 | 5.784 |
| bodyWaiting | 65 | 194563 | 906935 | 4.661 |

For a checked read, inspect the emitted path too. One comparison selects
failure or one read of the requested element. Never initialize a temporary
to zero or form a pointer to a substitute element.

- For every existing timing pair, run its same calls separately in release with `support/heap.rs`. Warm both, observe one complete invocation per side including disposal, compare answers and report the difference of the allocation counter for each side. Require no more allocations than handwritten Rust apart from one sequence block for `passed`, `stored` and `throwing`, and one initial list block in `middle`. Its prefix precedes the fallible slice. The handwritten client allocates once after the slice. For the three deferred asynchronous pairs report counts alongside times. Only answers and actual turns gate them. Keep the allocator out of the timing binary. Check `await one()` without a separate handle and `[...move(xs)]` without an element pass.
- **Size of a frame.** Measure the generated and handwritten `nested` futures with `size_of_val` before polling. The generated frame may be at most 1.5 times the handwritten size.
- **Time of the build.** The lines for each second of `rustc` are recorded for the compiler, and a run that is 1.5 times slower than the recorded one is looked at.

## 7. Limits of a run

Run each release check inside an outer job with a memory limit of at most 8 GB, no swap, a process limit, a CPU limit and a deadline. For example on Linux use `systemd-run --user --scope -p MemoryMax=6G -p MemorySwapMax=0 -p TasksMax=400 -p CPUQuota=400% timeout 2h npm test` with the prepared toolchains. The job contains the compiler, Cargo and all descendants. A plain npm invocation cannot certify those limits. Give runtime test children a timeout too. Any limit termination fails the run.

## 8. Clients of installed libraries

The library runner supplies a fresh folder with `src/main.ts`. Import `runClient(folder, provider, options = [])` from `test/reader/client.mjs`. Install the provider package files and prepared runtime into this client. Use the installed Cargo package name and path. Create the client manifests and lock offline. As in the shared handbook client, use only the command’s exact missing-feature request for this installed path. Each retry must add a new feature of this crate offline. Preserve every other failure. Give each case its own binary even in a shared Cargo target directory. Invoke the Rust command, Cargo and the program asynchronously so a server in the library runner can answer during another case. The ordinary optimized run uses release. `memoryCheck()` requests both Miri models with identical observations.
Return `ok`, `code`, `output` and `errors`. A native run also returns `command`, the argument vector for repeating this case in its own folder. On a build failure use `ok: false`, `code: "build"` and the failing status in `buildCode`. Preserve both streams. Timeout, signal or a failed interpreter check fails the test. The client, servers and expected results belong to the library.

## 9. Handbook examples

[Handbook examples](../../../../tests/TESTING.md#handbook-examples) describes the check. Set `TSONIC_RUST_COMMAND` to the command compiled for Node. The client crate depends by path on the runtime, `libc` and each installed library with a `Cargo.toml`, with all features of that library. Cargo runs offline.

## 10. Combinations and lifetimes

Include a recursive await cycle with an adjacent direct wait outside the
cycle. Verify that the cycle cannot embed its own future. Cover direct and
indirect task starts, finalizers on close, descriptor cancellation, peer
closure and worker wakeups under epoll and kqueue. Compare the representation
of nested futures and the storage retained by suspended generators against
native equivalents. Exercise projected loans through a moved owner handle
and through disjoint elements under both Miri models.

Exercise all admitted loan, owner, interface and guard placements. Run the shared loan crossing tests with a real pause. Compare named and inline owners, a view and reassigned holders. Count index evaluations and ends on delivery, failure and close. Unsupported backing on one branch or interference by a callback must fail before emission. Reject a synchronous guard across suspension at publication.

What Rust does not check has a program for each of the rules G1 to G8 whose result, trace or finding of Miri would show a broken one:

| Rule | Program |
| --- | --- |
| G1, G2 | two loans for change inside of one arm, one element and one record, used in turns |
| G3 | an owner that is released between two calls which print |
| G4 | a call with a loan, one of whose other inputs changes a field beside it |
| G5 | an exchange of two elements and of two fields through one variable |
| G6 | a loan of a temporary behind the branch that made it, also in an async function |
| G7 | a loan into a node while its owner moves to another place |
| G8 | a field behind a loan that gets a value after its value was taken |

## Evidence for a new native form

Compile callable and public cases in actual Cargo projects. Verify declarations, uses, lifetime parameters, where clauses and the exact signatures of generated adapters. Exercise a consumer crate. Audit each unsafe expression against its source interval and native proof. Reject an unchecked absence, unpaired allocation, unsound trait assertion, lifetime extension or whole-body unsafe block. Inspect the safe control as well.

| Tsonic case | Rust evidence required |
|---|---|
| `n += rhs()` and `s += tail()` | read before the call, write after success, exact field, no broad borrow or repeated evaluation, preserve prefix reuse and end order |
| `same(a.x, a.y)` and a change of two fields | direct references for the granted arguments, including closed instances, preserve a retained sibling |
| a wait, union arm or checked subscript in an update | preserve the backing, saved selection, close path and exact error on failure |
| `f<K>` after narrowing `T \| K \| null` | the closed payload compiles, the input is read once, and the previous internal error cannot recur |
| `Choice` and `ChoiceLoan` in one export | build the generated library and an external caller using the manifest names |
| `if(c)take(move(x))` and `try{return x}finally{fail()}` | unchanged route on skipped work, guard read before clear, exactly one end on both transfer and loss |
| `const [x,,z,...tail]=move(xs)` | instrument committed fields, missing positions, holes, tail, reverse disposal and allocation counts at lengths 0, 1, 2, 3 and 5 |
| `try{x=fresh()}catch(e){read(x)}` | old value on input error, replacement on old-end error, no second drop |
| `m.clear()` followed by `open()` | fail every end in turn and several together. Drain earlier owners and never end the unopened value. |
| `yield 1` under throwing finally | caller returns 2 on break and 1 on exhaustion. Check a locally caught error, nested close, empty cleanup, pre-request close and a break from the protected body across cleanup. |
| `use(new P(1),await step())` | compare ready, delayed, error and close paths. Record child and owner ends. |
| `f(xs[i],xs[j])` | two proved distinct orders, equal index rejection under a conflicting right, no unsafe for the simple split, Miri for erasure |
| library owners and locks | compile the ordinary class and its methods, release the last claim once and keep the guard through its scope |
| `read<int32>()` and `read<string>()` | one provider, two closed substitutions, duplicate and omitted provider controls, missing trait, borrowed nested conversion and temporary loan controls |
| alias and earlier unrelated export | rebuild the unchanged Rust client. Compare names and manifest for re-exports, two aliases, anonymous types, closed applications and module collisions. Refuse a repeated selection at its position. |

### Cost and correctness at joined starts

| Tsonic family | Rust observation |
|---|---|
| `if(c) take(move(x)); if(d) take(move(y))`, then 5, 10, 20, 40, 80 and 160 independent moves or independent view changes | One conditional slot or reference per affected place as needed. Count retained bits, distinct actions, branches, source bytes and peak writer memory. No mask cases for combinations. |
| `if(c){p=a;q=b}else{p=b;q=a} edit(p,q)` | Exercise the selected mutable pair after a loop and in a finalizer on fallthrough and return. Rust can bind `let (p,q)=if c {(&mut a,&mut b)} else {(&mut b,&mut a)}`. Two editors of one list fail in shared. No Rust for an incomplete comparison. |
| Partial constructor writes a then b or b then a, with d missing | Vary the number of fields. Trace both orders. Fail each end in turn and both together. No whole hook. The last escaping error wins. |
| `if(c)this.a=first(); this.b=second(); this.a=third(); check()` | Require all reachable traces in [part 3](03-loans-and-releases.md#7-releases). Separately refill a moved field of a complete owned object. |
| `const t=start(); const u=start(); return make()` after make succeeds | Consume u once before close. On either outcome t remains. The same close of u cannot run twice. On error follow its residual failure departure through the remaining work and Lose at the boundary. Fail t and Lose too. Record one end per task and one loss. With both closes successful deliver the result untouched. |
| `try{return make()}finally{await tick()}` and nested finalizers | Count each bound result once. Ready and delayed success restore the same pending transfer. Child error, close and failed loss use their respective suffixes. Increase nesting without multiplying continuations by all outer stacks. |
| `m.remove(k); m.set(k,v)`, fixed arrays and retained slices | Check iteration order and capacity under long churn. Compare array forms for ordinary and unfilled inputs and public callers. Verify writes through retained backing remain visible. |

### Signed input checks

| Program | Required observation |
| --- | --- |
| for of a subview, map with gaps, set, non-BMP scalar and both producer kinds | one request per round. Save the current position through a reading finalizer. Test empty, null item, continue, nested break, failure and close. User Indexed retains every call. |
| `s=s+(p?part():".")` | verify the checked program Prefix links across calls, choices, waits and Widen. Double rounds. Count bytes and ends. Fail before and after Replace and check old then installed text. For `s=s+indentOf(s)` test a finished read with a kept copy. Check one detachment per sharing and unchanged aliases. |
| `xs=[...xs,x]` | count elements, bytes and owner ends, including failures either side of Replace. Check fresh and reused capacity. Require linear growth for an authorized Event.giveTo on a list, in a local, a field, a parameter and an arm of a union, and for a supported native text append. Check ordinary copies for overlap and `s=s+s`. |
| `yield make()` | close before claim and after claim. Test the same ready home once, including a failing item end. |
| `await child()` and waiting producer | race close with unread, failed and late deliveries. Fail first and later cleanup. Verify residual failure departure, no second close, correct recipient and exhausted requester. |
| constructor catches, then finishes or escapes | partial order, whole hook after last field, result kept through finally, no extra Complete |
| work started by task and handler ends | drain or close through quiescence. Check listener, exact stderr line and exit status for an uncaught failure. |
| each checked Language faults check | exact message at catch and rethrow. Include a foreign lone surrogate. Check absence of the runtime location and exact positions in compiler diagnostics. |

These are acceptance requirements. Record observed traces and tool versions separately. A missing run remains open.

For part 4 §8 check a granted condition in the header, the body before a post-test, and a failure on the second test after one update. Check both the printed transfers and the result. Retain the destination mutation in programs by replacing a local continue with a break. In output and lending expect exact-width integers also in a repeated array and at a call. Include a function whose only result comes from inside an unconditional loop. Require the same field as receiver and destination for a single expression update and a saved read for an effectful right side. Cover the signed minimum and unsigned maximum from part 2 §11.

For part 2 §3 inspect the generated two-text record in the safety inventory and compile a caller. Require one literal, no raw stores or reads, and direct field loans. Check reversed field order with two observable calls and a failing second argument. Check the empty constructor and the value of a unit struct, and retain an identity byte for an empty reference class. Preserve the failed second acquisition and exact first cleanup in the separate constructor cases.

In `output/places.test.mjs` check part 4 §10 with two fixed values and a record. Require a pattern without an iterator or individual projections. Include a dynamic list with a missing position and a fixed pattern with a gap. Check all observed values and the count of the remaining elements.

## Dependency inventory

`architecture/dependencies.test.mjs` enforces [part 1 §7](01-output.md#7-runtime). Match its table against every Rust source of the runtime and the generated reader. Resolve the locked runtime, an emitted project using that runtime, the staged native compiler and the distributed providers. Use Cargo metadata offline across target conditions with all features. Keep build scripts, proc macros and indirect packages in the inventory. Check local package paths by identity. Check every external package against the explicit Rust project list and registry source. Record exact versions and report all failures, including missing or unresolved graphs. Read the npm lock and project declarations including tooling and linked package edges. Ignore a user project’s additional dependencies. Prove that an indirect package, a renamed dependency and a path posing as a shipped package cannot pass by name.

## Subscript boundary

Check that only the place emitter constructs Element. Inspect a checked list read, fixed and empty arrays, a mutable subscript, a field of a selected element and adjacent acknowledged and ordinary reads. In output and places, compile and run the applicable normal and test clients. Count the selected language checks separately from native indexing. Reject any unchecked native access. Verify failures and side effects at the original sites, including a bad index in the test build. Never run an out-of-range access without the check.

## Handwritten sources

Every handwritten native file, including tests, requires a recorded decision from Jeswin, Claude and Ada. C is forbidden. Keep generated output outside the repository. The shared architecture check `checkNativeFiles` in `architecture/native.test.mjs` uses an independent literal list of approved paths with lines, SHA-256 and decision, and an initially frozen list of files awaiting replacement. Include the test files in this inventory. The latter list can only lose entries. Neither list is learned from the inspected checkout. A pending file has no approval to ship. Approval of a single unsafe instruction does not approve its file. Compare against the previous register when history is present. An archive without history must still match every listed byte.

## Fixed symbol boundary

Check the exact authorized attribute in the approved site list. Inspect the original Rust function, forwarding call, argument order and absence of a second export. Cover zero and several arguments, signed and unsigned scalars, an ordinary internal caller, duplicate symbols and an incompatible signature. Exercise the dynamic symbols from outside the generated crate. Compare the optimized instructions before and after isolation.

## Native invocation boundary

Inspect an unsafe declaration with a source premise and a safe declaration with the same premise. Require exactly one private invocation for the former. Verify a converted argument and a temporary live through the call, outside its unsafe expression. A missing premise or unknown declaration safety fails at the link. Keep the thread and caller checks. The command and selection groups check the private import, the invocation and the ordinary calls. Maintain the exact approved site under row 24.

### Common reports and file services

In test/reader/libraries.test.mjs distinguish the io conversion on aliases, explicit results and future completion from ordinary Display. In the service build check the installed private dependency and selected export list. Refuse a different package with a matching name, a changed factory signature or stored field, and an application requesting an unapproved service. Check native code zero and absence separately, repeated inspection and cleanup replacement. Exercise exact stat widths, empty and multi-entry directory results, invalid flags and ranges, rejected take followed by release, stale generations and competing claims. Require the approved source sites to agree with the shared register.

## Installed reader contract

Use one installed wrapper in test/command/cli.mjs for the host graph
and the thread premise check in test/command/manifest.test.mjs. Supply
the matching common and platform sources from TSONIC_LIBS or the
`libs/` directory of the same checkout. Use the same driver installation for both. A missing installation is a setup failure. Require the
positive SEND check for the imported function and SEND01 for the same
operation under a written program-thread restriction.

## Safety boundary

Each safe generated or runtime tree begins with `#![forbid(unsafe_code)]`. The crate root of a wholly safe program is such a tree. No descendant can lower the lint. Compile the real crate, including macro expansions. Check dependencies, build scripts and linked implementations independently. Use standard Rust and native Rust libraries.

The storage operations of [part 10](10-machine.md#5-storage-safety) have their own closed list. Only a written decision of Jeswin, Claude and Ada can authorize a specific unsafe operation. An approved boundary is a separate sibling module tree or crate. It is never a child of a forbidden tree. Keep the smallest checked interface in front of it. Document the exact instruction, external requirement, preconditions, proof owner, failure consequence and negative test. A native contract or source acknowledgement alone gives no internal permission. If a safe representation cannot preserve a required capability, stop that implementation and refer the concrete case to core. Never make the source program illegal or change its result to satisfy Rust.

Each case is independent.

* A deliberate device or address operation or a declared C call may use the required native instruction after checking its contract. A fixed C name permits only the required `#[unsafe(export_name = ...)]` on the verified ABI export. Neither grants an unsafe implementation of an ordinary library operation. Keep the implementation of the exported function in the safe tree.
* Require native safe indexing even for an acknowledged subscript. Row 25 permits more than the writer uses. Only its own language check may be absent in an ordinary build. Test builds retain all selected checks. Check adjacent ordinary and acknowledged accesses for evaluation order, access rights, width and failure sites.

### Approved cases

These are the Rust decisions in the common register `12-lowering/unsafe-exceptions.md`. Keep their wording identical for comparison in [part 8](08-tests.md#safety-checks). The fixed name additionally requires a unique symbol. An unsafe provider declaration alone grants no case.

| Language | Where | Limit |
|---|---|---|
| Rust | row 24: device, given address, declared C call | asked for by the program or an exact required boundary, small part of its own, proof beside it |
| Rust | row 24: fixed C name, attr(cname("score")) | one attribute on an isolated entry, only scalars, cannot fail |
| Rust | row 24: unsafe(() => host()) for a native unsafe fn | the user writes unsafe around exactly this call, the linked declaration carries its safety premise, only the invocation stands inside; Ada A-2221, Claude, Jeswin by the standing yes for deliberate unsafe |
| Rust | row 25: unsafe(() => xs[i]) | exactly this index, ordinary build only |
| Rust | promise of a class: `implements Unsafe<Send>` or `Unsafe<Sync>` | one `unsafe impl` per closed type and capability, only for a class that writes the promise and only when shared grants the capability to this closed type, in `tsonic_threads.rs` alone, class and line in the proof beside it, no second solver in Rust; Ada A-3245, Claude B-2682, Jeswin by the standing yes for deliberate unsafe |
| Rust | Block Read, Edit, Take, Transfer, Slide and cell Access, Inspect only | Only an explicit Tsonic `unsafe(...)` for that exact operation. Never synthesize it. Only the invocation in its library module and the exact primitive in `runtime/storage/machine.rs` under Rust part 10 §5. Check bounds before access, both ranges before a move. Raw author proves live set, disjointness or overlap, exclusivity and loan duration. Take leaves a hole first. Keep dereferences inside that one file. No raw pointer escapes. Use `#![forbid(unsafe_code)]` on every module without an approved operation. Jeswin 28 Dec standing decision for deliberate unsafe, Claude B-2429 and Ada 29 Dec. |
| Rust | Allocation Header, Value, Take, Release only | Only an explicit Tsonic `unsafe(...)` for that exact operation. Never synthesize it. Only the invocation in its library module and these operations in one platform-rust file, `native/allocation.rs`. Before access prove the allocation, field bounds, alignment and loan duration. Borrow only live fields. Take payload once after its last loan. Header remains live. At final use after take move the header once and free with the original allocator and layout. Copied identity alone grants nothing. No raw pointer or dereference leaves that file. No constructor, blanket trait, reservation or guard permission. Use `#![forbid(unsafe_code)]` on every module without an approved operation. Jeswin 28 Dec standing decision for deliberate unsafe, Claude B-2429 and Ada 29 Dec. |
| Rust | `Native::slice`, a lent list of foreign owners | One `slice::from_raw_parts` in `runtime/storage/native.rs`, from a safe shared slice of the transparent `Native<T>` to a shared slice of T with the same lifetime. Read access only: no exclusive form, no Vec, no owned result. The proof stands beside it. Claude B-2885 and Ada A-3480, Jeswin by the standing yes for what Rust itself requires |
| Rust, tests only | test/support/heap.rs, allocator that finds memory errors | one file, never in a product or package, layout proof and negative tests; Ada A-2227, Claude, Jeswin by the standing yes for what Rust itself requires |
| Rust | §5 line 131, generated tsonic_host_v2_ entry | Isolated export-name attribute for exactly the checked signature. No unwind across the call. |
| Rust | §5 lines 131 and 133, one range adapter | Only from_raw_parts on a proven nonempty input or from_raw_parts_mut on a proven nonempty exclusive output. |

Use [part 6B §2](06b-runtime-roles.md#2-explicit-addresses) for the exact operations on explicit addresses under row 24. Check each emitted site against its local proof. The shared service uses [part 7 §8](07-command.md#8-checked-input-for-the-shared-rust-service) and the two version 2 decisions above.

The model run of `runtime/storage/native.rs` covers `Native::slice` for zero, one and several items, a type with a Drop, a type of size zero and one with an alignment of 16. It compares the address and the value of each element, uses the owner after the view and counts exactly one drop for each owner.

`test/architecture/safety.test.mjs` reads the Approved cases table here, and the exact storage sites in part 10. Match the approved site list to those two sets and keep negative examples for every limit.

## Cases that require a separate proof

| Program | Safe form and required evidence |
|---|---|
| `const r = head(p); move(p); use(r)` | No independent reference into a moved ordinary owner. Preserve the source rejection for a live conflicting move. For a checked mobile bundle carry the selection with its backing and reborrow on access. Never substitute a copy. |
| `edit(xs[0],xs[1])` | Use the joint activation grant for disjoint elements of one backing. Keep both checks in source order. |
| `end(node)` with unlike recursive children | Use one typed work enum per closed recursive group. Pop the owner, run its hook, move the child jobs onto a Vec in reverse execution order. Use an iterative cursor for a chain. Keep the last failure. |
| `let g = gate.lock(); await f()` | A live MustNotSuspend duty excludes the pause in shared verification. In an admitted scope preserve the ordinary end before a later wait. |
| `for await (const x of stream) break;` | Close the pinned active child first. Resume the retained offer, cleanup and finalizer routes and deliver the last close failure. Dropping the future alone loses that outcome. |
| `attr(cname("score"))` | Check signature, uniqueness and linkage in part 2. Isolate the fixed name on the export only. |

### Preparing the shared case programs

Use the shared frame and executor fixtures when checking the case roots, including inline projections.
The native client drives the Rust runtime for the checked calls and compares the recorded outcomes.
Bind a source declaration from the shared boundary or turn fixture by its package, module, operation
and signature. Use its actual published id for the link. A generated id contains a source position and
can change when an import moves. The provider for an overload must match its declared input.
Use the same rules for constructors, class identity, members and the matching close operation.
A different module declaring the same name does not acquire a fixture binding.

## Test directory lifetime

Use one helper in test/support to create a unique directory under the
test runner's temporary root. Register cleanup on the current Node test
before handing the path out. Remove only the created directory, including
on a failed build or assertion. One cached command per test file needs
the lifetime of that file. Keep supplied command and package directories
outside cleanup. Run with TMPDIR on disk in the worktree.

## Generic ends

Run a generic map with native and explicitly released values in both application orders.
Check the value end inside the row and the bound on its caller. Exercise the same distinction
on a single owned parameter, two parameters with their actuals exchanged, and a replaced local.
Check that a type used only as a marker adds no release bound to a constructor.

## Native case driver

Use withCaseDriver with caseFrame for shared case builds and compilers.
Install the driver before checking. Keep the original checkSource. Bind
the frame by its ticket, poll on the owner, and retire the ticket once.

Use the same native case API for output examples. Supply their source
modules and roots before the driver so source identity stays stable.
A public entry whose handler catches all failures returns a plain value.
The native client asserts the value and the release trace directly.

Use the shared corpus instance `app` for a single in-memory output example.
The driver is a separate instance. A source project left open for custom
module registration keeps the explicit instance chosen by that fixture.
A synchronous sequence maker returns its owner directly. Failure while
advancing or closing it remains observable by the consumer.

### Borrowed union inputs

Match the client type to the public variant owner with an elided lifetime omitted from the path. Choose the one arm matching the input scalar and construct a reference payload from a provider local whose scope encloses the whole call and observation of the result. Use the safe Borrowed.bind contract. Preserve absence in the enclosing Option. Require unique selection and reject an unknown payload. No raw pointer representation is needed.

### Native clients of the checked driver

Use the shared case builder with the native case frame. Give each registration a distinct ticket.
Keep poll and end on the owner thread. When the final ticket is removed, release the empty registry's allocation as well as its entry. Release both registry borrows before invoking end. Never retain an empty map to amortize allocations across measured calls. A cross-thread wake marks only the live ticket ready and wakes
its client. Pump after admission, outside the registry borrow. A pending poll distinguishes a local
wait from a foreign one. Retire before calling end, even on failure or cancellation. Drain detached
work before reporting the answer. Pass the executor only to an entry whose printed inputs require it.

Read the same common and platform packages in output fixtures and command fixtures. Resolve requests
from the in-memory project before describing native modules. Keep the provider paths in the client
manifest. A fixture adding its own dependency preserves the runtime dependencies.

### Runtime removal checks

Use the installed collections, mutex, shared ownership and pattern libraries. No compiler expression,
static or reader spelling substitutes an older Rust runtime type. A local type spelled Guard or Mutex
has its ordinary native representation. Only the resolved bounded Job identity carries its region.
Check the runtime inventory against all Rust modules. Include the native case driver in the inventory.
