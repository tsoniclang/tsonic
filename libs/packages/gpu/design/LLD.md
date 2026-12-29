# GPU package

## Boundary

`@tsonic/gpu` is a library with three public modules. The shared language
checks kernel reach, captures, static function inputs, Plain, barriers and
device effects. The target emits the selected instances. A device function
never owns host storage and never unwinds. This package owns the device
operations, all feature and launch checks, queue order and resource lifetime.
The [kernel side](../docs/kernel.md) describes the operations of a thread.

Vector clients depend on `@tsonic/simd` directly. The host and kernel use the same declarations.
The npm package installs `src`, `tsonic.json` and `pixi.toml`. Both targets
read the same `gpu:` modules, declaration rules and private module list.
The Mojo target checks the selected device dependencies against the
project environment. Neither compiler selects operations by package.
The source roots are `core.ts`,
`math.ts` and `algorithms.ts`. Every other module is internal. A project that
uses this package on Mojo uses max-core 26.8.0 and mojo-compiler 1.3.0. The compiler has no
package-name test. A JavaScript application needs neither MAX nor a GPU
driver. Its discovery returns no devices. CPU math and vectors remain
available. There is no JavaScript execution path for a kernel.

## 1. Division of work

The common library and kernel rules apply. The public roots live in `gpu/src`. Use ordinary
Tsonic for operations shared by JavaScript and Mojo. Only common imports
platform operations. A hardware operation needs an actual consuming
call and a typed contract. A writer operation needs a checked declaration
available to any library. Package names and source paths convey no facts.

| Responsibility | Tsonic | Device or system | Compiler |
| --- | --- | --- | --- |
| core, shape | Read-only triples, explicit and automatic shapes, limits, checked range products, empty work | Adapter limits | None |
| native | Supply the checked grid and kernel | Submit a concrete closure | Check the device contract, bind the kernel input and encode the closed captures |
| device, atomics, cooperate | Preserve At, Wave and Cells, active lanes and error policy | Indices, fences, barriers, address spaces, atomics and subgroup operations | Project device views, per-site shared storage, place IDs and checked access |
| memory, buffer | Queue and allocation owners, bounds, parts, operation order, completion and error delivery | Discovery, allocation, stream dependencies, events, error slot | Device element layout and capture projection |
| transfer | Counts, ownership, overlapping copy and staging policy | Pinned storage, fills, byte copies and completion | Carry closed element layout |
| schedule | Marks, recording lifetime, replay order and failure cleanup | Event, timestamp and graph operations | None |
| math, small | Numeric operations, narrow conversions and small scalar formats | Machine math at required precision | Check ordinary device reach |
| algorithms | All operations over the same public interface | None added | None added |

No manually written native library is required for a source operation.
Preserve the standalone controls and the distinct target limits. Where a
required device facility lacks an approved safe form, leave that binding
open. No fallback to CPU kernel execution or silent loss of acceleration.

The device page owns the inventories for device and math.

Bind the thirty scalar operations in `scalar.mojo.ts` to the matching
single and double functions in `math.mojo`. Each signature permits device
execution and calls on any host thread. The leaf takes only numbers and
cannot retain, fail or reenter. Keep conversions in `math.ts`.
`README.md` gives installation and an example. The structure check enforces
1,050 lines per source file, 120 lines per function, five inputs and 20 units
per folder, with a companion set counted once. The six coordinates of the
public `space` constructor describe its prescribed signature. No private
routine needs this exception.

## 2. Devices, shapes and launches

`await Gpu.first()` returns one usable device or null. `await Gpu.all()`
returns the usable devices in adapter order. An absent driver or a machine
with no device has the same result as JavaScript. A failure on an available
adapter reports its context. Each handle keeps its selected queue alive.
`gpu.queue()` creates a distinct stream on the same device. Queue and Gpu
provide the same operations. Queue is an alias of Gpu. An operation on a buffer uses its home queue
unless its caller chooses another queue.

`Triple` has three uint32 fields x, y, z. `Grid` has groups and threads,
both triples. `line`, `plane` and `space` take group counts followed by
thread counts, with x first and unused dimensions one. `run(grid, kernel)`
uses all groups and threads and rejects a zero dimension, an excessive
axis, excessive threads per group, an index outside uint32 or excessive
shared memory before submission. Arithmetic checks precede narrowing.

