# Delivery plan

**Endpoint:** one new checker, complete checked Tsonic source, an independent
JavaScript target, and actual execution of its output. This is a plan, not
an implementation receipt. The design stage ends at source and architecture
review. Work on product code starts only under a separate implementation
instruction.

The IDs below are work packages, not percentages or deadlines. Close them
in dependency order. Each consumes the established contracts of earlier
packages. Independent implementation can overlap as described in the
[frontend run](#frontend-completion-run); the acceptance order still applies.
Acceptance of a cross-cutting case belongs to the final required producer,
not the earliest partial experiment. A package can have smaller reviewable
changes, but it does not close until actual evidence meets its exit criteria.
Acceptance cases refer to [Testing](TESTING.md). Review, commit and push
each verified milestone to the active feature branch. Continue at its
exact revision without waiting for a PR or a merge. Prepare one coordinated
review per changed repository only after P12 integrated acceptance.

## JavaScript build status

**22 December 2026.** The [52 JS cases through G05](../../docs/guide/verification.md)
have passing evidence on [frontend `6d8543d72`](https://github.com/tsoniclang/tsonic/tree/6d8543d7278b5901400040101dc6cdf2eec25a52) and [target `ef5b8df`](https://github.com/tsoniclang/tsonic-javascript/tree/ef5b8df65345deaf6440e1c672035b8addc502e4).
The code review accepted this pair. Both strict builds passed, with
908 frontend checks and 115 JavaScript checks. A separate client installed
the host archive and repeated 749 of the frontend checks.

| Check | Observed result |
| --- | --- |
| P10 | [Pixel](../../docs/examples/README.md) returned 42 and wrote 42. The launcher ran once. Imports stayed idle. Provider mismatches failed before publication. |
| P11 | The two compilers agreed on 3,003 non-budget source summaries and 18,091 budget refusals, 98 emitted projects, 31 refusals and 125 executions. [Fourteen operation timings](https://github.com/tsoniclang/tsonic-javascript/blob/6e2a89df37472f38ff72c0decb48736b9d7fc44a/test/cost/README.md) ranged from 0.68× to 2.39× their handwritten controls. |
| F01, G01, G03 | Complete [typed traversal](../../test/cases/corpus/concurrency/traversal.json) and direct [storage checks](../../test/check/trial-storage.test.ts) ran on the seed. Rebuilt evidence comes from summaries, identical emission, platform observations and the clean rebuild. |
| G02, G04 | The [standalone check](../../scripts/check-portable.mjs) accepted 187 implementations and 15 host declarations for 98 operations. Returning `width` from `fits` caused only `BODY02` at `model/range.ts:4:12`. The original passed again. |
| P12, G05 | The [combined project](../../docs/guide/rebuild.md) accepted 235 modules, 7,290 declarations and 4,047 entries. All 226 files matched through three clean rebuilds without seed packages or TypeScript. Both compilers rejected the changed source at the same site. |

### Self-hosting cutover

The [production build](../../docs/guide/rebuild.md#starting-compiler) now uses
the pinned `@tsonic/javascript@0.2.0` npm tarball or an offline copy. The frontend can build without a target checkout.
The JavaScript package links the frontend and target into one checked
project and uses the emitted compiler for the CLI and embedding.
Use the same package instance for checking and emission.

The historical TypeScript pair stays available for recovery and independent
comparison. See [the cutover checks](../../docs/guide/rebuild.md#cutover-checks).
The [compiler source walkthrough](../../docs/guide/compiler-source.md)
covers compile-time column bounds, bounded tables, direct result unions,
balanced preview and scalar comparison constants. Both emitted readers
reproduced F01. Internal Tsonic clients cover G01 and G03. The current
236-module linked project produces 227 files per generation. See the
[updated matrix](../../docs/guide/verification.md) for separate historical
and self-hosted evidence. The [starting compiler](https://registry.npmjs.org/@tsonic/javascript/-/javascript-0.2.0.tgz) also ships the CLI and JavaScript API.
Language changes and native targets have separate decision gates.

The earlier checkpoints below describe their own revisions.

## Frontend verification on 2026-12-22

After the rebuild above, the strict build and test-client compilation
passed on Node 26.13.1 and TypeScript 6.0.3. All 718 frontend tests passed.
A separate consumer installed the packed frontend and passed all 565
public contract and end-to-end tests. The 406 built JavaScript and
declaration files matched a clean build byte for byte.

The [architecture tests](../../test/architecture/seed.test.ts) reconcile
187 portable inputs, 15 host declarations and one disk driver. They check
the actual root order and portable bytes, forbidden imports, runtime cycles
and the public export boundary. The [origin tests](../../test/cases/corpus/generics/origins.json)
exercise specialization and reject escapes through generic calls.

This established the G04.01 inventory at that revision. The
[integrated run](#javascript-build-status) subsequently covered the full
G04 inventory, F01 traversal and rebuild.

### Installed JavaScript execution on 2026-12-22

A fresh consumer installed both packages built from frontend `872dab366`
and [target `316c066`](https://github.com/tsoniclang/tsonic-javascript/tree/316c0663c67afbcba63f1518214a0a265a61aaff/test).
All 23 target checks passed under Node 26.13.1. These are the P10, F02
and F03 observations from the seed compiler.

| Input | Observed result |
| --- | --- |
| Pixel mutation and evaluation order | `tick` returned 42 and left the caller's field at 42. A receiver ran once. Arguments ran left to right. A write before failure survived with its sibling intact. |
| Application and library loading | Static and dynamic imports were silent. A worker-only provider loaded in a worker. Public `then` failed with `JS_NAME`. An alias, private link, local and method worked. |
| Recorder | Two distinct calls selected one width-4 entry. The launcher invoked main once, read two blocks and called the microphone eight times. `observe(42, 1, 5, 8)` preceded one `closed()` on success and injected failure. The original error reached the caller. |
| Changed inputs | Shadowing the conversion produced samples 99 and 99. Removing the drop hook removed the close event. Incompatible actuals and an unused matrix mismatch produced `CALL06`. Missing, stale or wrong-profile bindings produced `JS_PROVIDER` before publication. |
| Runtime errors | Division, remainder, shifts, overflow, conversion and indexing retained category, operation and source offsets. Rethrow and task delivery preserved the division site. |

The [integrated run](#javascript-build-status) later reproduced these
outcomes and covered ownership, providers, workers and costs.

## 0. Design review

Use the [decision index](README.md) to trace each language decision to its
owner and test. Inspect the [study](STUDY.md) counterexamples. Review the
[additional design choices](REVIEW.md) separately from the 56 language
and ten interaction decisions. Correct contradictions in the defining rules,
not through exceptions in a target. Draw examples from earlier work only
when the current source rule requires them.

## 1. Establish one source path

**P00 — Portable implementation baseline.** Owner: compiler core and
platform adapter. Apply [Module contracts](MODULES.md) and
[Self-hosting](SELF-HOSTING.md) before adding semantic code. Establish the
strict TypeScript seed and the portable source inventory. Identify the
actual text, number, result, allocation and collection operations needed
for the first slice. Check their Node implementation, typed consumption of
success and failure, and concrete native storage paths. Require G01–G03
controls from P01 onward, using actual compiler modules as soon as they
exist. No checker facade with shared mutable methods and no generator of
empty scaffolding. The package has no runtime dependencies, checker entry
or public subpaths at this milestone. Build and test from a clean checkout
with only the seed development dependencies.

**P01 — Project and first valid program.** Owner: Tsonic.

Use the [P01 implementation contract](implementation/P01/README.md)
for the grammar slice, shared types, decision owners and precise errors.
The [assignment order](implementation/P01/ASSIGNMENTS.md) separates
independent starts from required producer handoffs. Review the actual
integrated compiler against the [workbook](implementation/P01/VERIFICATION.md).

1. Expose only `checkSource` and the typed project/result boundary at
   the package root. Check independent clients against the actual emitted
   declarations. Do not export implementation modules. No forwarding entry,
   alternate command or feature flag. Stock tooling used to compile the
   TypeScript implementation is not a Tsonic semantic dependency.
2. Keep one strict implementation build. Move IO to the adapter. Start with
   the real scanner, declaration parser, application root resolution, scope,
   void signature, body and publication for an empty exported `main`.
   Invalid input, missing body, malformed syntax and invalid entry must
   already be distinct outcomes. Consume all four real Outcome variants,
   including a controlled limit refusal. No fabricated empty checked program.
3. Extend the dependency checks to the real project, syntax, binding,
   session and publication owners. Exercise each new public operation via
   independent clients. Select earlier examples only for a stated current
   requirement, using current grammar and assertions. Do not turn a positive
   safety guarantee into an expected error to pass a checkpoint.
4. Unimplemented syntax is not accepted. Intermediate development results
   cannot be labeled a released language. No placeholder types, mock check
   successes or fallback to another checker.

The standalone TypeScript SDK is a different product. No rewriting the stock
SDK, GoToTS, or upstream Go compiler as an implementation strategy.

Exit: real memory and file clients see an empty checked entry, invalid
controls and deterministic diagnostics. Fresh package consumers cannot
access private storage or a second checker. Run A01–A06 and F01 at the boundary supported
so far; keep their remaining fixtures required.

**P02 — Syntax, binding and signatures.** Owner: syntax, binding, types.

Follow the [implementation order](implementation/P02/README.md) across the actual source owners.

- Complete the positive inventory including angle ambiguity, origin slots,
  arrow and receiver syntax, computed operator properties and decorator
  placement. Keep literal source. Recover with progress and exact locations.
- Resolve modules and re-exports in portable binding from the supplied
  inventory. Compare memory and filesystem inputs. Check prelude on/off,
  visibility and canonical compiler identity. Build cyclic header groups.
  Reject missing exports and unbound forward cycles. Resolve fields,
  constructors and interface signatures without requesting callee bodies.
- Check storage recursion and named kind applications, with precise errors
  for malformed arity, visibility and core shadowing.

Exit: A01–A06, cyclic declarations, open template headers, exact primary
and related diagnostics. Test independent syntax and binding entry points
without a semantic target. No global registry of old marker spellings.

## 2. Check types and calls

**P03 — Values and execution order.** Owner: scalar semantics and expressions.

- Parse literal values exactly; implement explicit conversions, checked and
  wrapping domains, IEEE boundaries and faults. Store the decision on the
  selected occurrence, not a JS Number approximation.
- Check nominal fields, constructors and direct locations. Implement
  assignments, conditionals, union inclusion, root-pattern partitions,
  narrowing, payload projections and invalidation on writes. Construct
  ordered source events including fault exits before generating backend text.

Exit: the concrete value and branching parts of B01–B05 and B09, including
both rounding witnesses. Generic patterns close with P04, constant inputs
with P05 and writable projections with P06. Required and runtime evaluation
must agree.

**P04 — Generic contracts and operation resolution.** Owner: signatures and
selection.

- Add explicit interface requirements, kind checking, fixed-arity
  constructors and aliases. Check unused bodies. Resolve a unique overload
  and both operand slot directions; bind actuals only after selection.
- Distinguish static bounds from [interface values](GENERICS.md#interface-values).
  Link concrete deliveries and checked receiver slots without class
  inheritance. Carry the same decisions through P05 evaluation, P06–P08
  grants, cleanup and effects, and P09 independent reads.
- Rank on independently established types. Exercise real loop dependencies
  in B07. Build callable-value invocations without inventing a declaration.
  Preserve definition-time choices; fill only actual requirements. Retest
  with full loan, closure and recursive effects at P06–P07.
- Carry explicit static dimensions and parameter identities through
  signatures. Admit recursive declarations before their bodies, intern
  exact instance keys and distinguish open and closed uses.
- Inspect an exported `identity<T>`, two concrete uses and a nested
  higher-kinded use. Verify errors do not depend on visitation or import order.

Exit: B05 generic patterns, B06–B08, C01–C03 and the symbolic part of C08.
Verify clients cannot confuse two contexts for one syntax node.
Demonstrate the invalid unused shape in F03. Required concrete evaluation
in C08 belongs to P05.

**P05 — Static work.** Owner: evaluator and session.

- Implement the closed scalar constant rules for indices, separation,
  shifts and static inputs. Implement declared static arguments, checked
  constant dependencies, exact representable results and materialization.
  Reuse typed operator and call decisions with bounded stack, allocation
  and work.
- Enforce eligibility of executed effects, constant cycle diagnostics,
  structural fixed extents, bounded indices, dynamic bounds and repeated
  static use with runtime input. Close all specialized demands.
- Integrate P06–P08 safety facts before treating any borrowed or effectful
  evaluation as accepted. An unevaluated or unsupported operation is not
  permission to leave a runtime substitute.

Exit: C04–C08 and B02–B05 in scalar and self-contained static contexts.
Interactions with ownership and providers close with P07–P08. Show exact cut and
one-below results for each limit. Repeat in a second fresh process.

## 3. Complete safety, failure and provider checking

**P06 — Ownership.** Owner: expressions and flow.

- Model roots, siblings, constant projections, invariant writable slots,
  protected payloads and release of the supporting case, call handoff,
  reinitialization and loop convergence. Check read, mutable and consuming
  methods and the three copy capabilities. Include partial moves.
- Resolve named and inferred origins by parameter identity. Propagate
  support through calls, reborrows, returned views, wrappers and captures.
  Preserve independent mappings. Track closure invocation rights.

Exit: D01–D10 for ordinary owners, including both-path loan use and
exceptional restoration at directly throwing sites. Final recursive exit
effects close with P07; actual guard-dependent loans close with P08.

**P07 — Resources.** Owner: control flow and effects.

- Distinguish failure before/after argument transfer, partial construction
  and whole cleanup. Preserve normal and exceptional continuation identity,
  including a pending result superseded by finally.
- Check non-failing, non-suspending release and named consuming completion
  through recursive groups, generic containers, callbacks and early exits.
  Distinguish changes to fields from destruction of the terminal receiver;
  do not attempt to prove user-code termination. Handle conditional
  ownership exactly, not with universal dynamic tests.
- Test a cyclic caller pair with a write then failure, a partial construction
  in reverse field order and a transaction inside a generic owner.

Exit: E01–E03 and final D07/D10. Complete all P05 safety interactions
except explicit provider and suspension contracts.

**P08 — Shared state and boundaries.** Owner: libraries, source contracts,
flow.

- Bind the closed library operations and their real role identities.
  Verify shared and weak ownership, guards, protected access, static reentry,
  transfer and sharing requirements. Check completion, cleanup and close at
  suspension, including pre-first-advance and delayed errors.
- Admit only exact foreign contracts, check lexical acknowledgement and
  residual obligations. Keep provider representation outside the checker.
  Require actual source facts for every imported operation and capability.
- Exercise source-only clients using a sound source contract with no
  target installed. Preserve that exact input for the independent missing
  provider rejection at P10.

Exit: E04–E09 at source level, all deferred P05–P07 interactions and
cross-layer counterexamples. Dynamic races and real provider behavior are
separate from frontend certification.

## 4. Frontend acceptance

**P09 — Complete public artifact and isolation.** Owner: Tsonic.

1. Build from a clean dependency graph. Verify every source family and
   each checked variant through a separately compiled client, including
   all six [call endpoints](LLD.md#5-read-surface), distinguishing an
   open template requirement from a closed interface call. Reverse read
   order and cross modules, overloads, contexts and sessions deliberately.
2. Run every source A–E case and F01 through normal project entry. Repeat
   failures with exact source diagnostics and reduced resource cuts.
   Include no-target, library template and multiple-application clients.
3. Trace every selected body, direct and delayed effect, ownership path,
   cleanup, origin and materialized value to its source. Reject dangling
   identities at their owner. No second backend validation of source rules.
4. Run strict build, lint if configured, unit and integration suites and
   documented quality gates on the same code. Review explicit cost of
   compiler data structures and repeated generic use. No check-time IO,
   whole-tree clone per use or hidden previous compiler dependency.

Exit: accepted frontend on its own, including G04: check its actual portable
source without any compiler privileges. This does **not** certify JS.

### Language and specialization checks on 2026-12-22

The next clean pair used frontend `f2cda6be5` and
[target `f09cf25`](https://github.com/tsoniclang/tsonic-javascript/tree/f09cf25cd8c67355673366ce0322c1404d87aa11/test).
The strict builds and all 728 frontend, 574 installed public and 49 JS
checks passed. The public checks repeat part of the frontend suite.

| Case group | Evidence |
| --- | --- |
| A01–06 | Disk and memory resolution agreed on normalized paths and distinct package instances. A separate host client ran with a restricted module loader and no process or filesystem globals. Decorator and malformed-token checks retained UTF-16 sites. |
| B01–04 | Point copies were independent. A moved camera kept its identity. All eight integer domains agreed with independent bit patterns. Direct uint64 conversion rounded to `0x5f000001` in binary32. The binary64 detour produced `0x5f000000`. |
| B05–08 | Overloads survived reversed order. Two concrete suppliers used one interface slot, direct generic calls kept their own implementations, a failed mutable call left 42 and each owned supplier dropped once. The right-owned product returned 11 with operand order 1 then 2. |
| C01–08 | Nested constructors and aliases produced ordinary fields. Matrix results and bounded indices matched. Widths 4, 4 and 8 yielded first samples 1, 5 and 9 after 16 reads. Two width-1024 calls read 2048 times. Required and live sums agreed. |
| C07 | [Independent clients](../../test/cases/corpus/limits/budgets.json) measured all ten limits in both orders. The recursive input first succeeded at 214 work units, two instances, 62 evaluation steps, 21 frames and 4368 evaluation bytes. The lower cuts retained the first unpaid operations and request chains. |

These observations used the seed pair. See the [integrated results](#javascript-build-status)
for subsequent execution by the emitted compiler and costs.

### Storage and cleanup checks on 2026-12-22

The seed pair used frontend `2df67e2e0` and
[target `3dad9dd`](https://github.com/tsoniclang/tsonic-javascript/tree/3dad9dd20e88f3d018db9f67df27d110e2846cfd/test).
The strict builds passed along with 793 frontend checks, 639 of those
checks repeated against the installed host and 67 JS checks.

| Case group | Observation |
| --- | --- |
| B09, D01–04 | Assignment evaluated the address before the right operand and stopped at the first fault. A stored mutable result wrote into the chosen input. Two simultaneous grants changed only indices 2 and 65000. |
| D05–09 | Closing a generic identity over a view preserved the declared loan fields. Both a named function and an arrow returned a live view. [Conversion checks](../../test/cases/corpus/closures/callback-retention.json) rejected a target which additionally kept the input in a reference object, including through a relay or mutual recursion. A direct call kept the independent-storage requirement. |
| D10 | A handler read 42 after a write and a fault. [Lifetime checks](../../test/cases/corpus/loans/location-contracts.json) rejected a local backing installed either directly or through a returned mutable location. |
| E01–03 | Throwing before either field, after b, and after both installations released nothing, b alone, and then the whole object followed by b and a. Commit, rollback and failed commit consumed a transaction once. Retrying, abandoning and overwriting it failed checking. |

Subsequent checks covered overlapping grants, guarded storage, drop hooks,
worker ownership, suspension and provider contracts. The [replay](#javascript-build-status)
verified the recorded behavior with the emitted compiler.

### Worker and resource checks on 2026-12-22

A clean pair of frontend `4c06d4646` and
[target `e1983c2`](https://github.com/tsoniclang/tsonic-javascript/tree/e1983c23ef9d9a99cf06d305a6002c8849b74d51/test)
passed 863 frontend checks, 709 of those repeated against the installed
host and 92 JS checks. Both packages and the strict public client built.

| Case group | Observation |
| --- | --- |
| A02, B01, C06, D01–10, E01 | Caller permissions, required evaluation and implicit duplication were checked independently. Receiver and array payloads retained writes through failure. Both possible origins were protected. A drop hook could update a field and release a different owner. |
| E04 | Each of 67 rounds observed exactly one cleanup, including each forced order, upgrade during cleanup and 64 simultaneous attempts. The [worker layout rules](https://github.com/tsoniclang/tsonic-javascript/blob/e1983c23ef9d9a99cf06d305a6002c8849b74d51/README.md#worker-ownership) preserve a single count and mutable cells. Other worker handles reject structured cloning and remain usable locally. |
| E05–06 | A second worker waited on the first worker's lock. After release it read the update. Reentry failed, a fault preserved a write and the next acquisition succeeded. Thread-affine destruction prevented transfer. |
| E07 | Closing before first resume released the input. Closing a suspended parent released the child first. Cancellation after completion and before delivery released the pending result. Borrowed callbacks and guards could not cross suspension. |
| E08–09, F05 | An actual signed 32-bit C operation received −42 once and returned 42. It received no call for the minimum. The client checked mutable location identity, callbacks, error identity, revision and ABI. Import-only checks caught direct and transitive output. |

These checks used the seed compiler. The [replay results](#javascript-build-status)
cover the subsequent integrated build.

### Frontend completion run

Start from the consolidated compiler, not empty phase directories. This
is a dependency plan, not an implementation receipt. Each branch owns a
whole decision from its producer to its consumers. Siblings can proceed
independently on the named contracts. A join requires one integrated
source tree, not reports from separate builds. In one lane, take the
same work in dependency order. Do not create a second semantic path
to obtain parallelism.

```text
Consolidated frontend + reviewed source contracts
|
+-- Places and origins ---------+
|   returned locations          |
|   invariant replacement       |
|   nested views and captures   |
+-- Interface values -----------+--> Integrated calls and storage
|   types, fit, witnesses       |    |
+-- Static inputs --------------+    +-- Unwind and obligations
|   aliases, specialization          |   +-- Initial close and suspension
|                                    |   +-- Transfer and indirect effects
|                                    +-- Required evaluation
|                                        (consumes final unwind facts)
+-- Project inputs --------------------> External contracts and effects
|                                        (joins transfer and exits)
+-- Portable foundations
    actual core, collections, privacy
    +-- Model, syntax, binding, types

All semantic paths + file/memory parity
    +-- Public checked source and independent client (F01)
    +-- Portable remaining owners on those foundations
    +-- Integrated source cases and limits (A-E, G01-G03)
                       |
                       v
Complete portable frontend checks itself (G04)
    -> same-revision frontend acceptance (P09)
    -> JavaScript work starts separately (P10)
```

**1. Establish the common contracts.** Review the integrated tree and
existing work before changing it. Pin the source use and context, endpoint,
place and grant, origin map, invocation handoff, release inventory and
public reference rules in [LLD](LLD.md). One owner changes each shared
decision. When a counterexample changes a rule, correct the defining
specification and owner design, check both directions of the example,
then update every consuming owner together. Do not build competing
implementations of a shared table. Keep the strict seed usable throughout.

**2. Independent starts.** These can start with the same input tree.
They do not require five simultaneous writers.

| Work and owner | Required implementation and distinguishing control | Output needed at the join |
| --- | --- | --- |
| Places and origins (P03/P06) | Carry a selected mutable result through field and index projections. `edit(a)[0] = 7` writes once to a; `edit(a)[change(a)]` must not invalidate a protected base. Separate writing through a view from replacing its backing. Reject shorter-lived backing even on normal return. | Exact location and access through choices, reborrows, moved wrappers, returned closures and loops. Preserve parent grant resumption and expose the actual source. B09, D03-D06, D09-D10. |
| Interface values (P02/P04) | Distinguish Self, constraints and applied interface types. Resolve nominal deliveries, method slots, modes and overload rank. Link witnesses once; retain direct class calls, bounds, HKT and operator behavior. Migrate the former ordinary-interface rejection controls, not the capability or invalid-self refusals. | One selected endpoint and one delivery decision per applicable use/context. Check two suppliers, exact mutable storage, generic forwarding and wrong claims. B06-B08, C01-C02. |
| Static inputs (P04/P05) | One eligibility rule for structural and call inputs. Follow `const a = N; const b = a;` to its symbolic owner, not through loans. Retain the concrete instantiation trail through nested requests. | Closed substitutions, domains and bounds available to storage and evaluation. Distinguish compile-time proof from executed failure. C04-C08. |
| Project inputs (P01/P08) | Carry the same explicit external operation contract through file and memory inputs. Preserve module identity, revisions and lexical acknowledgement. Missing or contradictory evidence fails in either path. | Identical admitted source or structured failure, including the source part of F03. No filesystem service in the pure checker. A01-A06, E08-E09. |
| Portable foundations (P00/P09) | Use real core identities and platform operations. Establish typed success/failure payloads, scoped collection access, fixed-width range/ID handling and private program handles under both source and seed rules. Start with actual model modules, not substitute examples. | A usable common subset and library boundary for every owner. Zero is a valid success; wrong-domain and foreign handles fail. No erased predicate, privileged path or exposed state. G01-G04. |

**3. Join calls and storage.** The selection owner consumes the input
and signature proofs; the access owner applies the chosen handoff only
once. Close the same choices in templates, applied HKT and scalar/static
instances, interface slots, operator updates and indirect callbacks.
Keep the original RHS and target place across failure. Audit rollback
for trials, loop feedback and header retries. Ownership, specialization
and evaluation must consume the same operations, including result copies.
No parallel edits to competing versions of call selection or body scheduling.

**4. Close execution semantics.**

1. **P06-P07:** Follow moved fields across the actual exits of their
   owner. Settle recursive call failures, catch and finally replacement,
   prepared operands, constructor installation order versus whole cleanup,
   protected drop receivers, mandatory finish and generic teardown.
   The checked release inventory is shared by the evaluator and readers.
2. **P08:** Use that inventory before a generator's first instruction as
   well as at every await or yield. Check closing an unstarted sequence
   holding an owned transaction. Cover pending arguments, captures, dead
   loans versus live guards, task completion and close. Check transfer
   separately from shared access across callbacks, cleanup and external
   calls. Consume the project contract on both normal and failure exits.
3. **P03-P05 in parallel with 1-2:** Use the same decisions in
   required evaluation, not a second resolver. Finish the matrix,
   projection, callback and interface paths, faults, exact numeric
   boundaries and limits. Finalize only after integrating 1-2: a forbidden
   effect must fail if reached, and a skipped action must not run.

**5. Publish and close portability.** As each producing contract stabilizes,
expose its exact decision. Include conditional and coalescing outcomes,
protected continuations, suspension, witnesses, origins and cleanup.
Check the installed surface from a consumer with no private imports.
In parallel with the semantic work migrate stable portable owners from
model and syntax through binding and types. Then migrate signatures,
checking, evaluation and publication on the integrated contracts. Replace
seed-only tags, initialization forms, control flow and private state at
their owners, not by widening the language for the compiler. Keep private
ownership real in the seed. Feed the actual complete portable closure
through the public checker; change one genuine body and require rejection.

**6. Accept once.** Compose one revision. Apply the P09 gates above,
including the full [case matrix](TESTING.md), independent reader, limit
cuts, storage growth, hot-path cost review and positive/negative G04.
Separate source observations from future emitted behavior. Successful
strict compilation is a checkpoint, not evidence for these gates. No
G05 rebuild, JS execution or native target is a frontend prerequisite.

### G04 work breakdown

G04 asks whether the frontend can check its own portable source. Track
each item against the [source rules](SELF-HOSTING.md#3-source-rules-for-the-portable-implementation)
and keep [G04](TESTING.md#g-compiler-construction-and-self-hosting) as one
acceptance case. Record the revision and evidence for each item. Distinguish
source review, strict compilation and actual self-check results. The
ownership and privacy reviews span several directories, so adding their
file counts to those of the source owners would double count work.

| ID | Scope | Evidence needed |
| --- | --- | --- |
| G04.01 | Source inventory | Classify every production file as portable source, host binding or driver. Include portable helpers under `platform/` and account for each import. |
| G04.02 | Host declarations | Resolve each host operation to one declaration with its identity, revision, access, effects and failure behavior. Include typed input lists, byte views and decoding. |
| G04.03 | Common syntax | Review construction, defaults, optional access, control flow and annotations against the common source subset. Account for seed input defaults at the public boundary. |
| G04.04 | Project admission | Preserve input validation, byte limits, exact decoding and external contracts for the same inventory supplied through either adapter. |
| G04.05 | Model | Use closed portable values for IDs, spans, core operations, tokens, diagnostics and limits. Preserve exact diagnostics and request order. |
| G04.06 | Syntax | Migrate the scanner, parser, events and syntax trees. Keep spans, recovery, nesting limits and bounded traversal. |
| G04.07 | Binding | Keep module links, namespaces and lexical bindings stable across collection growth. |
| G04.08 | Types and values | Close type formation, relations, origins and value projections. Preserve exact bits, active alternatives, bound loans and absence without erased predicates. |
| G04.09 | Signatures | Review headers, delayed inputs, substitutions, interface claims and retries for portable calls, inference and storage. |
| G04.10 | Checker | Cover checked operations, overloads, specializations, control, ownership, effects and cleanup. Preserve decisions through rollback and closure. |
| G04.11 | Evaluation | Cover scalar queries, mandatory evaluation, captures, calls, unwind and suspension. Preserve ownership, cleanup order, limits and failure trails. |
| G04.12 | Checked API and entry | Cover the package entry, outcomes, references, observations and all checked variants. Preserve the independent reader contract from F01. |
| G04.13 | Ownership and generic calls | Check explicit transfers, scoped loans across growth, finite recursive storage, concrete generic arguments and stable reference domains across all owners. |
| G04.14 | Privacy and seed compatibility | Keep authority and unfinished state inaccessible. Preserve seed inputs and defaults and reject foreign handles at the public boundary. |
| G04.15 | Assemble the project | Supply every portable implementation body and matching library declaration through the public entry. Resolve the full inventory as one ordinary project. |
| G04.16 | Positive self-check | Require acceptance of that exact project and a readable checked program. Record the input revision, library revisions and outcome. |
| G04.17 | Negative self-check | Change a real compiler body to introduce a source error. Keep all other inputs fixed and require rejection at the expected site for that error. |

G04.04 through G04.12 use the common foundations. Apply G04.13 and
G04.14 as each owner changes. Close G04.15 through G04.17 on the same
integrated revision as the rest of P09. Emitting and rebuilding the
compiler belongs to G05.

## 5. JavaScript through execution

**P10 — Independent first vertical slice.** Owner: JavaScript target.

- Consume the installed public API, not internals. Emit an ESM project,
  imports, names, application launcher, selected numeric operation and
  exact field mutation. Run `tick` and the first cross-module proof.
- Verify the emitted package has no compiler dependency, no declaration
  side effect on import and no second selection pass. Add foreign-provider
  admission before committing to output, including startup guarantees
  across dependencies. Require an import-only conformance witness.

Exit: F02 and the tick result 42 plus write-before-throw, once-only
receiver and no-provider controls.

**P11 — Complete checked cases.** Owner: JavaScript target and its provider
implementations.

- Implement concrete generic entries, static materialization, closed unions,
  exact conversions and fixed storage. Test controls B/C against independent
  arithmetic and event oracles. Execute F03 and its changed inputs.
- Realize payload writes on both exits, interface and callable-value invocation and
  closure environments, transfer, observable cleanup,
  errors, partial construction, weak upgrades, shared mutation and supported
  deferred execution. Test through the actual emitted consumer, including
  close and release. Match D/E and F04.
- Identify platform requirements for each selected provider. Test a real
  provider wherever supported and a missing-provider refusal. Never treat
  an unimplemented common operation as a platform exclusion.

Exit: the executable rows of F02–F05 including positive, negative and cost
controls. Record any concrete platform gap against its exact operation; do
not mark the affected capability finished.

**P12 — Integrated acceptance.** Owner: driver and independent release review.

Build published-shape frontend and target packages on the same revisions.
Compile multi-module applications from real source once, inspect the checked
program, run emitted JS without the compiler and compare expected output,
errors, cleanup and call counts. Inspect generated output and measure
handwritten-equivalent costs. Re-run source-only verification without the
target. Require G05: compile the portable frontend and JS target together,
run the emitted compiler and repeat the build without a semantic dependency
on the seed. Compare actual output and diagnostics on the same inputs.
Use that identified compiler for a clean rebuild without stock TS. Require
reproduction before retiring the seed build in one cutover; retain
TypeScript syntax, portability and the same self-build acceptance cases.
Reconcile every decision, exclusion and test. No nontrivial remaining
gap may be counted as successful execution. Stop the current delivery here.

## After the JS endpoint

Separate decisions, not permission to start implementation:

| Work | Must establish before admission |
| --- | --- |
| CIL | Direct metadata and execution of managed references, byref-like generic layouts, absence and mixed alternatives, exact arithmetic, deterministic cleanup, concurrency and native interop. Distinguish C# producer restrictions from actual runtime constraints. Resolve binary-delivery policy before work. |
| Rust | Actual source compilation with scoped returns, disjoint element projections, partial moves with destruction, shared transfer, provider failure and no unsafe convenience bypass. |
| Mojo | Pinned compiler runs for field and array origins, reborrowing, scoped release, task close, atomic ownership, numeric cases and real device-compatible providers where selected. Source reading is insufficient. |
| Native self-build verification | G06 for both CIL and Mojo independently. Use the same portable sources exercised by G04–G05. Compare actual outputs, work and storage with native controls. A later rewrite of the checker per host is not an option. |

A new target must consume the same checked artifact. A demonstrated missing
source distinction is fixed once at its defining owner and tested through
all affected consumers. Do not introduce a parallel language for one target.
