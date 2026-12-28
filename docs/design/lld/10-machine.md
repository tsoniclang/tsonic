# Machine operations

[Shared writer contract](../../../../tsonic/spec/current/lld/program/writers.md)
and [machine actions](../../../../tsonic/spec/current/lld/program/checked-program.md#steps-of-built-in-calls)
define the inputs. Use the checked program from shared 329b9bdb1 for
storage, words, scalar operations, errors, lists, slices and replacement.
The driver reads the five fields of the shared 10cc2cb48 contract.

## Selection

Use the closed target, carrier at its type, operand count and word
element domain. Check the shared shape and word predicates before
selecting an instruction. Reject a raw address. The selection decides
whether a word can stay local. An unknown scope cannot justify a plain
load. Consume operands once in source order. A projection returns its
actual owner and previously evaluated key. No action dispatch, order
tag, type test or source lookup belongs to the generated program.

Read program.types.carrier(target.type) from the same table as the call.
A replacement can itself exchange a carrier. Dispatch it by the action
before deciding how to address the payload. Keep
driver and condition evidence typed. A missing reader fact cannot
satisfy an authored requirement by inventing residual text.

## Storage and interior fields

Use an array of slots for references and a typed array for an exactly
matching scalar. Keep occupancy separate from the stored value where
raw state is checked. In particular zero, null and undefined can be
live. Validate an entire transfer before moving its first item. Slide
within a block like memmove. Permit overlapping live source cells at
the destination, clear vacated references and preserve all other cells.
Take detaches before returning. End detaches before invoking the closed
element end once, even on failure. Free requires empty storage.

UnsafeCell and local Word have the representation of the payload in
their containing field. A standalone mutable place uses the normal
address convention. Enclosing and opening transfer the value. A
projection keeps the same base and key. Replace reads the previous
value once and installs the already evaluated incoming owner without
an end between them. Keep the old binding until its last checked use.
A narrowed view describes only the old value. For a field, list item,
interior access or block edit, keep both owner and key stable across
evaluation of the incoming value. A read loan to an interior cell or
local word still needs its address. Its contents may change. The cell
ends its payload unless opened. An implicit block end frees empty storage.

## Words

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
layout permits them. Table operations retain their own built-in calls.
Do not send scalar reads through the string method table. Text-producing
operations still use their checked string calls.

A character is a scalar number. Range faults carry the original site.
Reject a surrogate, a value above the Unicode maximum or a scalar that
does not fit the requested single unit. The error instructions use the
existing report installation and native conversion. Preserve host
identity and the single offer through rethrow.

## Application entry

Use selection.driver by id. Link the selected synchronous zero-input
start privately and run it once in place of main. Otherwise keep the
ordinary entry, awaiting a task result. A library gets no launcher.
The Node loop supplies the executor for the current agent. Never start
a second loop. Validate selected start, executor, uncaught, host and
claim identities before output. Each suspension call selects its own
external and installs the returned stop function. No suspension id
on the driver selects an overload.

## Fixture boundary

Compile the typed client with the pinned shared machine fixture once.
Exercise every closed action, bad order pairs, rejected shapes, actual
slot mutations, prefix failure, cleanup and identity. Run the selected
JavaScript bodies with the same runtime modules the linker supplies.
Report these results separately from compiling a source project.

## S6. Library ownership at the writer boundary

The [shared S6 ledger](../../../../tsonic/spec/current/lld/details/shared-build.md#s6-ownership-of-the-former-library-handlers)
governs these subjects throughout the writer, including the layouts,
loans, adapters, cleanup, runtime catalog and tests in earlier chapters.
Resolve each package declaration through its ordinary selected identity.
Its source determines the representation, calls and ends. An alias or
an unrelated class with the same name gets exactly the same treatment.

| Package responsibility | Remaining writer responsibility |
| --- | --- |
| Index and checked projection | Project the checked place. Keep integer subscripts and their bounds evidence. |
| Map, Set, entries, key identity, order and displaced values | Emit ordinary fields, calls, cursor bodies, loans and cleanup. Retain list and slice actions, Split and whole-place replacement. |
| Shared, Weak, guards, locks and Atomic | Emit the selected storage, interior, Word and order instructions. Preserve thread and suspension checks and the lifetime of ordinary owners. |
| Unknown and its tests | Emit the declared variants. Keep opaque external handles for native bindings. |
| Position and text receivers, conversion and parsing | Keep string values and operators, character iteration, scalar codes, interpolation with Join and its number formatting. |
| Patterns, matches and groups | Emit data and calls from the selected package. The shared compiler handles slash syntax and the configured factory. |

No private library shape, optimization by library name, release step,
runtime import, generated pattern reader or native test fixture may
supply a second implementation. Package behavior belongs to package
tests. Writer tests exercise retained instructions and ordinary source
declarations. Runtime dependencies of tasks and sequences remain until
the driver change. Application startup and the command have their own
separate contract.

For destructuring, read an ordinary list element once and coalesce
a missing element to absence. Packed lists still test the live count.
Keep only the runtime entry points generated code calls. Number
formatting uses the rounding module internally. Byte growth keeps
its capacity helper. Neither requires a direct writer binding.
Remove the wide byte transfers used only by packed library locks.
