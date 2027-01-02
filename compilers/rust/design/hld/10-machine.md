# 10. Machine instructions and the native boundary

This section implements the [shared writer contract](../../../shared/design/hld/writers.md),
the public contract and the platform inventory in library surface section 8.
Read `program.types.carrier(id)` for carrier types and the Storage, Interior and Atomic families. Use the returned kind and element for representation and operations.
The fixture interns its types in the same shared table and uses the same
query. Neither a class name nor a method name
selects an instruction. A Call owns its ordered arguments, result and
failure edge. Resolve each call through the selected demand index using the body number, operation id and original call.
Read the operands of the original call in order through the body pool. Only a selected MachineTarget denotes
an instruction. Collection methods, text walks and literal factories follow ordinary bodies and constants.
Keep the family parameter on each run so the wrong storage pool is a compile error.
Compare data-free method and carrier tags by identity. Narrow Resize before reading its clone, ReplaceValue
before reading its view and CompareExchange before reading its failure order. Init has no order.
Use the runtime role identity until an output boundary needs its key. Check the shared shape and
word predicates before writing. Reject an absent required row.

## 1. Representation and operations

The type writer preserves the exact closed element, including its loans,
alignment and cleanup. A Block is a unique Box of a slice of MaybeUninit
elements. It is separate from the existing single recursive value box.
Allocate uses the checked slice layout with the target allocation policy,
including zero length and zero sized elements. Capacity uses the length.
Free and ordinary storage destruction release an empty allocation. The
raw author proves liveness, holes, disjointness and valid ranges. There
is no element bitmap or element destructor on the storage owner.

Put writes an empty slot. Read and Edit borrow the live element in place.
Take moves it out. End takes first and uses the selected ordinary end
including its failure edge. Nothing can revisit that slot on failure.
Transfer and Slide check both ranges by subtraction before moving. The
former moves between allocations and the latter permits overlap. Use
one nonoverlapping copy or one overlapping copy of MaybeUninit slots.
The vacated difference becomes holes. No user code runs within a move.
Equal starts in one allocation and zero lengths need no access.

UnsafeCell lies inline. Enclose, Open and Exclusive use new, into_inner
and get_mut. Access and Inspect borrow the content for change and reading respectively. Only these raw calls rely on the caller's
exclusion proof. No dynamic borrow state is added.

For Inspect apply the same read representation as for ordinary
arguments. When the result slot holds a scalar, load it from the
checked address exactly once before leaving the operation. Keep a
pointer for a loan with a backing place. Never load through Access
instead of passing its mutable address.

Word lies inline as the standard atomic matching the closed integer,
boolean or address. Init constructs it. Load, Store, Exchange, strong
CompareExchange and FetchAdd use load, store, swap, compare_exchange
and fetch_add. Write each closed MemoryOrder as a static Ordering. Both
compare outcomes give the observed word. Addition wraps. The shared
matrix excludes illegal widths, operations and order pairs.

For an open word the element's native Scalar trait selects the same inline
atomic as its associated Cell. The word's declaration requires Scalar on the
element. The operations use that trait with the orders from the instruction.
Only an integer addition needs the stronger FetchAdd trait. Carry that
requirement on the operation and its callers, leaving other methods available
for booleans and pointers. A pointer stays a NonNull value at the boundary
and an AtomicPtr in the cell, with no integer conversion.

Read ListAction, SliceAction and ReplaceValue directly on the checked
call. Keep the supplied bounds, identities and loan modes. The prefix
plan recognizes the same Push and read Part actions. Select the owned
spread by the source representation, including fixed arrays.
Len checks the count fits the language width. Push adds one. The
preceding Through bound guards Insert. Remove checks before mutation. Swap checks both indices before exchange.
Append reserves for the read source and remaining extra elements and
appends copies in order. AppendOwned moves them and ends empty storage.
Pop preserves the optional element. Reserve requests additional room.
Clear detaches the live range and Resize detaches a shrinking suffix
before ending them backwards, retaining capacity. The last escaping error wins after all ends.
Growth invokes the selected clone once per new element and commits
each success before the next call. No fallback clone for a selected id.

