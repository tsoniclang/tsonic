# 12. Release gates for the public contracts

[Case catalog](../12-cases.md) · [Shared build](shared-build.md) · [Packages](library-surface.md) · [Writers](../program/writers.md)

These are acceptance conditions. A checked design or a successful build
alone supplies no result here. Attach evidence to the exact compiler,
library, launcher, target and seed revisions tested. Require an independent
review of the evidence before closing the change.

## 1. Independent package

Use three installations. First run the distributed packages. Second run
[the renamed distribution](../16-our-libraries.md#5-common-source) with
all transitive imports and metadata changed. Third, install an independently
written package with different files, declarations, type layout, control
flow, nominal identities, dependencies and automatic imports. It may import language
declarations and the public provider interface. Neither the original
library nor a copy may be resolvable in that third installation.
Keep all compiler, generator, launcher and writer binaries identical.

Run explicit imports with `autoImport: []`, then a project selecting the
author's own automatic imports and slash factory. Repeat with aliases, re-exports,
an explicit local shadow, an ambiguity and two different installed
versions. One test puts unrelated declarations at the old import paths.
They must acquire no behavior. Another removes the selected provider.
Require a precise missing-dependency error and no fallback.

Each pair below needs an accepted user and a refused or failing neighbor
with observed order. All independent implementations must be achievable
with the published mechanisms alone.

| Fixture | Required observations |
| --- | --- |
| Growing image | Allocate zero slots, transfer a live prefix, slide both ways, fail allocation and fail an element end. Verify holes, original allocator, one end per committed owner and a refused move under a live view. |
| Lazy cache | Replace under exclusion. Reject unacknowledged interior access, an unsupported thread claim and a second conflicting ordinary loan. Check a reentrant old-value end observes the new state. |
| Image owner and observer | Count explicit clones, move without increment, fail a clone in a nested aggregate and while growing a list, end a prefix once. Race weak upgrade with the last release. Test expired observers and separate single-thread and synchronized handles. |
| Matrix | Evaluate receiver, key and right side with distinct log entries. Exercise `.value`, a compound write, a changed argument and a failing projection. Reject move-out, a mismatched pair and a competing value member. |
| Slot lifetime | Test aliases across modules and distinct closed types with the same target layout. Keep a detached reader active across return from start. Check one immutable process root per named slot, zero process cleanup jobs and exact reverse retirement of thread and executor slots. Exempt only the named process roots and their retained allocations from leak accounting. |
| Tree cursor | Retain two node views. Break, return and fail while advancing or ending an item. Check item then cursor then backing cleanup. Reject a scratch-backed loan and mutation of the borrowed tree. |
| Ring counter | Cover supported widths, signed wrap, pointer restrictions, all fifteen compare-exchange pairs of [part 26](../26-public-contracts.md), both defaults, an alias and a dynamic union. Reject a failure order that is Release or AcqRel and a relaxed fence. Inspect fixed instructions. |
| Text extension | Use a local alias, hide it, shadow it with a real member whose arguments fail, test type-only import and reverse module order. No second lookup after a failed real member. |
| Local cursor with end hook | Reject suspension while live, also inside a record, closure, pending input and automatic close. Accept release before suspension. Exercise await, yield, asynchronous advance and close. |
| Table | Duplicate the public finite-domain lookup in an unrelated package. Cover maximum widths, same-value distinct texts, forced collisions, holes, reinsertion and a rejected key. A failed replacement still installs its incoming value and an absent required lookup skips the right side. |
| Lock and wait set | Exercise scalar and aggregate payloads, a moved guard, aliased same-thread reentry before blocking, two independent wait sets, spurious notification and wrong lock identity. A live content loan across wait is refused. No static lock-identity diagnostic is expected. |
| Pattern and graph | Use an unrelated literal grammar and constant data type. Diagnose invalid unused tokens and offsets after multibyte text. Bind a renamed graph vocabulary, preserve cycles and field order and refuse forged identity or runtime escape. |
| System boundary | Pair a header with each implementation. Change one private stored thread guarantee. Contrast pending and absent parameters. A known unworded native premise rejects `nothing` even unused. Count requests to inactive files and exports, including aliases and a shadowed condition. |
| Executor and error | Verify zero-input caller-executor demands, distinct worker executors, immediate completion, late wake, cancellation, once-only detach, failure inside cleanup, host detail, single claim and uncaught delivery. Two competing providers fail. |

Run the JavaScript declaration plus executable midpoint with one, zero
and two actual executable suppliers. Preserve aliases and nominal type
identity at a generic application. Compare the selected links and
JS_PROVIDER sites. A declaration is never the second executable.

## 2. Observations and mutations

Use `test/cases/corpus/public-contracts/` with `storage.json`,
`copy.json`, `places.json`, `cursor.json`, `orders.json`, `receivers.json`,
`suspension.json`, `profile.json` and `providers.json`. Put package
installations and common clients under `test/projects/public-contracts/`.
Keep an oracle written from the rules, independent of any writer output.
The case runner owns exact diagnostic spans, related declarations and
the ordered output. Use the existing case runner and project limits.
Compare the same sources in the checker, constant evaluator where allowed,
and all four emitted programs. A supported case must run. For an excluded
platform require the documented refusal at its specified phase and place.

Record one event per operand, accepted transfer, write, clone, advance,
drop, handler, finalizer, cancellation and reported failure. Exercise the
success path, failure at each fallible boundary, early close, outward
branch and displaced result. Check stored state after a caught failure.
Do not sort events or discard cleanup failures. For racing operations
check the admitted alternatives, counts and happens-before constraints
without assuming a scheduling order. Repeat at zero, one and many items.

Mutate each expected answer independently in `test/architecture/target-reads.test.mjs`
and the case runner. Require detection of a missing demand, stale origin,
wrong receiver mode, reordered key, extra clone, lost release, missing
native condition, duplicate link, wrong order pair and a dropped test.
Run the existing module forms, contract programs, whole projects, Tsumo
and generations under part 10. Preserve previous coverage with a written
old-case to new-case correspondence when an intentional spelling or
diagnostic change requires moving a test.

## 3. Paired costs

For each supported writer compare the frozen implementation and migrated
library on equivalent observable work. Also compare the shipped and
independent packages and the smallest direct implementation on that
platform with the same guarantees. Use release settings, identical
datasets, toolchain, hardware, affinity, system, warmed caches and
measurement boundaries. Time cold builds separately. Record command,
input hashes, target and compiler flags, repetitions, elapsed time,
peak memory, generated size, allocations, calls and synchronization.
Check a live checksum and event counts first. No result from different
hardware, a changed contract or a failed correctness check qualifies.

| Pair | Work and inspection |
| --- | --- |
| Plain indexed loop and public projection | Read then update the same matrix, also via a checked extent. A proven extent has no second release-build bounds check. Test builds keep instrumentation. |
| List and image buffer | Append and reserve, growth and prefix transfer, reverse cleanup, resize with and without a hook. Double N. Preserve linear total growth and allocation counts. |
| Local and synchronized ownership | Time a clone and end of Rc against local ownership and Arc against synchronized ownership. Include weak upgrade and last release. No atomic increment in the local case. |
| Guarded access | Compare the same lock, increment, unlock and reentry guarantee. Run uncontended and contended cases. Count successful increments and wakeups. |
| Atomic access | Compare fixed loads, stores, addition and successful and failed compare-exchange at each order. Check generated code for a dynamic order branch or a second read. |
| Table and set | Separate random hits, misses, replacement, removal with preserved order, reinsertion, traversal and collision stress. No repeated lookup or heap pair per entry. Include boolean, text, small and wide integer keys. |
| Cursor and receiver call | Compare two simultaneous borrowed items, short-circuiting traversal, imported receiver versus direct call, and failure exits. Count cursor construction and body calls. |
| Text and patterns | Compare ASCII and multibyte traversal, successive appends, exact parsing, valid and invalid pattern construction, repeated matches and lazy early close. Include data size for a program with no patterns. |
| Native services | Compare startup of an empty program, a synchronous library, a waiting task, timer cancellation, thread handoff and endpoint retirement. Verify no unused executor or table is linked. |
| Checking and generation | Compare the same largest projects and compiler sources. Separate collection, binding, checking, specialization, selection, emission and native build. Include a many-overload finite-domain case. |

For **every moved class on each supported target**, measure against
the previous built-in path before retiring it. Include Rc clone and
end, lock and unlock, map fill, find and walk, text search, position
step and atomic access. Include short and long text keys and integer
keys on JavaScript. Compare the candidate median divided by the paired
baseline median. A ratio above **1.10** requires an analysis of the
difference and agreement of both implementation and architecture
reviewers before proceeding. The limit is per operation and target.
A missing baseline or an unexplained regression remains open even
if another measurement is favorable.

Alternate baseline and candidate order across runs. Retain raw paired
samples and report median, spread and the ratio for each pair. Establish
noise by running the baseline against itself on the same host before
judging a difference. Repeat an inconclusive pair with longer batches.
Measure allocation counts for one Rc, one Arc, one Mutex and a Map
with 1000 distinct entries on both sides of each comparison. Count
allocations in lock and unlock separately from construction.

An unresolved repeatable slowdown, unexplained growth or extra asymptotic work
blocks the affected change. A missing or incomparable measurement is
open. Do not average unrelated pairs or let a faster target compensate
for another. Rust measurement R15 distinguishes local from atomic
counting. It supplies no baseline for the other writers.

## 4. Removal and ownership

`test/architecture/language.test.mjs` compares the catalog in both
directions. `test/architecture/structure.test.ts` and
`test/architecture/target-reads.test.mjs` enforce ownership, module
edges and allowed queries. Check each old export, operation and role
against the final catalog, machine action set and [role dispositions](../program/writers.md#selected-boundaries).
Use a closed allowlist per producer and consumer. Fail on an extra
spelling, missing row, second decision or new private registration.
A zero search count alone is insufficient.

Run the following searches on the changed sources and again on the
shipped artifacts. Include generated declarations, packaged manifests,
the bootstrap source list, launcher, bridge generator and all writers.
Review matches by declaration and file. A negative fixture or a historical
document is separate from a production hit. Require a reason and test
for any permitted hit. A search error is a failed gate.

```sh
rg -n 'Movable|ImplicitlyCopyable|Copyable|Sendable|Shareable|lang:(sharing|threads|text|interop)' src bootstrap scripts
rg -n 'GuardSite|ExclusiveGuard|PayloadStep|EntryStep|BuiltInTarget|SharedOwners|textWalks|boundExclusiveGuard' src bootstrap scripts
rg -n 'runtimeFunctions?|addProvider|selectWithProviders|ProviderPlan|BrokerPlan|ExecutorPlan|FailurePlan|requestBroker|requestOffer' src bootstrap scripts
rg -n 'modeChecked|faultOverflow|LOCK0[12]|ORDER01|MAP0[12]|UNKNOWN01' src bootstrap scripts
rg -n 'rules[.]json|project/rules|[oO]verflowScope|copyOperation|kind(Shared|Weak|Mutex|Guard|Atomic|Index)|"patterns/' src bootstrap scripts command
rg -n 'process[.]slot|thread[.](slot|handle|spawn|join)|loop[.](slot|idle)|timer[.]start|diagnostics[.]stack|failure[.](damaged|detail)' src bootstrap scripts
rg -n 'io[.](endpoint|lease|adopt|acquire|file|descriptor|standard|close)|pointer[.](view|edit|heapAllocate|freeBlock)|task[.](spawn|background|microtask)' src bootstrap scripts
```

Search the equivalent roots in every target. Inspect syntax nodes for
retired guard declarations and lexical arithmetic, including aliases.
Inspect bound declarations for old resource names, member aliases and
privileged catalogs. Check that a same-spelled user identifier remains
ordinary. Inspect the selected rows for a reached duplicate, a phantom
payload, unexpected generated handler or unused private service. Check
new files against the stage inventory and import direction. Compare
the seed integrity and packed file lists. Remove obsolete positive
fixtures only with equivalent replacement coverage.

## 5. Closing record

Record the exact reviewed commits, scopes read in full, sampled and
unreached, and all outstanding deviations. For each rule link the
language contract, its one implementation owner, the published answer
or absence, positive and negative tests and required cost evidence.
Classify correctness, conformance, simplicity and drift separately.
Require independent sign-off on the HLD and LLD and on coverage in
both directions between LLD and implementation at the final PR revision.
An unresolved difference blocks certification. No earlier design,
build, benchmark or reviewer signature substitutes for that review.