`each(count, kernel)`, `eachPlane(width, height, kernel)` and
`eachSpace(width, height, depth, kernel)` take logical extents. Empty work
executes no kernel. For each nonempty axis, the host takes a divisor of
its length within the device limit and remaining group capacity. The
group counts times the thread counts give the exact extent, so every
thread reaches the body, including its barriers and reductions. A prime
length can require one thread on that axis. Explicit grids also use all
threads. At counts x fastest, then y, then z.

Use `shape.ts` for the two immutable values and their factories. No
factory reads device limits. `launch.ts` owns checked geometry. Reject
a zero explicit dimension. For each positive pair check the first
factor against the unsigned 32-bit maximum divided by the second
before multiplying. Check both the three-dimensional thread count
and the total thread count by this rule. Compare each axis to its
limit and check the combined threads per group. For an automatic
grid, reserve the largest exact divisor on x, then y, then z within
the remaining thread budget. Stop before any division on zero work.
Use one validation path for the resulting and explicit grids.

`Gpu.each` and `Gpu.eachPlane` select unit extents and delegate to
`Gpu.eachSpace`. All nonempty paths reach `Gpu.run` and the single
`run(queue, grid, kernel)` declaration of `native.ts`. Its final input
declares `accepts: kernel` and `calls: [during, repeated]`. The writer
can reconstruct each extent by multiplying the two validated axes.
Use the checked `gpu.launch` fact for that bodyless declaration.
Use `gpu.at` on the device value At in `common/src/gpu/device.ts`. Keep all
existing device roles on members and validate the nominal identities.
Every library can declare these roles. The two triple fields of Grid
and the three unsigned coordinates of Triple are ordinary immutable
Tsonic values. A public constructor supplies data only. The caller
cannot construct an At or bypass validation by constructing a Grid.

Kernel, note, encode and submit are internal steps of a single verified
launch. Neither a raw encoded view nor a capture mode can enter through
a source argument. The compiler supplies the concrete call. No function
object is copied to the card. At submission, generated code gives the plan each requirement,
each source place, and each native capture through `encode(value, mode)`
in capture order. The encoded native type exposes `DeviceType`,
`View[T]` for a buffer and `Room[T]` for a dynamic room.
`Launch.has(name)` queries the selected queue. `Launch.require(name)`
reports the missing feature before enqueue. Only the checked bridge maps a host handle to a typed view or
shared-memory offset. Values are copied then. Modes distinguish a read
view from a write and unrestricted cell access. An active dynamic room uses the cells mode (three).
A run-time choice of buffers lists both possible sources, including through a helper. A capture in mode zero
has no active memory access on this device. Pass the buffer view without a
device check, range, retention or queue dependency. Its count remains
available. Return an empty room at offset zero without reserving storage. Reject an overlapping
read-only and writable range in the same allocation even through aliases.
Two disjoint subranges are independent. Reject foreign device memory.
Dynamic room sizes contribute their aligned byte ranges to this launch.
The shared base has alignment 16. Reject an element needing more.
Zero-sized elements use zero bytes, including when the count is positive.

The closure constructs At from the plan's native grid and note and uses
the encoded captures. `DeviceCapture` holds the plain bytes of projected
arrays and unions in register-passable words for this closure. `Launch.enqueue` passes that concrete closure to
MAX `enqueue_closure` on the selected stream. This operation returns
without waiting for execution. No host closure reference survives enqueue.

## 3. Queue ownership and transfer decisions

`gpu/src/core.ts` re-exports the host API from `common:gpu/core` and the
two vector types from the SIMD package. The small numeric formats stay
local. The shape, launch, device and native declarations travel with the
host API. Keep algorithms public and move their choice of legal tile width
next to the capacity query. Depend on the selected `platform:gpu` only
from common. The platform has no import of the public or common API.

| Tsonic owner in common/src/gpu | Decisions | Machine operations in platform:gpu |
| --- | --- | --- |
| core and memory | First or all adapters, fresh streams, public limits, feature names, tile width and queue policy | Device count, stream creation, physical properties, peer capability, closed layout capacity |
| buffer | Range, count, home queue, bounds before transfers, ordered reads and writes, immutable subranges | Allocation, part, pinned transfer and element fill |
| transfer | Same-range no-op, overlaps, explicit stream order, peers, host fallback and staging ownership | Device copy and pinned storage, issue, detach, load and store |
| schedule | Check recording state, mark intervals and graph dependencies. Invoke the user's callback once. | Record an event, wait on it, obtain a timestamp, capture a graph with the MAX builder and replay the graph |
| completion | Move a pending observation to a worker, wait for that event and deliver the first device error with its original place | Claim the disjoint pending snapshots through the selected event. Synchronize and read completed bytes. |

