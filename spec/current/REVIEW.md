# Specification review

**Scope:** the design, its rule boundaries, and what would count as an
implementation. The [decision index](README.md) records the 56 language
answers and ten approved interaction decisions.
The [study](STUDY.md) separates observed effects from target hypotheses.
No current executable is certified by this document.

## 1. What has and has not been decided

The indexed decisions are requirements. The table explains their consequences
and the detailed design choices beyond those decisions. It does not imply
individual approval of every spelling or corner case. There is one behavior
per question, no concurrent language modes.

| Detail | Resolution and reason | Consequence to review |
| --- | --- | --- |
| Syntax surface | Positive inventory and explicit entry in Language. No dynamic JS, general TS compatibility or alternate grammar. | Fewer constructs than ordinary TypeScript. A typed TS implementation file is not necessarily a Tsonic program. |
| Recognition | Lowest-priority core prelude and exact canonical declaration, not a lexical match. | A project can disable imports-by-default without changing source semantics. Library types remain explicit. |
| Copy and capture | Verified structural opt-in for values, explicit `move` of a literal arrow for owned captures. | Making a callback escape cannot silently change a borrow into a copy or consume. No second capture language. |
| Views | Constructor parameter names bind origin words on stored fields. Map loan-bearing result paths only; a carried subtree can be forwarded intact. | Equal type is not equal authority. A parameter has to remain a stable binding identity even after a rename or alias. |
| Cleanup | `@drop` for a non-failing whole hook; `@finish` for explicit consuming endpoints. Declaration order reversed at whole release, installation order reversed on incomplete rollback. | One hook is not sufficient for a fallible transaction. Both forms together are disallowed. Failure after installing the last field already owes whole release. |
| Failures | Owned library errors and explicit fault edges; no hidden null fallback, implicit rollback or arbitrary JS throws. | Division, checks, completion and native failure must be observable through the same exit analysis. |
| Numeric edges | Explicit conversion policy, wrapping widths, `checked` region, precise shift, IEEE and division rules. | No dependence on debug mode or backend default overflow. The new midpoint case is required. |
| Text | Immutable scalar sequences, exact equality; no automatic code-unit indexing or selected JS string ABI. | An encoding-aware operation belongs to a library. |
| Static data | Integer/boolean value parameters, direct bindings, exact bounded indices and finite materialization. | No runtime-dependent types, symbolic algebra or automatic evaluation of arbitrary static-looking calls. |
| Execution services | Contracted Task, Sequence, Mutex and Atomic primitives. No launch syntax, scheduler mandate, device model or selectable GC dialect. | Correct providers must exist before a target advertises the feature. |
| Unsafe | An immediate operation in a literal arrow, not a scope-wide exemption. | An external condition can still be false; source authors own that trust. No general theorem prover for FFI. |
| Implementation | Single pure frontend; in-process typed reader; source-based library specialization. | No second public IR, serialized compiler graph, extension pipeline or target checker inside the frontend. |
| Compiler structure | Handwritten, independent decision modules and compact nominal values; same compiler source for Node, CIL and Mojo. | No central mutable Checker or TS-Go-shaped port. Real self-input checks before native code generation. |

## 2. Adversarial review of interactions

Read each line as a chain: **what produces the fact → who relies on it →
what would go wrong without it**. Case IDs refer to [Testing](TESTING.md).

| Interaction | Deciding fact and user-visible failure | Required result |
| --- | --- | --- |
| Binding × numbers × operators | Imported alias resolves to an actual conversion declaration. Inferring from the name would let a user-defined function force an overload. | A02, B07–B08: bind before conversion and selection; evaluate only selected arguments. |
| Union × mutable storage | A read of an int32 may widen to optional; granting mutable access to that optional would let the callee write absence. | D01, D06, F04: require exact storage, protect a selected payload and observe writes before failure. |
| Drop × helpers | Resetting the whole receiver from its own hook releases the same owner twice, even if the second invocation stops. | E03: distinguish field writes from terminal receiver replacement through calls. Prove non-failure and no suspension, not termination. |
| Flow × selection | A loop-carried write can depend on the overload justified by its absence. Iteration order is not a language rule. | B07: reject that dependency, accept independent tests. |
| Invocation × environment | The same parameter use calls distinct supplied functions. A fixed declaration cannot represent the call. | D09, F01, F04: bind the callable use and its effects, not a guessed body. |
| Substitution × alternatives | A root union contributes its arms; a union inside a box does not produce several boxes. | B05, C02: recompute partitions without reranking ordinary calls. |
| Scalar facts × optimization | Inferring that a function happens to return four must not change a bounds fault into a source rejection. | B03, C04, D04: use only the closed constant forms. |
| Generic body × context | A single use of `item.draw()` may have two concrete implementations. Caching by AST node substitutes the first callee twice. | B06, C02, F01: requirement in template, distinct exact entries and consistent public reads. |
| Static inputs × runtime effects | Width 4 is static but `microphone.read()` is not. Caching a runtime result instead of the instance removes the second read sequence. | C05–C06, F03: two runtime calls and eight actual reads, even when the bodies coincide. |
| Bounds × exclusive access | Two `Fin<4>` values each lie in range and may both be 2. | C04, D04: no redundant bounds check, but no authorization for two mutable loans. |
| Origin set × disjoint fields | Returning a loan of either camera loses the choice information at the call. A field-specific view instead retains two distinct dependencies. | D03, D05: keep the union for the selected loan; do not conflate independent view fields. |
| Exclusive view × storage | `Box<Editor>` is not independent of the editor's backing owner. A generated copy or a heap field could produce a second write grant. | D05–D06: carry the restriction even through a moved generic container. |
| Callback × mutable input | A callback captures a field for later read. Passing an overlapping writable place while that loan remains live creates aliasing even with different parameter names. | D01, D09: trace through the environment. A transferred capture consumes its source once; a borrowing one cannot escape the grant. |
| Partial move × exceptions | Removing a field before a failing operation can let the cleanup hook observe a hole. A later restoration on normal return does not help. | D07, E01: inspect all exit paths, preserve effect order. |
| Ownership × preparation | The first argument moves a transaction; the second fails before invocation. No callee owns the first argument. | E01, E03: reject abandonment at the preparation edge; after handoff reject a caller retry. |
| Pending result × finally | Returning a loan freezes its necessary sources while finally runs. A finally write could invalidate the result before receipt. | D03, E01: reject the write; superseding an owned result requires its release. |
| Construction × cleanup | Installing b before a invalidates any initialized-prefix count. | E02: unwind the actual fields. Full completion switches to whole cleanup exactly once. |
| Shared × transfer | A thread-safe count still allows a final payload release on a different thread. | E04, E06: derive transfer and sharing independently, including cleanup. A lock never grants thread transfer to an affine payload. |
| Guard × escaping loans | A reference can point to still-live memory after unlock. Retaining the heap object does not restore permission. | D10, E05: require both owner and grant. No escaping loan or duplicate reentrant grant. |
| Shared × reentry | A second handle can dynamically name a mutex already held through another. Ordinary contention and same-owner acquisition differ. | E05: fail reentry before waiting or granting. Never treat all contention as an error. |
| Suspension × cleanup | A guard can be unused in the body but still live because its release is scheduled. | E07: reject suspension until release. A dead scalar borrow with no cleanup is different. |
| Union × numeric storage | Two arms both have JS value 3. Runtime `typeof` cannot distinguish them. | B05, F04: preserve genuine case information at injection; no tag merely for absence. |
| Unsafe × static work | Authorizing a native call cannot make its environment deterministic. | C06, E08: refuse required external execution and permission propagation; record the exact trusted site. |
| Provider × checker | A valid imported source contract has no implementation on a particular platform. | E09, F05: target diagnostic, not a fabricated binding, weakened checker or source error. |
| Resolution × startup | Equivalent import paths must bind identically; even an indirect provider dependency can run observable code on load. | A03, A05, F03, F05: portable resolution, provider qualification and independent import-only controls. |

