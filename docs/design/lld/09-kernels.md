# 9. Kernels

## 1. Scope

Rust is a planned consumer of [shared part 25](https://github.com/tsoniclang/tsonic/blob/main/spec/current/lld/25-kernels.md).
The shared compiler owns kernel legality, including programs for hosts
without a GPU. Rust owns representation, device source and native linking.
The installed library owns devices, memory, submission and waits.

The first provider uses the Rust crate [wgpu](https://docs.rs/wgpu/latest/wgpu/)
and [WGSL](https://www.w3.org/TR/WGSL/) compute shaders. This keeps native
Rust queues and buffers on the host and uses one shader representation on
Linux and macOS. It has real limits (§8). No Rust GPU implementation or
hardware result is claimed. Use RUST_KERNEL for operations the provider cannot represent.

A host application without a GPU link needs no graphics crate, shader
compiler, driver or device. CPU uses of vector and math functions are
ordinary Rust calls. Graphics, textures, remote execution and matrix units
are outside this stage. Matrix units need a later design and feature tests.

## 2. Files and boundaries

The ordinary Rust modules are in the [inventory](01-output.md#1-directory-structure).
These additional files follow its import direction. Paths are relative
to the backend unless a package is named.

| File | Owns |
| --- | --- |
| `src/tree/shader.ts` | Typed shader declarations, bindings, address spaces, values and statements. No source AST. |
| `src/printer/shader.ts` | WGSL spelling, names, precedence and line ranges for those rows. |
| `src/layout/device.ts` | Storage size, alignment, field and array strides, register and transfer forms. |
| `src/selection/kernels.ts` | Select the published launches of host entries, native device links and representable variants. Report target limits. |
| `src/emit/adapters/kernel.ts` | Rust submission, ordered capture values, requirement checks, bindings and site table. |
| `src/emit/device/body.ts` | Closed calls, statements, structured branches, loops, exits and the entry. |
| `src/emit/device/value.ts` | Arithmetic, conversions, constants, fields, alternatives and arrays. |
| `src/emit/device/place.ts` | Local and device places, loads, stores and checked failure paths. |
| `src/emit/device/link.ts` | Calls of selected shader functions, binding slots and static allocation sites. |
| `src/project/files.ts`, `manifest.ts` | Shader files, identity of their inputs, entries and source locations. |
| `libraries/native.ts`, `links.ts` | Match a native provider and its device declarations to the selected description. |
| `command/links.ts` | Transfer links into backend options. Report each read file to the command. |
| `test/kernels/kernels.test.mjs` | Generated projects, validation, refusals, hardware runs and cost. |

Keep a single selection of host entries, paths and links. Extend
`src/emit/operations/call.ts`, `closure.ts` and `src/emit/frame/link.ts`
at the point where the selected operation is used. Host expressions still
go through the existing Rust tree. Neither printer makes language or
device decisions. Use the existing writer and naming rules for generated
helper names. Never reinterpret a Rust expression as shader source.

## 3. Selection and capture

1. Start with ordinary `Reach` and `Program.kernels`. Bind reached host
   instances by body and static environment. Use the host instance's
   `calls` at the operation to follow wrappers. At a launch read its host,
   operation and kernel input position, including a receiver. Generic,
   static, quotation and constructor arguments have already been closed.
2. Find the selected entry and device instances in the launch. Read `calls(operation, 0)` for a direct edge in the same table.
   A device native operation can invoke several fixed function inputs.
   Read `calls(operation, input + 1)` for each, and `functions` at the
   same keys for their identities. A closure build uses key zero.
   `values(slot, 0)` names a fixed value through whole transfers. An external uses its
   verified id and link. Never rediscover a call by walking source text.
   A helper also used on the CPU keeps its ordinary Rust body. Omit a
   device-only function from host dispatch, preserving evaluation, capture
   and the releases of host owners.
3. Use `kernelInput`, the selected `FixedFunction`, binding slots and
   captures in build order. Zero denotes an empty binding chain. A nested function contributes its environment,
   including repeated values, to the concrete argument at its written
   position. The call supplies the values. The key supplies the code.
   A read loan may supply the value read at submission. No erased function, address, interface dispatch or host loan travels
   to the GPU. Non-kernel callbacks keep the ABI of part 6.
4. Evaluate host arguments once in verified order. Snapshot values at the
   launch, encode handles and retain the exact ranges needed by queued
   work. A change on the host afterwards does not affect the launch.
   Do not hold the host closure or borrow a slice across submission.
   If preparation fails, undo acquired native resources, submit nothing
   and take the verified host failure path once.
5. A launch generates a concrete Rust value implementing its native
   provider's submission trait. The linked operation takes this value by
   its concrete type. Its submission method receives the provider plan,
   binds data, checks features and aliases, and registers source locations.
   The provider owns enqueueing. The backend never recognizes a package,
   class or method by its public spelling.

For example, `map(a, b, x => x * k)` and `map(a, b, x => x + k)` select
two versions when the callback is used in a kernel. Calling the first
site again with another `k` reuses its device program with fresh data.

## 4. Feature selection and files

- Read `launch.plan.queries`, the guards of requirements and accesses,
  and `checks.choice` and `checks.literal` at the operation of the
  selected instance. A zero guard always holds. Other guards follow
  `outer` with the recorded polarity. Preserve negation through transfers.
  Use only feasible branches. There is no new uniformity or alias analysis.
- Generate shader fragments for distinct decisions and shared portions
  once, keyed by closed instance and the applicable answers. The native
  plan resolves queries before creating the module. It includes only
  selected functions, declarations, features and operations. A run-time
  shader `if` would leave an unsupported instruction in the module.
  Keep validation and generated data within the project's budgets.
- Require the features of the chosen paths, including native types,
  number formats, atomic operations and waves. Do this before enqueueing.
  A missing optional capability gives an Error naming it. A guard such
  as `at.has("float16")` can exclude the need altogether. Do not convert
  a missing operation to slower approximate arithmetic.
- Put generated source under `<output>/kernels/<launch>/<part>.wgsl`
  and include it from generated Rust at build time. Paths use deterministic
  numbers from selection. Record entry, sites, bindings and file names in
  the manifest alongside the Rust modules. Installation of the finished
  application needs no source tree. The command makes the same data in
  `check` and discards it. No GPU is queried during compilation.
- The provider passes the selected module to [wgpu's WGSL input](https://docs.rs/wgpu/latest/wgpu/enum.ShaderSource.html#variant.Wgsl).
  Cache the validated pipeline per device, entry, selected source, workgroup
  dimensions, binding layout and shared storage extents. Ordinary capture
  values do not change that key. A failure caused by malformed generated
  shader code is a backend defect. A missing device capability is a
  launch error. Report native validation failures with the source site.

## 5. Storage

`Plain` is a property checked by the shared compiler. Every stored bit
pattern has a value. It grants neither implicit copying nor a Rust trait.
Numbers, plain fixed arrays, plain records and checked value classes can
be elements. A class needs the claim required by shared part 1. A handle
is encoded by the provider. Booleans and tagged alternatives can travel
as captures or locals but cannot be plain buffer elements. A request to
copy an element implicitly also needs `ImplicitlyCopyable`.

Use the layout of the selected shader, shared by upload, invocation,
readback and device copies. Compute checked byte offsets and sizes before
any allocation. Encode fields in declared order with explicit padding
and strides. Initialize padding and never copy uninitialized Rust storage.
Pass a boolean explicitly as zero or one and an alternative as a verified
tag plus a payload for its active arm. Decode only that arm. Rust enum
niches, pointers and native struct padding never cross this boundary.
For arrays and vectors keep element stride distinct from the size of one
lane. A bulk copy is legal only with a proved match of size, alignment,
byte order, valid values, initialization and lifetime. Otherwise pack and
unpack fields. Eliminate conversions for matching numeric storage.

A slot with an encoded native value contributes a binding and the offset,
length and provider data needed by its device form. Resolve access paths
through `plan.fields` from the indicated capture. For active guards compare
actual allocation identities and covered byte intervals, including parts
and nested handles. Reject overlap of ordinary read with write or cells
before submission. Bind one allocation once with offsets to its views
when the native API disallows multiple aliases. Respect alignment and
binding size limits. Distinct names do not imply distinct memory.

- Immutable reads can use read-only storage. Each `set` uses its thread
  index. Keep writes to neighbouring packed elements independent.
- Cells and shared storage can be accessed concurrently. WGSL data races
  are errors. Represent contended pieces with atomic words, using atomic
  loads and stores and a compare/exchange retry for partial words.
  Keep a single coherent word representation for all aliases of that
  allocation. A mixed value from several words must still decode to valid
  plain data. A whole-element atomic operation needs one native operation
  or an equivalent atomic retry on that entire element. Never split it
  into separate updates. Return the old value. Retry a weak exchange on
  spurious failure. Check supported type and order before selection.
- For 8- and 16-bit integers use exact unpacking, sign extension and
  narrowing at the declared operation boundary. A 16-bit floating storage
  format does not imply arithmetic support. Require the feature of each
  operation. Use zero for an empty allocation's logical length even if
  the driver requires a nonempty binding. No access may reach padding.
- A fixed shared allocation has one site per closed source operation and
  one instance per group. Repeated visits use that same storage. A dynamic
  room contributes its extent before pipeline creation. Account for
  alignment, total shared bytes and the device limits. Private fixed
  arrays belong to a single invocation. Module constants use device
  declarations in the selected module.

## 6. Device execution and failure

Use the entry's position value as context for device helpers. Derive
global, group and local coordinates and grid extents as `uint32`. Flatten
x first, then y and z. Check dimensions, products and hardware limits on
the host. `run` keeps the specified complete groups. For `each`, `eachPlane`
and `eachSpace` choose valid dimensions covering exactly the requested
invocations. With group synchronization choose a divisor in each dimension
so every launched group is complete. Never branch around a barrier for
just the padding lanes. For independent invocations a tail guard is
sufficient. A zero extent schedules no invocations and preserves ordering.

Emit verified scopes, choices, switches, loops, early exits, transfers,
fixed aggregates and local loans in their checked order. Keep structured
control and the destination of each exit. Preserve a loan's address space,
target and lifetime. No host `Result`, host future or release table runs
on the device. A group barrier orders both workgroup and device buffer
accesses in that group. A group reduction or scan has the same uniformity
obligation. Use the actual subgroup size and active lanes for wave operations,
including votes, broadcasts, permutations and a statically bound join.
A feature must cover the complete operation it promises. Require
the separate atomic feature for 64-bit integers and floating types.
Consume the uniformity result at the checked call. A native operation
can invoke a supplied function a different number of times per thread.
The shared analysis therefore treats entry into such a function as
varying. Keep the causal native call for a barrier diagnostic. Follow
the checked build site of a local function for its captured field paths.
A direct acknowledgement applies to the one barrier, never to a callee.

Apply the same integer widths and checks as on the host. Emit a fault
site and neutral continuation for each remaining checked numeric fault.
Preserve the signed minimum and −1 rules. Floating division by zero
does not become an integer fault. The [WGSL floating-point rules](https://www.w3.org/TR/WGSL/#floating-point-evaluation)
allow flushing subnormals and a finite math assumption. The presence
of a float format alone cannot promise the guarantees of shared VALUES.
Use a provider path with verified semantics or report RUST_KERNEL where
the operation cannot be preserved. A provider must establish these
guarantees before supporting general floating kernels.

At a checked access, evaluate operands once. Test the original index
before deriving an address. At an integer division or remainder, check the divisor
before evaluating the invalid operation. Never implement these checks by
selecting between two eagerly evaluated operands. At a checked native
operation pass its `devicePlace` id. A proved index or the specific
unchecked operation needs no further source check.

An `ElementStep(index, bound)` names its own `Bound` in the closed
body. Key the check result by instance and operation. Keep it for each
later projection, including through loans, stores and calls. A second
access using the same index can have a different bound. Do not match
checks by index, address, source line or instruction proximity. A proved
loop element can lack a bound. In that case use the proved projection.

A failed element loan refers to zeroed private scratch for that dynamic
projection. Keep it alive across uses, discard changes, and never form an
invalid buffer pointer. For a shader that cannot select pointers across
address spaces, carry the valid bit and index with the place and branch
at each access. The failure arm addresses only that scratch. Do not
duplicate a call, its operands or a barrier by branching around it.
An invalid part gives an empty slice. A failed numeric conversion gives
zero. Keep the original site in each case.

Reserve zero for no error. Each failing site tries to publish a nonzero
site id into the submission's zeroed atomic note. The immutable site table
contains kind, literal message if any, file and line. A losing thread
leaves the first note intact. Reads and integral division faults yield
zero, failed stores do nothing, and `at.fail` records its literal. Continue
through subsequent synchronization. No panic, early return or abort on
a device fault. A wait reports the first outstanding fault in the work it
covers, with its original site. The failed run's output is unspecified. Retire
the note and permit another launch. Do not reuse a note while work owns it.

## 7. Native package

The common package in `libs/gpu` supplies `gpu:core`, `gpu:math` and
`gpu:algorithms`. The Cargo distribution of this same package includes target
`rust`, name `gpu:`, its rules, Cargo dependencies and native modules.
See [libraries](../../libraries.md). The proposed Rust files in this
package are as follows.

| File | Responsibility |
| --- | --- |
| `src/native.rs` | Crate root and native operations of native.ts. Re-export the implementation of launch.rs here. Never import this file into itself. |
| `src/launch.rs` | Grid checks, submission trait and pipeline cache. |
| `src/memory.rs` | Declared queue operations, discovery, limits, features, buffers, subranges, rooms, alias checks, encoding and readback. |
| `src/transfer.rs` | Staging, fills and copies for transfer.ts. Keep memory operations with memory.ts and re-export helpers at their declared modules. |
| `src/queue.rs` | Queues, marks, waits, fault notes, recording and replay. |
| `src/shape.rs` | Index and grid representations. |
| `src/device.rs` | Device links for position, memory, group and wave operations. |
| `src/vector.rs`, `src/math.rs` | Native CPU forms and links for their device operations. |
| `src/shaders/{memory,atomic,position,group,wave,vector,math}.wgsl` | Device implementation for each named family. |

The Rust-specific provider boundary uses the native crate's submission
trait for a kernel input and ordinary declared types for the other
inputs. The provider exposes the selected trait path through its Rust
signature. Its argument holds a concrete capture record and a preparation
method. The provider passes its feature answers, limits, binding allocator
and queue to that method. The result gives the selected entry, module,
dispatch shape, binding records, retained resources and fault site table.
Keep the shader stages and checked layouts keyed by declaration id and
closed use. A CPU-only function exposed by the same package uses the
usual Rust call.

The provider maps a checked native declaration to its Rust path and,
when `device` is stated, its device symbol, signature and shader source.
For each selected id, inspect the provider's declared Rust module and
its adjacent shader implementation under `src/shaders`. The provider
link identifies the exact file, symbol, argument and result forms and
any required site or context parameter. The provider gives each device module a static table in its
native Rust file, keyed by the declared item and overload. Each row
specifies the shader path relative to that file, the symbol and the
device ABI above. Read it as data, without running provider code to
locate the shader. The ordinary native reader checks the mapping like
any link. Keep effects, feature names and device roles solely in the
shared description. Record the file as an input. Reject
a missing or ambiguous link before writing output. A device-only
operation needs only its device implementation.
Use the provider link of part 6 and inspect the actual files, including
their identities. A missing implementation is RUST_LINK. A Rust host
function alone cannot establish that a shader call exists. The provider
owns extensions selected by feature name. No arbitrary Rust executes
inside a shader.

Expose asynchronous discovery through the common `Gpu.first` and `Gpu.all` wrappers. Keep the native signatures of `firstQueue` and `allQueues` as declared. With no usable adapter `Gpu.first()`
gives null and `Gpu.all()` an empty list. Do not simulate a GPU. Each
device owns its resources. Buffer copies share the allocation. A part
keeps its range alive. Upload and write snapshot their input before
returning. Empty buffers start zeroed. A staging allocation stays owned
until transfer completion. `await buffer.readInto(move(values))` returns
the filled list. Retain transfer resources until completion even if the
waiting task closes. Never retain a host borrow.

Submit copies, fills and dispatches in order per queue. A mark denotes
the preceding work. A dependent queue waits at `after`. Keep the logical
ordering even when several streams share one hardware queue. A completion
notification from the [native queue](https://docs.rs/wgpu/latest/wgpu/struct.Queue.html#method.on_submitted_work_done)
wakes the owning loop. Drive device progress off the task thread whenever
polling would block. Final release needs both the last handle and completion
of work. A device copy uses direct peer access when supported and otherwise
the library's staged transfer with both queue dependencies. Report
`reach` only for a direct transfer. Report `timing` only for device mark
times in nanoseconds and `recording` only for replayable native work.
Replay keeps capture snapshots and resources and obtains a fresh note.

## 8. Refusals and proof

| Condition | Result |
| --- | --- |
| Prohibited capture, operation, dynamic function, divergent barrier, conflicting access or nonconstant query/message | Shared KERNEL01 through KERNEL06 respectively, including call sites. |
| A selected call cycle, or a host-valid kernel with no faithful WGSL form | RUST_KERNEL at the operation, with the restriction and remedy. Emit no partial project. |
| A feature can vary by adapter | Query and guard it. If required but absent, give an Error at launch with its name. |
| Dynamic alias, unsupported grid or excessive shared storage | Error at submission before any work. |
| Checked device fault | Error at the next covering wait, as in §6. |
| A feature that the backend is still implementing | RUST_UNSUPPORTED only while developing the target. |

WGSL forbids recursion. Its [synchronization built-ins](https://www.w3.org/TR/WGSL/#sync-builtin-functions)
work within one group. A group barrier cannot implement the cross-group
ordering of `at.fence()`. Report RUST_KERNEL for that operation on this
provider. A source acknowledgement of a barrier cannot waive mandatory
WGSL validation. Prefer a uniformly structured expression where equivalent.
If no equivalent shader validates, report the limitation at the barrier.
Do not advertise complete GPU coverage while any required operation lacks
a representation. Cross-group fences and floating-point guarantees require RUST_KERNEL where the provider cannot uphold them.

Exercise the first program with `[1, 2, 3, 4]` and a captured factor of
three. Verify `[3, 6, 9, 12]`, order and a CPU change after submission.
Test forwarded functions, both sides of a feature choice, CPU and GPU
uses of one body, type constructors, disjoint and overlapping parts,
unavailable features, each refusal, an invalid grid, barriers and dynamic
rooms. Include narrow neighbouring writes, contended atomic operations,
a failure before a barrier, a failed element loan used after another
check of the same index on a different buffer, an invalid part and
conversion, failing wait then successful reuse, closure of
a pending read, queue dependencies, replay and multiple devices. Validate
all generated modules with the selected provider. Compare native cost
for the same work, including transfer and dispatch. Report device, driver,
features and cases actually run. Record unavailable hardware separately.
