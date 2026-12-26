# 9. Kernels

## 1. Status and boundary

C# is a planned consumer of shared part 25. The first proposed provider
is a native [WebGPU](https://www.w3.org/TR/webgpu/) library with a C ABI
called from C# and [WGSL](https://www.w3.org/TR/WGSL/) compute shaders.
It permits a native application on both planned hosts without a runtime
compiler for managed code. Choice of provider, exact ABI, licensing and
hardware coverage remain open. There is no C# device result yet. The
first implementation of the common contract runs on Mojo.

The shared compiler publishes all device legality and instance decisions.
The backend writes device code for those instances and launch adapters for
the host. The package owns discovery, buffers, queue and pipeline operations,
feature answers and calls to the driver. No target recognizes a module or
operation by spelling. The shader files in §2 describe responsibility for
this proposal. If Rust selects WGSL too, share the shader tree, printing,
validation and common translations in one optional Tsonic component.
Keep provider bindings, SDK packaging and host emission here. Do not
introduce WGSL types or provider names into the shared Core. No graphics dependency for an application without
a device link. CPU vector and math calls are ordinary host calls.

## 2. Files

| Folder | Files and responsibility |
| --- | --- |
| `src/device/` | `selection.ts` enumerates published instances, `bindings.ts` reads fixed data, `layout.ts` plans fields and bindings, `variants.ts` selects feature fragments, `calls.ts` resolves device links, `body.ts` writes operations, `control.ts` structured branches, `places.ts` buffer and local addressing, `checks.ts` guarded actions and sites, `launch.ts` generates C# adapters, `files.ts` names resources. |
| `src/tree/device/` | `module.ts`, `type.ts`, `function.ts`, `statement.ts`, `expression.ts` describe typed shader output, `validate.ts` checks WGSL restrictions. |
| `src/printer/device/` | `module.ts`, `type.ts`, `function.ts`, `statement.ts`, `expression.ts` render that vocabulary with stable symbols and explicit precedence. |
| `src/runtime/device/` | `Kernel.cs` defines the closed launch argument, `Encoding.cs` writes checked bytes and bindings, `Site.cs` maps numerical faults, `noted.wgsl` implements the hidden note operation. |
| `libs/gpu/src/` | Planned `native.cs` binds launches, `memory.cs` owns native handles, limits and transfer, `device.cs` binds device operations, `transfer.cs` implements staging and copies, `shape.cs` maps grids, `schedule.cs` binds marks and replay, `math.cs` provides native math where needed. Keep `core.ts`, `buffer.ts`, `small.ts`, host wrappers, static types and algorithms common. |
| `libs/gpu/src/csharp/` | `WebGpu.cs` contains the native declarations, `Device.cs` owns discovery and loss, `Pipeline.cs` validates and caches a variant, `Queue.cs` submits and retires, `Mark.cs` waits and times, `Record.cs` replays, `Storage.cs` holds allocation lifetimes, `Copy.cs` handles mapping and staging, `Errors.cs` consumes notes. |
| `libs/gpu/src/shaders/` | `position.wgsl`, `memory.wgsl`, `atomic.wgsl`, `group.wgsl`, `wave.wgsl`, `vector.wgsl`, `math.wgsl` supply checked native device links where supported. |

The package is `@tsonic/gpu` with name `gpu:`. Make the C# installation from common source plus the C# files only,
with `targets: ["csharp"]` under shared P6. Restore its SDK project with the provider and native assets. Retain the
shared internal modules and their rules. The proposed shader files are
embedded resources in the native assembly, with resource and symbol
identified by member metadata. Include their identity in part 6 checks.
A user can similarly supply a declared native operation with a device fact
and a named resource in the project's `.cs` implementation. A CPU use needs
a CPU member too. Never invoke user code to fetch a shader during checking.
Reject a missing resource, incompatible signature or ambiguous symbol with
CSHARP_LINK. A provider may supply device-only operations under native
feature guards. The resource convention must be fixed before shipping.

## 3. Inputs from verification

The launch input contract is `calls: ["during", "repeated"]` and
`accepts: "kernel"`. Take a synchronous one-position function giving
nothing. An operation or type with `device: true` has a device link.
`encoded` requests provider encoding. `deviceRole` states uniformity,
feature inquiry, literal failure, group synchronization, shared site,
atomic operation or access mode. `deviceFeature` requires a named
capability and `devicePlace` supplies the checked location. See shared
parts 14 and 25 for combinations.

1. Use `Program.kernels.kernelInput`, `deviceOnly` and shared reach to separate
   uses. A CPU call of the same function keeps ordinary host errors.
   An exclusively device body contributes no C# callable just because
   a launch mentions it. Keep side effects computing its captures.
2. For each launch bind `host`, `operation` and `input` with the receiver
   counted. Use `kernel`, `entry` and the ordered `devices`. A host or
   device `KernelInstance` gives a body in `BodyList` and fixed bindings.
   Its `calls` table uses (operation, 0) for the call and (operation,
   input + 1) for a function invoked by a native operation.
3. Read `functions`, `values`, `FixedFunction` and the supplied binding
   chain for callable constants, closures and forwarded inputs. Zero ends
   the chain. Pass only the recursively flattened data of a fixed function.
   Two captures of different numbers with the same binding use the same
   code. No runtime function pointer or speculative dispatch. A native
   operation may call a fixed input a varying number of times per thread.
   Preserve the checked barrier restrictions of that entry.
4. Snapshot the ordered `captures` from their producing function,
   position and slot using their type and use site. Read a permitted
   loan at submission. No loan, mutable host access, source closure or
   unrooted address survives submission. Encoded native handles contribute
   retained resources. Unwind a partially encoded launch on failure.
5. Read `checks` for literals and choices. Resolve `plan.queries` from the
   device, follow `guards` including negation, apply only active
   `requirements` and `accesses`. Project each access through `fields`.
   Do not traverse source again to discover function identities, features,
   barriers or aliases.

The shared checker gives KERNEL01 for an ineligible capture, KERNEL02 for
a forbidden operation, KERNEL03 for a function with no fixed identity,
KERNEL04 for divergent synchronization, KERNEL05 for conflicting accesses
on one known path and KERNEL06 for a nonconstant feature or error message.
Include the written site and related use from the checker. A launch
on a host without an adapter receives all the same checks.

## 4. Producing device code

Generate a typed shader fragment for each reachable, distinct choice and
the common declarations it needs. Resolve `has` before module creation.
An unavailable branch contributes no types, instructions or required
features. Avoid a Cartesian product of irrelevant tests. Keep the same
resource budgets as the host compiler. Write `kernels/<launch>/<part>.wgsl`
and `generated/Launch<ordinal>.cs`. Embed the fragments, binding layout
and source sites through the SDK project. List deterministic paths and
entry ids in the manifest. Both commands generate the same bytes without
asking for hardware.

At a run, check all selected requirements and limits before any submission.
A missing feature raises an error naming it. Select only the live fragments
and compile with the provider. Cache per device, chosen source and entry,
binding layout, group dimensions and shared extents. Exclude ordinary capture
values. A malformed generated shader is a backend defect. Report a provider
failure with the operation and location.

Translate transfers, tests, aggregate construction, fixed destructuring,
unions, indexing, local loans, `Split`, operators and conversions from
closed Core. Preserve evaluation and error sites, including operands with
side effects. A branch becomes structured control flow. Use `loop` with
a continuing part for the source step, and explicit exits to preserve
nested destinations. Emit a typed direct call of the selected device
instance, carrying position and access to the fault note. A foreign
device operation uses the fixed links. There are no host exceptions,
mutable host variables, heap allocations, interface calls or suspension.

## 5. Storage, transfer and aliasing

`Plain` is a checked capability independent of copying. Use numeric and
vector elements, value classes granted `Plain`, records and fixed arrays. Every
bit pattern must be a value. A silent copy requires `T extends Plain &
ImplicitlyCopyable`. Booleans and alternatives can be captures or locals,
never buffer elements. Encode a boolean as zero or one, an alternative as
a tag and its initialized payload. No native C# struct padding, CLR handles
or platform pointers in device data.

Plan offsets, alignment, padding, stride and whole byte lengths once for
upload, the shader and readback. Use checked wide arithmetic then narrow
only within limits. Encode declared fields in order and initialize padding.
Pass a binding plus element offset and count for a part. Include the
underlying allocation identity. Bind aliases to one backing with compatible
access and validate ranges before using the descriptor. A plain read
conflicting with a write or cell access under active guards raises an
error before dispatch even if different handles hide the same storage.
Use original allocation and actual represented range for views. Check
device identity independently. Disjoint allocations never conflict.

* A copied handle shares the same allocation. Free it when the final
  handle, recording, mapping and submitted use end. `part` holds its parent
  without copying. `empty` initializes to zero. A zero count is valid.
* `buffer`, `write` and `fill` snapshot their input before return. Use a
  staging allocation for pending copies, including repeatedly used pinned
  storage. No client pointer remains pending. `read` returns an owned list.
  `values = await buffer.readInto(move(values))` takes the list once and
  gives back the filled owner. Release it on failure or close. Retire a
  late staging result independently of that list.
* `at.read` is a read slice. `at.set` uses the invocation's own index.
  `at.cells` permits concurrent access. Use atomic words for potentially
  racing reads and writes, including shared storage. A multiword element
  may mix values. A partial word store uses compare-exchange to protect
  adjacent elements. Never generate a shader data race whose behavior
  could invalidate unrelated memory.
* For signed and unsigned 32-bit atomics implement add, subtract, min, max,
  and, or, xor, exchange and compareExchange. Return the previous value.
  Retry a weak compare-exchange on spurious failure only while equal.
  Use native atomic instructions or a faithful atomic word operation.
  Never replace an atomic with an ordinary load followed by a store.

## 6. Grid and synchronization

`each`, `eachPlane` and `eachSpace` invoke exactly the logical count, in
one, two or three dimensions. For `run` honor the group's exact shape
from `line`, `plane` or `space`. Check nonzero group dimensions, products,
grid limits and shared bytes before starting. Empty work schedules no
invocations. `At` has `uint32` components for global, group, thread and
grid positions. Flatten x fastest, then y, then z. Choose an exact tiling
for cooperative work. Padding may bypass a noncooperative kernel only
where it cannot remove a participant from a barrier or collective.

Private locals and fixed arrays belong to one invocation. A constant
belongs to the module. Allocate one shared array per checked site per
group. Include dynamic `room` extents in pipeline selection. Do not rely
on any initial shared value. Synchronize both storage and workgroup
writes for a group barrier. Whole-group sum, min, max, scan and broadcast
obey the same rule. Preserve an explicit `unsafe` acknowledgment on its
one operation. It cannot turn an invalid WGSL shader into valid output.

Expose `waves` only with the actual lane, size, wave index, active mask,
votes, lane movements, reductions, scans and fixed combiner behavior.
Require true feature coverage for `float16`, `bfloat16`, `float64`, `int64`,
`atomicFloat`, `atomic64` and `print`. Baseline WGSL uses 32-bit integers
and floats. Narrow storage can be packed and widened for computation with
the required width semantics. Enable native half operations only on a
capable adapter. `Float8` is a library value with a byte of bits and the
checked operations of `small.ts`. Vectors have the declared lane count,
including lengths outside WGSL's built-in widths. Preserve order and
lane rounding. Do not approximate wider arithmetic.

[WGSL floating-point evaluation](https://www.w3.org/TR/WGSL/#floating-point-evaluation)
allows behavior for exceptional results, denormals and rounding that may
differ from the required language values. A matching bit width alone
does not prove the operation. Require evidence for the precise domain
and controls or give CSHARP_KERNEL for that unsupported form. A provider
that cannot preserve ordinary required floating behavior cannot qualify
as the complete GPU implementation. Matrix units
(`tiles`) await the common design and hardware evidence.

## 7. Errors and progress

Use `noted(at, code, place)` on the selected device instance. An atomic
claim of an empty note selects the first failure. Only that invocation
writes the remaining fields. Read them after completion and translate
the site through the launch's source table. A checked invalid read or
integer division by zero produces zero. A checked invalid write does
nothing. A failed numeric conversion gives zero and a failed part gives
an empty slice. A literal `fail` records its message. Save each `Bound`
outcome under the closed body and operation id from `ElementStep.bound`.
Use it for every later projection of that same place, even after a second
check of the same index. A failed borrow lends initialized zero storage
local to this invocation and discards changes to it. Never borrow element
zero as a substitute. Check before computing
the bad address or quotient, including for fixed arrays. A WGSL `select`
with two evaluated operands does not guard a bad operation. Omit the
check only on a proof or the corresponding unchecked operation.

No abort, throw or early exit at the failed check. Other invocations must
still reach synchronization. Output of that run is unspecified. Associate
a distinct note with each pending submission. The next covering wait
throws the first outstanding error with file and line and consumes it
once. Reuse the device with a fresh note. A hardware loss is a separate
provider error that fails pending waits and prevents use of stale handles.

## 8. Queues and limits

`Gpu.first()` gives null and `Gpu.all()` an empty list when there is no
usable device. Keep their asynchronous surface and the native signatures
of `firstQueue` and `allQueues`. Preserve the difference between absence
and failure of a selected device. All copies, fills and dispatches of
one queue execute in order. A mark covers that prefix. `after` orders
later work on the receiving queue. `done`, `reached`, reads and supported
`until` post completion to the thread of part 5. Multiple logical queues
can share one device queue. Overlap is optional.

Advertise `timing` only for device timestamps convertible to nanoseconds,
`recording` only with replay of retained launches and transfers, `reach`
only for direct transfers. `copyTo` between devices can stage through
the host where a direct copy is unavailable. Preserve both dependencies
and all lifetimes. The common `gpu:algorithms` supplies map, zip, reductions,
scan, filter, sort, matrix multiply and transpose over this contract.

Give CSHARP_KERNEL at a statically unrepresentable use, including a
selected call cycle, an irreducible violation of WGSL uniformity or
`at.fence()` requiring intergroup ordering. WGSL's [synchronization
operations](https://www.w3.org/TR/WGSL/#sync-builtin-functions) do not
supply that fence. Do not substitute a group barrier. Use a supported
provider or separate submissions. An optional feature test may exclude
an unsupported branch before it is needed. Device-dependent dimensions,
features and resource limits fail at launch. While device emission is
unfinished use the temporary refusal of part 7. Never run a kernel on
the CPU as a substitute. [Part 8](08-tests.md) defines the evidence.
