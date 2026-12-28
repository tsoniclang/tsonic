# 25. Kernels

A kernel is a function passed to an operation that prepares it for a device.
The same checks apply wherever the kernel input resolves. JavaScript can
build the host program without starting a kernel. See [Target support](#target-support).

## Files

| File | Owns | Leaves to others |
| --- | --- | --- |
| `src/source/facts.ts`, `external.ts` | statements of a provider and the checked rules | names and implementation of libraries |
| `bootstrap/sources.mjs` (module list), `bootstrap/statements.mjs`, `command/project/rules.ts` | reading the same fields from a native description | checking the signature |
| `src/signatures/headers/applied.ts`, `src/core/storage/layout.ts`, `src/program/types/layouts.ts` | preserve the checked device facts on applications and class layouts | inferring facts from a native name |
| `src/signatures/inputs/external.ts`, `types/categories.ts` | application of the facts to operations and types | use of the function at a call |
| `src/core/bodies/inputs.ts` | the place behind a read of its root slot, separate from reads of element indices | interpreting a device field |
| `src/core/bodies/fillers.ts` | whether an input or capture stays unchanged at a use | selecting the static function |
| program/rows/kernels | closed device instances and launches | choice of an output language |
| `signatures/relations/form`, `signatures/contracts/completed` | compare method and helper signatures and store the resolved declaration | choosing a device routine |
| `program/applications/demand`, `program/types/declarations` | request and publish the closed implementation | inspecting its device calls |
| program/assembly/kernels | preparation after verification and before publication | parsing or lowering a second body |
| program/assembly/functions | binding a function and its captures at a call | target dispatch |
| program/assembly/device | admissible forms, access and required features at a use | the capabilities of the installed hardware |
| program/rows/kernel-checks | checked device literals and choices, launch guards, required features and uses of captured storage | checking the source |
| program/assembly/features | type and operation requirements and the guards under which a device needs them | runtime availability |
| program/assembly/storage | the captured source of a device access through parameters and field projections | checking two runtime handles for aliasing |
| program/assembly/uniformity | value and control dependencies of barriers through calls and loops | runtime synchronization |
| `src/program/targets/selection/demand.ts` | roots needed by host output | discovering device calls again |
| `src/diagnostics/codes.ts`, `command/output/messages.ts` | numbers and explanations | deciding which uses are allowed |

## From the call to its body

> **Proposed extension.** A program record field in an outside class depends on the proposed field rule in [part 14](14-descriptions.md).

A source declaration with `runtime: "gpu.launch"` has three read inputs and a void result. Use a local identity handle for the queue. The grid holds group and thread triples of unsigned 32-bit coordinates. The last input is a nonescaping synchronous function of one read position and void result, with the kernel facts below. Require the program thread, possible entry failure, no reentry and no residual condition. Check physical limits again before submission.

The position has role `gpu.at`. It is a device value with implicit copy and no host constructor. Its ordered readonly fields are the uint32 index, global, group and thread triples, the same grid type and a wave value with uint32 fields `lane`, `size` and `index`. The group, grid and wave size are uniform. Check the actual types and fields after all headers are available. Preserve the role independently of the local type name.

Keep the concrete kernel, encoder, submission and first-error record inside the checked launch. Derive capture modes from the verified plan. Validate device identity, overlap and room capacity before enqueue. Submit exactly once for each nonempty launch. Never expose the device-only views, forge a position or accept a capture mode from source.

A native input with `"calls": ["during", "repeated"]` and
`"accepts": "kernel"` takes a synchronous function with one position value
and no result. The operation can retain encoded copies after it returns.
It cannot retain the function or a loan. No callback failure is forwarded.
Reject inconsistent facts with EXTERNAL02. An ordinary input keeps the rules
of [part 14](14-descriptions.md).

A native operation that can run on the device states `"device": true`.
It must explicitly state `"fails": false`. Missing or contradictory
facts and a role with the wrong signature give EXTERNAL02 at the
declaration. The roles `has` and `fail` take one string and give boolean
and void respectively. A static allocation is a method with no value
arguments and two parameters, the element type and a comptime uint32
extent. A storage access has at least one data argument. An atomic method
uses the first element type of its receiver. An optional `deviceRole` identifies a test of a feature
(`has`), a literal error (`fail`), synchronization of the group (`barrier`),
a separate static allocation at each source site (`shared`), an atomic operation on the selected element type (`atomic` or `atomicBits`), or access through the first data argument (`read`, `write`, `cells`).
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
A public entry has no caller-supplied static bindings. Check it with the
empty environment even if a call inside the program supplies a known function.

A device instance key consists of the closed body id (hence the instance key
with all type, value and quotation arguments, or the closure of that instance)
and the ordered bindings of static functions. The instance has its own
identity in the device table. The answers to device tests in force select
a variant at launch. They do not duplicate the checked body or its instance. The CPU
instance of that same body never has the extra position input or device checks.
Intern the key before visiting calls. A call edge names the operation and the
selected instance. Keep the site of the caller when following an edge.

A launch is keyed by the host instance (body and static bindings), operation
and receiver-inclusive input position. It records
the native input, the entry device instance, capture sources in order, their
types and access, the reachable device instances and features for each
selected branch. An error site is the origin of the reached operation in
its verified body. The body and operation rows
are shared with verification. Host reach excludes a function used only by a
launch. A separate ordinary use still contributes its host reach.

Record each device question with the guard under which it runs. To close a
variant, choose the first enabled unanswered question and specialize on both
answers. A repeated name uses its existing answer. A masked question creates
no choice. Charge depth and work during publication, and one specialization
instance for each closed variant that depends on an answer. Targets use the
same selection over the same rows.

## Device method bodies

A library can implement a device method in ordinary source while retaining
the outside declaration, checked receiver layout, role and place at the
call. Give the **declaration** the fact `deviceBody` with the name of one
module function in scope there. It can be a named import under a local
alias. The function has a body and carries no description. For example,
for `Wave.from<T>(value: T, lane: uint32): T` with `devicePlace`, the
function takes `(wave: Wave, value: T, lane: uint32, site: uint32)` and
returns `T`, with the same bounds on `T`. Neither the method name nor
the class name selects code.

* At signature completion, resolve the name through ordinary value
  bindings. Require one synchronous free function with the same method
  type parameters and bounds, receiver as its first input, the same
  remaining inputs in order and the same value result. Preserve passing
  modes. Only `devicePlace` adds a final read of a `uint32`. This is the
  caller's device diagnostic site. It is uniform. The contract is for
  device value methods. Feature tests, literal failure, allocation and
  storage primitives retain their own semantics. An absent or ambiguous
  definition, incompatible role or signature is EXTERNAL02 even when unused.
* Retain the declaration identity with the checked headers. Demand the
  ordinary body with the method's actual arguments as part of closing
  the external application. Publish its instance in `External.deviceBody`.
  The unmodified call supplies the original role, feature, receiver,
  arguments and origin. A host call remains an external call.
* On the device use the ordinary direct edge at `(operation, 0)` of
  `KernelInstance.calls`. Bind static function arguments in the callee,
  exactly as for a source call. Only a native primitive has separate
  callback edges. Follow the body for reachability, features, storage,
  execution demand and uniformity. Check a barrier role at the original
  call as well as synchronization inside the body. The original inputs
  are evaluated once, in order, before the optional site. The writer
  supplies this site and uses the selected instance, without name lookup.
* Specialize the helper and its ordinary descendants by the original
  method call site as well as body and static bindings. `KernelInstance.methodSite`
  is the source origin for scratch allocation in that context. A native
  shared allocation keeps its own site within that context. Separate
  calls to the method cannot alias one scratch area just because they
  use the same helper. Repeated visits to a site with the same bindings
  reuse its instance.

## Published tables

`Program.kernels` contains separate `hosts` and `devices` lists. A
`KernelInstance` names its body by the number in `BodyList` and the list
of static bindings in force. Its `calls` maps (operation, 0) to a position
in the same table. At a native device operation that invokes a function
during the call, (operation, input + 1) selects the device instance of
that argument. The same keys in the instance's `functions` select the
fixed function of a call through a value or of a function input. At a
closure build the second key is zero and selects the function being built.
The instance's `values` maps (slot, 0) to the same fixed identity through
whole transfers. The device layout can therefore name the concrete data
of a function even in a local variable or a borrowed parameter.
An operation can take several functions. All such paths contribute checks
and required features, including access through captured values. A device operation cannot keep an input function to call later.
An explicit `later` on that input gives EXTERNAL02 at the parameter,
with the operation as the related place.
A native operation can invoke a supplied function a different number of
times on each thread. Treat entry into that function as varying and report
the native call as the cause when it would reach a barrier. Trace each
captured value of a local device function back to the operation that
built it before following the caller's storage path.

The function table holds the closed body of each
`FixedFunction` and, for a closure, the body and operation of its build.
A binding maps a formal or capture slot to a function and links to the
remaining bindings. Zero denotes the empty environment. A `KernelLaunch`
names its host instance, operation, input, function, device entry and list
of reached device instances. Record each device once in the order of the
first checked visit from this launch, entry first. A path requiring opposite
answers to one feature query cannot reach a device or demand an operation.
The launch plan records each external call by device instance and operation
if at least one checked visit reaches it under consistent feature tests.
Use the actual visits of the device checker for both answers. Ordinary
body reach alone cannot distinguish these paths.

Its ordered `KernelCapture` rows identify
the producing function and capture position, source slot, type and site.
The existing verified body supplies all values. No runtime address or
target-specific handle is part of a key.

## Values and actions

Copy values at the call. A read loan can supply a value at submission.
The encoder reads it then. Neither the loan nor a mutable access is captured. Numbers, booleans, allowed native values, fixed
arrays and plain fields and alternatives of these travel by value. A static
function contributes its environment recursively. KERNEL01 points at a
capture containing a loan, text, a growable collection, a shared owner, a value with
a hook, an interface value or another value without a device representation.
A local loan of device storage may be used within its verified lifetime.

| Verified form | Device action |
| --- | --- |
| Move, Copy, Borrow, Write, Pin, Unpin | Use ordered accesses, checked replacements and held destinations. Test a required bound before addressing the element as in [part 28](target-access/28-access.md). Never move a host loan into the launch. |
| Arithmetic, Unary, Compare, Not, Convert, Test, Bound | Use the closed value type. A failing bound or integer division records the site. [Part 28](target-access/28-access.md) governs emission of a bound. |
| Begin, Complete, ArrayBuild, ArrayFill, Widen, Unpack, UnpackList, Split | Use the fixed layout. Refuse a heap layout or text operation with KERNEL02. |
| ClosureBuild, callable constant, ValueTarget | Bind a static identity and its environment. KERNEL03 if it is unknown. |
| Call of an instance | Select its device instance and pass the position value. |
| Call of an external | Require the device fact and apply the stated role, otherwise KERNEL02. |
| BuiltInTarget | Allow scalar and fixed storage operations. Allocation, host state and synchronization of host threads give KERNEL02. |
| Scope, Choose, Loop, Leave with return, break or continue | Preserve order, branches and the verified destination. |
| Advance with Element | Use the index and extent fixed at entry for an admitted array or slice. On exhaustion take the `end` block before addressing an element. Preserve the current position through the round. |
| InterfaceBuild, SlotTarget, Find, Join, Protect, throw, Start, Background, Await, Yield, Advance with Entry, Scalar or Produce | KERNEL02 at the first forbidden operation, related to the call that reaches it. |
| An unresolved template form | Publication error. The device walk takes only a closed body. |

A feature test takes a constant name. Treat its result as a static choice
when preparing each variant. Visit only the selected arm for its output and
requirements. A launch asks the provider for the answers and checks required
features before creating any work. Number formats and native feature
requirements come from the operations in the selected variant. The host
never substitutes an approximation.

A checked read outside storage or an integer division by zero records the
first error and produces zero. A checked write outside storage records the
error and skips the store. The element step names its bound operation within
the body. Preserve the link when renumbering a closed body. An implicit
proof, as in a loop over elements, needs no bound operation. The result of
the check stays available to later uses of the same projected place. On
failure, lend zeroed local storage and discard changes to it. An invalid
part gives an empty slice. A failed numeric conversion gives zero. A literal error records its message. No thread
stops at the error. Leave out checks which are proved or explicitly unchecked.
The next wait reports the first error with its source file and line. A later
run can use the device again.

KERNEL04 rejects a barrier that threads in a group can reach differently.
KERNEL05 rejects an ordinary read together with a write or cell access to the
same captured storage. Multiple cell accesses are ordered by the operations
the program uses. The launch checks aliases of distinct names. KERNEL06
requires a constant for a feature test or a literal error.

## Checking the closed instances

The check runs after static calls are selected. It traverses reached operations
of the verified bodies. The same body, with different function inputs, can
have different callees. Use the instance's call table at every such edge.
Charge the work to publication. Report a bad capture at its use and an
operation at its origin with the calls that reached it.

An operation with `deviceRole` of `uniform` promises equal results on all
threads in a group when its inputs are equal. On a readonly field of a device
type that role promises equality of the field within the group. This covers
the group position, grid dimensions and wave size. A thread position, lane,
load from device storage or unclassified native result may vary. The
`barrier` role includes group operations. A direct `unsafe` acknowledgement
of a barrier permits that one synchronization in divergent control. It does
not waive other checks or change the requirements on a called body.

A constant text for `has` or `fail` is part of the checked operation.
A test and its negation keep their meaning across a transfer of the value.
A launch records the distinct tests. A requirement carries the conjunction
of enclosing test outcomes, including those around calls. The empty guard
always applies. An inconsistent guard contributes nothing. An operation
on a device type requires the feature of that type. Both 64-bit integer
types require `int64`. The types `float16`, `bfloat16` and `float64`
require the feature of the same name. Other numeric types need no feature
by themselves.

The first receiver type argument of an `atomic` or `atomicBits` operation
must be int32, uint32, int64 or uint64. The role `atomic` also accepts
float32. Other elements give KERNEL02 at the reached call. Both roles need
atomic64 for 64-bit integers. A floating-point atomic needs atomicFloat.
Ordinary cell loads and stores have neither role.

Trace a storage input back through whole transfers, parameters, captures
and projections. A fixed-array position contributes its index. A dynamic
index contributes every possible element of that array. A union contributes
the type of the selected arm. Paths are relative to their container, so
fields, indices and arms need no separate number space. A use records the capture, the field path, the mode,
the site and its feature guard. An ordinary read conflicts with any write
or access through cells on the same path under compatible guards. Two paths
whose handles may coincide need a launch check.

Resolve these paths after visiting the called bodies, so a call can supply
every reachable return of its helper. Walk backwards from each storage
input through assignments, projected fields, parameters and captures.
Combine the guard of the use with the guard of each contributing write or
return and discard contradictory paths. Visit each combination of body
visit, slot, field path and guard once per input. Charge the work of
looking for writes and returns to publication. Follow every incoming
call of a recursive instance until no new source remains. For a variable
assigned more than once, count all its possible values regardless of
statement order. Use distinct constants to keep unrelated accesses separate.

A choice such as `at.read(at.index === 0 ? left : right)` keeps both buffers.
The same holds when the choice is in a helper. A dynamic room used by
`at.shared(room)` has the cells role and needs space in the variants that use
it. The static form has its own extent. When a storage input has no known
origin, give KERNEL02 at the input, with the enclosing calls. For example,
`at.read(make())` is refused if `make` is a native device operation that
returns a handle with no connection to a capture. Pass the buffer into the
kernel through a capture, or choose between captured buffers there.

## Barriers

Track which inputs of a device function can affect a result or a decision
to synchronize. A primitive expression depends on its operands. A transfer
from a place depends on its base and on every selected element index. A
write under a varying choice can vary even when it writes a constant.
For `Advance` with `Element`, exhaustion depends on the extent. An array's
extent is fixed by its type even if its elements vary. A slice can vary in
length. Its exhaustion can change how often the group reaches a barrier.
A slice counts as varying as a whole when its data varies, even with
constant endpoints. Iterate over the array itself in that case.
A choice affects both arms. Control rejoins after the choice unless a path
can leave it early. A return can exclude later operations of that invocation.
A continue can exclude the rest of that loop body. A break or return can
also change the number of visits to a barrier inside the loop.

Follow the taken values at a call to the inputs of the selected instance.
A helper containing a barrier also requires the call to be reached by the
whole group. Propagate the effects of loops and calls until no additional
dependency follows. Each visit has separate slots, operation entries,
decisions and a result in one graph. A repeated call on the same path
links back to the active visit. A marked slot can make a decision vary.
A marked decision can exclude threads from part of the body. Keep the
barrier and the condition that excludes a thread for KERNEL04. Where a
native callback has no such condition, give its call as the cause and
continue the trace at its caller. Each call site appears once. A varying
argument that does not affect control is permitted, as in a reduction.

## Target support

The GPU package declares Mojo and JavaScript as its targets. Both use
the shared kernel checks. Mojo emits device code and runs it on supported
Linux hardware. JavaScript emits the host program and omits device code.
The JavaScript provider returns `null` from `Gpu.first()` and an empty
list from `Gpu.all()` after the caller awaits the result.

C# and Rust reject an import from the GPU package during library
resolution. The application must select a source file without that
import to build for either target. No target substitutes CPU execution
for a kernel.

## Tests

Exercise a named entry, nested closures, two wrappers passing different
functions, one function used by the CPU and the device, fixed aggregates,
the two outcomes of a feature test and an unavailable required feature.
Check each refusal with its position and caller, including the same operation
through a helper, conflicting uses of one name and divergence before a
barrier. Run the shared cases on JavaScript and Mojo. Verify empty device
discovery on JavaScript and the import refusal on C# and Rust. On Mojo,
check launch, capture by value, checked errors, synchronization and reuse.
