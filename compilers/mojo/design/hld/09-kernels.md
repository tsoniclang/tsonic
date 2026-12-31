# 9. Kernel output

[The checked program](../../../shared/design/HLD.md#5-core-program) defines meaning. [The target interface](../../../shared/design/hld/writers.md) supplies target queries.

A local kernel function has the number of its device entry binding in its name. Mojo checks these names across all branches of the enclosing submit method.

Read `Selection.facts.kernels` and the domain demand from the single selection. Host and Device numbers belong to their respective domains.
Only a linked native package supplies a device. An application that does not
link such a package has no dependency on MAX. The module `gpu:core`
reexports the types from `@tsonic/simd`. A processor vector alone does
not require a device or a kernel launch.

## Files

| File | Responsibility |
| --- | --- |
| `src/selection/links.ts` | Validate demanded device bindings and native signatures. Use the same selected provider order as the host. |
| `src/emit/expressions/expression.ts`, `calls.ts` | Use Expression.kernel to select the exact host helper or submissions before handoff. |
| `src/emit/adapters/kernel.ts` | Emit the struct, capture encoding and submission. |
| `src/emit/routine.ts`, `src/emit/body.ts` | Emit the selected device routines using the ordinary value and control forms. |
| `src/emit/frame/link.ts` | Keep distinct bindings for host routines and device instances. |
| `test/reader/kernels.test.mjs` | Inspect emitted code, build and run a real launch on supported hardware. Include the provider’s alias rejection case `libs/packages/gpu/test/host/aliases.ts` in the hardware group. |

## Submission

Use the native module of the launch for its Kernel trait, Launch plan,
position type and note operation. Generate a concrete movable struct with
the values to be submitted. Its method is
`def submit(self, mut plan: Launch) raises`. The native operation takes
the concrete type as a compile-time argument. It owns the queue and grid.
The host builds the values in source order and gives them to the operation
at the position of the kernel input.

Follow the checks and polarity of KernelInstance at their operations. Emit branches only for feature uses under their enclosing guards. Do not query a second feature-selection service.
Use `plan.has(name)` to select the closed variant and `plan.require(name)`
for each of its requirements. Register source positions with
`plan.place(id, text)`. Use `plan.encode(value, mode)` on each encoded
leaf. Modes 1, 2 and 3 mean read, write and cells respectively. The plan
owns retention, alias checks and mapping host handles to device values.

For `gpu.each(n, at=>f(at.index))` retain the host owners required by the plan. Read Expression.kernel at the selected host occurrence. A Forward.number selects the exact host helper, also at a FunctionValue. A Submissions.launches entry names the launch of that formal in Call.inputs order. Null supplies no launch. Bind and prepare conversions before transfer. Apply checked accesses and alias checks at that launch.

A projection inherits the mode of an enclosing wrapper. A missing child
ends path matching for that branch. No sibling can supply its mode.
Rebuild a fixed array in index order with its projected element type.
The launch provider's `DeviceCapture` carries the projected bits of arrays
and unions in registers. Mojo closures require register-passable fields.
Their stored arrays and union payloads lack this trait. Unpack them by value
at entry, after all host handles have been replaced by views. A record
or closure environment containing such a field also needs the carrier.
Compute this property while forming the output type. Pack only at the
outer boundary so the ordinary field paths stay intact on the device.
Keep a scalar union intact through capture and access. Its arms need no
projection. Use the same typed tests and reads on both sides of the launch
([part 2A](02a-alternatives.md)).
For a union with projected arms, encode only the active payload. An optional keeps its conditional
payload. A tagged union keeps the usual tags and sizes its words for the
projected alternatives, without a host release or a host loan.
Ordinary plain values enter the closure by value. The closure captures
only these values, the grid and the note. It constructs the position from
the grid and note, checks active lanes for a padded launch, and calls the
device entry. A group launch with barriers must include the whole group.
The plan enqueues the concrete closure using the native closure API.

## Device routine

Bind a device instance to a separate function. It receives its position
as context, then its captures in launch order and its ordinary inputs. A call uses the selected binding directly. There is no loop of host
tasks, erased callback, allocation of a function table or native exception path. Use explicit failure branches below.
Use native named fields for the declared value type of the position.
For a native checked operation pass the registered origin id. Use the provider note and the next host wait as in the device kernels.

First run a kernel with a buffer and a scalar, and check four distinct
outputs. Also verify separate host use, selected features, alias rejection,
two captured functions, the file and line at a failed wait, and successful
reuse after the error. Record unavailable hardware separately.

A call of the device is no call of a native host function. The result of `has` and `fail` is written without asking the links for one, and it raises nothing on the host. A function value inside a device body is its environment, also without captures. The native call that takes it gets the struct of `combine.ts`. It has no number of a host dispatch. Shared accepts a call of the host inside a device body only where two tests of the device contradict each other. No device comes there, and the call is `abort()`.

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

Use Supply in host then device order. Descriptor-only uses need no device link. Retain independent host sites.

A demanded device arrow needs its capture layout for host submission. A capability or placement query alone needs no executable binding. For each selected device callback require the provider's native trait at its input position. Refuse a missing trait at the use before emission.

Preserve host capture lifetime through submission. Bind emitted variants by supplied instance and position. Device uses add no host dispatch.

Use SelectedKernels.hostNumber, hostInstance and deviceNumber directly. Host frames use the selected number from part 5. No target code numbers specializations.
A nested nullary function with captures by value and a type selected
from a parent type are forms of the Mojo tree. Their syntax belongs to
the printer. The backend never writes an unparsed source fragment.

| Files | Responsibility |
| --- | --- |
| `command/links.ts`, `reader/native.ts`, `build/target.d.ts` | Match launch parameters, view inputs and implicit positions |
| `src/selection/kernels.ts`, `names.ts`, `callables.ts`, `src/project/emission.ts` | Name device environments and bind supplied links |
| `src/tree/statement.ts`, `type.ts`, `src/printer/code.ts`, `types.ts` | Capturing definitions and associated types |
| `src/emit/types/arrow.ts`, `dispatch.ts`, `src/emit/module.ts` | Separate host dispatch from submission |
| `src/selection/frames.ts`, `src/emit/types/activation.ts`, `frames.ts`, `sequence.ts`, `typing.ts` | Host specialization of suspended bodies |
| `src/emit/operations/invoke.ts`, `src/emit/types/device.ts` | Device calls, positions and projected device forms |
| `src/emit/types/fixed.ts`, `src/emit/frame/bindings.ts`, `src/emit/values/constant.ts` | Concrete device environments and captures |

### Several host uses of one body

The number of a selected host names its writer. A number below the count of the bodies is the body itself, written as an ordinary function under its own name. Each further number is one more function of the same body with the kernels of its own call. The module of the body writes all of them.

A constant test in device code writes only the chosen arm, because the other one can use what the device does not have.

## Functions on the device

For a function-valued device capture, parameter or local, read the selected
`Binding.supplier.layout`. It identifies the concrete entry in
`SelectedKernels.environments`. A null supplier denotes ordinary data.
The receiver, argument and local use that fixed layout, without a host
callable wrapper, reference cell or host release. Invocation continues to
use the selected device routine. Never infer a supplier from the callable
type or from the number of captures.

For a function constructed inside device code use the selected
`Expression.deviceLayout`. Evaluate the written captures in order once,
including any nested fixed environments, and construct the corresponding
value directly. A fixed function has a recursive struct of captures or a single
false bit when empty. A launch visits these fields in
the same order as the shared list of capture leaves. It takes the
corresponding value from each actual host environment, including two
occurrences of the same function with different data. A call takes the fields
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

## Failed checks

Follow the device contract for device checks. A kernel has no failure exit. Record the first error with its source position and continue through every barrier. Deliver that error at the next host wait. Keep host launch and wait exits on their ordinary routes.

Test before forming an address. Evaluate each operand once in checked order. On a failed pure write omit only the store, retaining the effects of the value being written. On a failed read produce the specified zero of the requested type directly. Neither failure forms an address. Only a continuing call that needs a readable place may receive a private initialized home on failure. Initialize it to the specified zero, preserve its loan through the call and discard any changes. Never infer a zero from storage width or run a source initializer. Return a type without a defined zero and the program using it to core.

An invalid part or split yields empty spans. Report bounds as 1. For `dst[i]=a/b` a zero divisor records 2 and writes zero at a valid i. Guard signed overflow too. Use 3 for a literal failure, 4 for an invalid lane, 5 for other checked arithmetic and 6 for invalid float conversion. Failed numeric operations give zero.

| Files | Responsibility |
| --- | --- |
| `src/emit/adapters/checks.ts`, `src/emit/frame/kernel.ts`, `src/emit/expressions/places.ts` | Guard address formation and record the original site |
| `src/emit/operations/list.ts`, `src/emit/expressions/expression.ts`, `src/emit/statements/statement.ts` | Apply device checks at the selected points |
| `src/emit/adapters/numeric.ts`, `slice.ts`, `view.ts`, `src/emit/values/number.ts` | Checked results for numbers and slices, span construction and counts |
| `src/runtime/catalog.ts`, `numbers/number.mojo`, `collections/slice.mojo` | Nonraising checked calculations shared with host operations |

| Files | Responsibility |
| --- | --- |
| `reader/document.ts`, `src/selection/links.ts` | Identify the native trait of a device input |
| `src/emit/adapters/combine.ts` | Direct calls from native operations |
| `src/tree/item.ts`, `src/tree/expression.ts`, `src/printer/struct.ts`, `src/emit/frame/expression.ts` | Associated type declarations and member parameters |

## Selected device methods

**Device method calls.** Use the closed method body only on the
device. Read Invocation.device for the direct child in Device. Pass the device context, receiver and each written argument
once in order. Append the diagnostic site of the original method
call exactly when `devicePlace` requires it. No executable native
binding is needed for this wrapper. The helper's selected callbacks,
primitive leaves, features and barrier checks are those of the shared
device contract. Host calls retain their original route.

Assign a scratch identifier to each pair of original method site
and inner allocation site. An ordinary allocation has a distinct
absent method site. Repeated visits to a pair must reuse its number.
Keep the element and extent in the native specialization. A diagnostic
location is independent of scratch identity.

Compile the command with the matching JavaScript seed. Cover the
character boundaries, control flow, explicit input selection and
marker refusal. Compile device helpers and inspect their binding,
site arguments and distinct scratch specializations without running
on a graphics card. Exercise the installed modules available on the
matching library branch.
