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
rest from that one signature. Such a match is exact, not a coercion.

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
temporary decisions in the same builder, with rollback of the trial range,
queued work and speculative findings. Retain only applicability for that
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

Repeated contexts use only the current declaration's trial answers. A
nested occurrence may reuse an answer under a different enclosing trial
only for the same callable type and after a paid check of the complete
subtree (including nested bodies). Do not share across an outer lexical
binding, receiver, member, static input, module constant, type argument
application or generic function dependency. This avoids a repeated
Cartesian search through independent `choose(x=>choose(x=>…))` calls
without losing the outer x's actual type in `choose(x=>choose(y=>y+x))`.

Check the winner once on the ordinary path, retaining the original
group and parameter identities and all its actual obligations.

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
