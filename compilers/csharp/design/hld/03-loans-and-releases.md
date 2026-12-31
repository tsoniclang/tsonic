# 3. Loans and releases

Use the managed forms in [part 2](02-values.md) at the checked projections.

## 1. Files

The shared compiler owns every legal access and each release of a language
value. This layer uses the [managed representations](02-values.md) to implement checked edges.

`layout/loan` selects the calling convention. `emit/frame/bindings`
assigns native homes from typed bindings. `emit/statements/exits` enters
the [projected cleanup](03a-departures.md) through `emit/cleanup`.

| Folder | Files |
| --- | --- |
| runtime/ | Fault.cs holds the failure, async/Closed.cs signals close and storage/Pending.cs queues deferred releases. |

## 2. The forms of a loan

Use each `BindingRef` only with its own selected body. Bind
`signature.receiver`, `parameters`, `captures` and `implicit` in the
declared positions. Use the declaration name, passing mode, mutability,
scope and storage of the binding. A loop-local captured binding receives
a fresh home on each declared entry when its previous incarnation survives.

Follow `Location.root` and its ordered `path`. Start from the binding or
module constant. A `FieldPath` uses the declared offset, `SharedField`
the member supplied for the active type. `ArmPath` projects that active
payload and `Deref` follows the actual loan. `SavedIndex` uses the stored
selector and its bound once. After binding, preserve the chosen interior
location, even if an outer reference is subsequently replaced. A loan
stored in a field of a view retains its own backing. Ending a view can
run its hook but never ends a borrowed source.

On a list block, slice or native span, fuse a required exclusive upper bound and
its immediate projection as `At(index, site)`. Evaluate the receiver
and index once, before any later operand can fail or change the place.
The returned ref identifies the checked element. A direct return with
no intervening acquisition can return it in place. When a later operand
requires an earlier ref binding, keep its open element type from the
selected projection, even in a shared generic method. Bind a confined union
read directly to that ref when its layout is unchanged. Decide confinement
before evaluating the selector so a retained path still records it.
A read-only span returns a read-only ref. The hot path tests
the live count and the out-of-line throw keeps the source site.
The element projection checks its own live length whether shared names
that length as a constant, a location or a private measurement. Only
the private measurement has a completion event to discharge here.
Use `Element` for an already checked or proven place. A later use of a
saved path must never repeat a bound. Decide whether the fault needs
a separate check after applying the active CLR handlers. If the
failure route contributes no local statements, the throw in `At`
visits those same handlers. Keep the explicit comparison when a
selector, release or transfer must execute on the fault edge itself,
the bound measures something else or no element is accessed.

## 3. Which form a loan gets

1. For each `Use` read `access`, `mode`, `place`, `support`, `wholeBacking`,
   `activation` and `last`. For each supported part retain its actual
   `backing` with the supplied rights through `Support.last`. Recreate a
   ref from the saved location only for `reborrow`. Never combine possible
   backings into a stronger right. Apply `Storage.requiresBacking` even
   when a single observation could use copied bits.
2. For a confined location use CLR `in`, `ref readonly` or `ref` on its
   true home. Use scoped `Span<T>` or `ReadOnlySpan<T>` for contiguous
   synchronous ranges. Retain the original owner across earlier operands,
   allocation and reentry. Never box a struct to obtain an address.

   A ref scoped to a join cannot escape through a reborrow or another
   ref-returning call. Carry that CLR restriction to the result.
   For `writeAfterCall(o.a,allocate())` save `ref int n=ref o.a` first.
   C# keeps that interior location valid if the next operand collects.
3. For retained results, fields, callbacks and suspension keep the
   original managed object and the evaluated positions. A slot with no
   such owner becomes a field of its environment or a managed cell.
   Select the deepest stable managed backing at binding. For `xs[i].x`
   save the array and i after the bound. A typed ref getter returns
   `ref items[index].x`. For nested arrays save the selected inner
   backing. Carry a closed selector at joins. Follow it to the typed
   projection, never a cast between storage layouts. Forward a reborrow
   through its existing origin. No call, key lookup, index expression
   or language check runs twice. Replacing an outer field cannot redirect
   a previously bound loan. Preserve close and parent uses across waits.