Part and PartToChange lend a range of the original slice. Default start
to zero and limit to length. Compare explicit endpoints before testing
the upper bound. Keep the existing two-output split for Halves.
Read the checked input type on CharCode, Code8, Code16 and FromCode,
and Error on ErrorAction. Use the ordinary MachineTarget call
path for source and fixture calls. CharCode widens a scalar. Code8 and
Code16 require one encoded unit,
bounded by 127 and 65535. FromCode rejects non-scalars. Use the checked
conversion edge. Error constructs a language failure and NativeError
keeps the original host cause. ReplaceValue uses mem::replace on the
whole place, returns the old view and never ends either input.

## 2. Selection and evidence

Only an installation with `launch` admits a private driver module. Without it a fresh callback receives the job itself. With it, shared selection chooses the reached plain transfer or fresh wrapper. Read the selected target at each operation. A rejected handoff ends its job once.

facts.driver supplies the only reached identities. Enter start
directly when present. It is a synchronous void wrapper. Otherwise enter
the synchronous main. A library exposes its exported signatures and
takes the caller executor only on entries with that demand. Resolve host and claim
by their external ids to keep the original cause and consume an offer
once. The common frame offers the failure on its owning executor.
Pass the hidden executor according to facts.needsExecutor for the selected body, needsExecutorValue for a callable type, needsExecutorRequirement for a requirement and needsExecutorRelease for a closed end type. Invocation.requiresExecutor governs an actual call, including a suspension overload with no ordinary arguments. Signature.implicit supplies the entry binding and driver.executor the selected type. Do not choose this input by external id.

The generated bridge can have a caller input of its own. For an external
provider use the selected `needsExecutorExternal` at the Rust bridge, its
call sites and any function value naming it. Only the declared native
executor effect passes that input through to the provider. Built-in runtime
operations keep their own invocation contract. A callback receiving a fresh
region token still runs on its caller. Supply the executor after the token
when the callback value needs it. A fresh region grants access for one
call and does not start a new executor.

The requirement chooses the final input of the trait method and slot call.
The concrete body chooses whether its adapter forwards that input. For an
inherited slot use the source requirement for the forwarded call. Keep
the source arity unchanged. Reject a delivery that would have to invent
an executor.

An end that needs the caller cannot use Drop or a context-free release
trait. Give the closed owner an explicit end with the executor after
the receiver. Pass it to the selected hook and to each demanding field
in checked order. Preserve the existing failure route. Storage.End,
Clear and the shrinking part of Resize use the same end and the same
caller after detaching elements. Growth takes the clone body's demand
independently. Do not store an executor in an owner or reconstruct one
from thread state.

### 2.1. Release with a caller

Use ReleaseWith<E>::release_with(self, &E) and
TryReleaseWith<E>::try_release_with(self, &E) only when the closed
release needs the selected executor E. An ordinary end still uses
Release or TryRelease. A demanding parent can have ordinary children.
Keep their calls ordinary. An infallible parent must still visit every
child. A fallible parent retains the last escaping failure.

Keep one typed work stack for recursive ends. Parameterize Step, Steps
and its work entries on the caller argument, defaulting to the empty
tuple. Plain Step and release_steps keep their signatures and work entry
layout. The second form Step<&E> receives Steps<&E> with the borrow
passed to release_steps_with. The stack carries that argument once for
the walk. Work entries keep only the existing owned value, cursor and typed
operation. A step passes the borrowed executor to hooks and demanding
children. Retain each allocation until the last queued child finishes.
This preserves address validity, order and bounded call depth without
a second walker, per-element allocation or thread-local state.

