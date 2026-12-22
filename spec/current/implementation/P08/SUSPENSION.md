# P08 · Transfer, sharing and suspension

Authority: [resources](../../RESOURCES.md#transfer-sharing-and-suspension)
and [boundary contracts](../../BOUNDARIES.md). This is the source-side
design for E06–E07. A successful compiler build is not evidence that a
provider implements those protocols.

## Formation and delivery

- The modifier belongs to the named function declaration. Its exact span
  is retained apart from the name and result annotation. A function
  returning a task without the modifier remains synchronous.
- Form the actual public signature once. Async requires the canonical
  Task with one result argument; generator requires Sequence with one
  item argument. Neither may promise a result loan or captured origins.
  Every generator input is owned: the caller frame can disappear before
  first advance. Reject a wrong signature at the result or formal and
  relate it to the modifier (SUSPEND01).
- Calls, overloads, type substitution and external consumers use that
  signature, never the body result. The body return destination is the
  task parameter for async, void for a generator. Derive this from the
  substituted signature for every concrete entry too. For example, the
  callable result of an async identity specialized with int32 is Task of
  int32, but the entry body returns int32. Yield alone takes the
  item type as its contextual destination. Each nested arrow introduces
  an ordinary invocation, not a continuation of the enclosing function.
- Await has one owned operand, an actual Task, not a structural promise;
  its result is the completion payload. An operand which cannot complete
  cannot suspend. Yield supplies one owned item, evaluates to void and
  resumes at the next statement. Apply ordinary delivery exactly once,
  including move, copy, literal context and implicit result-copy rules.
  A mismatched operation or lexical owner is SUSPEND02. The checked
  operation belongs to the actual source node with its original operand.
- A direct async call starts the task; its internal failure is observed at
  completion. A generator does not execute at construction. Retain any
  failure in argument or invocation preparation on the actual earlier
  source site. Do not pull deferred body failures into that site. Reached
  suspension and invocation of a suspended body are ineligible for required
  evaluation. An ordinary task factory is not a suspended body.

## Before first advance

After registering the owned inputs of a generator and before checking
the body, validate close on that exact inventory. The sequence owns all
its arguments here. A finish in the body and a finally around a yield
are both unreachable on this exit. Reject known mandatory obligations
(FINISH02) and borrowed storage (ORIGIN02). Retain an open storage
obligation for each type-dependent input and apply the same decision
when closing its release slot, including a substitution that eliminates
cleanup entirely. The parameter uses and their context-specific binding
release decisions describe this initial state in reverse acquisition
order. No body-local binding or handler participates.

## Storage and access

Track continuation facts only in the affected invocation. Reuse existing
initialization cells and branch, loop and abrupt joins. A cell records
whether the current binding instance has been established since every
incoming suspension. Installing a fresh owner resets its cell; updating
a field does not reinstall the enclosing owner. A reachable await or
yield records a cut **after** operand preparation. A possible suspension
counts even for an immediately completed task. Never apply a cut while
checking a speculative overload body, a nested ordinary arrow, a skipped
arm, or after a nonreturning operand.

Record the reachable close edge at that decision. Use it also to check
outstanding grants and prepared values in operand order. Finish the
operand first, then check the cut, then account for failure on resumption.
In `combine(first, await stop())` with `stop(): never`, preparation of
the second argument never reaches the cut. The read of first still
occurs, and any actual failure during preparation still unwinds.

At a use reached across a cut, including capture formation, require the
original storage to be admissible. Borrowed parameters cannot outlive the
synchronous prefix; a local loan, borrowed view or borrowed environment
cannot cross. A scalar copied out before the cut has its own storage.
A dead loan creates no failure solely because a name remains in scope.
Also inspect outstanding grants of earlier operands at the cut: in
`combine(borrowed, await move(task))` the first grant is still live.
Reject a held guard unconditionally; unlock is itself a use. SUSPEND03
points to the offending use or cut and the supporting binding or grant.

The cleanup owner also checks each **cleanup-live** holding even without
a later ordinary read. A terminal close is an exit, not a catchable throw.
It runs applicable finally and release operations exactly once. A generator
also needs a valid abandonment path before first advance. A cleanup path
required on close cannot suspend. Keep source state and exit identity
distinct from the provider's implementation of continuation storage.

## Capability derivation

Sendable and Shareable are independent bounds. Neither implies copying,
movement by address, or the other property. Bind by core identity and
reject claims via implements. The same bound check is used for inferred
and explicit calls and constrained type applications. Interface witnesses
may not add a stronger requirement.

Inspect thread bounds at the declared binder and position. Record
their cleanup demands with the application or the individual candidate.
Only the winning candidate publishes its demands. Check value transfer
separately, without allocating a thread demand list for copy alone.

For a structural query, process a work list of (owner, type, requirement).
The query owns one indexed table of requirements, starting with its
root. Queue only the receiver position, type and capability. Store the
same small record for a caller. Read a caller or formal input into a
value before queuing further work, including when a cycle leads back to
the same receiver. No mutable grant into the table survives its growth.
A nominal declaration and requirement pair has one set of necessary formal
slots. Encountering a stored variable adds its slot and requirement and
propagates it to every caller's corresponding actual. Register a new
caller against already established slots as well. This makes cyclic handle
graphs finite without expanding successively larger instantiations.
Do not require unused phantom arguments. Charge new edges and propagation.
All union arms must qualify. A closed zero-length array stores no elements.
Both Shared and Weak require both guarantees on the payload, since another
thread may perform final destruction. A mutex requires transfer, not
independent concurrent reads, of its protected payload. A guard cannot
cross. Neither an abstract constructor application, an opaque callable
nor an interface's method list proves these guarantees. Account for
payload and cleanup; a same-thread method signature is not evidence of
transfer safety. For a known callable inspect the selected captures and
their actual modes, not just its signature. For an owned callable
capture, follow its provider in turn. Use the same source as cleanup,
the binding for a whole capture or the selected occurrence for a
projection. Check each reached provider once per demand, using a work
list. A captured callback with no known provider cannot establish
transfer safety.

Structural success alone cannot establish safety: check actual operation,
foreign affinity and cleanup requirements on the selected owners. Unknown
guarantees do not qualify. Report a failed crossing as SEND01 at the
demand with the original storage as related evidence. The frontend must
not create a scheduler, thread service, lock implementation or state
machine to provide a missing target guarantee.

## Operations and prepared operands

A successful structural derivation contributes method bodies, not a
cached yes/no promise. Sendable includes instance operations and cleanup;
Shareable follows read receivers. A callable whose provider is known
contributes its actual body as well as its captures. Keep these demands
local to a candidate until selection and restore their count on a header
retry. When all bodies are available, visit each demanded body once. Follow
the same selected invocations used for failure analysis, including a known
function value through an immutable binding. A nested arrow literal is not
an invocation; skip its body in its creator. An unknown provider or a
reached calling-thread-only operation cannot establish independence. A
catch can absorb a failure, not a thread restriction.

Releasing a local may invoke source code without a written call. For
example, an otherwise independent read method which constructs a local
lease whose drop calls a thread-affine provider is itself thread-affine.
Follow possible hooks of actual owned storage from the same inventory
used by release linking, including temporaries, but not bodies of nested
uninvoked arrows. A borrowed input alone does not invoke its referent's
drop. Check the selected hook body, not all methods on that local type.

An owned interface can conceal a concrete drop hook. Preserve this fact
in the same release traversal, including through owned fields and active
array or union storage. For an immutable binding with a known supplier,
follow the actual payload from its witness. An unresolved cleanup cannot
prove thread independence. Do not infer an empty set of effects from an
empty list of statically named hooks. Read inputs do not release their
referents.

An owned callable can also conceal cleanup. Resolve its provider before
sharing any result by storage type. Two literals of one callable type
can own different values. For a known literal visit its owned captures
using each selected place's storage type in the closing context. Expose
that same type through `captureStorage`. A refined read inside the body
does not narrow the stored environment. Borrowed captures have no
owned cleanup. Releasing a known function, external function or literal
does not invoke its body. An unknown environment, including one inside
another owner, supplies no evidence of independent cleanup.

Use the declaration (or literal) plus the known closed instance as the
invocation identity. Inspect the receiver and owned formals even though
their syntax precedes the body, then the reached operations inside it.
Follow an actual linked call before considering a symbolic requirement.
An invoked literal uses the enclosing instance. Its body is not an
operation of the creator. Consult the same per-storage hook list as
specialization; do not issue demands, allocate entries or infer targets
from return types during this check. Re-entering a known invocation
does not start another traversal.

At a cut, parameters and locals are not the only roots. For example in
`combine(build(), await move(task))` the completed first argument belongs
to the pending call even though no source variable names it. For statements
with a live await, retain the earlier completed operands up to the enclosing
call's release mark, not beyond it. Apply the same rule to an evaluated
receiver, callable or explicit array element waiting for a later operand.
For a built-in binary operation such as `read() + await move(task)`,
retain the completed left expression during the right operand. End the
holding at this operator, even inside a larger expression. Keep a read
grant when comparing a borrowed identity. A completed scalar observation
needs only the value. A short-circuit test consumed before selecting
a branch has no outstanding left operand.
A live grant is checked independently of the stored value. No additional
runtime lifetime or continuation representation is introduced.

## From flow to the checked use

Keep the crossed suspension sites on the binding's current initialization
cell. A join unions the sites by source identity. Retain the incoming
state when no site is new: a loop revisiting one await cannot create an
unbounded sequence of distinct states. A fresh installation clears that
binding's crossings, not another binding's or a prepared operand's.
Store each extension as a finite row with the cut and a predecessor
position in the same flow's history. Create history only on a reached
crossing. Existing rows stay immutable while an incoming path, change
log or loop header can refer to them. Follow earlier positions
iteratively. A join that adds no new source preserves the incoming
position. Only the demanded source facts survive publication.

Inside a suspending finally, use the actual incoming transfers of each
active finalizer. Check and retain each pending nonvoid return expression
and explicit throw operand as a prepared holding. These values have
already been computed, even when their former owner has moved. An
implicit fault belongs to the pending failure continuation and supplies
no source operand. A nested catch does not end the enclosing finalizer's
pending obligations. A finalizer entered by terminal close cannot suspend.

At a later reached use, retain the declaration for each cut it crossed.
Cleanup can demand the same declaration independently of a later read.
At operand preparation, retain the *expression* delivering an earlier
value still held by the call at the cut. Roll back both sorts of demand
with the decision mark. After successful checking, publish one row per
(suspension, source) on that Await or Yield. The two source domains are
disjoint: `Binding` denotes a declaration and `Prepared` an operand.
Record each demand as two node keys and a flag for prepared operands.
Mark the reached cut on the stored action before recording close.
At publication read each demand by position, then edit the matching
operation by its own position. Keep the first demand for each pair.
The action table and pending list are separate exclusive inputs to
publication. Clear the pending list once all rows are installed.
Expose `reachesSuspension()` from the same reached close edge. An empty
live set does not decide reachability. A reachable cut with no retained
values is distinct from an unreachable cut. Check every retained source
in the same declaration context before publication. Each binding must
be an actual parameter or local, and each prepared operand must have
completed before this cut.
Read these through `liveCount`, `liveRole` and `liveSource`. Never expose
checker flow cells, prescribe a frame layout or infer a live value from
its lexical extent alone.

## Required controls

Exercise a scalar copied before await versus a later use of the original
parameter; conditional, loop and callback uses; an earlier live call
argument; a dead loan versus a guard whose only remaining use is unlock;
and pre-first-advance close. Distinguish ordinary task factories, invalid
lookalikes, owned versus borrowed generator inputs, independent Sendable
and Shareable bounds, recursive storage, zero extent and affinity through
indirect calls. Check completion, failure and close separately in the
target, including an absent item versus end of sequence.