## 3. Direct corrections to tempting designs

- **Automatic transfer on closure escape** makes source validity depend on
  whether the consumer happens to retain an arrow. Decide capture at creation.
  Make retained obligations part of the result signature.
- **A single lifetime per aggregate** unnecessarily freezes unconnected fields.
  A single anonymous lifetime for two possible sources can also authorize a
  prematurely released one. Track per-path sets and supporting grants.
- **A preflight at the target** cannot decide whether `advance(n)` selected a
  writable place or a value copy. That decision belongs to the frontend.
  Conversely the checker must not decide JS addressability or CLR field
  layout. Inspect both sides of this split in F01 and F04.
- **Proving everything a target compiler can prove** is not a design goal.
  Type, safety and ordering obligations belong to the language. Compiler
  acceptance, physical layout, external provider behavior and generated
  operation costs belong to the target. Check each property at its owner.
- **Bootstrapping through the old language** would create two sets of valid
  programs. Use ordinary TypeScript tools to build the implementation; no
  previous semantic frontend is a route to a checked Tsonic program.
- **A portable-looking TypeScript interface is not portable storage.**
  Structural object literals, arbitrary iterables and a graph of tiny
  heap objects could work in Node while conflicting with the language
  the compiler is supposed to compile. Use nominal results and indexed
  views with explicit lifetimes. See [Self-hosting](SELF-HOSTING.md) for
  the actual CIL allocation comparison and the remaining Mojo gate.

## 4. Scope and exclusions

An unrestricted dependent type system, automatic whole-program partial
evaluation, source macros, compiler plugins replacing decisions, runtime
overload selection, structural JS compatibility, ambient declarations,
arbitrary unsafe files, user-asserted thread safety, GC syntax and vendor
kernel language would all introduce new mechanisms. None is required for
the approved examples. They are not optional paths hidden in this design.

The existing workspace policy governs engineering and implementation.
The compiler itself is strict TypeScript. The approved **input language**
uses a closed set of modern compile-time decorator forms; it does not turn
the implementation project's decorators or arbitrary TS runtime decorators
into a signalling mechanism. Provider contracts do not authorize native
optimizations. No binary-delivery or other backend work is authorized by
including compatibility studies.

## 5. What review cannot prove

The written design closes the initial decision agenda, not all implementation
risk. Before declaring an implementation ready, require:

1. Actual frontier tests of generic evaluation, loan convergence and every
   exit (including nested callbacks, cancellation and partial initialization).
2. Generated JS that preserves addressable scalar mutation across failure,
   dynamic selection of borrowed storage, nontrivial release and the exact
   numeric witnesses at acceptable cost. Direct arithmetic controls are
   not a generated application.
3. A race-tested provider for any advertised concurrent domain. Single-threaded
   counter examples do not prove memory ordering. Require actual progress,
   exclusion and no reentry even through callbacks.
4. Separate future target evidence for Mojo array origins and suspension,
   Rust partial moves with whole cleanup, and CIL byref-like layouts and
   deterministic release. None can be claimed from an analogous construct.
5. Cost and code-size measurements for representative large programs.
   An obvious representation for a local pair is not evidence that a
   generic application will produce bounded, efficient output.

A failed experiment must return to the precise semantic or representation
owner. Do not close a case by changing a valid example into a rejection,
shipping a slow substitute, or introducing an alternative route.