For an erased callable the invocation signature follows needsExecutorValue
and the end signature follows needsExecutorRelease independently. Pass
the end argument through the erased owner to the concrete captured
environment. Forward it to demanding captures only. Apply the same
rule at an interface end. A plain supplier of a demanding signature
ignores the extra argument. No owner stores a caller borrow.
Only the described receiver callback substitutes its receiver, once, synchronously on this thread. A job already carries its selected convention. Transfer it without capturing the caller.

Append the executor after source parameters on a selected library export,
including in its manifest. Do not start another loop there. At a
function value boundary the callable type determines which arguments
enter the adapter. The selected supplier determines which arguments
leave it. An adapter for a synchronous supplier can therefore ignore a
final executor argument without changing the supplier signature.
The source argument count stays exact. The same rule applies to a
captured body and to forwarding between callable types. Omit the hidden input where the selection has no demand.

The reader distinguishes unknown evidence, proof of no requirement,
an unsafe signature requiring a condition, and a stated condition.
Keep AboveMinimum distinct from nonempty residual text. Use shared
validEvidence and coversCondition. Unknown cannot discharge a promise.

## 3. Native files

The allocation identity addresses one header and one MaybeUninit value.
Take leaves a hole. Release reclaims the allocation and returns its header.
Threads transfer a void job. Scope finishes all jobs on either exit.
An owning thread runs endthread once on exit, including pool workers,
never between jobs. Lock holds the standard mutex guard between enter
and leave. The library keeps the lock identity stable for a live grant.
Only the holder may extract it, for leave or an atomic Condvar wait.
A thread-local address detects reentry. The guard has no automatic
drop through the slot. Wait restores the grant before returning.
Notification acts directly on the condition variable. Each inline lock
has one zero identity word. Its first wait installs a unique nonzero
process number by compare and exchange. Before touching the grant,
WaitSet binds once to that number and returns false for another lock.
The library owns the error. Never recycle an exhausted number.
Process slots serialize publication and roll back abandoned reservations.
Published process roots remain live for detached readers. Only thread
and executor slots run retirement jobs, once in reverse publication order.
The executor holds slots only. Start and submit take a void job that
can fail. The handle of start reports the failure. A submitted job has
nobody left to tell, so its failure ends the process with its text. Only
jobs that need an executor get a fresh one. No executor passes between
threads. The library owns driving, monotonic timers and idle work.

Use native fences, wait, time, descriptors, host failure facts, opaque
values, raw addresses, scalar text and hashing only where the section 8
headers request them. Fault returns the native category number, code
and name from the cause. Common code constructs HostFailure. Message projects the owned text. Neither a
message parser nor a registry owns native identity.

## 4. Machine call ownership

Read Invocation.target at the call. BodyId, ExternalId, Callable and DispatchSlot use the ordinary call and adapter path. Only MachineTarget enters machineCall. Keep the exact selected signature, acknowledgement, failure site, executor and argument observations. Native machine arguments are Rust rows built from already prepared values. No proof instruction reaches this helper.