4. A synchronous public ref or span must still name the caller's location
   during reentry. For generated calls through a stored local view pass
   the actual ref in a stack-only context. The view selects the slot
   during invocation. Never capture a byref in a managed field. A CLR
   delegate cannot close over this context. If any consumer needs the
   place beyond this interval or through an opaque callback, require an
   explicit typed managed holder at entry. If the public shape cannot
   supply it, report CSHARP_EXPORT at the input. Preserve declared
   conversion and failure writeback only for by-value conversions.
   Never copy a mutable alias to obtain a longer lifetime.
5. A restriction of a C# local never rejects an internal Tsonic loan.
   Use managed backing from its creation if the ref cannot travel to all
   its uses. Each crossing carries its evaluated path, creator, cursor
   and live parts. Part 5 owns timing.

Use the [shared supplier query](../../../shared/design/lld/program/targets/selection/loan-suppliers.ts)
once per closed borrowed field of a generated class. Before writing any
body choose a concrete `Cell<T>` for that field only when every source
has a dedicated stable cell of exactly T. An unresolved source, an
element or another partial place keeps the ordinary representation for
the whole field. A cycle alone proves nothing. Do not inspect operations
again in the target.

A whole owned field of an ordinary non-Copy class stored inline can
supply the cell. An owner creates that cell once during construction.
Writes replace its payload, moves transfer the same cell and cleanup
ends the payload at its original point. Never alter a native, published,
packed or separately laid out representation, or share the mutable
storage of distinct value copies. A local or constant has no field allocation proof. Keep the
ordinary descriptor if either can supply the field. Reserve no
extra storage for a source until every supplier of a destination has
qualified. Confined uses alone allocate nothing.

A proved loan field retains the concrete cell and addresses its
`value` directly. At ordinary call and return boundaries a `Loan<T>`
can carry this cell without allocating a projection. Storing that
descriptor in a proved field keeps its cell. No new lifetime, copy,
end or evaluation is introduced.

Otherwise a stored loan is a `Loan<T>`. Every use reads or passes `loan.Value`,
which is a CLR reference to the place. Only three uses take the
descriptor itself: an input, field, result or capture that stores the
loan, the dereference step of a path, and a store that gives a loan field
another location. A path from a stored input starts at its `Value`.

When a whole loan has already been saved for handoff, consume the saved
location. Its supporting owner proves the location but does not replace
the evaluated operand.

A stored loan of a part names its owner once and projects without a
capture. The projection is a static lambda, so it costs one object:

| The place starts at | Form |
|---|---|
| another stored loan or a local with managed backing | `Loan.Field(base, static place => ref place.Value.part)` |
| a handle of an object or a managed array | `Loan.From(owner, static place => ref place.Data<C>().part)` |
| an arm of a held union | the loan of the arm, `value.Place<A>()`, as the base of the first form |
| either of these with one index that is not a constant | `Loan.Index(owner, index, static (place, at) => ref place.Element(at).part)` |

Mark projections when constructing them. A projection has a base and
may have one index. Use the base type to distinguish a stored loan, a
union loan and a direct place. Text fragments carry no such evidence.
A published handle lease is already a stable owner. Pass it directly
to `Loan.From` with a static projection of its `Value`.

The whole place of a stored loan is that loan itself. The owner and the
index are evaluated once, when the loan is made. `Loan.Of(() => ref
place)` captures variables of the method, which costs an environment and
a delegate beside the location. It stands only where a path needs more
than one owner or index, such as a choice between two places.

`Loan.Of(() => ref place)` needs a place that a CLR lambda can name. An
`in` input, the receiver of a struct member, a module constant and the
result of a choice between values have none. For a read loan of these
store the value with `Loan.Snapshot`: no write can reach the place while
the loan lives, so both forms give the same observations. A choice
between two places stays `c ? ref a : ref b`. A mutable loan of such an
input uses the stored form of the input from entry.

A plain record containing only scalar values and mutable scalar loans
can itself be the stack context. Require that all occurrences fit a
synchronous activation, every address field is initialized directly
from a location, and no collection, nested field, closure, exported
value, dispatch, return or suspension needs to store it. Construct
the record at its original evaluation point with a CLR ref field for
each location. A read or write follows that ref directly. A value copy
of this record copies the locations. Scope the local to the activation.
Choose a stack-only representation only when the supplied binding and
call contracts cover every consumer. Otherwise choose managed storage
from the beginning. At a branch retain the actual selected value of the
location in a ref local or typed descriptor. Do not fabricate a default
address. For a join where CLR definite assignment requires separate
branches, bind on each incoming edge before its use.

