# 9. Kernel output

A local kernel function has the number of its device entry binding in its name. Mojo checks these names across all branches of the enclosing submit method.

The [shared program](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/25-kernels.md)
supplies the selected calls, ordered captures, accesses, checks and features.
Only a linked native package supplies a device. An application that does not
link such a package has no dependency on MAX. The module `gpu:core`
reexports the types from `@tsonic/simd`. A processor vector alone does
not require a device or a kernel launch.

## Files

| File | Responsibility |
| --- | --- |
| `src/selection/native.ts` | Link the launch to its provider, without selecting device calls. |
| `src/emit/operations/call.ts`, `closure.ts` | Substitute a concrete launch value for the kernel argument. |
| `src/emit/adapters/kernel.ts` | Emit the struct, capture encoding and submission. |
| `src/emit/routine.ts`, `src/emit/body.ts` | Emit the selected device routines using the ordinary value and control forms. |
| `src/emit/frame/link.ts` | Keep distinct bindings for host routines and device instances. |
| `test/kernels.test.mjs` | Inspect emitted code, build and run a real launch on supported hardware. |

## Submission

Use the native module of the launch for its Kernel trait, Launch plan,
position type and note operation. Generate a concrete movable struct with
the values to be submitted. Its method is
`def submit(self, mut plan: Launch) raises`. The native operation takes
the concrete type as a compile-time argument. It owns the queue and grid.
The host builds the values in source order and gives them to the operation
at the position of the kernel input.

Ask the shared kernel plan for the next enabled question under the current answers. A nested feature that is never tested in this branch needs no variant.
Use `plan.has(name)` to select the closed variant and `plan.require(name)`
for each of its requirements. Register source positions with
`plan.place(id, text)`. Use `plan.encode(value, mode)` on each encoded
leaf. Modes 1, 2 and 3 mean read, write and cells respectively. The plan
owns retention, alias checks and mapping host handles to device values.

A projection inherits the mode of an enclosing wrapper. A missing child
ends path matching for that branch. No sibling can supply its mode.
Rebuild a fixed array in index order with its projected element type.
The launch provider's `DeviceCapture` carries the projected bits of arrays
and unions in registers. Mojo closures require register-passable fields.
Their stored array and union words lack this trait. Unpack them by value
at entry, after all host handles have been replaced by views. A record
or closure environment containing such a field also needs the carrier.
Compute this property while forming the output type. Pack only at the
outer boundary so the ordinary field paths stay intact on the device.
Encode only the active payload of a union. An optional keeps its conditional
payload. A tagged union keeps the usual tags and sizes its words for the
projected alternatives, without a host release or a host loan.
Ordinary plain values enter the closure by value. The closure captures
only these values, the grid and the note. It constructs the position from
the grid and note, checks active lanes for a padded launch, and calls the
device entry. A group launch with barriers must include the whole group.
The plan enqueues the concrete closure using the native closure API.

## Device routine

Bind a device instance to a separate function. It receives its position
as context, then its captures in declaration order and its ordinary inputs. A call uses the selected binding directly. There is no loop of host
tasks, erased callback, allocation of a function table or raising path.
Use native named fields for the declared value type of the position.
For a checked native call append the unsigned 32-bit place after the
written inputs. For an explicit check emit a guard before an invalid
access or division and call `noted(at, code, place)` on failure. Leave
the result zero or omit the store, then continue. No device code aborts.
The provider returns the recorded failure at the next wait.

First run a kernel with a buffer and a scalar, and check four distinct
outputs. Also verify separate host use, selected features, alias rejection,
two captured functions, the file and line at a failed wait, and successful
reuse after the error. Record unavailable hardware separately.

## Linking and host uses

The command compares a kernel parameter with an inferred native type
parameter bounded by the provider's Kernel trait. It has no callback
adapter. A device operation with a place has one extra UInt32 input.
Tests of a feature and explicit failures are compiler operations and do
not look up a native method. An encoded native value names its device
representation by DeviceType. A native operation on a wrapper receives
the encoded field, with the same type arguments. Check those arguments
against the documented native generic and the concrete projection at
the call. Keep all other bindings and checks of part 6.

Only this target adds the device instances' native uses to the links.
A closure that is only a kernel still has its environment and its release
on the host. It has no dispatch entry for a call. Bind specialized host
calls by the shared instance number. Within each emitted host module
the tree holds the corresponding submissions and device routines.
Start each variant with the entry and give a name to a routine when
a selected call needs it. A call in a discarded arm adds no routine.