Query device count once per search. JavaScript returns zero. It never
constructs a queue. Mojo uses zero for absence and preserves a failure on
an available adapter. Open only device zero for first. New queues use
the selected physical id. A caller cannot manufacture an owning device
handle from that number. Use opaque handles for stream, allocation,
staging storage, event and graph. Keep them local to the program thread.
Only an owned event wait may enter a blocking worker.

One stream has one identity. Its device number remains available for
same-device checks. Derive capability names from the driver family,
CUDA major version and AMD architecture. Only a real peer query decides
reachability. Unknown names are false. A graph retains the streams,
allocations and immutable upload snapshots used during recording. A
borrowed callback cannot escape the synchronous builder. A failed
builder must restore its prior recording state and rethrow the original
failure before the queue is reused.

A native view keeps its allocation identity, home, start and count.
Keep the encoding role on that view alone. Its home and storage stay on
the host during capture. An empty view never computes an address.
Validate ranges by subtraction before forming an absolute offset.
Reject unequal counts before any transfer. For two views of one allocation
compare the difference of the starts with their equal count to detect
overlap without an overflowing end. For overlap allocate one device
temporary, copy into it and then out. Distinct streams wait only for the
required work. A cross-device pinned fallback orders the destination
after the first copy and the source after the second. A direct copy
keeps its source alive through completion. A recording accepts only
same-queue transfers. A staged write retains the pin at issue, so a
subsequent store detaches just that owner's storage when necessary.

Record the event before starting a worker wait. Keep ordered fault
snapshots through the claimed event and leave later snapshots for the
next observation. On abandonment the owner drains the event before
releasing host storage. Neither a borrowed address nor a queue handle
enters the worker. Deliver a read into the same owned list or pinned
owner only after completion. Reject backwards timestamps and mismatched
devices. For replay on a different stream of the same device preserve
both prior fault slots, order the original stream after the caller,
submit on the original stream and order the caller after it. Transfer the
new fault slot and places to the caller before clearing the original slot.

The typed operations in `common/contracts/gpu.json` each require a real
consumer. Only the two keys in §2 use the kernel protocol. All other
foreign declarations need an ordinary checked link to a real device
facility. Use no fallback implementation for an unresolved operation.
No JavaScript CPU kernel, address cast or handwritten replacement is
permitted. See the memory, ordering and test cases below.

### 3.1 Shared host modules and device requests

Use one implementation in common/src/gpu. Move shape, launch, device and
native with the attributed declarations that give At and run their checked
roles. Leave the numeric formats and algorithm implementations at the
package surface. Pin common at the same version as the SIMD package.
No package path chooses a launch, an intrinsic or a layout.

* In core.ts construct Gpu only with a native queue. memory.ts calls
  deviceCount once per search, opens the selected indices and requests
  the adapter properties. Present the group and thread dimensions as
  immutable triples. Map the driver family, architecture and compute
  capability to features in common. Test reach by querying each other
  adapter from this device. Use the queue's id to open a fresh stream.
  Choose a power of two through 128 limited by the physical x axis,
  threads per group and the typed shared capacity. Fall back to a pair
  when capacity is zero. The algorithm calls this choice directly.
* The platform supplies opaque queue, encoded view and dynamic room
  identities. The view exposes count, absolute start, allocation identity
  and home for host use. Only the layout projection reads their addresses.
  buffer.ts forwards subranges after checking both bounds. Zero only new
  empty buffers. Upload an immutable snapshot for an initialized buffer.
  Reject a different device before a queue write and reject crossing a
  recording stream. Do not add an implicit wait to a user-selected write.
* transfer.ts owns the equal-count check and the same, overlapping, local,
  direct peer and pinned routes. Compare allocation identities before
  comparing starts. No address operation for zero bytes. A foreign stream
  retains its source at submission. Its home orders release after the last
  use. Select a single temporary for overlap. For the pinned route issue
  the source read, order the destination, issue the destination write and
  order the source. The transfer owns every submitted pin even on a later
  failure. A public staging owner has one home and one capacity. Copy an
  issued pin before a store. Validate a staging read before submission.
* completion.ts takes a checkpoint after a read or preceding work.
  Claim its snapshots once at submission. Keep Entries on the owner.
  Send only Pending, the event wait, to the common worker pool. Inspect
  the entries on the owner with the matching completion. The pool
  subscription owns delivery. Map the first nonzero code and source
  place in common. Deliver the list, existing destination or pin after
  success. A submitted copy owns its pin until safe even if recording
  the event fails. No worker writes through a loan.
