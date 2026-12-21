# Contextual arrows at a call

Owners: [candidate selection](../../GENERICS.md), [checking order](../../CHECKER.md),
[expression work](../P02/EXPRESSIONS.md) and [closure formation](CLOSURES.md).

## Establish the context

Only an arrow with a missing parameter annotation or result needs a context.
Parentheses are transparent. A fixed callable input supplies the signature
directly. Otherwise a source call retains the arrow at its actual argument
position alongside pending numeric literals. This is neither a synthesized
function declaration nor an evaluated argument. Resolve written annotations
in the original scope before considering candidates.

When a formal has a known callable head and matching arity, match **written**
components as ordinary equations. Omitted positions contribute nothing.
Other arguments, including later ones, may bind the free variables. Apply
explicit arguments, the ordinary literal defaults and constraints as for
any call. Do not infer a constructor, manufacture a callable head for an
unknown variable, or infer from the enclosing result or arrow body.
For each substituted formal require a callable of the right arity and exact
agreement with all written components including access modes. Supply the
rest from that one signature. Such a match is exact, not a coercion,
when the formal itself is that callable.

For a union destination, collect callable alternatives by arity. Match
each against all written positions, including grants and normalized result
origins, under a private diagnostic mark. Only one match can contextualize
the literal. Store that callable at the literal; the outer argument or
assignment supplies the union injection. This is an inclusion match,
including when the other arm is absence. Distinct overloads may supply
the same selected callable through different enclosing types: compare
only the selected signatures for body trials, the actual formal types
for ranking. A body never selects among arms of a single union.

During inference, only a unique structural callable head can supply
equations. Collect ordinary exact equations first, regardless of operand
order. Defer callable inputs at open unions, preserving the actual argument
and its original formal. For each arm use the same structural matcher on a
private set of proposed bindings. Check arity, written grants, result
origins, known types, constructor identities and repeated binder agreement.
An explicit or already inferred variable is rigid here, even if its type
is an open parameter of the caller. A bare unknown arm can still denote a
callable; do not invert it. A nested union cannot supply equations; compare
its normalized type where closed. Treat an established callable and the
written positions of a partly annotated literal alike.

Ordinary equations share one pending stack and visited set for the
candidate. Each arm search has its own stack, visited set and proposals.
Keep only the proposed bindings and deferred union checks from a
successful search. Preserve source order when compacting unresolved
callable equations, moving whole rows after their reads end.

Commit proposals only for a single compatible arm. Retry outstanding
sites while the number of solved binders grows. Each round pays its
actual sites and arm walks; each solved binder is written once. At a
fixed point a tie supplies nothing. Apply ordinary literal defaults to
free input parameters, then repeat only if that fixed additional inputs.
Missing solutions remain CALL06. Recheck the substituted destination
after constraints: fixing a variable elsewhere may reveal, eliminate
or merge arms. No missing annotation or unexecuted body is an anchor.

For `f<T,U>(fn: ((x:T)=>int32) | ((x:boolean)=>U), seed:T)`,
`f((x:boolean):int32=>1, int8(2))` fixes T from the later operand, excludes
the first arm, then fixes U to int32. Reordering operands and their
parameters does not change the result. With a boolean seed both arms
fit, so U remains unknown. A chain of such sites can require more than
one round before reaching the same answer in either order.

For `type Opt = ((x:int32)=>int32) | undefined`, `const f: Opt = x=>x`
has a single expectation. Adding `((x:boolean)=>boolean)` to Opt makes
`x=>x+1` ambiguous despite the addition. `(x:int32)=>x+1` removes the
ambiguity. At overloads taking Opt and its callable arm, `x=>x` prefers
the latter.

Form the signature through the same rules as an ordinary literal.
In particular, the result of `(x): borrow<int32, x> => x` is not a value
result with type int32. The written loan must be eligible under that
candidate's input grants, and its normalized origins must be exactly
those of the candidate's callable. A candidate that writes a different
contract is not saved by equality of the underlying result type. Discard
trial diagnostics; never discard a limit reached forming that contract.

For `run<T>(f: (x:T)=>T, value:T)`, `run(x=>x, int8(2))` and
`run<int8>(x=>x, 2)` both establish int8. For `only<T>(f:(x:T)=>T)`,
`only((x:int8)=>x)` fixes T; `only(x=>int8(1))` does not.

## Different expectations

