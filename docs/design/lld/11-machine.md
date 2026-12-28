# 11. C# machine operations and selected services

Shared cut SA uses the public writer interface and parts 14, 24 and 26
at 26f1464ed. The only dispatch key is a typed MachineTarget. Feed it
the selected closed type, prepared operands in Taken order, source site,
result destination, and the selected end and clone where applicable.
Those operands are stable locals or already evaluated places. Changes
to backing or cleanup must never repeat user expressions. Validate
validMachineShape and validWord before laying out a call. The order
matrix comes from shared. An unsupported or missing selected answer
stops publication at that site.

The checked producers supply ScalarUnit and ErrorAction directly. The
ordinary call writer takes the former's input type and the latter's
result type, keeps the checked site and selects the reached helpers.
Use the same machine spelling for the fixture and source programs.
Error message reads remain ordinary reads. Keep existing paths only
for operations whose shared producer has yet to change. Do not infer
a missing selection or classify a package by name.

## 1. Managed storage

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
| Exclusive, Access, Inspect | Project the cell field by ref, ref or ref readonly respectively. Retain Loan.Field from the prepared owner for a kept grant. Access leaves other fields unchanged and makes no synchronization claim. |
| Open, implicit cell end | Exchange the field with default to empty it, transferring the value to the result or its selected end. Never run both. |
| ReplaceValue | Place.Exchange on the prepared ref and transferred value. Preserve the old representation including origins. Project a narrowed result through the checked view only after exchange. |

Normal execution relies on the checked raw author for occupancy.
Instrument violations in test builds. No user operation, copy hook,
allocation or potentially failing check separates the first and last
slot movement. End a wrapper's committed prefix by the ordinary checked
routes, preserving each successful insertion and continuing after a
failed end. Never translate a raw operation into completion of a finish
duty. No ref struct enters a heap field. Use the retained form of a
loan when the selected backing outlives a call.

## 2. Word

Word and Interior occupy their place inline. After publication use ref
to the actual writable carrier field, even under a language read grant.
Do not project through a defensive copy or cast an in argument. Use
the ordinary owner and captured coordinates for kept loans. Only a
standalone local that must be retained needs a holder. Movement before
publication is a transfer. No movement of a published carrier.

Init constructs a struct containing the selected integer field.
Boolean uses one byte, and a pointer with no managed origin uses nint.
Only a pointer with managed provenance has a dedicated lock. Its inline
struct protects the complete address and owner, comparing the selected
logical identity. No atomic operation extends a lifetime grant.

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
at the call. Use the checked replacement view on the old value after
exchange. A Through bound and a two-result Split stay separate.

| Action | Lowering |
| --- | --- |
| Len | Unsigned live count or array/span length. |
| Push, Insert | Add one owned value, or shift a suffix and install at the Through-checked position. |
| Append, AppendOwned | Reserve for length plus source plus remaining literal items before extending in order. Copy from a read view or transfer the prepared owned source, ending only its empty storage. |
| Pop, Remove | Test emptiness before Pop and return the selected absence or present arm. Remove checks the index before mutation. Clear the old tail. |
| Swap | Check first then second, including equal indices. Exchange representations without ending or cloning. |
| Reserve | Use wide addition of present length and additional count before asking for capacity once. |
| Clear, Resize shrink | Detach by publishing the reduced length. Clear and end the detached suffix in reverse order, continuing through failure. Propagate the last failure on FailedEnd. |
| Resize growth | Reserve first. Append the selected closed clone result once per iteration or representation-copy for null clone. Advance length after every commit. A failed clone owns its partial result cleanup. No fallible operation separates its return and commit. |
| Part, PartToChange | Use the existing whole or bounded projection. Check explicit order before limit. Preserve owner, offset and rights. Split retains its two destinations. |
| CharCode, Code8, Code16, FromCode | Use uint scalar identity. Check 7 bits, 16 bits or Unicode scalar membership before converting. Raise ConversionRange at the original site. |
| Error, NativeError | Construct ErrorValue from text or snapshot the actual exception once. Keep an existing Fault, its cause, site and one shared claim state. |

## 4. Driver and reader

Read exactly selection.driver. Start names the one synchronous wrapper
instance. Absent start enters the selected main directly. Library entry
uses the exported signature and caller executor. Resolve
uncaught, host and claim by their ExternalIds to the selected adapters.
A present slot has exactly one link, absent slots cause no discovery.
A suspension call uses its own external adapter and effects.needsExecutor.
The driver carries the closed executor type. Uncaught consumes
the pending failure. Host preserves the payload. Claim takes exclusive
access and can succeed once. Supply the same hidden executor only when
the closed effect or selection.needsExecutor(body) says so, including
zero-input calls and callbacks. A worker gets its own executor. The
package owns all pumping, shutdown and idle work.

Keep native condition evidence per subject and slot through comparison.
No fact means Unknown. A proved absence is None. An unsafe declaration
or RequiresUnsafe with no predicate is Required. Stated retains the
checked AboveMinimum or exact nonblank Residual. Never manufacture text
for missing evidence or publish an empty condition. Shared owns checking
the authored premise before reachability. On the S1 Answer transport omit a row for Unknown, send
nothing for None, required without text for Required and minimum or
text for Stated. Use the shared condition validator. A synthesized
direct-call diagnostic is never a reader fact. Preserve an explicit
condition for every non-whole subject, even when the whole operation
has a different condition.

Publish hidden storage by type argument position under shared part 14.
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