* schedule.ts owns the mark, timing, graph and replay decisions. A mark
  retains the queue and its event. Reject other devices and missing
  clocks before taking both observations for an interval. Take both
  before waiting and observe both completions in order. A failed first
  wait must still retire the second claim. The device builder installs
  its borrowed recording context for one synchronous callback and restores
  it on both exits. No extra recording flag in common. Check recording
  and device before replay. For a second queue checkpoint each stream
  without claiming prior faults. Order the graph stream after the caller,
  replay, order the caller after the graph, transfer the slot and its
  places, then order the graph stream after that transfer before reset.

common/contracts/gpu.json identifies each target request at its actual
call. The target owns MAX storage, streams, physical attribute reads,
layout projection, device events, graph capture, launch bindings and
device instructions. Program handles stay on the submitting thread.
Record a missing binding as open until the ordinary projection can
express it. No unchecked cast or new runtime key. Device absence gives
zero adapters. A driver error after discovery reports the actual failure.

Check the demand links and compile the complete host group together.
Exercise zero devices, feature choices, limits, nested views, overlap,
staging mutation, queue order, graph failure, replay and ordered errors.
Keep hardware checks separate from source and CPU-only checks.

### 3.2 Public entry and installation

Keep core, math and algorithms as the only public entries. Core
re-exports the shared host and kernel API once. Linear reduction
passes its limits and encoded view to common:gpu/memory.tileSize.
Pin common and install it with the selected platform and SIMD in the
isolated fixture. Copy each public package's own license. A private
workspace package uses the repository license where it has none of its
own. The common source bundle includes the RFC 7932 notice for its data.
A missing license or notice is an installation error. Remove the superseded declarations and JavaScript
unavailability shims. No second set of callable device APIs remains.

Keep the exact inventory and import checks active. The MAX operations
in §3.4 require checked target projection and independent review before
release.

| Files | Owner | Imports within the package |
| --- | --- | --- |
| `core.ts` | Re-exports of the shared API and numeric types | small |
| `algorithms.ts` | Algorithm exports | algorithms/linear, algorithms/matrix, algorithms/order |
| `algorithms/linear.ts` | Mapping, zipping, reduction and scan | core, math |
| `algorithms/matrix.ts` | Dense and tiled matrix operations | core, algorithms/linear |
| `algorithms/order.ts` | Filtering and sorting | core, algorithms/linear |

The following files live under `platform/mojo/src/native`. The Tsonic
contract in `platform/mojo/src/gpu.ts` assembles the returned records.

| Files | Owner | Imports within the platform |
| --- | --- | --- |
| `gpu_memory.mojo` | MAX context, allocation and device layout | none |
| `gpu_transfer.mojo` | MAX pinned storage and device copy operations | gpu_memory |
| `gpu_schedule.mojo` | MAX event, clock, fault and graph operations | gpu_memory |
| `gpu_device.mojo`, `gpu_cooperate.mojo`, `gpu_atomics.mojo` | Device operations and the launch coordinates | gpu_memory, gpu_atomics, gpu_cooperate |

### 3.3 Opaque handle observations

A handle has no Tsonic fields. Keep NativeQueue, NativeBuffer, Graph,
Point and allocation identity opaque. Return the physical device number
with queue properties. Read viewRange once per operation where possible.
It supplies home, allocation, start and count from the encoded view.
Read the graph home from the graph. Obtain the clock flag and device
from pointInfo. Never accept a separately supplied stream for a graph or
a caller-supplied clock flag on an existing mark. These observations read
immutable host metadata. They never submit work.

Pin is an owner of typed storage. Keep its element ownership private.
Mark.until starts both observations before it moves each task to await.
The pool can hold both wait rights even if the first observation fails.
Each Point serializes repeated waits. The owner retains the event and
snapshots through completion or abandonment.
Check with opaque declarations and both same-stream and cross-stream
code reachable. Do not relax the external class or ownership checks.

### 3.4 MAX operations behind the shared host

Supply the 34 functions of common/contracts/gpu.json once. Remove the
old native public entry points, loop jobs, staging class, feature names,
copy route selection, interval arithmetic, replay policy and formatted
device errors. Keep ordinary MAX functions for review until the target
can project each binding. Do not add a runtime key. Use typed fields
for the physical results. The writer must check their shapes.

* gpu_memory.mojo supplies deviceCount, openQueue, properties, canReach,
  capacity, room, subview, allocate, zero and viewRange. Cache physical
  attributes at open. Keep the real stream and allocation identities
  through a part. The count is in elements. Do no pointer arithmetic
  on an empty part. Guard the byte product at the layout boundary.
  Retain foreign submitting contexts until storage retirement. A
  recorded operand stays with its graph. Device Note, View and Room
  carry only kernel arguments.