If viable candidates impose different signatures on a pending arrow, test
its body under each distinct expectation before ranking. Equal expectations
cannot distinguish candidates. In particular a single remaining candidate
receives normal checking, including the precise error in a bad body.
With overloads taking `(x:int32)=>int32` and `(x:boolean)=>boolean`,
`x=>x+int32(1)` selects the first, and `x=>x` ties even when the caller
requires int32. No permission to write, transfer, alias, capture or invoke
an unsafe operation is evidence for or against either candidate.

Use the declaration preparation work stack, never recursive overload
invocation on the machine stack. Each trial gets its own invocation flow and
temporary decisions in the same builder, with rollback of the trial
decisions, demands and speculative findings. Retain only applicability for that
occurrence, callable and enclosing trial, not inferred effects. Read outer
lexical types only from the actual checked binding in that invocation.
Charge each attempt, signature walk and retry. A resource stop is terminal
and cannot be suppressed by rollback. A suspended dependency is not a
mismatch. No trial executes constants, requests an entry, or publishes
decisions. Never execute a source call to disambiguate. During a truth query,
look through a pending comptime request only with the ordinary nonexecuting
scalar evaluator. Thus `if(comptime(true))return x;` cannot fall through.
A condition needing the result of a source call is not proved either way.
Retain this distinction in the trial control stack: the conditional cannot
prove fallthrough unless both alternatives permit it, including exit by
break. A required call cannot decide a tie. The winner must evaluate its
actual requests and satisfy its real return obligations.

Keep the proof of fallthrough separate from ordinary reachable edges.
At a given loop depth, track whether each pending truth assignment
allows (a) a next statement, (b) a break, or (c) either. A pending
condition intersects these proofs across its arms; an ordinary dynamic
condition unions them. For `if (comptime(p())) break;`, neither (a)
nor (b) holds alone, but (c) does. A following unconditional break
therefore proves an exit for the whole loop. A following return does
not. A nested loop starts a fresh break target and returns to the saved
outer possibilities only if it can exit for every pending assignment.
Never carry a discarded flow round's break into its successor.

Repeated contexts use only the current declaration's trial answers. A
nested occurrence may reuse an answer under a different enclosing trial
only for the same callable type and after a paid check of the complete
subtree (including nested bodies). Do not share across an outer lexical
binding, receiver, member, static input, module constant, type argument
application or generic function dependency. This avoids a repeated
Cartesian search through independent `choose(x=>choose(x=>…))` calls
without losing the outer x's actual type in `choose(x=>choose(y=>y+x))`.
Reject reuse first on the lexical free-root inventory, including through
inner literals. A position comparison is not a scope check: a later
local also shadows an outer declaration for the whole block. Then inspect
the remaining nonlocal dependencies under the normal work account.

Check the winner once on the ordinary path, retaining the original
group and parameter identities and all its actual obligations.

## A later operand supplies the type of a literal

For `run(move(x => x + held), int32(2))`, the second argument may
determine the first argument's type, but the second argument must not
observe the old owner. Even with no captures, the selected body must
be checked before the enclosing expression can evaluate a call through
it. At the first unresolved arrow argument, use
the same expression cursor, selection algorithm and typed prefix to
inspect the remaining argument suffix in trial mode. Borrow only
established type refinements, with private changes. No caller grants,
moves, failure checks, source execution or publication. Charge the
inspection, including the copied prefix, visited suffix steps, literal
and type work. An inspection can form a nested literal's signature but
does not check it as an invocation. A distinct-signature applicability
trial enters its subject and its own selected children on the ordinary
[invocation stack](CLOSURES.md), still without activation or execution.
Rewind the actual provisional actions and obligations before operand
delivery, without scanning unopened bodies. Pair each new decision with
its source ordinal in declaration-local scratch. An inner rollback pops
only that suffix; prior actions, including prefix operands, stay intact.
Reuse scratch at the next declaration and never publish it. A required
dependency suspends rather than rejecting the candidate.

The resulting winner supplies callable contexts, never permission.
Use it at the original argument positions. Verify actual inputs against
that signature; a lost permission does not re-rank. An already fixed
context, a fully annotated arrow or an ordinary numeric literal does not
itself require lookahead. Preserve body diagnostics for a unique winner,
real ambiguity for a tie, and terminal limits even in a losing trial.

## Required opposites

- Reverse declaration and argument order, group the literal, contradict a
  repeated generic binder, supply too few equations or write the wrong mode.
- Accept the sole body-compatible expectation; reject an identity tie,
  a bad result and a call with no body-compatible expectation.
- Repeat through nested overloads and lexical shadowing. A write to a
  read-only input must not remove the candidate. Check a winning bad
  permission at its original site and do not report a losing body's errors.
- Cut work inside a losing trial and on retry. Return only the real stop;
  no provisional call, body, exit or diagnostic survives.