Use the closed kinds of `lang:storage`, `lang:cell` and `lang:atomic`. Keep the block allocator, alignment and element type across transfers. A block cannot end an outstanding completion obligation. Registration for each committed slot belongs to the raw author. Open consumes a cell without ending T. A cell that remains full propagates the selected end of T. A read of the enclosing value does not grant immutability of the cell contents. A live Inspect excludes writers and a live Access excludes all other accesses including callbacks and unwinding. Neither gives a thread proof. Each raw operation needs its own approval under [part 8](08-tests.md#safety-boundary).

### Closed ordering

`MemoryOrder` supplies Relaxed, Acquire, Release, AcqRel or SeqCst. Init has no order. Loads and comparison failure take only Relaxed, Acquire or SeqCst. Stores take only Relaxed, Release or SeqCst. Updates accept all five. Preserve both independent orders for strong comparison. If a native pair requires strengthening, use a success order at least as strong as the two supplied orders, without changing the failure order. Use AtomicBool, signed and unsigned atomics at 8, 16, 32 and 64 bits or AtomicPtr at the native address width. Preserve pointer provenance. Only integers admit FetchAdd. Require native support at the exact width before emission. No split accesses, plain reads after publication or extra observations.

### Examples of emitted operations

| Checked call | Rust after evaluating the arguments |
| --- | --- |
| `put(b,i,move(x))` then `take(b,i)` | Write one empty slot and move its initialized value out exactly once in `runtime/storage/machine.rs`. |
| `exclusive(cell)` | `cell.get_mut()` on the original cell. |
| `compareExchange<uint32,3,1>(w,a,b)` | `match w.compare_exchange(a,b,Ordering::AcqRel,Ordering::Acquire) { Ok(v) => v, Err(v) => v }` |
| `xs.resize(n,v)` | On growth invoke the selected instance on the saved fill reference for each new slot. A null id permits representation duplication. Commit each success before continuing. A failure leaves the grown prefix, ends the uncommitted temporary and follows the specified route. |
| `e.message` | `ErrorAction.Message` takes one read of Error and yields an owned text from the stored message. It has no failure edge and does not claim the error. |
| `replace(x, move(y))` | `std::mem::replace(x, y)` preserves the old view and the loans carried by both values. |

## 5. Storage safety

Only `runtime/storage/machine.rs` may contain these operations. Each block contains one primitive. Use the safest cost-equivalent standard operation and keep any additional diagnostic assertion out of release code. The author of each raw call in `unsafe(...)` proves the live ranges and rights on every path. The implementation proves allocation identity and checks the indicated ranges before using a pointer. No row permits another instruction elsewhere. Match each site in `test/architecture/approved.tsv` to its exact row here.

| Site | Only operation | Proof at the site |
| --- | --- | --- |
| Read | `assume_init_ref` | Check bounds and alignment. The raw author keeps the slot live and excludes mutation for the grant. |
| Edit | `assume_init_mut` | Check bounds and alignment. The raw author provides a live slot and exclusive grant. |
| Take | `assume_init` | Replace the live slot by uninit first with a safe move. Check bounds. The raw author proves the extracted value is live and aligned and no grant survives. Leave an empty slot without a second read or implicit drop. |
| Transfer | `copy_nonoverlapping` | Check both ranges by subtraction. The raw author gives distinct allocations, a live aligned source and an empty aligned destination. |
| Slide | `copy` | Check the two ranges of the same allocation. The raw author proves live source and empty destination outside the intersection. The source difference becomes empty. |
| Access | one mutable dereference of `get()` | The raw author excludes every competing access for the entire grant tied to this cell. |
| Inspect | one shared dereference of `get()` | The raw author excludes writers for the entire grant tied to this cell. Other readers may coexist. |

For an empty range or a slide with equal starts do no access. After a move the source outside the destination consists of holes. Allocate with the checked slice constructor, use the stored capacity and `MaybeUninit::write` for Put. End uses Take then an ordinary end. Use `new`, `into_inner` and `get_mut` for Enclose, Open and Exclusive. The storage helper exposes no raw pointer to the caller.

## Preserving a scalar suffix in a list update

Use the selected AppendRange install and its Event.giveTo. Keep the observed suffix once in the branch that evaluates it. Preserve the original list until all earlier preparations have succeeded. The precise store consumes the native growth permission. Follow [replacement of a prefix](02-values.md#replacement-of-a-prefix). Cover a returned slice followed by a conditional scalar, field update with spread and preparation failure.

### Clone and replacement operands

Carry the same caller-loan contract on a selected growth clone as on a
direct invocation. Restrict its unsafe access to the call on the retained
fill loan. The loan covers the call and the checked result origins.
Preserve every previous append on a later failure.

At ReplaceValue, keep the selected place, including evaluated indices,
and save the incoming value before activating the exclusive Rust reference.
For `replace(x, x + 4)` the addition reads the original x. A replacement
with a failing computation performs no write on failure.

When a shared interior read returns an optional payload loan, project the present payload in place
and keep absence unchanged. Copying the enclosing option would move a potentially noncopyable owner.
