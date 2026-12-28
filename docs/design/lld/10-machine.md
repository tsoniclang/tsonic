# Machine operations

[Shared writer contract](../../../../tsonic/spec/current/lld/program/writers.md)
and [machine actions](../../../../tsonic/spec/current/lld/program/checked-program.md#steps-of-built-in-calls)
define the inputs. This chapter covers MachineTarget. Existing source
calls, ordinary class fields and driver roots retain their own paths.

## Selection

Use the closed target, carrier at its type, operand count and word
element domain. Check the shared shape and word predicates before
selecting an instruction. Reject a raw address. The selection decides
whether a word can stay local. An unknown scope cannot justify a plain
load. Consume operands once in source order. A projection returns its
actual owner and previously evaluated key. No action dispatch, order
tag, type test or source lookup belongs to the generated program.

The typed fixtures supply carrier rows until the public type query
is delivered. Keep fixture type identities out of the writer. Keep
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
an end between them.

## Words

Store shared words in a shared typed array of the selected integer
width. Boolean uses one byte. Use Atomics for every shared access.
Sequentially consistent operations strengthen all admitted order pairs.
Use one update instruction returning the prior value. A local update
saves that value and wraps arithmetic at the selected signedness and
width. Preserve BigInt at 64 bits. Refuse unsupported cross-agent
storage before generating a module.

## Lists, slices, characters and errors

Keep the existing array, packed byte and slice layouts. Respect the
live extent of a packed list. Additional capacity means length plus
the argument. Append takes inputs in order, transfers or copies the
source as directed, and keeps extra room where capacity is explicit.
Use the existing resize and cut helpers. The supplied clone is a
closed call, and successful growth stays visible after failure. Detach
a removed suffix before ending it backwards. Preserve the last failure.
Give a slice its original data and adjusted start. Keep Split separate.

A character is a scalar number. Range faults carry the original site.
Reject a surrogate, a value above the Unicode maximum or a scalar that
does not fit the requested single unit. The error instructions use the
existing report installation and native conversion. Preserve host
identity and the single offer through rethrow.

## Fixture boundary

Compile the typed client with the pinned shared machine fixture once.
Exercise every closed action, bad order pairs, rejected shapes, actual
slot mutations, prefix failure, cleanup and identity. Run the selected
JavaScript bodies with the same runtime modules the linker supplies.
Report these results separately from compiling a source project.
