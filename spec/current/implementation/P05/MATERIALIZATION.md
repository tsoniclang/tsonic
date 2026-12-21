# P05 — Required values

[Execution](../../GENERICS.md#mandatory-evaluation) and the
[checker budget](../../CHECKER.md) own eligibility. Check source once.
Supply the session headers once to evaluation, including a resume.
Keep the requesting node separate. A scalar inquiry has no requester.
Obtain the current type table at the operation that uses it. Do not
save a second inventory with a request or a suspended cursor.

Ordinary operand facts use only the closed scalar forms. An
unselected candidate, an index query or a truth query cannot start a
source function or publish a value. An explicit request or module demand
runs the selected operations in the exact instance. A nested request
does not inherit ordinary runtime inputs.

Keep evaluator values, dynamic inputs and faults inside the evaluator.
Project a branch outcome for flow. For numeric and static operand checks
return only a proved scalar number or boolean, or an inconclusive answer.
A stopped or suspended query has no answer. Preserve the separate trial
record of pending tests even when both edges of a condition remain open.

Keep only actual runtime values in operand slots. A fault in an ordinary
inquiry inhibits execution of following inputs on that path and travels
to its consumer separately. A disabled input still undergoes eligibility
checking where required. Ignore a cached fault on a disabled edge.
An enabled static read, module read or explicit request needs a value.
An unavailable value there makes the inquiry dynamic, subject to module
initializer lookup and the existing dependency rules.

At a root or cache boundary distinguish a published constant, a dynamic
answer and an ordinary fault. Only the first carries a value. Keep the
other two answers distinct from a missing result and from a record of
eligibility alone. Never cache working storage or a pending continuation.

## Identity and observation

Only a completed demand has a checked constant. Read it through
`CheckedUse.constant()`. The returned value's `kind()` and `type()` describe
the **active closed arm**, not the wider declared type of the use.
`high()` and `low()` return numeric words, `boolean()` and `text()` return
their respective values. An absence has no payload. A Fin has a bounded
`index()`, never a bare uint32 type. For composites, read `count()` and
`at(position)` in element or declared field order. Wrong payload readers,
positions outside the value or unmaterialized open requests fail. No
exposed slots, caller-selected type tags or evaluation handles.

A reader copies a scalar payload or resolves a completed aggregate key
through the checked program and borrows that row for the observation.
Use the same bounds and sparse override lookup as evaluation. Return the
shared scalar default when no override is stored. For an explicit slot,
project its constant directly. Never follow a location into evaluation
storage, copy the aggregate or retain a chain of parent readers. A
missing explicit element or live evaluation object violates publication.

* `Fin.from<4>(3)` has active type Fin<4> and index 3; input 4 or
  any input at extent zero yields absence. A failed factory is not a
  fault. Match alternatives by exact closed type, not by matching a kind
  string, element count, index payload or a target representation.
* An array stores a checked, closed element type and extent through
  its own applied type. Zero length needs no element. An implicit fill
  keeps one exact default (numeric zero, false, absence) independent of
  the extent. Explicit elements are selected and evaluated once in
  order. Never expand the definition to N fields or signature arguments.
* A generic call's body, argument order and substitution come from
  selection and instance closure, including when execution suspends for
  a pending dependency. A cached result is never indexed by argument
  spelling or inferred once for different invocations.
* Keep one owner of the current evaluation while stepping. At a resumable
  dependency save its active trail on that evaluation. Park it once after
  stepping returns. Resume only the matching root and restore the saved
  trail before the next step. A refusal or a failed query alone cannot
  park an evaluation.

## Cost and isolation

Charge the existing frames, active calls, original sites and each actual
operation before entry. Arrays retain one header and one admitted slot
per explicit element or one shared default for nonempty fill, not a
per-extent walk. A bounded index retains one value. Refusal before a
slot or fault before its operand cannot expose a prefix or reach the next
element. A required expression cannot substitute an unevaluated runtime
operation. No target code or target heap identifiers participate.

## Execution storage

An activation owns one storage area for its parameters, receiver and
locals. Resolve expressions and captures against that area with the
selected specialization and capture identity. An address into it holds
only the storage identity and slot. Statement cursors, suspended exits,
the result and cleanup sequencing stay on the activation. Returning a
location never makes the result part of its own addressable storage.
A forwarded exclusive argument keeps the original storage through the
call. Resolve a field by its selected declaration in the closed
receiver's class. Use the binding table's declared field positions for
both execution and captured projections. A value retains the class
declaration and release and identity properties. It needs no private
map of the class members or link back to the creating evaluator.
Resolve the base and subscript before evaluating the
right side; keep that cell for a write, compound operation or loan.
Evaluate both operands once in source order even for a right-owned slot.
The selected declaration and receiver/argument environment drive the call
and its ordinary checked body. A constructor returns its initialized
receiver. When a constructor body runs, its call slot owns that receiver
through preparation, suspension and execution. Successful completion
takes it as the result. On an escaping fault take the same slot for
cleanup, leaving it empty before releasing any installed field. A
construction without a body keeps the direct expression result.
A view or provider is not a value by default.

Select identity storage from the bound reference decorator. Each
construction of such a class gets a fresh ordinal local to the evaluator
after its storage reservation. The byte budget bounds the number of
ordinals. Moving the owner and reading through a location preserve that
identity. Compare ordinals for identity equality. A second construction
of the same class with identical fields has a different identity.
Identity owners cannot be copied or published as materialized constants.

Locations have one owner and position: an activation slot, a capture or an
aggregate element. A slot holding a loan forwards the original location
directly. For calls retain the activation's stack position, creation
ordinal and slot. Verify the ordinal when resolving the position so a
later call at the same depth cannot satisfy an expired address. For a
captured cell use its position in the active evaluation's capture store.
Neither address retains a mutable table or a row across growth. Resolve
a forwarded location once. Its destination must be a direct slot.
Keep the operations on a stored alternative distinct. A read
follows the binding, an owner take requires direct storage, and releasing
a binding discards the location without touching its referent. Project
the actual payload for a composite or constant observation. A false
boolean and source absence are values, distinct from an empty slot.
A constructor's signature describes the resulting product even
though the body returns void. A loan-bearing result must preserve actual
source locations; reading a parameter's current value is insufficient.
Opening a field in a borrowed, owned or explicitly moved view reaches the
same checked referent. The input contract is permission to keep that
location, not a recipe to choose one origin at runtime.

Select each input's delivery once when requesting it. Retain that
selection across suspension and use it also for an immediate cached
answer. Keep the first operand in one position. Store a later value
separately only when delivered. A unary operation or a short circuit
with no later value uses the first position directly. A group or chosen
arm passes the need for a value, owner,
projection or location to the inside. Only the original consumer can
install a loan field or bind a particular formal parameter. Delivering
the inner expression cannot perform that outer installation.

An explicit move uses a projected location once to empty the source.
Deliver the moved owner without that location, including when a read
input can lend the received value during this expression. In
`read(move(packet.body))`, forwarding the emptied field would lose the
actual value. The owner's internal locations travel with it unchanged.
Obtain the owner from the operation that empties its slot. Only checked
owner paths can supply a move. An array index supplies no such authority.
Cleanup takes each stored child once, leaving the construction and
installation history intact. On a scalar fill visit only stored slots
in the selected order. A stored loan never transfers its referent to
cleanup.

Bind a loan field only on its selected initialization. Later reads, writes
through an exclusive field and closure projections use the bound location;
no write replaces the location itself. Release never owns the referent.
An authorized private copy of a shared-only view preserves each location
without copying its referent. A value containing a location cannot become
a public constant, even through an array or a nested view.
For example, after constructing a two-input view of cells `a` and `b`,
writing through the second exclusive field must change `b`, not a
temporary and not `a`. A readonly path gives no write permission.

Taking a local binding on a loop back edge installs the next binding;
an assignment through a loan instead updates its referent. For a loan
result, carry the actual location selected on the reached return through
grouping, alternatives, receiver and invocation. The declared origin set
is a static permission, not runtime dispatch. `choose(flag, a, b)` returning
a mutable loan must change exactly one original argument when incremented.
Do not choose a possible origin from the type or copy the selected scalar.
Only the retained copy action on a value operand or a verified result copy
converts a read to an independent owner. A module constant reading a
borrowed element cannot implicitly copy the array containing it. A fresh
constructed array can be moved into an owned argument.

Completed requests are immutable. When the checked consumer takes an owner
from a request, provide independent storage even at module level where no
caller activation exists. For example, in
`mutate(comptime(new FixedArray<int32, 1>()))`, an owned formal may write
slot zero without changing the checked request's original zero. Carry the
consumer through grouping and the reached alternative of a choice. Cover
initializations, replacements, owned formal and receiver positions, array
elements and returning an owner. No clone for a mere read or the request's
own immutable publication. This is isolation of a fresh materialization,
not authority to copy a user-owned array.

Use one iterative traversal of borrowed source slots. Validation answers
whether the value can be published. It creates no destination and never
returns the inspected storage as a new owner. When a checked copy needs
storage, build one independent destination per reached aggregate. Install
each completed child at its original position before advancing the parent.
A retained location can travel through a permitted copy of a view, but
prevents publication of that value as a constant.

The evaluation owns working aggregates. The checked program owns completed
ones. Carry an immutable key with the storage domain, row position, active
kind and closed type. Resolve it on use. Borrow the row locally from the
selected table. Take the stored scalar, location or key by value before
an installation can modify that table. Only a working row accepts edits,
move or cleanup. On publication validate each occupied row and transfer
its storage after its children, replacing their keys at the original
stored positions. Remove the source row before publishing its key. Keep
completed children in place on subsequent reads. A failed traversal
publishes no root and discards its newly completed rows. Only checked
keys and scalar values can outlive the evaluation in a cache.

An executed dynamic bound or shift failure is CONST04 (Bounds or
ShiftRange). A statically invalid index or shift count is INDEX01 or
NUM04, including in unreachable code. When required execution reaches a
fault before the deferred static check, ask the same ordinary operand
query; never record a runtime result as a static fact. `1 << amount()`
can produce a reached fault, but `1 << comptime(amount())` fixes the
count statically. A call in either branch of a conditional count also
prevents static status, even if not executed. A Fin is already bounded.
An implicit-fill array stores only changed slots in addition to
its default. For a nonempty extent construct that default once after
admitting its slot. Numeric zero preserves the selected domain and
all-zero bits. The other defaults yield exactly false or source absence.
Read the same default both before the first write and on a later sparse
lookup that finds no stored element. An empty extent needs no default.
An address of an untouched element can be acquired without
creating the other elements. Moving clears exactly the consumed owner.
Copying a value produces independent storage. Returning a materialized
result to executing code also requires isolation from the completed
constant, including when a selected function executes more than once.
Charge traversal and storage by actual initialized components and modified
slots, not by nominal extent. Never publish a partially built value,
an identity owner, an address, or a cell referring to private activation
state. Test a nested write through a forwarded parameter, a changed slot
in a very large array, call-order counters, reference escape and the matrix
and static width scenarios in [C03–C08](../../TESTING.md).

An external selection has no source body or entry. A reached external
operation is ineligible even inside an inline permission region. Neither
permission nor a closure grants the evaluator the ability to execute
foreign code. A constant's lexical scope does not create a callable.

## Private cleanup and specialization

Use the actual [release and continuation rules](../../RESOURCES.md) and
the [checked exits](../P07/UNWIND.md). Owning private data can require a
user hook. The hook's mere existence is not an observable effect. Its
selected source body runs under the same permissions and budgets as any
other reached call. An internal loop in that body can exhaust the budget;
a reached prohibited effect cannot be hidden by dropping the enclosing
object. A method that finishes an owner executes on the checked explicit
call, never by automatic release. No public result may contain an owner
with a hook or unresolved completion, including through nested fields
or an active array element.

Use the declaration's checked scope inventory for both named bodies and
module initializers. For each release slot, specialize its storage in the
enclosing instance first. Follow the same storage walk as release checking:
apply the actual field substitutions, cover supported alternatives and
skip empty arrays. Demand a generic hook by its declaration and closed
receiver, with no own method arguments. Use ordinary instance deduplication,
including across a source call, temporary, replacement and scope exit with
the same receiver type. Do not replace the source occurrence's ordinary
call link. In a template with no demand, check the hook definition but
invent no receiver. A required call before ordinary linking requests the
same specialization and resumes only when prepared.

A required call and a release hook consult the same specialization
state. A missing or queued instance needs preparation. An active
expansion at a required call is a cycle (CONST02). A failed expansion
cannot be invoked or published. Only a successfully checked instance
can supply the active call. Resolve these dependencies before entering
a hook. After entry its cursor supplies only child sites or completion.

While a hook is active its call storage holds the receiver. The release
frame keeps the selected declaration through nested cleanup, handled
faults and suspension. Take the updated receiver back before leaving the
call and clear the hook before descending into the remaining fields.
An incomplete construction does not select a hook.

Keep expression frames in order and allocate a separate cleanup stack
only at the first release. Each cleanup records the expression count
at entry. It is active when it is the latest cleanup and no expression
has been added above it. Several nested cleanups can share a count.
Always retire the latest one first. Resume a child result at the active
parent, and leave the matching call storage once on removal. For a
diagnostic, walk expressions in order and include the cleanups at each
count in entry order. Charge the combined count before this walk. Read
the active call in place when looking for a handler. Install a caught
error in that same expression or cleanup activation before resuming.
When a child starts, carry the call ID across the push. Do not keep a
loan into a stack across its growth.

Once an expression finishes or unwinds, reuse its first operand slot
for the result, pending replacement or escaping failure while cleanup
runs. Record which continuation to resume independently of the payload.
Void still resumes delivery and an ordinary Error result is a value.
Keep the replacement destination until the old value has been released.
Consume the continuation before another cleanup can suspend delivery.

An explicit request inside a nontemplate body can run before that body's
exit ranges close. Index each admitted release at registration, not at
publication. The current body can observe its own checked prefix; other
declarations require completed bodies. A loop rewind retracts exactly the
speculative suffix from both the ordered rows and the site index. A trial
or rejected signature cannot install a cleanup in a published context.

At execution, act on the actual active payload and storage, never on all
possible types. Keep a pending exit until the relevant reverse-ordered
cleanup finishes. Consume installed elements and fields in reverse order;
preserve the original initialized flag before extraction. Empty and untouched
scalar-filled arrays have no per-element release walk. An overwritten value
is released after evaluating the replacement and before installation.
Failed calls still release pending owners whose arguments completed;
successful handoff removes that debt. Only a completely initialized owner
runs its own hook, before releasing remaining fields. A failed partial
constructor releases just the installed fields, not a fabricated whole.
Never repeat consumed slots or release a borrowed referent as an owner.
In particular, a grouped or conditional owner returned to a caller leaves
its expression's cleanup chain before that chain drains. A call does not
take ownership of its prepared operands until entry. On early failure
release those operands in reverse acquisition order, before the caller's
handler. If finally supersedes a pending owned result, release that result
instead of delivering it. Preserve the active exit, the next cleanup
position and any pending installation while a hook body is being obtained.

Own temporary cleanup records in acquisition order for one evaluation.
The full expression saves the previous length. Its nested operands share
that suffix, while a called statement or separately demanded initializer
starts its own suffix. Track prepared and forwarded owners by position.
On handoff disarm the corresponding record without changing the order or
the work charged for draining. On either exit remove records back to the
saved length, taking each record before scheduling its release. Suspend
the records with their execution stack. Neither stack can hold pointers
to rows in a buffer that can grow.

For example, two actual owners of `Lease<4>` and one of `Lease<8>` require
two closed hook entries but three releases. An explicit early return
does not skip them. A zero-width array of those owners invokes none.

## Source callables

An ordinary source function or an arrow may be passed and called inside
an evaluation. Its private identity is the selected declaration, or the
arrow occurrence, creator's closed instance and this creation's capture
slots. No lexical captures means no capture storage; an arrow over a
static parameter still uses its creator's closed instance. Dispatch by
the actual callable, not by presence of an environment.
Keep the same creation key through calls, nested captures and release.
Scope creation keys, captured cells and capture traversal storage to one
evaluation. Suspend this storage with its calls. A separate demand has
its own creations, and a completed query retains no capture storage.
Use the active call store to resolve both activation and capture keys.
Acquire the source from the enclosing call before adding a captured cell.
Invocation and cleanup resolve that same creation through the call store.
An active invocation cannot retain a row in the collection of creations.
Resolve the plan at its checked creation site and each acquired cell
by position. A suspended static capture may be separated from the next
by another creation. Within each creation preserve acquisition order
and use the reverse order for release. Forward an already bound loan
directly. A direct cell address identifies the store and its position
even when new captures have grown the storage.

Resolve a value callee once before actuals. Use ordinary call
execution, including a fresh activation, for each invocation. A captured
value lives across calls; an argument, local, result and control cursor
do not. An expression-bodied arrow delivers its expression directly.
Never execute an async or generator declaration as an ordinary function,
even if its body has no reached suspension. An ordinary function is not
classified as suspended by its result type.

Use the [checked capture plan](../P06/CAPTURES.md), not a lexical search.
If the outer closure already selected `p.x` and the inner one needs
`p.x.y`, consume x from the root end of the path; only y remains.
An explicit request in a function has no running caller frame. A read
capture of an immutable scalar owner may still use the ordinary proven
constant input, just as a direct read can. For example, given a constant
uint32 n = 2, `comptime(apply(x => x + n, 3))` may observe 5. Resolve n
by the same closed scalar rule, not by executing an arbitrary initializer.
Use a read-only input in the evaluation environment, never a synthetic
caller activation. A parameter, mutable local, loan, exclusive grant or
move from outside the request cannot supply this evidence. This does
not restrict local ownership or mutation inside an actual activation.
For each capture in order, start at the enclosing activation or its
already-selected capture. Follow only the fixed prefix beyond that
capture. Retain syntax positions for the walk and read the selected
operations at those positions. Do not retain table rows as scratch.
For a capture with no projection, go directly to its selected storage.
The frame requests each static capture in plan order. A resource
refusal while preparing one ends evaluation before reporting any
eligibility failure. Read and write grants keep that storage; an owning capture
moves it once. Preserve independent siblings. At a use, resolve the
original occurrence to its capture ordinal and consume exactly the
retained depth of field and constant index selections. Groups do not
count. Any remaining projection, including a dynamic index, executes
in ordinary order on each invocation. Neither a callback nor an
environment can be materialized, even through an array or class. Check
every stored component, including all overrides of a filled array;
the implicit fill itself is a scalar zero, false or absence by construction.

## Generic matrix and library calls

For C03 use ordinary nested fixed arrays. Build each input from its
written rows. An output with two explicit zero-filled scalar rows has
an authored length requirement of two, not a new implicit zero rule
for nested arrays. In this witness each output row has static width N;
write every cell with the ordered multiply/add loop from k = 0 through
K - 1. Results must be (38,44,50,56) and (83,98,113,128). A general M
caller can supply an already-initialized output matrix; neither this
test shape nor this operator grants implicit defaults for aggregates.

For C08 check the open declaration without a consumer. On concrete
demand project the instance types before evaluating required occurrences.
Validate pending counts and extents in that instance. Order substitutions
by their declaration positions and distinguish receiver environments.
Two library calls can share an instance, not the runtime inputs or effects.
A static mismatch carries both library operand and demanding use.
For example, when an application calls `outer<4>()` and its body
calls `inner<N>()`, an out-of-range index in inner must identify the
index, its array, the call in outer and the application use fixing N.
Keep the first requesting edge of each new instance. Reusing the key,
including recursively, never changes that edge. Append the demand sites
from nearest to outermost after the operation's own related locations.
Preserve the execution trail of a required evaluation before these sites.
Charge the traversal when producing the diagnostic.

## Language errors and continuations

Apply [source continuations](../../RESOURCES.md#failure-and-control-flow)
inside an evaluation, not host exceptions. A reached arithmetic or dynamic
bounds fault and a checked throw travel to the innermost applicable source
handler in the same required request. Preserve category, original operation
and invocation chain through rethrow. A handler receives an owning Error;
unbound catch consumes it. Error is not a publishable value. A failed
callee leaves earlier writes through caller locations visible. A later
argument failure must not enter the callee. A throw from a handler does not
route back to itself.

Pass an arithmetic or bounds fault to unwind as a category. Materialize
an Error only if a continuation must receive it. Transfer a thrown Error
with its original trail intact. Keep the first admitted trail in the
evaluation and carry its key through pending exits, handlers and rethrow.
An escaping error transfers the trail to its diagnostic once. An error
escaping immediately needs no retained row. The source Error still has
one owning path. Once an invocation has finished its own
cleanup and surrendered the error, its handler search is over. Its
caller's outstanding operands and construction cleanup still participate.
Take the pending result from the completed finalizer cursor before
reusing the stack.

Keep the exact pending exit while running finally: normal continuation,
return with its already-evaluated owner or location, jump to a selected loop,
or error. A normal finally restores that exit and an abrupt finally replaces
it. A break or continue within a protected region does not cross a finally
outside the loop. Never traverse a suspended, unsafe or foreign body.
Each statement cursor advances within its selected statement. Keep
progress through cleanup independent of the next block child, loop
part or protected section. When entering a finalizer, retain the pending
exit on its containing try cursor until that cursor is removed. A return
operand and a branch test have separate delivery rules, including when
the operand itself runs a nested invocation.

Required operand typing, mandatory dependencies, static bounds and shifts,
forbidden effects, cycles and evaluation refusals are not catchable. The
observed failure at a request with an escaping language error is CONST04
with the original causal chain. No error diagnostic on a handled path.

## Evidence

Exercise the public contract at module definitions and explicit requests,
including two closed applications of one template, same-size different
type alternatives, failed and successful bounds, default and explicit
contents, empty shapes and exact budget prefixes. Keep the
[execution witnesses](../../TESTING.md) separate from checking: frontend
constants alone do not prove target arithmetic, order or cleanup.
