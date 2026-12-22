# Checker algorithms and invariants

> This chapter describes the compiler before the redesign. The [high-level design](HLD.md) and the [low-level design](lld/README.md) apply to new code. Each section here is removed when the part that replaces it is complete.

The common operation model is typed source, not a second executable
instruction set. The checker can keep temporary execution points and
dependencies where a tree alone cannot answer a safety question. Use the
[LLD](LLD.md) identities throughout. No independent analyzer may reselect
a call or reconstruct a borrow from a name.

## 1. Signatures and types

**First resolve shape, then meaning.** Allocate declaration heads and generic
binder identities before reading their bodies. Resolve raw type syntax in the
correct namespace. A named position distinguishes ordinary type, type family,
static argument, constraint, origin binding and result map. Validate arity,
visibility and kind before substitution. Resolve a field's origin against
constructor formals even if the constructor appears later in source.

A stable key for a concrete application is its defining declaration plus
ordered typed arguments. Use distinct binders even when two parameters
are printed as T. For aliases, follow the bound definition with a substitution
environment. Detect alias recursion on the expansion stack, including
growth such as `A<T> = A<Box<T>>`. Do not expand nominal recursive fields
while constructing a nominal identity. Test layout cycles separately along
inline storage edges. Expanding storage like `Bad<T>` containing
`Bad<Box<T>>` is illegal even if no concrete key repeats. Distinguish finite
decomposition of an already supplied `Box<Box<Point>>` from recurring
construction in a definition: on a return to the same field schema require
descent into a strict existing argument subterm or a proved terminating
extent. No speculative expansion to a target pointer.

Compute structural properties over actual stored projections:

- **May contain** a loan, exclusive access, observable release, mandatory
  completion or restricted native state: start at direct facts and propagate
  by union through stored components. Keep witness paths, not just flags.
- **May copy, detach, transfer or allow concurrent reads:** derive only
  when required child properties and operations support the requested mode.
  A read-only handle may still run cleanup on another thread. Evaluate
  capability dependencies through explicit handle contracts rather than
  treating a reference edge as proof. A recursive component may inherit
  a structural safety property only when every nonrecursive premise is
  established and all recursive steps preserve it. Unknown contracts do not.
- Keep type-parameter dependencies symbolic. For `Box<T>`, guarantees of T
  propagate to the stored item; an argument merely mentioned in a method
  does not. Check universal operations at definition. Substitution resolves
  structural properties, value-dependent dimensions and calls through
  declared bounds, not missed name resolution. Reject reliance on capability
  absent from an open template rather than silently deferring the entire body.

For each signature build receiver and formal modes, result type, stored
origin slots, lifetime restrictions, initial exit contract and type/static
requirements. Normalize origin expressions to **parameter identities** and
projections before comparing implementations. Reordering parameters while
leaving equal types is not a way to validate a swapped origin.

## 2. Contextual expressions and calls

A position requires a type, a readable value, a writable place, an owned
value, a callable, a static input or an origin reference. Check the same
syntax under its one actual position in each instance. A success contains
its type, selected operation, ordered input identities, place/ownership
when applicable, required effects and dependencies. Diagnose the original
offending occurrence when an input cannot produce what was requested.

For a call through a function value, check the callee occurrence once
before its arguments. Its callable signature supplies the formals; the
environment determines required read or exclusive access. Use the actual
capture dependencies and the boundary's conservative effects, including
possible invocation failure. No declaration search or specialization on
the runtime value. Bind that endpoint to the same argument preparation,
handoff and exit rules as a direct call. Merely passing a callback is not
invoking it; apply invocation effects where its contract permits a call.

