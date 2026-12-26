# 8. Tests

The tests run after a piece of work is written, not after each change.

The default command covers native runtime tests, debug shared calls and
one manual storage program under both Miri models. Run additional modes
separately. Record the input revision, counts, ignored cases and failures
for each mode. A passing default run alone cannot establish full coverage.

- Set `TSONIC_RUST_CASE_RELEASE=1` for release shared calls. Use Cargo’s
  `CARGO_PROFILE_RELEASE_PANIC` to select `abort` or `unwind`.
- Set `TSONIC_RUST_CASE_MIRI` to `stacked` or `tree` to interpret the joined
  clients after checking compilation. Set `TSONIC_RUST_RUNTIME_MIRI` to the
  same values for runtime unit tests. Both require a prepared nightly home.
- Cargo JSON errors and warnings identify a case by target and source path.
  The driver records its name and first diagnostic and retries the smaller
  group, including subsequent groups before reporting all rejected cases.
  Runtime or driver errors fail immediately.

## 1. Files

| File | Owns | Excludes |
| --- | --- | --- |
| `<subject>/<group>.test.mjs` | the group in section 2 in its subject folder in part 1, with its programs, expected results and packages | |
| `architecture/rules.ts` | the order of the folders and the reading of the list in [part 1](01-output.md#1-directory-structure) | the disk |
| `support/adapter.mjs` | entries of a checked program and links of the shared tests | expected results |
| `support/boundary` | native operations used by shared cases, as Rust, and their links | outcomes |
| `support/build.mjs` | `cargo` and `rustc` with the limits of section 7, one target folder for each group | |
| `support/client.mjs` | building and running a client of an installed library, section 8 | the clients |
| `support/command.mjs` | the command, built once, and packages that it builds | |
| `support/emission.mjs` | every accepted case with its outputs, or why there is none | Rust |
| Shared `scripts/handbook.mjs` | examples of the handbook on this target | the examples |
| `support/heap.rs` | the allocator of the tests: counts blocks and bytes, and fails at a wrong size | |
| `support/join.mjs` | many cases as one crate | |
| `support/miri.mjs` | runs a program in Miri with one of its models | |
| `support/patterns.mjs` | patterns, texts and what Node finds, for `runtime/text/pattern.rs` | |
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
| self | the compiler that Rust built compiles itself, and its output is that of the compiler on Node, byte for byte | only with `TSONIC_SELF=1` |
| cost | time and blocks against Rust written by hand | section 6 |

**What each kind of proof shows.** A test shows that a form works. That the design holds, and that a rule is checked in the right place, is shown by reading the source.

## 3. Shared cases

- **Every accepted case with an entry has an output**, also without a call. The outputs without a call are built. A case that exports two functions under one name is compiled once for each of them.
- **Each kind of type in each place of a signature** comes from the shared generator. Each has to be accepted, emitted and built.
- **The cases with calls** are compiled, and their results compared. All run three times: in the dev profile, which has the checks of Rust for overflow and for wrong pointers, in the release profile, and in Miri. The first two run all calls. For Miri see section 4.
- **Joined.** Many cases are one crate, each with a module of its own, because starting `rustc` and the linker costs more than a case. The driver has a function for each call and prints one line for each result. Records and unions of each case are in a module of that case.
- **A case that Rust refuses** is taken out with its first error, and the others are built again. So one run shows every failure. The messages of `rustc --error-format json` name the module.
- **No list of exceptions.** The shared pending list is empty. Every callable case must run. A compiler failure, warning, unexpected refusal or incorrect result fails the run.
- **The boundary module** has a native file in Rust. Its functions with types that only the program can name are in `boundary.rust.ts`.
- **A pending task.** `later` of the shared adapter is `wait::sleep(0)`, which needs a later turn.
- **An ended task** goes on at once ([part 5](05-tasks-and-threads.md#4-await)), as on Mojo. Exact traces for immediate close go in Rust programs. A shared case always has one expected result on every target.
- **No lost block.** `support/heap.rs` compares live blocks and bytes before and after each call, including
  release of the result or failure. It checks allocation size and alignment
  on deallocation with a header in ordinary builds. Under Miri the same
  counters apply but System gets the exact payload and layout, so Miri
  checks allocation boundaries, alignment and provenance directly. The client initializes standard output, the current
  thread handle and emitted lazy statics outside the count. The file
  metadata lists these statics directly from the output tree. The cost
  client uses the ordinary allocator.
- **Generated sets.** The generators of the shared compiler for closures, nested releases, chains, generic functions and combinations run with the same seeds as on Mojo. The goal for the ordinary run is below 25 minutes on the reference machine. `TSONIC_FULL=1` takes all seeds.
- **Quirks of this target** are not in the shared cases. They have tests in `test/programs`: exact texts of errors of `std`, digits of `powf`, the order of two ready tasks.

**Cases added with the new contracts.** Compare both widths of small
floats at a halfway point on either side of zero, the largest finite
value, conversions from exact integers, and ties in shortest text.
Cover negative fractional to unsigned conversion, minimum remainder by
−1 under `checked`, reserve on a nonempty list and zero-length arrays
with non-plain elements. Exercise static functions forwarded through
two calls and native field renaming. Check compile-time rejection of GPU package imports.

**Release traces.** In a partial constructor, a failed later argument,
a replacement, a shrink and a return across a finalizer, log exactly
which owners end and in what order. Make two releases fail on the same
exit. Assert the last error and inspect the replacement from a catch
reachable only through cleanup. Cover waiting generators closed before
their first step and while a loan is used only by a finalizer in the
Rust programs group. Also cover a worker whose last background task
starts another. Check the absence of an active loop at a Rust export.

**Evidence for the backend.** Every shared rule and form has to be exercised by a program that runs, as [part 12](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/12-cases.md#evidence-for-a-rule-a-form-and-a-target) says. Line coverage of the emitter comes from Node, and that of the runtime from `-C instrument-coverage`. Each gap needs a program, the removal of the code, or a reason why only a defect of the compiler can reach it.

## 4. Native runs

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
- Run `events::tests::immediate_exit_runs_once_even_when_the_hook_exits`
  natively. Miri isolation cannot resolve and start the test executable
  as a subprocess to inspect its exit status.
- Run `wait::signal_tests::idle_time_belongs_to_the_installed_loop`
  natively. Miri can advance its virtual clock to the deadline before an
  actual blocking wait. The timer and idle counter both use `Instant`.
- Tests starting pool workers join them on exit. Keep Miri leak checks on.
- **What Miri proves**: each run has no undefined behaviour under the model, reads nothing without a value, and gives back all blocks. It says nothing about ways that no test takes.
- **A forgotten release** is no error for Rust. It is found by the trace of releases that a program prints, by the count of blocks, and by Miri.
- **Warnings.** The output is built with the `allow` lines of [part 1](01-output.md#9-files-of-a-build), and any other warning fails.

**`programs`**

| Program | Shows |
| --- | --- |
| `holes`, `lent`, `weak`, `deep` | moves out of places, loans out of blocks, weak owners, 300,000 values inside of each other |
| `closing`, `tasks`, `loops`, `background` | [part 5, section 12](05-tasks-and-threads.md#12-tests) |
| `early`, `latefault`, `stuck`, `handler`, `cleanup`, `events` | the start, the end and the exit code |
| `foreign` | functions that a crate calls, keeps and drops |
| `panic` | a panic of a crate on four kinds of threads, in both forms of panic |
| `exports` | a library called from Rust: every form of an input and a result, on a thread with a loop and on one without |

## 5. Structure

- The list of part 1 and the disk agree in both directions.
- `src` reads operations only through `nextReached` and `reached`, or names a loop over all of them `allOperations`. The inspector of the shared compiler in `test/architecture/rules.ts` checks this.
- A folder imports only from earlier ones, no file imports in a circle, and nothing is declared without a use. These rules, and the limits for functions (60 lines, five inputs), are those of the shared compiler.
- No authored file has more than 600 lines, also in `test`, and no folder more than 20 units as counted in part 1. Keep tests in subject folders. Group three repeated first words under their subject. Compare the permitted module imports as well as layer order.
- Only the owners of rule G1 in [part 3](03-loans-and-releases.md#5-rules-for-loans) use the rows of the tree for an address and a cast. The type of the row for a reference allows it only as an input.
- Every link between the pages of `docs` leads to a page and a section that exist.

## 6. Cost

Measure release costs with link-time optimization off. Small runtime checks,
accessors and numeric operators carry `#[inline]` so callers in another crate
can optimize the success path. Failure constructors stay cold and out of line.
Keep every index check unless its bound is proved.

The first test round includes the cost suite. Pair each Tsonic function
with handwritten Rust using the same algorithm, input, checks and
observable result. Keep correctness, conformance and readable source
even when a pair misses its goal.

The [shared time goal](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/12-cases.md#cost-on-each-target) is **at most 1.1 times** the handwritten time for every
pair. A limit above 1.1 and at most 1.5 requires a reason beside the
individual limit in the test and this document. Anything above 1.5 is
a defect. There are currently no exceptions.

`test/cost` keeps the portable inputs and a Rust `hand.rs` together
under `basics`, `growth`, `lists`, `operations` and `waits`. Compare the
answers first. Build both sides in one Cargo package at optimization
level 3. Hide inputs and results from constant propagation, alternate
measurement order and compare the best of 15 times per side. Batch
small operations equally. Report both times and retain failing pairs.
The float timing input is an exactly representable non-midpoint. R26
checks the other cases independently. The waits group requires slice 6.

For a checked read, inspect the emitted path too. One comparison selects
failure or one read of the requested element. Never initialize a temporary
to zero or form a pointer to a substitute element.

- **Blocks.** The number must not be larger than by hand, except for the block of a sequence.
- **Size of a frame.** Measure the generated and handwritten `nested` futures with `size_of_val` before polling. The generated frame may be at most 1.5 times the handwritten size.
- **Time of the build.** The lines for each second of `rustc` are recorded for the compiler, and a run that is 1.5 times slower than the recorded one is looked at.

## 7. Limits of a run

Every build and every program runs with a limit for memory (8 GB), without swap, with a limit for processes and processors, and with a limit of time. A program that is stopped by one of them has failed.

## 8. Clients of installed libraries

`await runClient(folder, provider, options = [])` has the form of that of the Mojo target. The driver writes `Cargo.toml` with the provider as a crate from its folder, runs the command, the printed line, and the program. Its result has `ok`, `code`, `output` and `errors`. The clients, their servers and expected results belong to the library.

## 9. Handbook examples

The shared compiler owns the handbook. Run `scripts/handbook.mjs --target=rust`. Its `scripts/handbook-native.mjs` driver uses the selected Rust command and Cargo to build the clients.

## 10. Combinations and lifetimes

Include a recursive await cycle with an adjacent direct wait outside the
cycle. Verify that the cycle cannot embed its own future. Cover direct and
indirect task starts, finalizers on close, descriptor cancellation, peer
closure and worker wakeups under epoll and kqueue. Compare the representation
of nested futures and the storage retained by suspended generators against
native equivalents. Exercise projected loans through a moved owner handle
and through disjoint elements under both Miri models.

The shared sets of `generated/combinations` run as on Mojo: a function that borrows, one that owns, a loan, an owner, an interface value and a guard, each in every kind of control flow, across `await` and `yield`, in a task and at the boundary of a thread.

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

Compile all callable and public cases. Check the generated signatures, the scope and reason of each unsafe operation, retained guards on failure, sibling projections, checked replacement and nested cleanup. Exercise both Miri alias models. Compare optimized instructions of the handwritten pairs with the pinned baseline. Where instructions differ, require equal results, elapsed time and allocations within baseline variation. Record a regression and its cost before rejecting a form. Do not introduce a second emission mode or retry a rejected program with a weaker representation.