## 4. Loans that can be missing

For a fixed local read loan of an addressable union in its original
layout, use a CLR readonly reference when the selected storage facts
allow the loan to stay in this activation. Require the CLR to verify
the lifetime. Fields and elements that supply a CLR reference follow
the same rule. Bind the element after evaluating its index and checking
the bound once. A by-value indexer supplies no location.
Select the representation from the shared union suppliers for that
host position. Use the binding ordinal for a parameter, local or saved
operand, the corresponding binding for a capture, the concrete field
for stored data and the selected result for a return. The binding of
an input and its signature position denote the same supplier node.

Borrow the original union location only when every supplier gives the whole
value of that layout. Require a whole supplier and exclude moved,
copied or lent payloads, narrower alternatives and unknown suppliers.
Decide lifetime separately. Pass a confined read as `in U`. Use
`Loan<U>` for a retained whole location, including a field, a captured
loan and a suspended input. Use the same selected storage obligations
as for any typed loan. A supplier may outlive the call while the
formal itself only reads the argument. Keep that formal as `in U`
even when it reborrows a `ref U` parameter. Keep the ordinary return
convention for a whole borrowed result. A private copy at entry still belongs
to its selected home. Never rebuild a whole location from an arm.
At a conditional, pass the destination's choice of whole location or
payload view to both branches. Select a reference for two places of
the same whole layout, including a loan bound to a readonly local.
A conversion to a different arm set produces a value. A direct ref
return selects the original place.
A test of a narrowed set of alternatives reads the existing tag directly.

An ordinary synchronous read may take the complete union by readonly
reference when every incoming alternative is a whole value, moved value,
copy or a sufficiently small widening. The selected value lives through
the call. Never substitute a temporary for a location lent by a caller,
an unknown source, an escaping, stored or suspended read. A narrower
source qualifies only when each possible payload fits in 16 bytes.
Ask selection for all narrower source unions at the signature input,
counting the receiver first. Measure the active payload in those
sources. Never charge the tag, inactive fields or an unrelated arm of
the destination. Use the target scalar widths, managed word, explicit
packed layout and natural stride of ordinary inline products. Preserve
the descriptor for an unknown layout or an empty source proof.
Retain existing whole-value storage for a read proved to have only
complete suppliers. Field and result storage require their own proof.

Generic members use shared's exact stored-loan and interface-loan
partition. For example, a member which needs a retained location stays
separate from an otherwise identical member taking a plain reference.
Read both obligations from the same representatives for results,
captures and parameters. Never introduce storage at a caller to make
two member implementations share a signature.
In the compiler at `622cb39377`, exact loan comparison separated 15
families covering 573 extra lines (0.12% of project lines), and none
could share a definition with the existing C# caller signatures.

The formal and each argument use one choice. Materialize the selected
arm at the existing evaluation point. A value supplied as a whole remains
in place. No read introduces another transfer or end.

All other union reads use the typed view `UnionLoan`. Its
tag uses the shared arm type number plus one, reserving zero for absence.
Lend a held union's payload or a single arm's original storage. A read
projection dereferences only the active type. For a common field use
the supplied per-arm positions and select a reference to the field.
Materialize an owner only on a checked copy. A move between retained
unions consumes the source once before selecting the destination arm.
Lent constants share the same stable cells as projected module constants.

When a read already requires a snapshot of a union value, evaluate it
once and keep only the active payload and its tag. Tag zero carries
nothing. For inline storage snapshot the selected field. For an indirect
payload keep the existing payload object and project its typed field.
Neither operation copies an owner or acquires a cleanup duty. A loan
that permits replacement still refers to the whole mutable home.

For a scalar read use bits only if all uses can observe precisely that
value. A loan is not a snapshot. For `const n=p.n; edit(p); use(n)` keep
the copied bits of n. For a loan observing the backing on use, carry the
actual location under the rules above. A scalar arm descriptor may carry
bits where the same proof holds. No pointer to a returned temporary.