For native entry use effects.needsExecutor for the whole call. Read
rules.input(i).executor in call operand order, including the receiver.
A declared parameter position instead uses rules.parameter(i). A null
rule keeps the ordinary callback convention. Keep the current executor
for an ordinary callback that needs it. For receiver entry the native
enter call passes the evaluated receiver to the once-only body. Ignore
this hidden input only if the body has no demand. For fresh entry pass
the selected supplier unchanged. Shared has already wrapped a job
with executor demand in a closed launch call. Never wrap it again,
capture the submitting executor or call the program start as launch.
Rejection retains the submitter’s original cleanup. These rules are
independent of the bounded region tokens of part 6.

The S1 selection supplies the driver and executor demand. Use the
selected instance's BodyList position for body demand and the checked
external effect for native calls. An empty driver selects no additional
entry. A public target variant does not provide a carrier layout.
Use the published Carrier row when available. Never infer one from a
nominal type, a package, or a method name.

## 5. Removal at producer delivery

Paths below are relative to src unless stated. Retire each old path
when its producer switches. Keep unrelated operations in mixed files.

| Old file or part | Successor |
| --- | --- |
| Built-in list, slice and replacement dispatch | MachineTarget, printer/indexed.ts and the prepared place exchange. Retain Bound and Split |
| emit/operations/map.ts, runtime/collections/Map.cs, Entries.cs, TextKey.cs | Ordinary library lookup, cursor bodies and platform process seed |
| emit/values/shared.ts, runtime/sharing/Count.cs, Shared.cs | Ordinary ownership bodies, Block and UnsafeCell, package Allocation.cs |
| runtime/sharing/Mutex.cs, guard half of Bounded.cs, selection/bounded.ts guard handling | Package lock and condition bindings in Threads.cs, ordinary guard ends |
| printer/atomic.ts, atomic fields in tree/type.ts and tree/expression.ts | Word layout and printer/word.ts |
| emit/values/unknown.ts, runtime/storage/Managed.cs dynamic operations | Ordinary values and the interop handle |
| emit/values/pattern.ts, runtime/patterns/Pattern.cs, PatternCreate.cs, PatternData.cs, PatternIterator.cs, PatternMatches.cs, PatternRewrite.cs, PatternSearch.cs, PatternSets.cs, PatternSteps.cs, scripts/pattern-reader.mjs | Constant package data and ordinary pattern code |
| emit/values/text.ts library actions, runtime/text/Case.cs, Unicode.cs, Search.cs, Position.cs, Parse.cs, Parts.cs, Encoding.cs, runtime/numbers/NumberText.cs library parsing | Ordinary text methods and Text.cs platform unit access. Keep language formatting and scalar actions |
| selection/runtime/executor.ts, printer/runtime/executor.ts, runtime/async/Slots.cs, Alarm.cs, Events.cs, Loop.cs pump | Selected Driver, platform slots in Loop.cs and the common ets timer and driver |
| selection/runtime/endpoint.ts, printer/runtime/endpoint.ts, runtime/storage/Endpoint.cs | Io.cs and ordinary native bindings |
| runtime/sharing/Entry.cs job service and Uncaught.cs routing, selection/runtime/operations.ts and printer/runtime/operations.ts retired roles | Package job handoff, Driver.uncaught and ordinary calls |
| selection/runtime/reports.ts and printer/runtime/reports.ts payload services | Diagnostics.cs, selected host and claim adapters |
| printer/pointer.ts heap and slice provider operations | Pointers.cs and part 30 grants. Keep actual pointer operations isolated |
| runtime/catalog.ts and runtime/files.ts obsolete flags and file rows | Reached carrier support and ordinary package links |
| command/settings.ts broker and offer requests | Project driver roots and one selected driver |

Count objects per Rc, Arc, Mutex and atomic counter as well as elapsed time.
Use the paired costs of package gates §3 before retirement. Each moved
class needs its own median ratio at most 1.10 or explicit review of
the regression. Fixture results alone establish no speed claim.

## Platform service fixtures

The compiler owns the executable check of the platform assembly. Keep
Services.cs under test/runtime. Build it with the actual package sources
selected by TSONIC_LIBRARIES and the compiler's bounded callback types in
the existing runtime probe. This exercises internal joins and slot retirement
without adding test entry points or native test files to the package.

Hold four background workers in their first jobs. Queue more work and
release one worker to observe FIFO order and thread slot reuse without
an intermediate end. For shared part 9, fail both workers and the scope
body. Observe both joins and the first registered worker's failure after
all three bodies end.

## S6. Package declarations in the C# writer

This is the library cut of §5. It replaces the special forms for these
types in parts 1 through 6. Use the selected declaration identity and
ordinary fields, calls, loops, ends and exports, including for aliases.
A name alone gives no rights to a special representation.

| Package declaration | C# output that remains |
| --- | --- |
| Index, Map, Set, Entry and cursors | Checked uint32 subscripts, list and slice actions, Split, whole-place replacement and ordinary iteration |
| Shared, Weak, Mutex, guard and Atomic | Block, UnsafeCell, Word operations, static order and fence, ordinary owners, job claims and signed native functions |
| Unknown | Ordinary variants and separately declared CLR handles |
| Position and text methods | String storage, operators, scalar iteration and codes, Join, numeric formatting and error messages |
| RegExp, Match and groups | Constants and calls of the ordinary factory selected by the shared compiler |

Remove the corresponding type, publication, loan, release, binding and
printer branches, runtime catalog rows and private fixtures. Keep the
signed package files, the runtime parts used by those files and the
independent executor and error services. A class named like a package
type is subject to the ordinary class rules. Algorithm tests belong to
the packages. Writer fixtures exercise the retained operations.
