# 8. Tests

These are requirements for implementation. The [measurements](../measurements.md)
are trials of individual choices.

## 1. Files

Keep each handwritten file at or below 1,050 lines. A folder holds at most
20 direct units. Subfolders and one public entry file per library module do not count. Companions of the same module,
including `.ts` and `.cs`, count as one. Use subject folders,
including under `test/`. Do not split a large source into numbered parts.
Generated program files are output. Splitting those follows part 1.

[Part 1](01-output.md#1-directory-structure) lists the files under `test/`.
* `architecture/` checks the inventory, dependencies and use of shared answers.
  Exercise `SelectedBody` under an import alias. Allow the required
  `canSuspend` read. Reject a fallback for that fact, access to private
  rows or facts, construction of a selected body, and writes to the program.
  A removed verifier class cannot exercise the writer's current boundary.
* `programs/readings/` checks the fourteen source examples, including the
  broker fixture. Count C# including private helpers against the source
  limit. Keep the build entry types under `build/target.d.ts` in the
  inventory because clients use them to describe the public adapter.
* `cases/` runs the shared cases and checks selection, including repeated names.
* `command/` checks installation, native metadata, projection and generated output against the manifest.
* `cost/` compares each group with handwritten C# kept beside its runner.
* `reader/` checks bindings and runs installed clients.
* `programs/` runs whole programs. `runtime/` tests runtime components directly.
* `self/` compares compiler generations.
* `support/` holds shared builders, the adapter, external caller and boundary fixtures.

Release temporary test directories at test exit, including on failure.
Read linked shared, command and library documentation to check local paths and anchors.

Only the complete run invokes `npm run test:self` for `test/self/self.test.mjs`.
With `TSONIC_SELF=1`, pass the JavaScript-hosted command (`TSONIC_CSHARP_COMMAND`)
and the Node source package (`TSONIC_NODE_NATIVE`) to `build/native-command.mjs`.
For each generation pass the emitted `Tsonic.targets`, when present, to the SDK.
Install its published native images beside the command before running it.
Require the three identical generations described below and report file, byte and link counts.

## 2. Groups

* Pass a managed field and an array element by ref through an exported closure and a loan field. Require the original location on reentry, during compacting GC and after failing cleanup. Compare break and continue with no physical cleanup and a return displaced by a failing end.

* Check the tree, names and manifest byte for byte after relocation to
  another root. Require no line directives by default. Compile with keyword names, auxiliary
  assemblies, transitive resources and a source file outside the output.
  Check a debugger stop in generated code. Exercise a throw and a failed
  index. Require the same messages and catches without a runtime location. Compare
  Release on the CLR and published NativeAOT for the same clients.
* Check min/max across widths, modular wraparound, shifts at width and beyond,
  negative zero, rounding ties, NaN, infinities, 16-bit storage and exact
  conversions. Compare interpolation against exact shared examples, including integer limits.
  Exercise empty, supplementary and malformed text at each boundary,
  repeated growth and shrinking. Exercise ordinary selected package
  code with the same names as unrelated user classes.
* Log events before and after calls, arguments that write a callee,
  compound updates, constructors, spread, partial records, destructuring,
  hidden language deliveries, known and unknown closures, mutable captures,
  failure before transfer, abandoned returns and nested finalizers.
  Verify the exact trace including the winner among failing releases.
* Verify observable claims, transfers, guards, close and handle leases
  on all exits, including ignored and partial results. Force compaction
  across saved loans. Exercise concurrent appends from the same range,
  repeated prefix growth, slice retention and a million temporary objects.
  Measure bounded stack on deep cleanup. Keep diagnostic counts and
  uninstrumented repetitions. In packages test matched allocation and
  release, native bounds, pin lifetime and memory checking where supported.
* Run tasks that complete immediately and later. Race close with arrival
  on a real other thread, before and after enqueueing. Include a wait
  in a handler and finalizer, skipped outer catches, secondary cleanup
  failure, result release, stale wake, nested tasks, a chain of 20,000
  resumes, single consumption of a value task and pump-less export.
  Test `Start` before any request, close at every suspension and a waiting
  advance. Run 10,000 background starts, worker return, hook, entry failure,
  explicit exit and a permanently unsatisfied wait with and without an
  external registration. Verify thread identity at each observable step.
  Check word identity, subword races and adjacent fields, expected and
  desired in evaluation order, mismatch and all fifteen order pairs.
* Compile real C# fixtures for overloads, nullability, reference forwards,
  callbacks, incomplete contracts, writable fields, slices, array identity
  and iteration. Supply truncated metadata, two versions of one type and
  a changed implementation with the same signature. Check a clean restore,
  missing restore, absent provider reference, unsafe disabled or absent
  and a custom project. Check that the user build finds a native type
  mismatch at its mapped source line. Observe just the declared SDK
  evaluation on check and build. No build target, implicit restore or
  generated SDK file. Parsing existing metadata launches no process.
  Restore the installed driver's CLR graph in the application fixture.
  Leave the project unrestored for checks of missing prerequisites and
  for tests that supply their own project references or package feed.
  Complete the case provider's `later` at a marked ticket on the caller's
  next turn. A thread pool yield could finish before the first await.
  Include duplicate provider names under node_modules. Change compile
  and runtime references separately, with the same name and different bytes.
  Check the identity, role and changed digest in the regenerated manifest.
  Keep a clean build as a control.
  Compare every refusal with its code,
  sentence, path and UTF-16 location through both commands. Verify the
  previous output survives failures.
* Exercise real package clients, the full signature inventory, callback
  teardown and the exclusions in [libraries](../../docs/libraries.md). Use
  local fixtures for network, service and process work. Change current
  directory, locale and timezone. Keep shared expectations unchanged.

## 3. Shared cases

Follow the [package gates](../../../shared/design/hld/packages.md#moving-an-operation-to-a-library)
on the distributed packages, renamed packages and an independent package.
Use identical compiler and writer binaries. Observe both the accepted use
and the adjacent refusal or failure with ordered cleanup. Mutate the
recorded evidence and require the checker to detect each difference.
Use all fifteen pairs from [the atomic order rules](../../../../docs/language/LANGUAGE.md#atomic-access).

Use the common runner and current `TESTING.md`. Run syntax,
values, generic instantiation, required evaluation, ownership, resources,
contracts and publication through the shared runner. Keep a
single input and expected result per portable case. The runner owns the
names, comparisons, generated variants and allowed limits. A platform
difference has its own case. No target-dependent rewriting of inputs or
success criteria. For `run([])` exercise the selected `Api.run`. A
synthetic wrapper cannot turn a refused public call into a passing one.

Compare these traces with the corresponding checked answers.

| Program | Native witness |
|---|---|
| Checked Ticket and HeldTicket | Give the external owner directly to the first client and in field zero of the program class to the second. On normal return, error and close, the latter runs its hook and ends its sequence before disposing the field once. The sequence error wins. |
| `closure(n)` captures an editable input across allocation | Pass `ref obj.n` and `ref a[i]`. Force compacting collections during reentry, throw and cleanup. Check the original field, adjacent cells and call count. A tracked-only control must agree. |
| `try{return make()}finally{fail()}` | Verify `End(ref r)` only on loss. Include a nested local catch and a failing end with a different waiting parent. |
| `if(c)break;else continue` | Check structured break and continue to the right exit and step, with no cleanup for storage alone. |
| `await f()` and `for await(const n of xs)` | Compare ready and parked, failure, exhaustion, early disposal, stale wake and unread item. Record one terminal transition per request. |
| `let b=a.clone(); edit(b.n)` | Verify distinct `struct` storage with shared immutable subclaims. Move an owner and count one end. Include a managed struct containing a reference. |
| `if(k)take(move(x)); if(j)take(move(y));` | Inspect separate guards. Fail `End(ref y)` with x both present and absent. Compare the same action under normal exit and a pending return. Consume its bit once. End the lost result once on its loss route only. |
| `if(k)this.a=f(); this.b=g(); this.a=h(); check();` with d missing | Fail h and expect b then f on true, b alone on false. If ending f fails, install h once, then b and h. After a successful write, fail check and expect b then h on true, h then b on false. Fail the first remaining end and both ends. Trace the last error, each consumed claim and the whole hook only from the final field onward. |
| `try{return make()}finally{try{}finally{await step()}}` | Check ready, parked, error and close. `End(ref r)` runs only on actual loss. Compare with an original error, local recovery, and a caller using the same inner site. Count one delivery and no new wait on close. |
| `x.value += f()` through a declared change method | Count one projection. Check the retained owner and alias on both exits of f. |
| `let x = open()` followed by a second failing acquisition | Check one release of x and preserve the last failure. |
| `xs[i]=fresh()` and `xs.resize(n,seed)` | Check the indexed store after a failed old end. On shrink trace the committed length before the first detached end and the descending cursor after two failures. |
| `xs.clear()` with nested lists | Observe zero live elements at the first end. Fail two ends and check reverse order and the last error. |
| `getFn()(a(),b())` | Evaluate each once. Fail b after a and verify the caller's ends. On success verify that invocation alone never takes the callee. Call a stored function twice. |
| `take(move(xs))` | Verify `ExportExact(ref xs)` on spare and full storage. Check aliasing on repeated handles, a short mutable slice, retained input and failure during conversion. |

For shared and generated cases use `withCaseDriver(api, caseFrame)`.
Install sources and slots before descriptions. Cases with exact budgets
keep only their authored inputs. The checked fixture returns stop and
Send wake rights by ticket. Each native test host polls marked roots on the
owner after the call, waits for foreign notices while independently live,
and retires each ticket before end. Use the same project for checking and emission. Resolve case
providers by declaring instance, source and name. Pass the checked id to the
supplier. Each client supplies the executor only where the export requests it.

Implement `emit(program, root, names)` for `calledCases` and `runCalls`.
Supply a native `runAll(rows)`. After every called row passes, run shared
`checkForms` on those same rows. In the separate `everyOutput` test
count compiled closed projects and accepted cases without calls. Also check the
original accepted libraries without calls, including module projects. Compile all
closed roots as internal functions. For declarations without a shared fixture
require CSHARP_LINK naming the first missing supplier. Count these separately.
Request both common.main entries in root order, beta then alpha. Require two CLR classes.
Compile isolated modules in batches where
identities allow. Compile the host and C# backend together with the same
JavaScript command used to bootstrap applications. Read direct entries
from its manifest. Group only identical runtime file sets with the same
message dependency. Give each generated program a separate namespace.
Keep diagnostics and answers in its batch directory. On compiler failure
record the affected programs before building the uncompiled remainder.
Call each entry with the declared types. Return one
ordered answer per call, empty for void or with `gives` or `throws`. Keep
integer precision, signed zero, Unicode and special number spellings in
the test transport. A crash, missing answer or failed build fails that
case. A failed process fails its invocation even after its last answer. Keep
the answers for diagnosis. Report the exit status or signal and the group.
Test the direct and reflective clients returning 11, with exits 0 and 7.
Never retry with a changed expected result. Exercise `everyOutput`
with `emit(program, positions)`, `single` and `check` for all additional
library roots. If two closed entries share a public name, selection
must still refuse the repeated name. Exercise each entry separately by
id in that case. Never drop the group. Compile against the real references.

Fail pending cases, wrong outcomes and internal failures. Use shared
fixtures, integrated witness, handbook, whole projects and generated cases.
Record inputs, compiler, host and result. Compile the same CLR client
for `export function f(){return {n:1}}` after adding an earlier unrelated
export. Require unchanged names. Include aliases, module clashes,
closed applications, anonymous types and manifest collision extensions.

For a failed constructor require the exact trace of installed fields
and their ends before any collection. Compact afterwards and require
that a retained fault still exposes its original immutable message.

## 4. Native runs

`npm run check` assembles the command with the shared portable inputs and
checks it on the current JS host. `npm run build` emits that command
in an isolated folder and prints its entry path. Set `TSONIC_WORKSPACE`
to the root containing `compilers/` and `libs/` to use an
existing host installation. The initial native input adapter consists of
`reader/bytes.ts` with its input contract and `bytes.mjs`. Its byte list
is already the representation of InputBytes on this host. This bootstrap
does not establish a C# self-build.

### Running the shared bridge

The cases test compiles the checked frontend and target together with the
release JavaScript compiler in a fresh temporary directory.
Read the manifest's `exports`, require Direct results and pass Direct inputs
unchanged. For each Location pass the argument array and its original index.
For `supplySerialSource(program, options, ...)` that index is 1.
For `supplySourceClass(options, ...)` it is 0. The standalone Ticket fixture supplies `CancellationTokenSource`.
Shared case clients and their exit-status probe supply `CaseExecutor`, the
same type accepted by `CaseFrames.registerFrame` and `stopFrame`. The probe
compares the executor objects by identity across successive calls. Its second
poll stops its own ticket and checks that release waits until poll returns.
Build each safe case batch, including direct NativeAOT clients, with
`AllowUnsafeBlocks=false` explicitly. A generated unsafe context must fail
compilation. Keep pointer-only tests in their separate projects.
For both reflective and direct calls read `Exported.executor`, pass the same
reference first for each demanding call and dispose it after the case. Pure
calls keep their source arguments. There is no per-project host entry.
One SDK assembly can contain up to
320 clients and 24 runtime profiles. Each profile has a distinct namespace.
Clients share a runtime only for identical runtime file sets and message
requirements. Each client gets a child namespace of its profile.
Check two clients sharing a runtime. Each fault retains its own message
through rethrow and cleanup without a site argument or generated dispatch.
Caller.cs reads only method names and inputs, resolves parameter
types on the published class, runs under the public Host when present and
writes answers separately from console output. The runner alone sees the
expected answers. The pending list is empty. Missing fixture links and
unimplemented cases fail this test. These tests require the full build budget.

Run `node --test test/programs/cases/generated.test.mjs` on the CLR and repeat with
`TSONIC_CSHARP_AOT=1` for NativeAOT. Both use direct calls to the published
entries so the native linker sees every method. Bound the size of each
async caller by emitting consecutive groups of at most 64 calls per
method. Each call adds an await site. A single method with thousands
of sites can exhaust the C# compiler's memory. Await each group before
the next. Keep one writer, executor lifetime and thread decision per
program. Do not split the program or change an argument, drain or
comparison. Record each program’s
answers separately. Report every mismatched observation in a group,
including all four forms of each seed and their live counts. Run the other
groups even when one fails.

## 5. Structure

Compare the checkout with part 1, including private helpers. Keep tree
independent of selection. The printer may use its own files, tree and formatting.
Reject even an import of runtime/catalog by the printer. The Tsonic runtime
selector reads tree. The shipped C# runtime builds without compiler imports.
Only the command combines reader and emitter.
Check that `tree/statement.ts` alone declares `Goto` and `Label`, each
exactly once, and includes each once in its `Statement` union. Fail on a
missing, duplicate or misplaced declaration or a reintroduced `Jump`.
Use the shared TypeScript parser for these declarations. The literal
choice check is for fixed vocabularies. The destination numbers in this
writer are local to a routine. Check the generated method for
`failure/releases/order:result-evaluated-before-finalizer-return-1`.
Require an actual jump, exactly one definition for each label and a
definition for every jump target. Include negative examples with
duplicate definitions and a missing destination. The SDK also checks
these properties in each compiled application.

NumericMethod is a name and a mode.
Test both Right modes with -2 >> 1 and -2 >>> 1.
Enforce the import restrictions by resolved symbol, including aliases,
relative paths, re-exports, type imports, generated and transitive code.
Exercise one allowed reader per group. Fail on a forbidden member or
constructor, private table, checked write, manufactured proof, checker
import, missing answer default, local verifier or library list. Reject
a second route choice even through an allowed import. Review semantic
duplication against shared traces. Any unsuccessful test exit fails.

Check publication against the validation rules.
A missing request or predecessor, an unsupported empty answer, stale
evidence or an unmatched return must stop before body publication.
These are compiler defects. No C# file may be produced for the bad body.
The writer consumes the published result without a second validator.
Test malformed steps, retained typing-only forms in unreachable blocks,
impossible arrivals, missing empty-sequence events and a wrong failed-end suffix upstream.
For `if(c)break;else continue` change only the consumer's destination.
Keep both work lists empty. The control test must fail.

## 6. Cost

For `edit(p,q)` exercise swapped distinct roots after a loop and inside
a finalizer entered by fallthrough and return. Observe `Edit(ref p,ref q)`
editing both intended locations. The same-list conflict must fail checking.
Use both independent moves and independent view changes at 5, 10, 20,
40, 80 and 160 places. No unrelated pairs or combined state tables.
Keep the existing comparison budget for `checkSource` alone. Keep its
seven alternating fresh runs per side and compare medians on the same
idle host and Node version. The limit per size and family is 1.25 times
the reference median plus 20 ms. Count occupied facts and rights by place.
Grow nested waiting transfers and incomplete constructions too. Report
summary edges, flags and actions separately from emitted C# size.
Record actual delivery, ends and storage as well as accepted programs.

Include the paired suite in the first test round. Each function has a
Tsonic implementation and a handwritten C# implementation with the same
inputs, checks, failure behavior and observed result. The comparison control
orders Unicode scalars even when the fixture happens to use only ASCII.
Apply the [shared cost rule](../../../shared/design/hld/verification.md#cost-on-each-target).
Target a time ratio (generated / handwritten) of at most 1.10. A case may specify up to
1.50 with its reason beside the limit. A higher limit requires a recorded
decision for the extra work and can never exceed 3.00. A result above
the applicable limit is a defect.

Decision for `cuts`, limit 3.00. A successful pair of searches
produces two positions. Each keeps its source reachable.
The ordinary `common:text` operations check position identity and order,
slice the string and count UTF-8 bytes. Measure the cost of that path
against two offsets and a span over one managed string. Keep the
ordinary limit for `largeCut`.

Decision for `labelledBreak`, limit 3.00. Jeswin accepted the measured
2.8 ratio on 31 December 2026. The explicit copy of a Shared
element takes a strong claim. Both loop exits release it. A hand CLR
reference needs neither count. Retain this native comparison. Also time
the same loop with a handwritten Copy and End on the generated runtime
at 1.10. Both comparisons must pass. Each includes the index check.

Decision for `asyncWaiting` and `bodyWaiting`, limit 1.60 each.
Each request takes a movable owner. Restore it after successful
delivery and hold the new outstanding owner separately during a wait.
In the producer the interrupted move must close through its actual
wait. In the consumer a body wait must preserve the restored cursor.
The CLR controls keep one enumerator and never close a pending move.
Check 98 and 65 real dispatcher turns, respectively, and the sums.

Keep `calls` at 1.10. Check the recursive scalar signature as well as
the result. Check a read beside a change and a read backing a result
against part 3 §4. Use these allowances within the ordinary ceiling. The handwritten
methods keep their native forms. Keep reporting the ratio and reason.

| Case | Limit | Additional work |
| --- | --- | --- |
| chains | 1.20 | The branch writes one common result slot. The x64 JIT emits an extra move on signed halving compared with the handwritten conditional expression. |
| sorted | 1.30 | Sift reads the current size through a mutable list, checks unsigned bounds and exchanges two checked places. The reference passes one fixed span. |
| texts | 1.25 | Compare ordinal equality and scalar ordering for managed strings and shared ranges. |
| words | 1.40 | Compare exact contents and replacement order. Report range and string conversion costs separately. |
| removals | 1.50 | Keep insertion order, mix each integer key with the process seed and retain gaps until compaction. The CLR dictionary uses integer hashes and reusable slots. |
| optional | 1.20 | Test the checked arm tag and move the selected payload into the join slot. The reference tests the CLR nullable presence bit. |
| caught | 1.50 | A thrown fault keeps its immutable message and site. Reading the message creates no release duty. |
| floatText | 1.50 | Apply the language exponent rules to the shortest digits. Write and release an owned text. The reference uses the CLR round-trip string. |
| items | 1.40 | Each request takes the cursor and commits it only after Current succeeds. A failed request consumes it. The reference has a fixed enumerator for the loop. |
| stored | 1.20 | The sequence held in a record carries a movable handle. Resolve its reader on each request and consume it if MoveNext or Current fails. The CLR control keeps one enumerator in a local. |
| passed, repeated | 1.25 | Resolve the movable parameter or each fresh cursor on every request. Restore the owner only after Current and keep the first cursor live for a possible early break. The CLR control retains a fixed enumerator per loop. |

Preserve correctness, specification conformance and
readability. Account for temporary owners and inspect the emitted hot loop.
A checked read requires one comparison and one read. Keep the checked `Bound`
at its original point. Access the proven element directly without another
test, zero-filled temporary or pointer to such a temporary.

Test both comparisons with 0, count and the largest uint as logical
inputs without allocating that many elements. Through at count passes,
Below fails. Cover proven, checked, acknowledged and test builds. Inspect
one evaluation of each operand and failure before the insertion handoff.
Test fresh `[...xs,1,2]` capacity, reuse and failure at a later fill.

Use a nonzero slice origin, an empty loop, an ordinary cursor,
a supplementary scalar and a null produced item. Count each request,
including exhaustion. Compare each item with the saved projection.
Suspend in nested rounds. Dispose with the current item used only in a
finalizer. Check current versus next, pending versus restored producer,
a failed request without another close, a failed item end and a later
failed close. The last failure wins. Require separate observable Indexed
calls. Reject wrong indices, early takes and a wrong or omitted `Event.giveTo`.
Cover a protected wait, a finished read, a rebind and a saved copy.
On rebind keep the snapshot. With permission and shared storage require
one private copy at Replace. Reject missing evidence even on dead rows.

Race item claim against the closed outcome at an offer. Check that only
the supplied held offer is ended. Fail the outstanding end and check its
residual departure
with closing still active. Repeat before first request with input duties,
and after arrival before take. Verify Exhausted for the open requester.
Test Storage, NoEnd and Cleanup independently of explicit copy permission.
Check an internal constructor catch and a loss after the last field.
Compare messages to the language faults. Include an isolated
surrogate in a provider failure through rethrow.
Use a separate case for each permitted difference in HLD section 4.
Reject unexpected observable differences.

Double iterations for `s=s+(p?part():".")` and `xs=[...xs,f()]` on
locals, fields and indexed places. Cover formatting, independent calls,
Widen and choices. Require linear copying on the matching `Event.giveTo` grant. Count bytes,
elements, relocations and each owner's ends separately from operand work.
Fail the suffix before Replace and a temporary end after Replace. Check
old then installed value in catch, exact end order and one release per
claim. Test `s=s+s` for both reads without a linear bound.

The groups are basics, text growth, lists, operations and waits. Read
the five sources in shared test/cost directly from the host. Keep only
`Hand.cs` in each group and the native clock in waits. Copy the shared
annotated clock declaration beside waits in the temporary project. Reject
missing, extra or duplicate pairs. Select the generated probe by
its source line. Fail if the binding is missing or ambiguous. The driver
compiles both sides into one Release application with tiering disabled.
It first compares results, warms both methods, then alternates order in
15 pairs. Print the repeat count and raw ticks for each pair. Divide the
best generated time by the best handwritten time, even when they occur
in different pairs.
For the eight extra waits pairs use 100,000 inputs. Compare the ready
and periodic async generators with C# async iterators and await foreach.
Use foreach with a wait in its body for the third pair. Use yield return
inside foreach for delegation and both recursive branches. Pass an
enumerable by value, store it in a value field, or break early and take
a fresh sequence for the second loop. Never replay a consumed cursor.
Both sides use the same dispatcher and clock. Each tick yields once
and counts its continuation on that loop. Join pending work by pumping
the loop. Compare both sums and completed turns for each invocation.
Require zero turns except 98 for asyncWaiting and 65 for bodyWaiting.
Keep the original items and nested pairs and their inputs.

For labelledBreak use the owners input and the same reference type in
hand C#. A goto leaves both inner loops and skips the row addition.
Include the outer loop, both owner selections and the same index checks.
List spread measurements include setup and consumption on both sides.
Treat them as whole operations. Inspect the spread itself separately
before drawing conclusions about bandwidth. The fixture for ordinal
comparison uses ASCII and float spelling uses an ordinary finite decimal.
Do not count an uncompiled program or disagreement as a timing pass.

## 7. Limits of a run

For the execution rules
compare both executions with a separately written expected trace.
An evaluator limit supplies no program result. Use native traces for
wait, close, task transfer, locks, callbacks and external code. The same
applies to carrier lifetime, atomic instructions and platform power.

## 8. Clients of installed libraries

For the shared globals and node suites import `runClient(folder, provider)`
from `test/reader/client.mjs`. The library supplies a fresh folder with
`src/main.ts`, optional servers, expected results and checks on repeat runs.
Use the provider project setup from `test/support/project.mjs` in that folder.
Install the provider and, for node, its globals dependency. Keep each project
reference and runtime asset. Restore, run TSONIC_CSHARP_COMMAND with its prepared
runtime and build Release. Execute the application asynchronously. Never block
a server in the library runner. Return `command` for repeats, `output` and
`errors` unchanged and numeric `code` on normal exit, including deliberate exit 1.
Only a numeric application exit sets `ok`. A build failure returns `ok: false`,
`code: "build"`, `buildCode` and both streams. Fail on a signal, timeout or launch error.
Test a globals client, a node client with a nonzero status and a refused build.

Install the packed launcher, backend and exact host archive into a clean
project on glibc Linux x64 and macOS arm64. Check permissions, CPU and
libc selection, data lookup, a missing optional dependency, unsupported
OS, version mismatch, a hoisted install and multiple selected targets.
Give the installed compiler a PATH containing just the SDK's dotnet
executable. Verify Node lookup fails in that environment. Check
`new`, check, build, publish, start, managed library consumption and a
source-only package. Verify the final application runs without the SDK,
compiler folder or source tree. Check licenses, notices and dependency
closure. Run the same gates before adding Linux arm64.

## 9. Handbook examples

[Handbook examples](../../../../tests/TESTING.md#handbook-examples) describes the check. Set `TSONIC_CSHARP_COMMAND` to
the `start.mjs` that `npm run build` prints. The client project targets .NET 11
with runtime async. Restore it offline and run the printed `dotnet build` line.

## 10. Combinations and lifetimes

Restore the SDK project before inspecting a user-provided C# file in
worker and integer examples. State a consuming join without a receiver
loan. Exercise integer conversions against the managed runtime sources
that implement them, without a separate root table.

For each sequence and task fixture run 8 form seeds, 12 release seeds,
the short chain selection and 2 tree seeds. With `TSONIC_FULL=1` use 37
form seeds, 80 release seeds, every chain and 24 tree seeds. Include
constants, unions and local and thread combinations in both runs.
Trace return, break, continue and throw across one and two finalizers in
ordinary functions, tasks and generators. Cross these with a surrounding
catch or propagation to the caller and successful or failing cleanup.
Check the exact order of drop hooks and handlers, including the two
failure sites of a discarded remove and a failing clear before yield.

## Evidence for a new native form

Compare whole-project inputs and outputs once after the final product
change. Reuse evidence only with equal emitted bytes, unchanged linked
libraries, platform, SDK, run configuration, case and expectation. Run
every change and every new test. Keep a record of what was reused and
why. Measure clean and warm checks and builds, reader costs, compile and
publish time, sizes, allocations, peak memory, pauses and final release.
Use repeated trials on a recorded host. Compare equivalent ordinary C#,
the alternatives in the trials and earlier generated code. Keep
interoperation and setup costs visible. Never infer speed on an untested
machine or approve a storage policy from one run.

Build the ordinary runtime and output with unsafe disabled. Inspect the
selected sources and symbols for unchecked helpers, address conversion,
manual allocation, handles and function pointers. Record each permitted
package exception with its proof. Read the source tables at each owning chapter.
Require before and after results, source faults, wraparound, aliases, moves,
cancellation, callbacks and release order. Review optimized JIT and
NativeAOT paths per supported architecture. Report material regressions
to the owner. Keep every existing budget. No result selects a fallback.

Check [names and placement](01a-managed-forms.md), [values](02-values.md),
[numbers](02a-numbers.md), [loans](03-loans-and-releases.md#reference-forms),
[departures](03a-departures.md), [calls and control](04-functions.md),
[frames](05-tasks-and-threads.md#2-the-frame),
[external calls](06-bindings.md#native-effects-in-emitted-source),
[devices](09-kernels.md), [access](10-target-access.md) and
[machine instructions](11-machine.md). Pair each permitted simplification
with an input that needs the general form. Check the retained source site.

## Managed output checks

The isolated raw printer has one pinned template at
`src/printer/machine/pointer.ts`. Check its full SHA-256 in
`test/architecture/raw.mjs`. The module writer calls the two generated
`internal static` methods from a separate type in the same assembly.
The approved relocation changes only those two access modifiers and the
relative paths of the imports. Reject the former path as an exception.

The architecture test scans the printer templates and runtime, the compiler
project templates and the generated C# collected by program and case tests.
Reject unsafe contexts, fixed blocks, pointer conversions, function pointers,
UnscopedRef, Unsafe, MemoryMarshal, CollectionsMarshal, Marshal, GCHandle,
NativeMemory, DllImport, LibraryImport, NativeLibrary and direct foreign entry
attributes. No AllowUnsafeBlocks in ordinary projects. Ignore literal data
and comments in emitted C#. Check qualified, escaped, aliased and static
imports. Include negative controls for each forbidden family. A package
decision never widens this ordinary-output boundary.
The runtime file `storage/ForeignValue.cs` has the only two uses of
UnscopedRef: `Value` and `Read` lend the inline struct for the lifetime of
the place that holds it. The C# compiler checks this lifetime. The test
names both lines exactly, and generated output still refuses UnscopedRef.

Require zero forbidden sites in ordinary templates and generated output.
The core decision for [part 10](10-target-access.md#approval-boundary) is restricted to a separate compiler
projection for explicit raw storage. At its exact path check the entire
generated unit including operation order, signatures and bodies. Admit
only the selected copy, load and store templates
and the one pin extraction in the memory contract. For the latter require
a reached pointer.address and a physical use. Exercise read and writable
suffixes, an empty view, overlapping origins at the same position,
negative displacement, forced collection, a failed second pin, and a
cast with no physical access. Check that a changed extraction fails
the same output check as an altered load.
Check the printer and the isolated build task independently. Mutate a
site, add an extra method, change the source path and add handwritten
unsafe application code. All must fail. Cast, heap identity, unused imports
and unreachable closed operations must require no such unit or flag.
For the explicit imports of part 6 §21 check raw-only and mixed inputs,
a change after inspection, an undeclared unsafe call, a safe file with
a comment containing the keyword and an application dependency cycle.
Only the inspected native files may join the pinned primitives.
Recheck ordinary projects with compiler unsafe support disabled.

When the coordination document 12-lowering/unsafe-exceptions.md is
mounted, match all signed C# decisions, including their limits. Three
file operations cover exclusive directory creation, hard links and
removal of a file. Their private imports require checked scalars and
borrowed ranges without an unsafe block. The reader decision covers a
proven span only for the matching invocation. Reject added, missing,
repeated or altered decisions. These entries grant no access site in
the ordinary printer, runtime or application. Enforce the same site
checks with or without the document. The attribute in part 10 uses no
unsafe context. Match it only at the exact printer site and on its
isolated scalar bridge.

Part 6 §17 permits the managed import attribute only for a checked
package call. Limit it to one exact printer template and the complete
generated/ForeignCalls.cs declaration file. Require an assembly-directory
search, a generated library basename with its full digest, a validated C
identifier, exact system calling convention, fixed-width scalar results
or void and only numeric, in byte or ref byte inputs. Reject any additional
code, widened parameter, other path or unapproved attribute. The call
wrapper remains in ordinary checked output. Exercise the producer image
with a scalar, a ticket and a restored error. Compile without unsafe
blocks. This does not add any unchecked C# operation.
Inspect helper sources, project switches and the C# implementations
of libs, globals-native and node-native. Resolve the same provider roots
as the project checks. Record each pending line with its relative file,
full trimmed source and multiplicity in test/architecture/pending.json.
A line cannot move between files. Reject a new, changed or stale site.
`test/programs/memory.test.mjs` checks native block behavior through
the library. It has no permission to instrument NativeMemory calls.
The C# platform owns descriptor access in native/Io.cs. No ordinary
runtime or generated file may call a SafeHandle operation. Keep the
separate inventory of the three SafeHandle operations
DangerousAddRef, DangerousGetHandle and DangerousRelease in
test/architecture/pending-handles.json. Count them independently of
the older checks, even on a line containing another forbidden use.
Apply the same path, text and multiplicity checks to each inventory.
Refresh by subtraction only. These outstanding sites confer no permission.
The final inventory must be empty. Test inputs deliberately exercising
the rejection of a forbidden declaration are data, never a provider.

## Private platform and self-build

The shared `src/platform/catalog.ts` owns exactly eleven declaration
modules. Use its signatures, forwards, ownership, ids and digests. The
following host files under `platform/` provide the native operations.
A module with only forwards has no separate implementation. Where an
operation is already a target runtime primitive, call it directly.

| File | Duty |
| --- | --- |
| `core.ts`, `choice.ts`, `list.ts` | Core values, discriminated choices and compiler storage. |
| `names.ts`, `words.ts` | Compiler name tables, numbered words and their sanctioned operations. |
| `input.ts`, `utf8.ts`, `strings.ts` | Input bytes, strict decoding under limits and UTF-16 offsets. |
| `unicode.ts`, `bitcast.ts`, shared IEEE and Wide | Unicode and exact floating and wide operations in the catalog. |

Build compiler sources, emitter, command, platform and reader from one
recorded set of inputs. The shared command also imports `node:fs`, `node:path` and `node:process`.
Supply those from the real host providers before building a standalone
command. These dependencies are distinct from the eleven private modules.
Use the released bootstrap and a working host for
generation 0. The first host needs equivalent implementations of the
private services including filesystem, process and metadata access. Keep
the metadata reader in Tsonic over bytes so the bootstrap can run it.
Use that compiler to produce the first C# source set. Build each generation
in a new process and directory with the same SDK and source identities.
Use the previous generated command for the next generation. Generation 1
must pass the catalog client and the common cases. Require the same file
set and byte-for-byte generated sources and manifest for 1, 2 and 3.
Compare actual diagnostics separately. Binary reproducibility of the
external linker is a separate question. Minimize a self-build failure
into a case. Do not change valid compiler sources to avoid it.

### Explicit C symbol

For the signed cname boundary in part 10 allow exactly the attribute
line followed by the Cdecl line on a selected scalar stub in
`generated/NativeSymbols.cs`. Inspect all other tokens in that file.
An application with no cname emits no such file. Include an ordinary
method with the same signature as a negative case. Compile both with
unsafe blocks disabled.

## Dependency inventory

[Part 8a](08a-dependencies.md) owns dependency and native-file checks.

## Stored handle access

In the shared payload and collections example in `programs/owners`,
read the record through both the original Arc and its clone before
either is released. Require the constructor argument through each
accessor. The C# compiler must bind the generic byref result even
when its closed payload is a user record with a release duty.

## Typed body writer gate

Enforce the [file inventory](writer/inventory.md) and the [shared outline](../../../shared/design/hld/writers.md#common-writer-outline).
No source, utility, printing, layout or test-only path in the writer
can inspect verification instructions, construct a proof, follow a loan
graph to infer backing, recover control or repeat an effect decision.
Permit the projected cleanup plans through the typed interface. Check
every concrete kind and its writer signature. Reject a missing form,
unreachable second implementation, over-limit unit or dependency
through a re-export. Check the two public contents answers independently
and test a null list answer beside a fixed and growing list.

For an owning struct with both read and write calls inspect the generated
member declarations and each projected receiver. Require a readonly
instance member or a static `in` helper for a readonly loan, `ref` for
a mutable loan and no interface conversion or implicit temporary.
Include a nested field. Check that mutation reaches the original owner,
that its last value reaches its hook and that exactly one hook runs.
Include a negative example with a non-readonly struct getter through
`in`. Check the native handler for an unused error binding separately
from a handler that reads the error and must preserve its spelling.

Use the [fourteen readings](readings.md) as independent fixtures. Compare
actual results and failure traces including close before first request,
conditional transfer, failure of each argument, call, old end and later
end, replacement installation and exact broker unlock order. Measure
each emitted instance under the [four-times rule](../../../shared/design/hld/body-examples.md#4-size-tests)
before compiling. Require complete attribution, including separate
closures and any private wrappers. Scale failing sites while holding
two fixed owners and count the same two scope ends. Keep the existing
behavior, architecture, size and cost requirements in addition to this
gate. Run the language programs with real results, then the compiler
and library suites after the complete implementation.

## Typed body readings

The C# gate compiles all fourteen source spans with their fixture
declarations. Measure the complete declarations in the emitted projects,
including exclusive helpers, generated iterator methods and activation
classes. The broker fixture selects shutdown to reach retire. Measure
retire itself. Measure the arrow in accumulate both inside the parent
and separately, and include the full File type and its individual
constructor and close method. Feed the complete set to the common
`checkReadingSizes` once. Missing declarations and compilation errors
fail the gate. Test extraction keeps the exact emitted bytes and never
rewrites the output. The approved denominators are in [readings](readings.md).

### Suppliers for called language cases

The called-case adapter links the shared fixtures in addition to the
driver and boundary modules. Give `optionsFor` a separate
`called` argument, false by default. Only `emit` sets it. Internal
visibility has no bearing on native linkage. `selected` continues to
require the missing-supplier diagnostic for an uncalled library
whose external declaration has no fixture.

Use the external module, declaring class and member as published.
`fixtureMember(site)` maps the app's `native.ts` module to the
existing `CaseProvider` operations. Its free `pass` forwards through
`same`, its free `get` through `forward`, and `Cell.get` keeps
its name. The constructor and external class use `CaseProvider.Cell`.
The external class is fully qualified as `Tsonic.Generated.CaseProvider.Cell`
in the fixture binding. When compiling several cases in one project, relocate
this generated qualification along with its case namespace, preserving all
string literals.
For `app/entry`, `foreign` is the identity operation `same` and
boolean `read` is the boolean overload of `abs`. Use the existing
typed callback and class suppliers. No product binding depends
on these fixture names.
