# 25. Kernels

A kernel is a function passed to an operation that prepares it for a device.
The same source has the same checks on every target. A target without a device
can build the host program. It cannot start the kernel.

## Files

| File | Owns | Leaves to others |
| --- | --- | --- |
| `src/source/facts.ts`, `external.ts` | statements of a provider and the checked rules | names and implementation of libraries |
| `bootstrap/sources.mjs` (module list), `bootstrap/statements.mjs`, `command/project/rules.ts` | reading the same fields from a native description | checking the signature |
| `src/signatures/headers/applied.ts`, `src/core/storage/layout.ts`, `src/program/types/layouts.ts` | preserve the checked device facts on applications and class layouts | inferring facts from a native name |
| `src/signatures/inputs/external.ts`, `types/categories.ts` | application of the facts to operations and types | use of the function at a call |
| `src/program/rows/kernels.ts`, `program.ts` | closed device instances and launches | choice of an output language |
| `src/program/assembly/kernels.ts` | preparation after verification and before publication | parsing or lowering a second body |
| `src/program/assembly/functions.ts` | binding a function and its captures at a call | target dispatch |
| `src/program/assembly/device.ts` | admissible forms, access and required features at a use | the capabilities of the installed hardware |
| `src/program/targets/reach.ts` | roots needed by host output | discovering device calls again |
| `src/diagnostics/codes.ts`, `command/output/messages.ts` | numbers and explanations | deciding which uses are allowed |

## From the call to its body

A native input with `"calls": ["during", "repeated"]` and
`"accepts": "kernel"` takes a synchronous function with one position value
and no result. The operation can retain encoded copies after it returns.
It cannot retain the function or a loan. No callback failure is forwarded.
Reject inconsistent facts with EXTERNAL02. An ordinary input keeps the rules
of [part 14](14-descriptions.md).

A native operation that can run on the device states `"device": true`.
It cannot raise there. An optional `deviceRole` identifies a test of a feature
(`has`), a literal error (`fail`), synchronization of the group (`barrier`),
a separate static allocation at each source site (`shared`), an atomic operation on the selected element type (`atomic`), or access through the first data argument (`read`, `write`, `cells`).
`devicePlace` requests the site of an operation that checks its inputs.
`deviceFeature` names a feature required by a native call or the use of a native type. A native type
marked `device` has a device representation. With `encoded` its host
representation needs encoding at launch. Names of modules, functions and
classes do not determine any of these facts.

`prepareKernels` takes the verified program and returns its launches or
reports the offending use. There is no work on bodies if there is no kernel
input. Follow the reached operations of each body. Trace each function input
back through the unique whole transfers to a function constant, closure build
or input. A closure carries its defining body and the captures in build order.
For a forwarded input propagate the demand back to the caller, also across
more than one call. Only demanded function inputs are static. For example in
`map(a, f) -> each(n, at => f(a, at))` the caller of map supplies the identity
of f. The environment of f supplies values, never a function pointer. Two calls
with the same function and different numbers share code and pass different
values. A choice of function that depends on runtime data gives KERNEL03.

A device instance key consists of the closed body id (hence the instance key
with all type, value and quotation arguments, or the closure of that instance),
the ordered bindings of static functions and the answers to device tests in
force. A device instance has its own identity in the device table. The CPU
instance of that same body never has the extra position input or device checks.
Intern the key before visiting calls. A call edge names the operation and the
selected instance. Keep the site of the caller when following an edge.

A launch is keyed by the host body, operation and static bindings. It records
the native input, the entry device instance, capture sources in order, their
types and access, the reachable device instances, the sites that can report
an error, and features for each selected branch. The body and operation rows
are shared with verification. Host reach excludes a function used only by a
launch. A separate ordinary use still contributes its host reach.

## Published tables

`Program.kernels` contains separate `hosts` and `devices` lists. A
`KernelInstance` names its body by the number in `BodyList` and the list
of static bindings in force. Its `calls` maps (operation, 0) to a position
in the same table. The function table holds the closed body of each
`FixedFunction` and, for a closure, the body and operation of its build.
A binding maps a formal or capture slot to a function and links to the
remaining bindings. Zero denotes the empty environment. A `KernelLaunch`
names its host instance, operation, input, function, device entry and list
of reached device instances. Its ordered `KernelCapture` rows identify
the producing function and capture position, source slot, type and site.
The existing verified body supplies all values. No runtime address or
target-specific handle is part of a key.

## Values and actions

Copy values at the call. Numbers, booleans, allowed native values, fixed
arrays and plain fields and alternatives of these travel by value. A static
function contributes its environment recursively. KERNEL01 points at a
capture of a loan, text, a growable collection, a shared owner, a value with
a hook, an interface value or another value without a device representation.
A local loan of device storage may be used within its verified lifetime.

| Verified form | Device action |
| --- | --- |
| Move, Copy, Borrow, Write, Pin, Unpin | Keep verified order and places. Check an element before addressing it. Never move a host loan into the launch. |
| Arithmetic, Unary, Compare, Not, Convert, Test, Bound | Use the closed value type. A failing bound or integer division records the site. |
| Begin, Complete, ArrayBuild, ArrayFill, Widen, Unpack, UnpackList, Split | Use the fixed layout. Refuse a heap layout or text operation with KERNEL02. |
| ClosureBuild, callable constant, ValueTarget | Bind a static identity and its environment. KERNEL03 if it is unknown. |
| Call of an instance | Select its device instance and pass the position value. |
| Call of an external | Require the device fact and apply the stated role, otherwise KERNEL02. |
| BuiltInTarget | Allow scalar and fixed storage operations. Allocation, host state and synchronization of host threads give KERNEL02. |
| Scope, Choose, Loop, Leave with return, break or continue | Preserve order, branches and the verified destination. |
| InterfaceBuild, SlotTarget, Find, Join, Protect, throw, Start, Background, Await, Yield, Advance | KERNEL02 at the first forbidden operation, related to the call that reaches it. |
| Quoted, OpenCompute, open target | Already eliminated by closing the program. Their presence is a compiler error. |

A feature test takes a constant name. Treat its result as a static choice
when preparing each variant. Visit only the selected arm for its output and
requirements. A launch asks the provider for the answers and checks required
features before creating any work. Number formats and native feature
requirements come from the operations in the selected variant. The host
never substitutes an approximation.

A checked read outside storage or an integer division by zero records the
first error and produces zero. A checked write outside storage records the
error and skips the store. A literal error records its message. No thread
stops at the error. Leave out checks which are proved or explicitly unchecked.
The next wait reports the first error with its source file and line. A later
run can use the device again.

KERNEL04 rejects a barrier that threads in a group can reach differently.
KERNEL05 rejects an ordinary read together with a write or cell access to the
same captured storage. Multiple cell accesses are ordered by the operations
the program uses. The launch checks aliases of distinct names. KERNEL06
requires a constant for a feature test or a literal error.

## Tests

Exercise a named entry, nested closures, two wrappers passing different
functions, one function used by the CPU and the device, fixed aggregates,
the two outcomes of a feature test and an unavailable required feature.
Check each refusal with its position and caller, including the same operation
through a helper, conflicting uses of one name and divergence before a
barrier. Run the shared cases on both commands. The native target checks
launch, capture by value, checked errors, synchronization and reuse.
