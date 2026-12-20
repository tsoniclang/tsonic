# Delivery plan

**Endpoint:** one new checker, complete checked Tsonic source, an independent
JavaScript target, and actual execution of its output. This is a plan, not
an implementation receipt. The design stage ends at source and architecture
review. Work on product code starts only under a separate implementation
instruction.

The IDs below are work packages, not percentages or deadlines. Build in
number order. Each consumes the established contracts of earlier packages.
Acceptance of a cross-cutting case belongs to the final required producer,
not the earliest partial experiment. A package can have smaller reviewable
changes, but it does not close until actual evidence meets its exit criteria.
Acceptance cases refer to [Testing](TESTING.md). Review, commit and push
each verified milestone to the active feature branch. Continue at its
exact revision without waiting for a PR or a merge. Prepare one coordinated
review per changed repository only after P12 integrated acceptance.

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
   all four call endpoints. Reverse read order and cross modules,
   overloads, contexts and sessions deliberately.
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
- Realize payload writes on both exits, callable-value invocation and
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
