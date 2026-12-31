# Machine operations

[Shared writer contract](../../../shared/design/hld/writers.md)
and [machine actions](../../../shared/design/lld/core/operations/machine.ts)
define the inputs. Use [public contracts](../../../shared/test/cases/public-contracts.test.mjs)
for operand, access and lifetime contracts. The shared checker publishes
one `MachineTarget` with a typed action and closed type. Only `ReplaceValue` carries a view. Only resize carries its clone. Read each order on the atomic action that owns it.

## Selection

Shared validates the operation and carrier shape. Select an instruction from the closed target, carrier kind and element domain. Refuse unsupported representations at the use. Reject a raw address. The selection decides
whether a word can stay local. An unknown scope cannot justify a plain
load. Consume operands once in source order. A projection returns its
actual owner and previously evaluated key. No action dispatch, order
tag, type test or source lookup belongs to the generated program.

`emit/expressions/instruction.ts` maps actions that require a runtime call to
their helper after layout selection. Do not request a helper for a local
initial value, an interior address, a length, a slice descriptor, the
code of a character or a whole-place replacement. List removal writes
a bounds check and a splice for ordinary arrays. Only packed removal
needs a helper. The slice writer owns swap and range checks.
`emit/expressions/machine.ts` takes the selected action and prepared operands,
executes the instruction and delivers the result. Dispatch on action before
asking `program.types.carrier(target.type)` for a carrier. Whole-place
exchange can itself have a carrier as payload. `emit/values/word.ts` selects
the typed array. Reject an absent required fact before writing output.

## Storage and interior fields

For `lang:storage` check extent and capacity before allocating. Zero capacity is valid. Use an array of slots for references and a typed array for an exactly
matching scalar. Keep occupancy separate from the stored value where
raw state is checked. In particular zero, null and undefined can be
live. Validate an entire transfer before moving its first item. Slide
within a block like memmove. Permit overlapping live source cells at
the destination, clear vacated references and preserve all other cells.
Transfer between allocations moves live cells to empty cells. Equal offsets within one block or zero length do nothing. Use subtraction for range checks. Neither transfer nor slide calls hooks or fails between moves. Take detaches before returning. End detaches before invoking the closed
element end once, even on failure. Free requires empty storage.

The `lang:cell` UnsafeCell and a local Word have the representation of the payload in
their containing field. A standalone mutable place uses the normal
address convention. Enclosing and opening transfer the value. A
projection keeps the same base and key. Replace reads the previous
value once into a name of its own, also where the place is a local, because
the store that follows changes that local. It installs the already evaluated
incoming owner without an end between them. Keep the old binding until its last checked use.
Exclusive projects a mutable cell. Access and Inspect rely on the caller’s exclusion proof for a change or a read. None grants thread permission. A narrowed view describes only the old value. For a field, list item,
interior access or block edit, keep both owner and key stable across
evaluation of the incoming value. A read loan to an interior cell or
local word still needs its address. Its contents may change. The cell
ends its payload unless opened. An implicit block end frees empty storage.

## Words

`lang:atomic` uses a `Word` at a stable address. Read `MemoryOrder` from
each supplied order field. `OrderArgument` has already been resolved by
the checker. Word elements are boolean or signed or unsigned integers
of 8, 16, 32 or 64 bits on JavaScript. Init has neither order. Load and the failure
of CompareExchange permit Relaxed, Acquire and SeqCst. Store permits
Relaxed, Release and SeqCst. Exchange, CompareExchange success and
integer FetchAdd also permit AcqRel and all the other orders. Compare
by value and never fail spuriously. Check the failure order independently.

Store shared words in a shared typed array of the selected integer
width. Boolean uses one byte. Use Atomics for every shared access.
Sequentially consistent operations strengthen all admitted order pairs.
Use one update instruction returning the prior value. A local update
saves that value and wraps arithmetic at the selected signedness and
width. Preserve BigInt at 64 bits. Refuse unsupported cross-agent
storage before generating a module. Use shared storage for Word in a
worker profile unless locality is established. Check both order codes
with the shared predicates, including all fifteen valid compare pairs.
An unresolved order cannot reach output. Emit no order arguments.

## Lists, slices, characters and errors

Keep the existing array, packed byte and slice layouts. Respect the
live extent of a packed list. Additional capacity means length plus
the argument. Append takes inputs in order, transfers or copies the
source as directed, and keeps extra room where capacity is explicit.
Use the existing resize and cut helpers. The supplied clone is a
closed call, and successful growth stays visible after failure. Detach
a removed suffix before ending it backwards. Preserve the last failure.
Give a slice its original data and adjusted start. Keep Split separate.
Select prefix reuse, fixed literal fills and mutation facts from the
same checked actions. Keep direct array operations where the selected
layout permits them. `Split` writes two destinations. `ReplaceValue` swaps the prepared input
with the whole place and its carried origins. It cannot fail or end an
element. `Resize` has an optional selected clone id. A missing clone
on growth denotes a representation copy. Give each committed element
its own release duty immediately.

A character is a scalar number. Range faults carry the operation name.
Reject a surrogate, a value above the Unicode maximum or a scalar that
does not fit the requested single unit. `ErrorAction.Error` constructs an Error from the owned message.
`NativeError` captures host identity and the supplied payload once. `Message`
reads one Error and returns owned immutable text without a failure edge.
Preserve the same claim through a rethrow.

## Application entry

Read `program.driverRoots` and the one reached `selection.driver`. The shared
checker admits a private driver module exactly when a `launch` input exists.
Only an application can have a `start` calling that launch with main. Validate `start`
as a synchronous closed function taking no inputs and returning void.
Import it privately and call it once when present. A synchronous application
without driver work calls main directly. A library keeps each selected export
and receives the caller executor. Never infer a start from a task result.

Check `executor` against the closed receiver type and each selected
`host` and `claim` id against its external link. Only the
supplied ids have these duties. [Part 5](05-tasks-and-threads.md#10-threads)
gives the hidden argument and fresh-job conventions.

## Fixture boundary

Compile the typed client with the pinned shared machine fixture once.
Validate every closed action. Exercise direct instructions through emitted
programs and linked operations through their selected helpers. Check
bad order pairs, rejected shapes, actual
slot mutations, prefix failure, cleanup and identity. Run the selected
JavaScript bodies with the same runtime modules the linker supplies.
Report these results separately from compiling a source project.

## Package boundary

Exercise an ordinary package and an unrelated class with the same public
name. Both follow the selected bodies. For destructuring an ordinary list
read an element once and convert a missing position to absence. Packed
lists use the live count. Include only the runtime exports reached by
the emitted code and their transitive imports.
