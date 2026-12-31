# 11. C# machine operations and selected services

Use the [writer interface](../../../shared/design/hld/writers.md)
and [public contracts](../../../shared/test/cases/public-contracts.test.mjs).
Dispatch an intrinsic only through `MachineTarget`. Feed it
the selected closed type, prepared operands in input order, source site,
result destination, and the selected end and clone where applicable.
Those operands are stable locals or already evaluated places. Changes
to backing or cleanup must never repeat user expressions. Shared validates
call shapes, atomic elements and order pairs once before publication.
C# checks whether the selected representation can implement the operation
and refuses an unsupported representation at the demand site.

Read `Invocation.target` on the selected call expression. `writeCall`
visits callee, receiver and inputs before `handoff`. `invoke` delegates
a machine target to `emitMachine` with the prepared values and the
invocation event. Use its check and its own failure departure. Dispatch by
action before requesting a carrier. Compare payload-free actions and
carrier kinds with their named constants.
Use `layout/carrier.ts` for Storage, Interior and Atomic, `selection/machine.ts`
for the closed C# instruction and `printer/machine/machine.ts` for its spelling,
`printer/indexed.ts` for list and slice actions and `printer/machine/word.ts` for
atomic instructions. Read the old view on ReplaceValue, the selected
clone on Resize and the orders on the individual atomic action. Selection
and emission store only C# operations, physical types and local method
numbers on the tree. Printer and runtime selection read that tree.
Executable operands contain no type or order arguments. Use the same
translation for source and fixture input.

## 1. Managed storage

Use `lang:storage` Block and `lang:cell` UnsafeCell with the managed
backing in `runtime/storage/Block.cs` and `Interior.cs`.
The element is the actual closed C# representation, including a record
with loans, a reference, an empty struct or an element with cleanup.
Slots hold the representation and independently own its live state.
Only a checked handoff transfers a duty. Zero bytes of user payload
do not make a slot a hole.

| Operation | C# form |
| --- | --- |
| Block, Allocate | A unique managed block with a fixed T[] and optional test occupancy bits. Check the length before allocation. The CLR array allocator owns the element stride, alignment, size product and lifetime. Reject an unrepresentable allocation through the platform limit. |
| Capacity | Unsigned array length. Read no element. |
| Put | Assign into the empty slot, then commit occupancy. |
| Read, Edit | Return ref readonly or ref to the array element. For kept backing store the block and index once in Loan.Index. |
| Take | Save the element, clear the slot including all references and remove occupancy, return the saved value. |
| End | Take first. Call the selected end on the detached value under the checked failure edge. Omit a silent end, never the removal. |
| Transfer | Check distinct owners and subtraction-based ranges. Validate both intervals before changing either one. Span.CopyTo then clear the source. |
| Slide | Validate the source and only the uncovered destination. Copy with memmove semantics. Clear just the uncovered source prefix or suffix. Equal offsets and empty ranges make no changes. |
| Free, implicit end | Retire empty storage. Test builds reject live slots and use after retirement. No walk that invents an element end. |
| UnsafeCell, Enclose | Inline Interior<T> struct with one initialized field in its containing object, array or local. |
| Exclusive, Access, Inspect | Project the cell field by ref, ref or ref readonly respectively. Use the same field projection as a stored field, including UnionLoan for a tagged read and Loan.Field from the prepared owner for a kept grant. Access leaves other fields unchanged and makes no synchronization claim. |
| Open, implicit cell end | Exchange the field with default to empty it, transferring the value to the result or its selected end. Never run both. |

Normal execution relies on the checked raw author for occupancy.
Instrument violations in test builds. No user operation, copy hook,
allocation or potentially failing check separates the first and last
slot movement. End a wrapper's committed prefix by the ordinary checked
routes, preserving each successful insertion and continuing after a
failed end. Never translate a raw operation into completion of a finish
duty. No ref struct enters a heap field. Use the retained form of a
loan when the selected backing outlives a call.

## 2. Word

`lang:atomic` supplies `Word`. Read each `MemoryOrder` after static
`OrderArgument` resolution. Validate both orders against the public contract
§6. Init has neither order. Load and comparison failure admit Relaxed,
Acquire and SeqCst. Store admits Relaxed, Release and SeqCst. Exchange,
integer FetchAdd and comparison success admit all five including AcqRel.
Each of the fifteen success and failure pairs is independently valid.
Prepare the receiver, expected and desired in written order before the
CLR comparand reversal. A mismatch returns the actual value unchanged.

