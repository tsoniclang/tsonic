# 10. Machine instructions and the native boundary

This section implements the [shared writer contract](https://github.com/tsoniclang/tsonic/blob/e617eca3a/spec/current/lld/program/writers.md),
part 26 and the platform inventory in library surface section 8.
Read program.types.carrier(id) for both the closed type and the machine
target. Use the returned kind and element for representation and operations.
The fixture interns its types in the same shared table and uses the same
query. Neither a class name nor a method name
selects an instruction. A Call owns its ordered arguments, result and
failure edge. Read its MachineTarget once. Check the shared shape and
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
and get_mut. Access and Inspect borrow the pointer from get for change
and reading respectively. Only these raw calls rely on the caller's
exclusion proof. No dynamic borrow state is added.

Word lies inline as the standard atomic matching the closed integer,
boolean or address. Init constructs it. Load, Store, Exchange, strong
CompareExchange and FetchAdd use load, store, swap, compare_exchange
and fetch_add. Write each shared order as a static Ordering. Both
compare outcomes give the observed word. Addition wraps. The shared
matrix excludes illegal widths, operations and order pairs.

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
and the result type on ErrorAction. Use the ordinary MachineTarget call
path for source and fixture calls. CharCode widens a scalar. Code8 and
Code16 require one encoded unit,
bounded by 127 and 65535. FromCode rejects non-scalars. Use the checked
conversion edge. Error constructs a language failure and NativeError
keeps the original host cause. ReplaceValue uses mem::replace on the
whole place, returns the old view and never ends either input.

## 2. Selection and evidence

Selection.driver supplies the only reached identities. Enter start
directly when present. It is a synchronous void wrapper. Otherwise enter
the synchronous main. A library exposes its exported signatures and
takes the caller executor. Resolve uncaught, host and claim by
their external ids to report an unobserved
failure, keep the original cause and consume an offer once respectively.
Supply the hidden executor according to selection.needsExecutor on the
body index, needsExecutorValue on a callable type, needsExecutorRequirement
on a requirement id, needsExecutorRelease on a closed end type and the
closed external effect, including zero arguments. Use driver.executor
for the described executor type. Read effects.needsExecutor for either
suspension overload. The external id does not select the hidden input.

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
the walk. Work entries keep only the existing address, cursor and typed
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
Only the described receiver callback of Executor.enter substitutes its
receiver, once, synchronously on this thread. A fresh job already
contains its selected wrapper. Transfer it without capturing the caller.

Append the executor after source parameters on a selected library export,
including in its manifest. Do not start another loop there. At a
function value boundary the callable type determines which arguments
enter the adapter. The selected supplier determines which arguments
leave it. An adapter for a synchronous supplier can therefore ignore a
final executor argument without changing the supplier signature.
The source argument count stays exact. The same rule applies to a
captured body and to forwarding between callable types. Until the
shared cut, selections without a driver type keep the existing ABI.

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
The executor holds slots only. Start and submit take a void job. Only
jobs that need an executor get a fresh one. No executor passes between
threads. The library owns driving, monotonic timers and idle work.

Use native fences, wait, time, descriptors, host failure facts, opaque
values, raw addresses, scalar text and hashing only where the section 8
headers request them. Fault returns the native category number, code
and name from the cause. Common code constructs HostFailure. Error.message stays intrinsic. Neither a
message parser nor a registry owns native identity.

## 4. Necessity and removal at the shared cut

| Present owner | Successor and reason |
| --- | --- |
| src/layout/layout.ts owners and src/emit/types/typing.ts shared resource cases | Explicit Rc and Arc library classes own the choice. |
| src/emit/frame/choices.ts and source.ts presence and walk facts, src/emit/operations/call.ts observer | Library bodies own membership and position walks. Keep general use and loan facts. |
| Built-in list, slice and whole replacement dispatch | Machine actions consume checked inputs. Keep Bound, Split and slice borrowing in list.ts and placement of checked prefix steps in prefix.ts. |
| src/emit/operations/map.ts and src/emit/values/pattern.ts | Library collections and pattern bodies own these operations. |
| src/emit/values/shared.ts and text.ts intrinsic cases | Allocation and text library methods own these decisions. Preserve general shared steps and scalar literals. |
| src/emit/adapters/runtime.ts and src/selection/report.ts role cases | Ordinary described external calls plus reached driver ids. |
| src/project/emission.ts driverOf, src/project/start.ts legacy launch modes and src/layout/layout.ts needsLoop propagation | Shared driver and executor selection own reachability. |
| runtime/sharing/shared.rs, count.rs, mutex.rs, atomic.rs and scope.rs | Library owners, platform allocation and threads, and inline Word. |
| runtime/collections/map.rs and list.rs legacy total reserve | Library collections and additional reserve in the machine action. |
| runtime/async/start.rs, pool.rs and turns.rs driver policy | Common driver, executor and native job primitives. |

Keep each existing route until shared produces its replacement. Remove
only the superseded responsibilities in mixed files. The SA gate exercises
the closed fixtures and their malformed neighbors. The 1.10 cost gate
belongs to the later class move with real producers.

## S6. Library types and machine operations

Shared build S6 replaces the special forms in parts 2 through 6. A
package class uses its checked fields, variants, calls, loops, loans
and release plan. Apply this rule to aliases and exports too. The
following table replaces the corresponding entries above.

| Library responsibility | Rust writer responsibility |
| --- | --- |
| Map, Set, Entry, Find, cursors and Index | Ordinary types, checked uint32 offsets, list and slice actions, Split and whole-place replacement |
| Shared, Weak, Mutex, Guard and Atomic | Block, UnsafeCell, Word actions, static order, fence, ordinary drops and signed native calls |
| Unknown | Normal variants and ordinary calls |
| Position, string methods and properties | String storage and constants, comparisons, Join, character iteration, scalar codes, numeric formatting and Error |
| RegExp, Match and groups | Ordinary calls to the factory selected by shared |

Remove the corresponding representation, observation, call, loan,
release, constant, export and runtime cases together. No writer test
selects the old forms. Retain the independent task, worker, sequence,
failure and native services and all runtime dependencies named by
signed native files. List order remains a runtime check.