Every specialization of an ordinary function or closure has its own
host binding. If it suspends, its frame and step have the same selection.
The loop and sequence dispatch use distinct frame numbers for these
variants. Only a direct call can choose a specialized host, including
a call through a known function value. Its environment is still required
for release. No unspecialized copy is added to a function table.
A nested nullary function with captures by value and a type selected
from a parent type are forms of the Mojo tree. Their syntax belongs to
the printer. The backend never writes an unparsed source fragment.

| Files | Responsibility |
| --- | --- |
| `command/links.ts`, `libraries/native.ts`, `compiler/target.d.ts` | Match launch parameters, view inputs and implicit positions |
| `src/selection/kernels.ts`, `names.ts`, `callables.ts`, `src/project/emission.ts` | Select names, environments and required native links for a device target |
| `src/tree/statement.ts`, `type.ts`, `src/printer/code.ts`, `types.ts` | Capturing definitions and associated types |
| `src/emit/types/arrow.ts`, `dispatch.ts`, `src/emit/module.ts` | Separate host dispatch from submission |
| `src/selection/frames.ts`, `src/emit/types/activation.ts`, `frames.ts`, `sequence.ts`, `typing.ts` | Host specialization of suspended bodies |
| `src/emit/adapters/device.ts`, `src/emit/types/device.ts` | Device calls, positions and projected device forms |
| `src/emit/types/fixed.ts`, `src/emit/slots/incoming.ts`, `operand.ts`, `src/emit/values/constant.ts` | Concrete environments for function slots |

## Functions on the device

Use the fixed function in the shared instance for the type of each
function slot. Its value is a struct of its captures, recursively, or
a single false bit when there are none. A launch visits these fields in
the same order as the shared list of capture leaves. It takes the
corresponding value from each actual host environment, including two
occurrences of the same function with different data. A closure built on
the device constructs the same value directly. A call takes the fields
of its callee once and passes them to the selected routine. Only the
host uses a pointer to find a closure environment.

## Native operations on the device

A native operation which calls a function during the operation takes
an inferred type parameter bounded by a trait of the provider. Resolve
the trait by the path of the documented parameter. Keep the bound on
the selected input, separate from host adapters. The generated struct
implements the trait, sets its associated T to the closed result type,
and holds the position and environment. Its call method passes these
and the written parameters to the selected device routine. The tree
represents the associated type explicitly. The printer writes it.

For an operation with role shared, supply the element type, constant
extent and unique source site as parameters to the method. A dynamic
allocation through an ordinary input needs no such parameters.

## Continuing after a failed check

Emit the comparison at the verified bound operation when
`Bound.check(test)` requires it. An acknowledged element in an ordinary
build needs neither a comparison nor a fallback place. Keep checks on
every other access, including a nested subscript in the index. Record a failed
check there, before evaluating the next operation. Save the comparison
by device instance and operation position. When forming a place, use the bound
of the element step to select storage. Form the address of the real
element only in the valid branch. On the other branch the place is a
local zero of the element type, including for a loan or a later write.
A statically valid element needs neither a comparison nor local storage.

Evaluate integer operands once, in order. On a zero divisor record code 2.
In checked signed division also guard the smallest integer divided by
negative one. On failure the result stays zero. The valid branch uses
the same nonraising arithmetic as a proved operation on the host.
For other failing arithmetic or integer narrowing record code 5.
For a failed conversion from floating point to a whole number use 6. Invalid
parts and splits produce empty spans and record bounds code 1.

| Files | Responsibility |
| --- | --- |
| `src/emit/adapters/checks.ts`, `src/emit/frame/kernel.ts`, `src/emit/values/place.ts` | Check, remember and select a valid place, guard integer division |
| `src/emit/operations/list.ts`, `compute.ts`, `parts.ts` | Apply device guards at the verified operation |
| `src/emit/adapters/numeric.ts`, `slice.ts`, `view.ts`, `src/emit/values/number.ts` | Checked results for numbers and slices, span construction and counts |
| `src/runtime/catalog.ts`, `numbers/number.mojo`, `collections/slice.mojo` | Nonraising checked calculations shared with host operations |

| Files | Responsibility |
| --- | --- |
| `libraries/document.ts`, `src/selection/links.ts` | Identify the native trait of a device input |
| `src/emit/adapters/combine.ts` | Direct calls from native operations |
| `src/tree/item.ts`, `src/tree/expression.ts`, `src/printer/struct.ts`, `src/emit/frame/expression.ts` | Associated type declarations and member parameters |