Use `runtime/storage/Word.cs` for boolean, signed and unsigned 8, 16,
32 and 64 bit elements and a supported native pointer.
Word and Interior occupy their place inline. After publication use ref
to the actual writable carrier field, even under a language read grant.
Do not project through a defensive copy or cast an in argument. Use
the ordinary owner and captured coordinates for kept loans. Only a
standalone local that must be retained needs a holder. Movement before
publication is a transfer. No movement of a published carrier.

Init constructs a struct containing the selected integer field.
Boolean uses one byte, and a pointer with no managed origin uses nint.
Refuse an atomic pointer at its first selected use if its representation
requires a managed owner. The CLR cannot atomically compare and update
both fields. Never insert a lock or discard provenance. No atomic
operation extends a lifetime grant.

| Action | Integer instruction |
| --- | --- |
| Load | Volatile.Read for relaxed or acquire, Interlocked.CompareExchange with equal zero comparands for sequential |
| Store | Volatile.Write for relaxed or release, Interlocked.Exchange for sequential |
| Exchange | Interlocked.Exchange returns the previous value |
| CompareExchange | Interlocked.CompareExchange with desired then expected, after preparing expected first |
| FetchAdd | Interlocked.Add and unchecked subtraction at 32 and 64 bits. At 8 and 16 bits use a width-correct compare-exchange loop with unchecked narrowing. Reuse a failed observation. |

Order arguments have no runtime representation. Stronger ordering is
permitted. There is no plain access after publication or second load
to recover an old value. The same indivisible access applies to every
alias. No integer conversion of a managed pointer or its origin.

## 3. Indexed storage, scalar and error actions

Use the existing selected ListBlock, CLR list, array, fixed value,
Slice and span representations of parts 1a and 2. The selected group
must admit every operation required of it. CLR lists admit neither
observable element ends nor loans of a slot. Carry the checked list or
slice action through storage selection to the indexed printer. Retain
the existing transfer, optional arm and discarded result decisions
at the call. Replace returns the entire previous value in its declared storage type.
The checked view describes the old value only. Preserve its tag until a
checked projection reads the payload. A Through bound and a two-result Split stay separate.

| member | source | usual C# | when | other form | reason |
|---|---|---|---|---|---|
| Len | `xs.count` | `(uint)xs.Length` | array or span | live count of the selected list or slice | capacity is not length |
| Push | `xs.add(v)` | `xs.Add(v)` | ordinary list | reserve, store and publish one element | do not publish a hole |
| Insert | `xs.insert(i, v)` | `xs.Insert(i,v)` | proved through bound and value access | `items.InsertChecked(i,v,site)` | validate i<=count before moving the suffix. Preserve a language bounds fault. |
| Append | `[...xs]` | `xs.AddRange(source)` | plain compatible range | reserve including remaining literal items, then copy in order | keep all completed elements and retire any pending copy on failure |
| AppendOwned | `[...move(xs)]` | `xs.AddRange(source)` | plain range and dead source | reserve including remaining literal items and move the live range | end only empty storage |
| Pop | `xs.pop()` | `if(xs.Count>0){v=xs[xs.Count-1];xs.RemoveAt(xs.Count-1);}` | ordinary list. Else assign null. | `v=xs.TakeLastOrNull()` | return the owner without ending it. Empty returns absence, distinct from zero. |
| Remove | `xs.remove(i)` | `var v=xs[i]; xs.RemoveAt(i)` | bounds established and actual element moves | `var v=xs.TakeAt(i,site)` | fail before shifting. Vacate the last live cell without another end. |
| Swap | `xs.exchange(i, j)` | `(xs[i],xs[j])=(xs[j],xs[i])` | saved indices, both checks already passed | `Check(i); Check(j); Swap(ref a[i],ref a[j])` | an invalid i wins over invalid j. Equal indices still check and preserve the element. |
| Clear | `xs.clear()` | `xs.Clear()` | no visible element end | `var tail=xs.DetachAll(); EndReverse(tail)` | count becomes zero before a hook sees it. Remaining ends run even on failure. |
| Reserve | `xs.reserve(n)` | `xs.EnsureCapacity(total)` | total is checked live length plus n | grow the managed backing | an additional count cannot wrap |
| Resize | `xs.resize(n,v)` | `xs.RemoveRange(n,xs.Count-n)` | shrink with no end | detach and drain the suffix backwards, or reserve first then call the selected clone per new slot, using representation copy if absent | keep each committed slot live on failure with no fallible operation between return and commit |
| Part | `xs.slice(i, j)` | `a.AsSpan(i,j-i)` | local read range after ordered checks | `a.AsMemory(i,j-i)` | a saved read range cannot store a span across await |
| PartToChange | `const s: mut<Slice<int32>> = xs.slice(i, j)` | `Span<T> part=a.AsSpan(i,j-i)` | exclusive call or local interval | `Memory<T> part=a.AsMemory(i,j-i)` | kept mutation must reach the original array, never ToArray |
| ReplaceValue | `replace(x, y)` | `var old=x; x=y` | stable local with evaluated RHS | `var old=Replace(ref place,y)` | select a computed place once and return its old owner without running finish |

