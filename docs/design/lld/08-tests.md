# 8. Tests

## 1. Limits and files

These are requirements for implementation. The [measurements](../measurements.md)
are trials of individual choices.

Keep each handwritten file at or below 600 lines. A folder holds at most
20 direct units. Subfolders and one public entry file per library module do not count. Companions of the same module,
including `.ts`, `.rules.json` and `.cs`, count as one. Use subject folders,
including under `test/`. Do not split a large source into numbered parts.
Generated program files are output. Splitting those follows part 1.

See [part 1](01-output.md) for the inventory. Tests of storage and scheduling live under runtime and programs. The support folder holds the shared adapter, external caller and boundary fixtures.

The structure tests compare the file list in part 1 to
the checkout. Count private helpers. Check the import graph, including
re-exports. Keep `tree` independent of source selection. `printer` reads
only its tree and formatting helpers. Selection and layout read checked
queries. The emitter consumes these answers. Project assembly owns output
ordering. The command alone combines the assembly reader and emitter.
Runtime sources have no compiler dependency. Fail on a second verifier,
a target copy of shared checks or a built-in list of library modules.
Use source inspection at review for decisions that a dependency check
cannot prove.

## 2. Common cases

Use shared parts 10 and 12 and the current `TESTING.md`. Run syntax,
values, generic instantiation, required evaluation, ownership, resources,
contracts and publication through the shared runner. Keep a
single input and expected result per portable case. The runner owns the
names, comparisons, generated variants and allowed limits. A platform
difference has its own case. No target-dependent rewriting of inputs or
success criteria.

Implement `emit(program, root, names)` for `calledCases` and `runCalls`.
Supply a native `runAll(rows)`. Compile isolated modules in batches where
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
case. Never retry with a changed expected result. Exercise `everyOutput`
with `emit(program, positions)`, `single` and `check` for all additional
library roots. Compile against the real references.

No shared case may be pending. An unexpected success, unexpected refusal
or internal failure fails the gate.
Use the common fixture declarations and ownership facts. Exported call
tests need a C# caller too. Include the shared integrated witness, the
handbook applications, whole projects and generated cases. Save the
compiler id, host, exact inputs and per-case result.

## 3. Executable evidence by subject

* Check the tree, names and manifest byte for byte after relocation to
  another root. Compile with line directives, keyword names, auxiliary
  assemblies, transitive resources and a source file outside the output.
  Demonstrate an actual debugger stop and failure location. Compare
  Release on the CLR and published NativeAOT for the same clients.
* Check min/max across widths, integer overflow, shifts at width and beyond,
  negative zero, rounding ties, NaN, infinities, 16-bit storage and exact
  conversions. Compare shortest interpolations to shared integer references.
  Exercise empty, supplementary and malformed text at each boundary,
  positions from another text, case expansions, map order after deletion,
  repeated growth and shrinking. Compare pattern results, all group ranges
  and empty matches to the shared corpus and seeded differential runs.
* Log events before and after calls, arguments that write a callee,
  compound updates, constructors, spread, partial records, destructuring,
  hidden language deliveries, known and unknown closures, mutable captures,
  failure before transfer, abandoned returns and nested finalizers.
  Verify the exact trace including the winner among failing releases.
* For native storage instrument allocate, retain, release, move, pin and
  handle acquisition in a diagnostic test build. Require balanced counts
  on every exit, including ignored results, overwrites and half-built
  foreign data. Stress relocation with compacting collections. Guard
  freed blocks in tests, use native memory checking where supported and
  repeat uninstrumented. Measure bounded stack on long release chains.
  Include a million small objects, retained text slices and repeated
  native calls. A byte count alone is no proof of validity.
* Run tasks that complete immediately and later. Race close with arrival
  on a real other thread, before and after enqueueing. Include a wait
  in a handler and finalizer, skipped outer catches, secondary cleanup
  failure, result release, stale wake, nested tasks, a chain of 20,000
  resumes, single consumption of a value task and pump-less export.
  Test `Start` before any request, close at every suspension and a waiting
  advance. Run 10,000 background starts, worker return, hook, entry failure,
  explicit exit and a permanently unsatisfied wait with and without an
  external registration. Verify thread identity at each observable step.
  Race weak upgrade against last release, concurrent atomic updates and
  uncertain mutex reentry. Exercise confined as well as shared forms.
* Compile real C# fixtures for overloads, nullability, reference forwards,
  callbacks, incomplete contracts, writable fields, slices, array identity
  and iteration. Supply truncated metadata, two versions of one type and
  a changed implementation with the same signature. Check a clean restore,
  missing restore, absent provider reference, missing unsafe property
  and a custom project. Check that the user build finds a native type
  mismatch at its mapped source line. Assert zero tool invocations on
  all command paths and no emitted SDK files. Include a provider with
  duplicate source names under node_modules to test the exclusion.
  Compare every refusal with its code,
  sentence, path and UTF-16 location through both commands. Verify the
  previous output survives failures.