Use `Result.origins` with the exact receiver and formal positions of
the closed signature. A by-value scalar is valid only where the supplied
mode, identity and support permit it. A named returned origin or mutable
argument requires the actual home. In `pair(p.n,p)` save an observed
value before a mutating call, or pass the original address for a loan.
The same choice applies to declarations, closures, interfaces and calls.

For a by-reference result, mark a by-reference formal `scoped` in the
declaration exactly when the closed result origins exclude it. Decide
this once for the selected method. The call still supplies the original
place. Dispatch forwards an existing location when any selected arm
requires it. Each arm passes that location or its referenced value by
the selected formal's mode, without allocating a second location.

## 5. Rules for loans

`Immediate` grants the right at observation. `Deferred` names the child
after which it activates. `Simultaneous` names the whole acquisition
group. Evaluate selectors before activation as specified. Honor the
actual last use, including a capture, result, failure, close or cleanup
consumer. A last use alone never permits a move. For `Split` evaluate
the backing then the boundary, preserve the grant between its two
points and bind two nonoverlapping views without copying either half.

## 6. Moves, stores and exchange

At observation evaluate the receiver and ordered selectors once. Keep
an address in a legal ref local or use the selected stable backing.
`SelectOnly` does not read the old occupant. For a conditional store read
it at `condition.old` and use either presence or boolean truth at
`decision`. Only the arm equal to `when` evaluates the replacement.
For an update read `old` before `right`, compute once at the given width
and run its check before replacing. A failed preparation leaves the
existing value installed.