| Action | Lowering |
| --- | --- |
| CharCode, Code8, Code16, FromCode | Use uint scalar identity. Check 7 bits, 16 bits or Unicode scalar membership before converting. Raise ConversionRange at the original site. |
| Error, NativeError | Construct ErrorValue from text or snapshot the actual exception once. Keep an existing Fault, its cause, site and one shared claim state. |
| Message | Target type Error. Read one ErrorValue. Return an owned immutable range without consuming the error or taking a failure edge. |

## 4. Driver and reader

The project supplies `program.driverRoots` by declaration id. A private
module exists exactly when a `launch` input exists. It contains plain
and fresh and, for an application, a synchronous zero-input void start
calling the selected launch overload with main. Entry selection and
adapter selection consume only the reached `selection.facts.driver` identities. Start names the reached wrapper instance. Absent start enters the selected main directly. Library entry
uses the exported signature and caller executor. Resolve
host and claim by their ExternalIds to the selected adapters.
A present slot has exactly one link, absent slots cause no discovery.
Compare RuntimeRole identities in adapter selection. Carry the chosen CLR
operation on the adapter and use the shared key only in external text.
A suspension call uses its own external adapter and effects.needsExecutor.
The driver carries the closed executor type. The selected package handles
uncaught failures through its frame. Host preserves the payload. Claim takes exclusive
access and can succeed once. Supply the same hidden executor only when
the closed effect or the selected executor input says so, including
zero-input calls and callbacks. A worker gets its own executor. The
package owns all pumping, shutdown and idle work.

Keep each native requires fact on Item by subject and slot. Pass it once
through Answer.requires. Shared alone constructs and validates evidence.
No fact means Unknown. A proved absence is None. An unsafe declaration
or RequiresUnsafe with no predicate is Required. Stated retains the
checked AboveMinimum or exact nonblank Residual. Never manufacture text
for missing evidence or publish an empty condition. Shared owns checking
the authored premise before reachability. On the Answer transport omit a row for Unknown, send
nothing for None, required without text for Required and minimum or
text for Stated. Use the shared condition validator. A synthesized
direct-call diagnostic is never a reader fact. Preserve an explicit
condition for every non-whole subject, even when the whole operation
has a different condition.

Publish hidden storage by type argument position under the external contract.
The CLR array wrapper stores its elements. For an opaque CLR definition
without a more precise contract, conservatively include every generic
position as stored. This keeps the content obligations of each argument
even when the reader sees no fields. Keep the more specific authored
storage rules for described classes. Use absent only with proof that the
representation holds no such content. Method parameters have no class
storage edge.

A result under way keeps a pending edge through delivery or disposal.
Use the task conversion of part 6 for direct results. For a completion
source, inspect the public instance result property even when its
getter was not selected for a call. Mark the class positions occurring
in that property's task payload as pending. Use the actual signature,
including nested arguments. A static factory, indexed lookup, method
parameter or void completion supplies no such edge. Neither a name
resembling a job nor a list of completion classes establishes this
contract. For other delivery protocols the author must describe the
pending positions. Storage facts grant neither Send nor Sync.

[Part 5a](05a-executor-boundary.md) specifies hidden arguments and job
preparation. `reader/conditions.ts` carries condition evidence to the
reader. Preserve identity even when two methods share an ABI.

## 5. Package boundary

Imported methods, classes, cursors, structural fields and constants use
ordinary checked bodies. Keep carrier operations distinct from package
calls even when the caller and method share the same spelling.
Compare package programs under [paired costs](../../../shared/design/hld/packages.md#moving-an-operation-to-a-library).
Record allocations, object counts and elapsed time. Require a median
ratio of at most 1.10 for each moved class or explicit review of the
regression. Fixture results alone establish no speed claim.

## Platform service fixtures

The compiler owns the executable check of the platform assembly. Keep
Services.cs under test/runtime. Build it with the actual package sources
selected by TSONIC_LIBRARIES and the compiler's bounded callback types in
the existing runtime probe. This exercises internal joins and slot retirement
without adding test entry points or native test files to the package.

Hold four background workers in their first jobs. Queue more work and
release one worker to observe FIFO order and thread slot reuse without
an intermediate end. For the concurrency contract, fail both workers and the scope
body. Observe both joins and the first registered worker's failure after
all three bodies end.