* Exercise real package clients, the full signature inventory, callback
  teardown and the exclusions in [libraries](../../libraries.md). Use
  local fixtures for network, service and process work. Change current
  directory, locale and timezone. Keep shared expectations unchanged.

## 4. Private platform and self-build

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
| `unicode.ts`, `ieee.cs`, `wide.cs` | Unicode and exact floating and wide operations in the catalog. |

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

## 5. Release evidence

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

## Cost against handwritten C#

Include the paired suite in the first test round. Each function has a
Tsonic implementation and a handwritten C# implementation with the same
inputs, checks, failure behavior and observed result. The comparison control
orders Unicode scalars even when the fixture happens to use only ASCII.
Apply the [shared cost rule](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/12-cases.md#cost-on-each-target).
Target a time ratio (generated / handwritten) of at most 1.10. A case may specify up to
1.50 only with its reason beside the limit. A result above the applicable
limit is a defect. Preserve correctness, specification conformance and
readability. Account for temporary owners and inspect the emitted hot loop.
A checked read requires one comparison and one read. Keep the Core `Bound`
at its original point. Access the proven element directly without another
test, zero-filled temporary or pointer to such a temporary.

The groups are basics, text growth, lists, operations and waits. Keep a
matching `Hand.cs` next to each `main.ts`. Select the generated probe by
its source line. Fail if the binding is missing or ambiguous. The driver
compiles both sides into one Release application with tiering disabled.
It first compares results, warms both methods, then alternates order in
15 pairs. Print the repeat count and raw ticks for each pair. Divide the
best generated time by the best handwritten time, even when they occur
in different pairs.
List spread measurements include setup and consumption on both sides.
Treat them as whole operations. Inspect the spread itself separately
before drawing conclusions about bandwidth. The fixture for ordinal
comparison uses ASCII and float spelling uses an ordinary finite decimal.
Do not count an uncompiled program or disagreement as a timing pass.

## Bootstrap during construction

`npm run check` assembles the command with the shared portable inputs and
checks it on the current JS host. `npm run build` emits that command
in an isolated folder and prints its entry path. Set `TSONIC_WORKSPACE`
to the parent of the host, JavaScript and node-js checkouts to use an
existing host installation. The initial native input adapter consists of
`libraries/bytes.ts`, `bytes.rules.json` and `bytes.mjs`. Its byte list
is already the representation of InputBytes on this host. This bootstrap
does not establish a C# self-build.

### Running the shared bridge

The cases test compiles the checked frontend and target together with the
pinned bootstrap in a fresh temporary directory. One SDK assembly can contain up to
320 clients and 24 runtime profiles. Each profile has a distinct namespace.
Clients share a runtime only for identical runtime file sets and message
requirements. Each client gets a child namespace of its profile. Caller.cs reads only method names and inputs, resolves parameter
types on the published class, runs under the public Host when present and
writes answers separately from console output. The runner alone sees the
expected answers. The pending list is empty. Missing fixture links and
unimplemented cases fail this test. These tests require the full build budget.

Run `node --test test/cases/generated.test.mjs` on the CLR and repeat with
`TSONIC_CSHARP_AOT=1` for NativeAOT. Both use direct calls to the published
entries so the native linker sees every method. Record each program’s
answers separately. Report every mismatched observation in a group,
including all four forms of each seed and their live counts. Run the other
groups even when one fails.

For each sequence and task fixture run 8 form seeds, 12 release seeds,
the short chain selection and 2 tree seeds. With `TSONIC_FULL=1` use 37
form seeds, 80 release seeds, every chain and 24 tree seeds. Include
constants, unions and local and thread combinations in both runs.
Trace return, break, continue and throw across one and two finalizers in
ordinary functions, tasks and generators. Cross these with a surrounding
catch or propagation to the caller and successful or failing cleanup.
Check the exact order of drop hooks and handlers, including the two
failure sites of a discarded remove and a failing clear before yield.

Run the shared `scripts/handbook.mjs --target=csharp` for handbook
examples. It uses `scripts/handbook-native.mjs` with the C# command.

## Acceptance

Count type modifiers, member modifiers, unsafe blocks, Unsafe calls and unchecked memory operations separately. Require before/after output and fault tests including source location, overflow boundaries, aliases, moves, cancellation, callbacks and drop order. Review optimized JIT and NativeAOT paths per supported architecture. Reject an alternative with added allocations, GC work, changed release or repeatable time cost. Record the reason at each retained operation. A test failure never selects a second lowering.