* gpu_transfer.mojo supplies pin, clonePin, snapshot, pinnedLoad, pinnedStore,
  materialize, materializeInto, sendPin, readPin, enablePeer, order,
  blit and repeat. Keep one typed length with pinned bytes. Access an
  element only inside the pin. Copy back only after observation. Use
  the selected context for an upload and retain submitted pins even
  when a later checkpoint fails. Freeze a recorded upload once into
  device storage. Use a byte kernel for a recorded copy or repeated
  element. Use device memset for a single byte where possible.
* gpu_schedule.mojo supplies recording, checkpoint, pointInfo, depend,
  claim, synchronize, inspect, capture, graphHome, replayGraph, transferFaults
  and clearFaults. At checkpoint record a device event after the
  optional hardware timestamp and pending fault transfer. Keep the
  ordered snapshots and submitted pins in the stream until claim.
  Publish the fault snapshot only after both copy and reset have
  succeeded. On either failure drain the attempted copy, keep issued
  owners and retry from the dirty slot. Keep clock storage and replays
  with issued pins through event completion even if recording fails
  or a point or graph is dropped. A retained replay holds the device
  graph and operands without a reference back to the queue.
  Detach only the prefix through this point. Keep its bytes and names
  on the owner. Drain abandoned entries before freeing them. Return the
  raw first code, text of its place and optional timestamp. The scoped
  builder calls the closure once without an executor parameter. The
  closed adapter lends any required executor only for that call.
  Clear the recording context on either exit. Propagate the original closure failure. Keep captured storage
  and the graph through replay. Transfer the raw fault slot and source
  places only when requested by the shared replay sequence.

Check all names, argument counts, owned results, library imports and
a concrete specialization against MAX 26.8 and Mojo 1.3. Check the
host cases with the shared compiler. A host-only compile cannot prove
device execution, the writer link or correct ordering on real streams.

### Memory, ordering and errors

A buffer of Plain T owns aligned device storage in the target layout.
Allocation checks the byte count before multiplying. The public count comes from the native view alone. Count, part start
and part length are uint32 elements. Check `start <= size` and
`length <= size - start` before offsetting. A zero-length part at the
end is valid. Every copy of a Buffer and every part keeps its allocation
alive. A view has a typed base pointer and its own count. A kernel gets
neither a host reference count nor an allocator.

`gpu.buffer<T>(values)` and `write(values)` accept list, array and slice
through a read-only slice. A transfer to the device snapshots caller
memory before returning. `empty<T>(count)` initializes all bytes to zero.
`fill(value)` writes each element in device order. For a multi-byte value
the first copy targets one element. The following kernel addresses the
whole selected part. `copyTo(other)` requires
equal counts. The same range does no work. A partially overlapping copy
uses a device temporary. A device-to-device transfer uses peer access
where available. Otherwise the source queue copies to pinned storage,
the destination waits for that transfer, and then the destination copies
from that storage. Both ends survive the transfer.

A device allocation is owned by MAX. On its own stream MAX releases
storage after prior uses. When a different stream uses the allocation,
remember that stream once on the allocation. At final release order the
home stream after each such stream. The queue that accepts a launch must
not block unrelated work on the home stream. If an event cannot be added
at release, synchronize the individual stream before freeing the storage. Hold the address owner through the enqueue. A recorded graph
retains every allocation it uses until its last replay finishes. No
borrowed CPU address crosses a wait.

`await buffer.read()` returns a list. `readInto(values: owned<T[]>)`
checks the existing length and returns that same owned list filled.
The caller can assign `values = await buffer.readInto(move(values))`.
`gpu.staging<T>(count)` makes a reusable pinned CPU buffer. Bounds
apply to every load and store. Its read and write overloads keep the
pinned allocation through completion. A write from ordinary memory
cannot observe a later mutation. Before a staging write can change
an in-flight source, detach the source. A Staging value has one owner.
Its load, store and count methods address elements. A transfer from it
uses a read-only loan. Store after a submitted write copies the previous
bytes into a fresh pinned region before changing them. A readInto consumes
the staging area and returns it only when the device is done with it.
Transfers use the staging area on its own stream.

`gpu.done()` waits for the work already submitted. A mark or read
waits through its place in the stream. Host waits record an event
at submission. The worker synchronizes that event and returns its
completion. The owner keeps all host storage through inspection, even
when submission fails or a waiter departs. No completion can write
into a departed caller.