For an interface receiver, select one declared requirement from the
applied interface. The actual receiver supplies the implementation of
that slot. A proof of conformance belongs to the **delivery** of the
payload, not to overload resolution at each invocation. Passing a value
does not invoke its methods. Use the ordinary argument order, origins,
grants and exit contracts below; a call through a slot cannot assume a
particular implementation's stronger guarantees. See
[resolution](implementation/P04/RESOLUTION.md#interface-delivery-and-invocation).

For a declaration family or operator:

1. Bind receiver, lexical candidate set and explicit argument syntax.
   Keep runtime expressions as original occurrences. Do not run a getter,
   enter an argument body or mutate flow state to discover an overload.
2. Establish independent flow refinements (below), noncontextual types
   and exact pending literals once. For each candidate use private
   substitutions and constraints. Match arguments,
   enforce repeated binders, resolve dependent kinds and contextual arrows,
   then rank under [Generics](GENERICS.md). Keep failure explanations
   local to that trial. Share immutable type data, not tentative effects.
3. Commit the unique selection, then check actuals in source order for
   access and transfer. Include receiver first. For exclusive access, match
   the whole declared location first, otherwise require an exact projected
   payload under a live case proof. A value conversion is never a place.
   A conflict with an earlier
   argument is a failure of this call, not permission to retry another.
4. Instantiate the signature's origin map with actual places **before**
   ending call loans. Insert exit-specific effects: retained grants survive,
   writes kill old refinements, consumed owners are not resurrected, and
   only successful completion supplies a result. Link a separate deferred
   completion when relevant. Bind providers to the same exact instance.
5. Enqueue the selected body key when concrete. Direct recursion references
   its header. Instantiate ordinary template selections without reranking.
   Resolve a constrained call to the verified class member or the
   corresponding slot of its applied interface receiver. An interface
   delivery links concrete implementations; an invocation through that
   interface does not request a second body. No unresolved requirement
   or fallback to searching an object.

**Example.** For `tag(int16(10))`, bind the actual core conversion, check
the literal fits 16 signed bits, select the `int16` overload over `uint16`,
then admit its formal. For `tag(10)` neither nondefault fits better. For
`tag(next())` checking candidates must not execute `next`. If the unique
candidate needs exclusive access, that call result must itself be a
writable place.

Numeric constants use exact sign/magnitude or a decimal significand and
signed exponent until destination selection. Use integer quotient/remainder
to round at the chosen binary precision (tie tests use the low retained
bit), handling carry, subnormals, overflow and negative zero. Never coerce
through the implementation's Number for an exact integer or binary32 input.
Share scalar and checked-operation definitions with required evaluation.
A target receives the final bits/domain and operation, not a request to
parse text under its own defaults.

### Flow and selection dependencies

For a stable place, compute the incoming alternatives just before its
read. Account for earlier argument evaluation and every reachable predecessor,
including loop back edges. A test on that path can establish a fresh fact;
an intervening overlapping write, grant or transfer invalidates it. Match
patterns against normalized root alternatives. In an open body, keep the
intersection and remainder symbolic where arms may coincide. For example,
subtracting T from `T | int32` leaves at most `int32`, not necessarily a
nonempty singleton. Require every use to hold for all possible remaining
arms. Repartition after substitution; never reinterpret a nested argument
as a top-level choice.

Use the existing flow and selection demands, not an iteration that
commits tentative winners:

1. With declaration families and position-independent constraints known,
   propagate facts common to all still possible operations. Track a pending
   selection only where its alternatives could change the relevant fact or
   reaching edge. A definite invalidation, unrelated write or fresh test
   independent of the earlier fact needs no such dependency.
2. If the selection and inferred arguments are independent of an unsettled
   fact, settle them. Otherwise record the required fact and the particular
   choices it depends on. Resume when their answers settle. Ordinary loops
   with known transfers still use the dataflow join below; no first-iteration
   fact alone authorizes a decision. Pending is not equivalent to a known
   broad type.
3. After independent work has settled, reject any remaining selection that
   requires itself through those dependencies. Report the call, refinement
   and intervening operation(s). No retry using an unrefined operand, no
   enumeration of global choices. Validate actual access and final effects
   even for a winner independent of the fact.

For example, let `Cell.value` be `int32 | null`:

```ts
function step(value: int32, dst: mut<Cell>): void { dst.value = null; }
function step(value: int32 | null, dst: Cell): void {}

function process(a: mut<Cell>, b: mut<Cell>, n: uint32): void {
    if (a.value === null || b.value === null) return;
    for (let i: uint32 = 0; i < n; i += 1) {
        step(a.value, b);
        step(b.value, a);
    }
}
```

The first choice depends on whether the second preserves the refinement of
`a.value` across the back edge; the second depends on whether the first
preserves `b.value`. Reject the cycle. Testing each input for presence
immediately before its own call inside the loop establishes independent
facts on the taken edges. Those authored tests may skip calls; never
insert them as a compiler repair.

## 3. Execution points

Generate a private ordered sequence of evaluation points **within** each
source construct and its successors. A point refers to the original
occurrence, context, role and ordinal. Roles distinguish computing an
address, checking an index, reading, preparing an argument, handing off,
normal return, error, suspension, cleanup and completion. They are analytical
events, not public target instructions. Keep branch outcomes separate.

| Construct | Required edges |
| --- | --- |
| Field/index update | Base, index once, bounds, old value for compound, RHS, operator, install. Each actual fault edge ends before the unperformed suffix. |
| Conditional/coalescing | Evaluate discriminator once, narrow per edge, only the chosen expression contributes runtime effects. |
| Call | Receiver and argument preparation in order, unwind earlier preparations on failure, invocation handoff, normal result or failure, future completion separately. |
| Loop | Entry, test, body, continue/step, back edge and break. A body-local binding has fresh initialization each iteration. |
| Construction | Evaluate initializer, install exact field, update whole-ready condition. Failure before install differs from failure after it. |
| Try/finally | Carry pending reason, destination, effects and pending owner through the cleanup. Resume or supersede that particular continuation. |
| Closure | Capture at creation; use body effects only at invocation. A retained capture can extend an actual loan. |
| Suspension | Immediate continuation, possible suspension, resume, failure and terminal close; account for pre-first-advance state of generators. |

Compact equivalent states only when future observations, pending owner,
grant dependencies and obligations are identical. Never merge two reasons
solely because their target block or handler matches.

## 4. Dataflow

Use a finite set of program points, declared roots and directly mentioned
paths per body. A **fact** is about one origin, place, grant, pending exit
or value. Store only relevant facts. Track unreachable control separately;
absence and uninitialized slots are not bottom sentinels.

| Fact | Transfer | Join of reachable predecessors |
| --- | --- | --- |
| Definitely initialized paths | Install creates; consume clears; whole restored only after all required fields | Intersection |
| Possibly owned paths and active grants | Acquire or initialize adds; transfer/release kills on that edge | Union, retaining path and continuation dependency |
| Possible union arms | Narrow a stable place on a test; replace or invalidate on write | Union |
| Required completion | Record the owner at acquisition; discharge at transfer or terminal entry | Union of remaining obligations |
| Constructor state | Record installed paths and actual relative installation order until whole | Distinct cleanup sequences where the observable order differs |
| Exit effects | Writes, consumed inputs, returned origins, requirement for a guard, may fail, suspend, retain or reenter | Union separately per exit kind; guaranteed postconditions intersect |

Represent a consumed subpath as a hole in the root's initialized shape.
Use only referenced paths, not a row per array element for large extents.
A parent read requires all parts; a sibling read does not. A moved root
cannot release again. Use possible ownership for conditional destruction:
for `if (flag) transfer(move(x));` the fallthrough release of x occurs
only on the other edge. Preserve the actual path predicate or distinct
cleanup edges. Do not emit an unconditional drop merely because x is in a
may-set, or use a runtime ownership checker to recover lost control.

For each loop iterate its affected successors until facts stabilize. Include
the zero-iteration path and exits during later iterations. Reassignment
kills stale facts. A back edge that might observe an uninitialized place
is not justified by a successful first iteration. A branch that terminates
does not contribute to the following normal join.

### Loans and origins

1. Assign a grant at each borrow-producing occurrence. Backward demand
   starts at every actual use, transfer of a view, return position, retained
   result, capture, and cleanup that observes a loan. Propagate to definitions,
   through incoming alternatives and into supporting parent grants. Stop at
   redefinition on that path. A named guard itself stays live to release.
2. At acquisition expand a borrowed path through the current loan's possible
   backing paths. Carry the chain of necessary **permissions** as well as
   the storage. Preserve independent field mappings where declared. Unknown
   index overlaps every possible corresponding element. Direct different
   fields of a value, or proven distinct constant fixed indices, are the
   disjoint cases. A move of the whole overlaps all its parts.
   A narrowed payload projection also depends on its enclosing case staying
   active. Keep that dependency through derived grants on all paths; a
   payload write does not switch the case. Reject competing whole writes
   even if the proposed new payload has the same type.
3. Check forward that the owner is initialized and each parent grant remains
   valid throughout every live path. Freeze only conflicting parent operations
   while a reborrow is live. Authorize use through a child grant without
   treating it as an unrelated external access. A descendant cannot be
   stronger or live longer. A shared reborrow cannot recreate exclusivity.
4. For each escaping projection check actual source paths are included in the
   declared origin expression. Substitute through nested fields and wrappers.
   Verify preexisting mutable argument slots retain a valid origin mapping
   on *both* exits. Neither using the same type nor extending the owner's
   physical lifetime restores a lost grant.
5. At suspension intersect required grants with continuation and cleanup
   liveness. Reject any surviving grant, view with live dependencies, or
   synchronous guard. Check transferable state and termination duties
   separately. At scope exit validate every pending obligation, including
   unwinding a partially prepared call.

For loops, a grant refers to the definition and the current reaching paths,
not one runtime instance stored forever. A previous iteration's carried
grant conflicts with a new acquisition of the same storage while still live.
Track the back-edge dependence before killing a redefined slot.

### Recursive effects

Resolve local explicit operations and possible edges first. A group of
mutually calling bodies is checked with finite summaries over their named
receiver/parameters, projections, result and exits. Begin with direct
contributions and edges justified by contracts. Add reachable successor
effects and compose actual-to-formal substitutions to a fixed point.
An unknown foreign or abstract call uses its declared conservative contract,
never a provisional empty summary. Where recursive projection could grow
without bound, summarize the affected whole formal rather than inferring
disjointness. Check ownership against the final effects. Never certify a
non-failing hook from an unfinished recursive group.

Distinguish effects that may replace or destroy an entire formal from
updates confined to its fields. Substitute the affected paths through
helpers, reborrows and callbacks, including failure exits. During a drop,
reject any effect that could replace, consume or destroy the active
receiver itself. A call with insufficient guarantees cannot receive that
authority. Do not confuse a write through a distinct field with replacement
of its parent. Verify no escaping error or suspension, not termination of
arbitrary user code.

**Counterexample:** a recursive helper writes to a mutable formal, then a
deeper call throws. A catch in the caller must see the write and the actual
unwind, even if the call's ordinary result is never produced. An effects
cache keyed by return type would lose both. Unresolved requirements are a
diagnostic, not an optimistic answer. Do not infer absence of runtime cost
from absence of writes.

## 5. Static execution and termination

- Derive scalar facts from the [closed constant forms](GENERICS.md)
  using the selected scalar operations. Distinguish a known typed value,
  a dependency on a static input and no constant result. Apply the same
  answer to bounds, shifts, element separation and static inputs. Do not
  call the interpreter on ordinary functions to discover such facts.
  A proved constant index never removes evaluation of its source base.
- A concrete body demand is keyed by declaration, containing context and
  fully normalized substitutions. Re-entering that key for a runtime call
  creates a reference to it, not a new instance. Count every new key before
  allocating its table entry. Recursion changing a static input or a type
  can generate infinitely many distinct demands; enforce a closure limit.
- Constant evaluation instead requires a value. Model evaluation with an
  explicit finite frame stack and local owned storage. Read checked operations,
  not text and not backend code. Enforce eligibility at each actually
  evaluated effect, including through calls and destruction. A constant
  initializer demanding itself is cyclic. Ordinary terminating recursion
  with different or changing inputs still executes within declared limits.
  Never memoize stateful calls by argument spelling.
- Typed constant references are demand edges. Evaluate module constants in
  dependency order. A request inside an open template records the checked
  dependency and is fulfilled in its exact instance. A demand for an
  unavailable header or value waits for its real producer; a cycle needing
  its own completed value is rejected with the chain. A constant may call
  a checked function with ordinary effects only on paths not taken. It may
  not inspect runtime state.
- Meter deterministically: input bytes and node count, maximum nesting,
  semantic work including candidate attempts and graph edges, distinct
  instances, evaluation operations, frames and allocated evaluation bytes
  (including temporary arrays, arithmetic buffers and materialized values).
  Set finite positive maxima per project at the input boundary, not semantic
  guesses about common programs. Report the particular dimension, configured
  maximum, request and actual prefix. Never use elapsed time, target memory
  availability, hash iteration or parallel scheduling as the semantic budget.
- Charge the next logical row, edge or operation before creating or expanding
  it. Charge lengths before proportional traversal and checked multiplication
  before allocation. Subtract only when available. For a depth bound charge
  active depth, for work and allocation cumulative consumption. A cache hit
  counts lookup, not re-execution. Use one request-owned account with a
  stable visitation order. Preserve the first exhaustion, stop new work
  and expose no partial result. Acyclic but enormous data is not exempt.

Canonical instance discovery is driven by the ordered source and selected
dependencies, never by which target or query was requested first. Use the
same rules for constants hidden under a call. A limit grants no permission
to emit a runtime substitute.

## 6. Acceptance invariant

Publication is allowed only after the source closure is stable: all
declarations and concrete uses have well-formed identities, obligations
and exits, all required static data is materializable, and every runtime
decision refers to its actual source. Each invocation names its checked
endpoint, including the actual callee use for a function value or the
actual receiver and requirement for an interface call. Private
analysis state, speculative candidates and transient interpreter storage
are not an alternate public program. This construction boundary checks
its own invariants; it is not a second type checker or a serialized IR
validation subsystem.