At `replace`, pass the prepared destination and value to the named
replacement entry, or install directly when there is none. A machine
exchange returns the displaced owner instead of ending it. Returning
that old value and assigning a new one to an already occupied outer
variable are independent transfers. See the [broker reading](readings.md#4-retire-the-broker).

A list insertion converts its input to the selected element type just
like an assignment. A lent iteration item uses the same place as a
subscript. Neither case copies an owner or boxes a union to perform
the conversion.

## 7. Releases

Use [the three projected cases](03a-departures.md) for every scope,
including empty sequences and loop visits. Explicit managed release
obligations enter the projection once. Uniform native storage that
requires no release contributes no binding to it.

Initialize the selected home of a transferred receiver at method entry,
as for other transferred inputs. An owned local that may be empty has
definite storage before its guarded end, even if named. Only a live
occupant with an installed release incurs a call.

## 8. Releases that fail

Use exceptions for language failures. The supplied failure and residual
departures decide whether the current transfer survives. A later escaping
end failure replaces an earlier one. No initial flag, selector, displaced
payload or installation can be discarded merely because a CLR exception
is in flight. Keep the original fault site through unwinding.

An ordered scope uses native `finally` blocks only if a failing end leads
to nothing except the ends of enclosing `finally` blocks. A returned value
that must end after a failing end has no such block, because an error from
that end can replace the pending return and must release the displaced value.
Then every departure of that scope writes its own ends and handlers.

### Collection release and partial results

For `xs.resize(n,seed)` on shrink, save the old count and commit n
before ending the removed suffix. Decrement a separate cursor before
each end. For `xs.clear()` commit a zero length before the first
element end. Clear each vacated reference and end elements backwards.
Keep the latest `Fault` across all steps, including recursive actions.
Continue through the unrun suffix before rethrowing. Keep capacity on
clear. Free exhausted backing storage in a `finally` on destruction.

For a pattern use the ordered parts, checks and selected ends of part 4.
Visit only supplied removed ranges, in descending order. Transfer the
owned rest once and end skipped owners on their supplied paths.

For growth, each acquired component remains live if a later clone fails.
A removed result follows its own departure even if discarded.
Test presence by count even for nullable elements. Preserve the tag
when widening an element. Use that conversion for pop and table removal,
evaluating the removing operation once.

## 9. Deep structures

Use the same physical end when choosing closure storage and emitting its
release. A captured binding with no end needs no pending action. Free a raw
block directly after its live elements have been removed. Its element type
may be recursive, but freeing the empty storage never visits an element.

For recursive release groups use an iterative stack of managed frames.
Each frame has its typed receiver or transferred value and next step.
Dispatch the frame through a managed method closed over the action.
A frame for a callable with an owned environment can use that same
typed environment object. A borrowed environment never ends its source.
A delegate owned by an imported binding transfers disposal of its
target exactly once. A borrowed delegate only keeps its reference.
Take a detached child into its own frame only on a consuming edge.
A hook on an actual place uses its saved projection. Advance before
descent. Resume the parent after either child exit. A list walks live
slots backwards. Clear completed frames
to let the collector reclaim them. Preserve the pending error and use
the checked replacement rule after each failure. Space follows depth.
Fields, lists, union arms, interfaces and captures use bounded CLR stack.
A drop hook is an ordinary call. Rc, Arc and Map may consume stack per
level while their hooks release their contents. A task or sequence close
remains a call under the control, release and failure rules.

### Stack use during exception propagation

When CLR unwinding implements the checked route, run cleanup on that
path. Avoid a catch just to assign a selector and rethrow. A protected
operation can mark completion after installing the result. Exhaustion
is successful without an item. A jump or close does not imply failure.
Use explicit pending transfer storage only as specified in part 3a.

## 10. What the platform releases by itself

Use `facts.contents` and the selected end and copy obligations. A managed
indirection can require an independent copy without needing an end. A
CLR array or string needs no physical release. A retained native resource
does. `retained(homes)` contributes only those physical duties to
`body.cleanup`. Never prune the resulting semantic work or reconstruct
ends by following fields. The collector does not call language hooks.

A whole-value release policy clears its receiver after the selected ends,
before propagating a collected failure. For an inline record with no
independent storage duty, this clear completes the release if all stored
children already have a selected end. Never walk those fields again.
Retain the physical end when the container has storage of its own or any
stored field still requires it.

Use an in-flight exception for simple propagation, and a typed catch
binding only when supplied. A vacated field can be cleared to avoid
retaining a graph when its old value has transferred. Mark a transferred
claim empty before reentry. Reinitialize its occupancy at the next
acquisition. Close an activation at completion or close, never on pause.

## 11. Tests

Run shared forms, releases, chains and trees with sequence and task
fixtures. Include constants, unions, combinations and a matrix of exits
through finalizers. Check every trace in the batch before reporting
failures. For adjacent owners trace the hook order at the call and
at scope exit for `f(move(x),y.clone())` and `g(x.clone(),y)` with y lent. Count emitted ends for 10, 20 and 40 fallible owners. Require
linear growth within a straight interval and check the final error with
several failures. Use the same statically bound calls on the CLR and with
TSONIC_CSHARP_AOT=1 under NativeAOT. The generated tests use integer
arguments and integer, text or integer array results, including tasks.
No test entry depends on runtime method discovery.

## Reference forms

Checked loan sources, the checked intervals and result bindings select these rows. A choice of roots is a closed tagged place. A same-call callback can use a stack-only context supplied the real ref at invocation. A projected index never replays a lookup or a check on a changed container.

| in the checked program | you write | usual form | when | lower form | reason |
|---|---|---|---|---|---|
| Call loan | `bump(a[i])` | `bump(ref a[i])` or `in` | ends at call, checked access mode | evaluate base and i once | `bump(a[next()])` must call next once |
| Local loan | `const q:mut<int32>=p` | `ref int q=ref p` | scoped interval, one source | conditional ref or assign on edges | `k?a:b` needs the selected alias, no dummy address |
| Field loan | `this.n=n` with `n:mut<int32>` | direct field when captured owner is known | checked path through holder | `ref int Value=>ref rows[i].points` | record inside a list must stay writable after compaction |
| Function capture | `()=>{n+=1;}` | `()=>n++` | owned local | managed place captured once | C# CS1628 for a captured ref parameter |
| Suspended loan | `q+=await f()` | load through owner on resumption | interval crosses wait | save array and index, reacquire ref at use | CS9217 for a ref across await. Preserve old operand evaluation. |
| Result loan | `first(x:int32,y:int32):borrow<int32,x>{return x;}` | `return ref x` | direct eligible result | return caller's managed place, select by checked result path | `const q=first(x,y)` kept over a wait needs its owner |
| Two element edits | `a.exchange(i,j)` | two array refs | approved checked operation | check i then j before first write | equal indices and failure of j must preserve a |
| Exported alias | `export function bump(n:mut<int32>){n+=1;}` | `bump(ref int n)` | ends in call | typed holder for retained alias, CSHARP_EXPORT if prohibited | a returned closure cannot own a caller stack ref. Copy-back hides reentry. |