A mark records the device event and an ordinal. Errors between marks
occupy successive snapshots only when there have been launches. Taking
a wait removes the snapshots up to that ordinal in submission order.
A mark without a waiter therefore loses no earlier error, and waiting
again cannot repeat an error. A read or done takes all earlier snapshots.

A stream has a zeroed error slot. `noted(at, code, place)` uses the first
successful atomic claim. Only that thread writes the place. The compiler
continues with a zero read, zero quotient or omitted store. A source
message, file and line belong to the entry for the place. A wait orders
a copy of the note and a reset ahead of later work. After completion the
first error becomes a task failure. Later work uses the cleared slot.
The note code distinguishes an index (1), integer division by zero (2),
an explicit failure (3), an invalid lane (4), numeric overflow or an
invalid shift (5), and an invalid conversion (6).
No device abort, exception unwinding or poisoned device follows a bad
index, zero divisor or explicit failure.

## Additional queues and features

`queue.mark()` records a point, `after(mark)` inserts a dependency without
blocking the host, and `await mark.reached()` waits for that point.
`await first.until(second)` returns nanoseconds of the same device.
On CUDA a single thread reads the NVIDIA global timer in nanoseconds,
then the stream copies that value into pinned memory before the event.
The other devices lack that clock here. Time across devices or backwards
in time is an error.
MAX 26.8 events carry no timestamps. With no usable clock the timing flag
is false. A request for unsupported timing fails before submission.

