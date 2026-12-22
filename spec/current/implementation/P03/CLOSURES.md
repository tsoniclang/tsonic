# P03 | Arrow checking and execution boundaries

[Syntax and binding](../P02/ARROWS.md) own the source shape.
[Language](../../LANGUAGE.md#syntax-boundary),
[overload selection](../../GENERICS.md#overloads) and
[closures](../../OWNERSHIP.md#closures) govern meaning. The endpoint and
execution requirements are [D09/F01/F04](../../TESTING.md). An arrow is a
value, not another entry or a function declaration synthesized by checking.

## Formation

Resolve written annotations in the enclosing declaration's type context,
including delayed static arguments. Check parameter viability by the same
rules as declared parameters. An explicit mode on a written type is part
of that type; a bare written type is a read input. An omitted input takes
both type and mode at its exact position from the expected callable. An
omitted result takes the callable result, not the type of an arbitrarily
chosen return. Do not infer an omitted signature by running the body.
Missing context is ARROW01. Retain exact callable arity, even for unused
parameters. Check the resulting value against the enclosing use normally.
Use the same [single callable arm](CONTEXTUAL-ARROWS.md) rule for
union destinations at every position. A fully annotated literal does
not need a context; its ordinary value type must still fit.

For example, `const twice: (x: int32) => int32 = x => x + x;` fixes both
positions. `const twice = x => x + x;` lacks both. The input of
`(x: int32): int32 => x` is not an exclusive grant, even when passed to
a callable parameter that requires one. Grouping, annotated locals,
returns, assignments and established input slots pass their ordinary
expected types. Where a candidate must supply the context, retain the
expression until inference and substitution; test it within that candidate
only. No diagnostics, decisions, instances or ownership choices of a losing
trial can become facts of the enclosing body. Check access and loan
obligations after selection, not as a tie breaker.

Each suspended candidate keeps only its enclosing arrow context and
the decision, header and diagnostic marks. The active trial owns its
local answers. On a nested answer, roll back the enclosing attempt
and retry it with that answer. Keep a single independent answer table
for the current body attempt, keyed by arrow site and exact signature.
Consume the waiting expectation once. A local result stays on its trial.
Return the key of an independent result to the body attempt for recording.
Share an answer between enclosing candidates only after checking
independence from captures, receiver, static inputs, member lookup and
generic context. Discard both answer domains when the body finishes or
yields to a different preparation request.

## Creation, checking and invocation

Record one Closure action at the Arrow, with its actual callable type.
Its ArrowParameter and ArrowParameterName actions refer to that exact
lexical parameter and carry the slot and type. Keep written annotation
occurrences; omitted ones have no source rows. A read, copy, replacement
or place inside the body points to the lexical binding, not the same
numbered input in the surrounding function. Parameter grants govern
both direct writes and projections and must not become owned local roots.
A ValueCall references the evaluated callable use in its actual context.

At creation do not evaluate the body, import its exits, refine a caller
place or grant access to the invocation's parameters. Check each committed
literal body even in dead code. Enter selected bodies iteratively; on flow
retry, discard the child decisions together with the abandoned creator.
The declaration's admitted syntax range covers the literal, inputs and
body; do not walk every descendant again for every enclosing arrow.

Each invocation has independent flow, loop targets, return expectation
and terminal stream. An expression body checks its result with the same
type, access and origin contract as an explicit return. Use the selected
callable even if a contextual result has no written annotation. Keep the
expression as the supplying site without an implicit source Return node.
A block uses the same statement
engine as a named body. Check fallthrough at its closing brace (BODY01),
wrong result at the actual expression (BODY02) and illegal jumps at the
jump (LOOP01). Index scope exits by the original lexical scope IDs even
when an intervening closure block executes separately. Replay each control
root independently at finalization. Verify every written annotation and
input against its callable and every lexical use against binding identity.
The enclosing declaration and its substitution context still own every
site. A closure creates no public entry, alternate body table or backend
specific transport.

## Constant initializers

Check a module initializer with its destination and the same candidate
trials, lexical input resolution, invocation stack and return checking
as a named body. Finish the type only after the nested bodies settle.
On dependency suspension rewind the initializer's admitted action range,
requests, diagnostics and type work together. The module's dependency scan
still visits names in nested bodies; defer shift and index obligations
only for the initializer itself. The ordinary statement owner checks
those inside a body, with that body's own local inputs.

Eligibility belongs to [required evaluation](../../GENERICS.md), not
formation. In `const ok: boolean = true || ((): boolean => false)();`
the right operand must check but must not execute. Replacing the result
by an incompatible expression fails body checking. A required result
that retains the callback itself cannot become a constant.

The context for one declaration owns at most one CheckedScopes table.
Its base is the first real bound block. Store exits by lexical ordinal,
not completion order; specialize by sharing the same lexical table.
Named bodies consume ordinal zero and replay their own terminal stream;
constant initializers have no body or entry and begin at ordinal zero
only if a nested literal has a block. Verify the lexical sequence and
every block's own replay, including blocks of inactive expressions.
An expression-only initializer needs no scope table. A trial never
publishes ranges, even when selection requests another declaration.

## Capture timing and execution

Movement is the outer call, not a spelling rule. A call resolving to the
core move operation with one literal arrow operand (ignoring groups)
propagates the destination to that literal. The call has a MoveClosure
action and its actual callee a MoveTarget; the Arrow has one Closure
action bearing its callable type and moving bit. Grouping preserves the
identity of both endpoints. Do not convert a function variable, conditional
or unrelated imported function to a moving literal. Check `move(place)`
at the place owner, never at the capture owner. Never turn a movement
annotation into an additional call at execution.

Separate *when a body is known* from *when its environment is acquired*.
At **every** committed literal, retain the creator's
statement cursor, pending operand stack, flow and control point. Check its
body as a new invocation on an explicit stack. Finish children before
summarizing their creator. If there are free roots, apply the completed
plan to the original flow at creation; otherwise no plan is allocated.
Only after successful body checking advance to a later
operand. Loop initializers, tests and steps suspend at their actual phases;
a return from a child never advances a loop or completes the creator.
No provisional body acquires an environment. A preparation retry discards
the activation stack and abandoned actions together. A loop feedback
pass rewinds just that round. No source recursion uses the machine stack.

For example, let `apply(f, x)` invoke `f(x)` on int32. In a nongeneric
function returning `comptime(apply(x => x + 1, 2))`, the mandatory request
runs during expression checking, not at the end of the declaration.
Resolve the argument signature first, check the selected addition, then
allow the request to observe 3. This order also holds through grouped
arguments, deferred overloads, nested arrows and a block return. An
ill-typed addition fails in checking, never as a missing evaluator row.
A valid body in a skipped arm is checked but never executed. Speculative
bodies use private decisions only; no candidate can start an evaluation.

Read captured names by their original binding, with the declared storage
and the invocation's own refinements. Definite installation and permission
on entry belong to the capture owner at creation; do not import unrelated
outer flow facts into the callable. A shadowed name belongs to its own
lexical binding. A module declaration or static parameter is not a runtime
capture. Never publish an unchecked body, a dummy target, or a copied
value in place of a borrowed capture.

For full D09, analyze free *places*, including transitive nested captures,
in first lexical occurrence order. Share duplicate places, fold descendants
only under a genuinely used parent, and retain disjoint projections.
Acquire read/exclusive loans or transfer explicitly moved owners at
creation, not on invocation. Check repeatability and definite restoration
on each exit. Refuse a write environment as a read callable, a borrowed
local escaping its scope, an outstanding exclusive loan on invocation,
a second consume, or a discardable environment hiding completion duties.
Preserve environment dependencies separately from the result dependencies
of a call. Check the signature's origin upper bound even for an unused
input. Require the real capture, loan, resource and effect owners before
admitting these operations. A target may choose a representation; it may
not infer the capture contract.

## Close criteria

- Inspect two distinct literals passed to the same `run(f: () => int32)`:
  one run entry, one call through the actual use of f, two independent
  bodies. A nonreturning literal does not terminate its creator.
- Check nested shadowing, assignment, parameter mode, typed and contextual
  results, missing context, and invalid bodies in dead branches. Cross a
  loop boundary with an illegal jump and verify only that jump is rejected.
  Compare outer and nested terminal sources including a later sibling block.
- Test declaration retries, loop rechecks and resource cuts without leaked
  rows. Require separate evidence for candidate trials, captures, origin
  bounds, exclusive writes on failure and the executed JS results 1 and 2.
  A positive noncapture test does not close any of those gates.

## Ownership and execution boundaries

A numbered arrow input has the same read, exclusive or owning convention
as a named formal. Its storage key is the lexical ArrowParameter, not an
ordinal in the enclosing routine. A read input cannot supply mutation, a
mutable input cannot be transferred, and only an owning input can be
consumed and reinstalled. The invocation's completion checks include
that input's partial moves.

A direct or immutable-bound callable resolves to its actual executable body.
Failure propagation follows that body only on invocation. A traversal of
the creator does not execute a nested arrow body. When the callable cannot
be resolved, never infer non-failure from its type or an empty capture set.