`gpu.record(queue => ...)` calls the author once with a queue recording
commands. The returned steps retain captured values and allocation
ownership. `gpu.replay(steps)` submits the graph on this device. Check
the device at replay. [MAX DeviceGraphBuilder](https://max.modular.com/api/mojo/max/gpu/host/device_graph/DeviceGraphBuilder/)
supplies a recording context, scoped to the callback. Tsonic captures
the supplied queue in a no-argument callback. Runs and copies submit
through the recording context. Allocations and snapshots use the ordinary
context. MAX 26.8 on CUDA executes a host-to-device copy made during
recording immediately. Only private immutable device scratch may take
that eager copy. A recorded kernel copies from scratch to the user buffer
on each replay. Device-only copies and fills use the same recorded byte
kernel. The graph retains input and output buffers and copy temporaries. A replay on another queue of the same device inserts a
dependency in each direction around the recorded stream. While recording, the queue rejects nested recording, host waits and copies
from or to another queue. Independent commands on other queues are
unaffected.
An error during capture releases the incomplete graph and leaves the
queue usable. Recording uses the MAX implementation on CUDA and HIP.

`gpu.limits` reports maximum group dimensions, thread dimensions, total
threads per group, shared bytes per group and device memory. Its fields
are groups and threads (Triple), threadsPerGroup and sharedBytes (uint32),
and memoryBytes (uint64). Device discovery queries the count once and
opens the requested device only when its number is in range. `gpu.has`
answers float64, float16, bfloat16, int64, atomicFloat, atomic64, waves,
print, timing, recording and reach from the device. Tiles are false.
An unknown feature is false. The selected branch of a kernel guards
its own requirements. A missing requirement raises an error naming
the feature before enqueue. The device page describes `at.has`.

## Algorithms

The algorithms are Tsonic over the same public operations as a client.
All take a Gpu or Queue as their first input. A function passed to an
algorithm is selected at the call and is subject to the device rules.
Each accessed operand belongs to the selected device. Work follows that
queue. A one-element reduction copies the element through the pairing
kernel, so it follows preceding writes on that queue and checks the device.
An empty operation accesses no operand and submits no kernel.

- `map(gpu, from, to, change)` and `zip(gpu, left, right, to, join)` write
  one value per input. Require equal counts and disjoint inputs and output.
- `reduce(gpu, values, identity, join)` combines adjacent entries and
  carries an odd tail to the next level. The associative join has the given
  identity. Operand order is fixed. A group combines a tile of up to 256
  consecutive values. Each lane combines two neighbors into one slot.
  A barrier separates levels. At each level only the first lane in a
  pair of runs reads the starts of both and writes their combined value
  to the first slot. No lane reads a slot that another writes in that
  level. A tail with no right run keeps its left value.
  The group size is a power of two up to 128 lanes, bounded by the x
  dimension, total thread limit and available shared bytes. The private
  `capacity` operation in platform:gpu reports how many elements of the selected
  native layout fit those bytes. Use the two-element operation if a tile
  does not fit. Tiles keep the same pairwise grouping as the two-element
  operation, including for floating point. Use a single workspace for the
  first two passes. Alternate disjoint parts as the runs get smaller.
  The same input and target give the same grouping on every run. The
  task returns the identity for an empty input. Sum, min and max take
  a numeric buffer and use that same reduction. An empty sum
  gives zero. An empty minimum or maximum is an error at the wait.
- `scan(gpu, values)` produces inclusive numeric prefix sums in a new
  buffer. Each pass adds the value one span to the left, using the previous
  pass for every input. The span doubles until it covers the whole buffer.
- `filter(gpu, values, keep)` records decisions, scans their counts and
  scatters into distinct positions in original order. Its task reads just
  the last count and returns the corresponding part of the output.
- `sort(gpu, values, less)` returns a sorted buffer. Each merge pass pairs
  adjacent runs. Each lane borrows its key once. Run widths are powers of two,
  so the lower bits give the offset and the next bit selects the right run.
  Each element finds its rank in the other run by binary
  search. Right elements follow equal left elements. The comparison must
  be a strict weak ordering. No pass writes to its input.
- `new Grid2(values, width, height)` and `new Grid3(values, width, height, depth)`
  use checked row-major dimensions over a Buffer, with x varying fastest.
  Multiply checks the inner dimension, loads pairs of eight-by-eight tiles
  with zero for missing elements and reaches both barriers uniformly.
  Express the column and line as the thread coordinates modulo eight.
  The launch already has that shape. The remainder exposes the range
  to the optimizer inside the separately compiled kernel.
  Transpose exchanges x and y. Both return Grid2 and need no matrix units.

## Performance checks

`test/cost/operations.ts` and `test/cost/checked.mojo` run the eleven
algorithms on the card with equal sizes, input values and operations.
Compare map, zip with SwiGLU, reduce, sum, min, max, scan, filter, sort,
transpose and tiled matrix multiplication. The implementations use the
same pairing order, scan strides, merge tie rule, shape checks and
bounds. Check the results outside the timed intervals. Wait for
completion on both sides before reading the clock. Each single-value
reduction returns the scalar and checks the note using two copies with one event
and one worker. Also show the handwritten synchronous time for a direct
read as a separate comparison.

`test/support/cost.mjs` runs the programs consecutively under one card
lock. After a warm-up it compares the best of fifteen times for each side
in microseconds per operation. Target
at most 1.10 times the corresponding handwritten Mojo time. A higher
limit requires a measured reason here and must not exceed 1.50.
The runner accepts `--cost` for these two optimized programs
and includes them in a full run. Set `TSONIC_GLOBALS_MOJO` for the clock
and console used by the client.

The original measurements used a GTX 1070 with Mojo 1.3 at -O3,
1,048,576 values and 1024 by 1024 matrices. After a warm-up these
historical ratios used the two medians over five rounds. For reductions, the direct
synchronous read took 59–60 µs and the checked asynchronous reference
took 70–79 µs. The package took 87–91 µs. Compare matching waits.

| Operation | Measured ratio | Limit | Cost included in the allowance |
| --- | ---: | ---: | --- |
| Map, zip with SwiGLU, multiply, scan | 1.003, 0.988, 1.003, 1.020 | 1.10 | Usual limit |
| Transpose | 1.164 | 1.40 | The public output buffer is cleared before the transpose writes it. |
| Reduce, sum, min, max | 1.102, 1.267, 1.288, 1.279 | 1.45 | The three launches check dynamic room and capture bounds, clear the workspace and return through an owned list and task. |
| Filter | 1.094 | 1.20 | Each pass uses cleared output and the selected count takes an asynchronous checked read. |
| Sort | 1.110 | 1.30 | The two cleared buffers and the checked comparison reads remain on every merge. |

## Tests

`test/native/checkpoint.mojo` runs on the CPU. Compile the queue's
checkpoint and claim partition against a context that fails copy, reset
or event recording. Retry, check each fault once in order and verify
the pins, clocks and recorded graphs remain owned.

`test/support/install.mjs` prepares a fresh project root. It installs
the published files in `node_modules/@tsonic/gpu` for both targets.
The Mojo fixture links the selected compiler, standard library and MAX.
Its conda records describe the minimum native versions from the package.
The separate installation trial exercises real Pixi resolution.

For a GeForce GTX 1070 (Pascal, `sm_61`), the assembler bundled with
Mojo 1.3.0 rejects the GPU name. Use CUDA 12.9.86 `ptxas` for this card.
The Python wheel `nvidia-cuda-nvcc-cu12==12.9.86` provides it under
`nvidia/cuda_nvcc/bin`. Set `CUDA_HOME` to the directory containing
that `bin` directory. Before building the clients, select the executable
for Mojo and check its version.

    export MODULAR_NVPTX_COMPILER_PATH="$CUDA_HOME/bin/ptxas"
    "$MODULAR_NVPTX_COMPILER_PATH" --version

`test/support/run.mjs` builds against the installed package and checks
status, result and diagnostic. `test/support/structure.mjs` checks file
ownership, limits, import edges and public roots. It reads TypeScript
from TSONIC_ROOT (default ../../../compilers/shared from the package root).
`test/support/mojo.mjs` is the unchanged globals-js helper for Mojo
structure checks. Clients in test/host, test/kernel and test/algorithms build for both
targets except those marked `.mojo.ts`. Only Mojo permits dropping an
owned pending task. Its separate test drops a read and checks that the
next read completes. A shared client holds the read across a timer and
then awaits it. Both targets receive the same npm files for each Tsonic
package in their project. The installer also installs `TSONIC_SIMD`, by default the sibling `simd` package. JavaScript runs discovery, numbers, vectors,
conversions and slices. The remaining
programs require the device. Mojo runs each plus the standalone programs
in test/native. The wait case uses the Node timers provider. The scripts
take TSONIC_JS, TSONIC_MOJO_COMMAND, GPU_MOJO (or TSONIC_MOJO),
TSONIC_NODE_JS, TSONIC_NODE_MOJO and TSONIC_RUNTIME. Outside the pool, use
an absolute TSONIC_GPU_LOCK shared by all processes using the card.
Set TSONIC_POOL to the shared admission command when running on a
shared host. The --pool option requires that setting. Builds use two
slots and up to 6 GiB. Device access is exclusive for execution only.
Each command has a time, output and memory bound. Node reports each failure and
continues with independent clients. The command accepts one target
(--js, --mojo, --native) and names without extensions to restrict a rerun. A native-only
capability with no corresponding hardware is compiled and recorded as
unexecuted. Report executed successes, compiled-only programs, failures
and skipped programs separately. A compiled program with no execution
does not count as a passed execution. Neither the host nor JavaScript
emulates a GPU.

| Section | Operations | Owner | Program under test |
| --- | --- | --- | --- |
| 3 | first, all, no-device discovery and first program | core, memory | `test/host/discovery.ts`, `test/host/scale.ts` |
| 5 | each, eachPlane, eachSpace, exact coverage, extent, index order and complete group operations | native, shape, device | `test/host/positions.ts`, `test/kernel/complete.ts` |
| 5 | line, plane, space, run, bad dimensions and group limits | shape, native | `test/host/grid.ts` |
| 6 | buffer, empty, read, readInto, write, fill, list, fixed array, slice and overlapping single-value reads | buffer, memory | `test/host/transfers.ts` |
| 6 | part, copyTo, overlap and invalid bounds | buffer, transfer | `test/host/parts.ts` |
| 6 | staging, snapshot and pending lifetime | transfer | `test/host/staging.ts` |
| 6, 9 | done, dropped wait, timer progress, first note, a lane fault before a group barrier, source line, post-barrier results and recovery | memory, native | `test/host/waits.ts`, `test/host/abandon.mojo.ts`, `test/host/errors.ts` |
| 7 | captured aliases, foreign views, static and dynamic room | native, memory | `test/host/aliases.ts` |
| 12 | queue, queue.write, mark, reached, after and until | schedule, memory | `test/host/queues.ts` |
| 12 | record, replay, capture failure and retained operands | schedule | `test/host/recording.ts` |
| 12 | all, peer and staged copies between devices | memory | `test/host/devices.ts` |
| 13 | limits, has, selected requirements, missing features | memory, native | `test/host/features.ts` |
| 15 | map, zip, reduce, sum, min, max, scan, ordered records, partial tiles and repeatable floating point | algorithms/linear | `test/algorithms/linear.ts` |
| 15 | filter, sort, stable ties and empty input | algorithms/order | `test/algorithms/order.ts` |
| 15 | multiply, transpose, Grid2, Grid3 and non-square edges | algorithms/matrix | `test/algorithms/matrix.ts` |
| 15 | three matrix products with SwiGLU and ReLU in the handbook layer, each value within 0.00001 of the reference | algorithms/matrix, algorithms/linear, math | `test/algorithms/layer.ts` |

The accepted forms and refusals for language features have their own
shared compiler corpus. The package tests check resulting behavior.
