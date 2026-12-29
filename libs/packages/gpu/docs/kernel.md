# Kernel operations

## Files

Paths and import edges use the same form as the [host inventory](../design/LLD.md).
A module owns the files in its row. Its imports are the union of the
Tsonic, JavaScript and Mojo edges. Paths are relative to `src`.

| Files | Owner | Imports within the package |
| --- | --- | --- |
| `device.mojo` | Frozen device instructions for the common declarations | shape, memory, atomics, cooperate |
| `atomics.mojo` | Atomic updates | none |
| `cooperate.mojo` | Wave and group operations | memory |
| `math.ts` | gpu:math | scalar |
| `scalar.ts`, `scalar.js.ts`, `scalar.mojo.ts` | Scalar signatures and target adapters | math.mojo, scalar-host |
| `math.mojo` | Mojo scalar operations | none |
| `scalar-host.js`, `scalar-host.d.ts` | JavaScript scalar operations | none |
| `small.ts` | Float8 and Int4x2 | none |

## Positions

`gpu:core` exports `At` and `Wave` from `src/device.ts`. They are native
values in `platform/mojo/src/native/gpu_memory.mojo` with visible read-only fields. No constructor
is available to an application. The launch constructs one `At(grid, note)`
per thread. The positions are independent on copy. The private error
note belongs to the launch and is shared. Nothing in a kernel takes an
event loop, allocates on a heap, or raises.

On NVIDIA, AMD and Apple the native constructor reads
[the MAX 26.8 indices](https://max.modular.com/api/mojo/max/gpu/)
`global_idx`, `block_idx` and `thread_idx` for `global`, `group` and
`thread`. `grid` exposes the launch groups and threads. Before calling
a kernel, `active()` checks the three global coordinates against the
logical extents. `index` counts x first, then y, then z within these
extents, independent of padding. The host checks each extent and the
product for overflow. Only the readonly fields `group`, `grid` and
`wave.size` promise a uniform result within their group. Positions require no feature. Compare every
position on an uneven plane and a three-dimensional grid, including
the first and last active threads. Test a 257-element launch and an
uneven plane with barriers and whole-group sums. Both must expose
exactly the launched extent and include every group member.

`wave` needs the waves feature on use. Its lane and index are the
remainder and quotient of the linear thread index within its group
by [WARP_SIZE](https://max.modular.com/api/mojo/max/gpu/globals/).
Test a multidimensional group crossing a wave boundary and compare
every lane. The size comes from the target, including 64 for AMD
CDNA3 and CDNA4.

## Reading and writing

`common/src/gpu/device.ts` declares positions, access and synchronization.
Its native attributes give each device operation its role. The
compiler checks uses of the same buffer and the launch compares captured
views before submission. A buffer argument to a device operation reaches
Mojo as `View[T]`, a pointer to the allocation in global device memory
and a 32-bit count. The view carries the address space across the launch.
Its data accessor converts the pointer for spans and cells. These
conversions apply only to addresses from device allocations. A room reaches it
as `Room[T]`, a byte offset and an element count. All operations below are
device functions on NVIDIA, AMD and Apple.

| Tsonic | Implementation in `platform/mojo/src/native/gpu_memory.mojo` | Check |
| --- | --- | --- |
| `at.read(buffer)` | lend an immutable `Span` for the view | compare a whole view and a part, including an empty part |
| `at.set(buffer, value)` | check `index` against the view count before storing | use a shorter output, check the note and the next run |
| `at.cells(buffer)` | wrap the view and note, without copying data | write in reverse, read by index |
| `cells.load(i)` and `store(i, value)` | check before forming an address | try count, zero on empty, and the largest index |
| `cells.loadAt(i)` and `storeAt(i, value)` | the same pointer operations without the comparison | compare valid indices with the checked pair, refuse use outside `unsafe` |
| `at.shared<T, N>()` | one typed group array for each static call site, with that site's number as the last compile-time argument | use two arrays of the same size in the same kernel |
| `at.shared(room)` | The `cells` role marks the room active in this variant. Offset a [dynamic shared allocation](https://max.modular.com/gpu/memory/) in bytes, then use the element type | give two rooms different offsets, including a nonzero aligned offset |
| `at.barrier()` | [MAX block barrier](https://max.modular.com/api/mojo/max/gpu/sync/sync/barrier/) | reverse the elements inside a group, refuse a divergent call |
| `at.fence()` | order this thread's writes for the device, without waiting for another group | publish data then an atomic flag |
| `at.has(feature)` | constant chosen by the target | omit an unsupported branch |
| `at.fail(text)` | the emitter replaces a literal message with its recorded site | fail, finish a barrier, wait for the error, then run again |

A checked index outside the count records code 1 with the location of the
call. An invalid load returns the all-zero bits of the plain type. Invalid
writes do nothing. Division by zero, a program failure and an invalid lane
use codes 2, 3 and 4. Only the first note is kept. The check for a slice
index belongs to the compiler. Native cells check their own indices. The
shared address stays in its own address space, including on Metal. Shared
memory is uninitialized. The program writes it before reading it.

A valid load returns the value immediately. Construct the zero value
only on a rejected load. Clear scalar bytes at compile time so no
byte loop or element-zero access is needed. The same rule holds when
the count is zero. To record the first error use a single strong
comparison on NVIDIA and retry a spurious weak failure on the other
targets. The winning lane writes the location.

The native calls neither raise nor call out. Thread positions and copied
descriptors belong to the caller. The note and atomic cells use atomic
updates. Other accesses affect only the chosen element, whose type is
plain. A concurrent store without synchronization can produce mixed bits.

## Atomic operations

`platform/mojo/src/native/gpu_memory.mojo` uses [Mojo atomic operations](https://github.com/modular/modular/blob/max/v26.8.0/Mojo/stdlib/std/atomic/atomic.mojo)
on the element in its own address space. All return the old value. Check
the index first as for `load`, including the zero result for an invalid
index. Test the returned values of every operation, failed and successful
comparisons, a histogram with colliding updates, and updates within a group.

| Cells operation | Native operation |
| --- | --- |
| `add`, `subtract` | fetch and add, negating the argument for subtraction |
| `min`, `max` | compare and exchange until this value is installed or already current |
| `and`, `or`, `xor` | compare and exchange on integer bits |
| `exchange` | compare and exchange until the replacement succeeds |
| `compareExchange` | one strong comparison, returning the observed value on either outcome |

The 32-bit signed and unsigned integer forms need no feature. Integer
64-bit forms require `atomic64`, and arithmetic or exchange of `float32`
requires `atomicFloat`. The `atomicBits` role for and, or and xor requires
a 32-bit or 64-bit integer. Other atomic updates use the `atomic` role,
which also accepts float32. The shared checker refuses unsupported
element types with KERNEL02 at the call. These restrictions do not apply
to plain loads and stores. The native comparison uses bits even with
floating-point arguments.

## Device coverage

`test/native/kernel.mojo` checks all coordinates in a padded space,
independence of same-sized static tiles, room offsets, visibility through
a barrier, previous values of atomic operations, colliding updates across
groups, comparison of signed zero and NaN bits, a record transfer
and the first note for an invalid index. It checks that a zero-length
view over a nonzero value still gives zero on a rejected load. It reuses the device after
the error. It runs on a physical card. Cross-compilation checks target
availability separately from execution.

The Mojo queue and device operations share their coordinates and memory layout. The native class
fields use the same names as the declarations, with no application
constructor. `platform/mojo/src/native/gpu_memory.mojo` uses the standard library and `tsonic_runtime.number.numeric_type`. The
shared address keeps the shared space through reads and writes. For
plain records the transfer copies exactly the bytes of the type, with no
application copy, destructor or implicit conversion.

All three platforms use relaxed element operations and a sequential
fence. MAX 26.8 exposes `threadfence` only on NVIDIA. The common
`std.atomic.fence` with sequential ordering works on earlier Metal
targets where acquire-release fences are unavailable. Metal requires
weak comparison. Retry while the observed bits equal the expected bits,
including floating-point NaNs and signed zero. This gives the strong
operation to the caller. MAX `min` and `max` atomics have no old-value
result. The same comparison loop supplies that result on every device.

## Waves and groups

The numeric operations accept any of the twelve scalar numbers. The two
bit operations accept integers. `tsonic_runtime.number.numeric_type` maps the declared
numeric parameter to its Mojo scalar kind. Atomics, collectives and vectors use that same mapping. `platform/mojo/src/native/gpu_memory.mojo` defines the methods and exchanges the values. All methods run
on the device, take the caller's position and return a scalar. Only
`join` calls user code, a statically bound device function.

A wave operation includes the lanes executing it together. For CUDA
[the target's active mask](https://github.com/llvm/llvm-project/blob/main/llvm/include/llvm/IR/IntrinsicsNVVM.td)
selects the participants before voting. MAX's 32-bit CUDA vote uses a
full mask, so the vote here passes the current mask to the same
`llvm.nvvm.vote.ballot.sync` intrinsic. HIP and Metal use MAX's vote.
All three use [MAX shuffles](https://max.modular.com/api/mojo/max/gpu/primitives/warp/).
A 32-lane wave zeroes the high half of a vote. A lane never reads from
a partially participating wave without testing membership.

| Operation | Result |
| --- | --- |
| `wave.sum`, `min`, `max`, `and`, `or` | Combine active values. For a prefix of lanes double the stride at each step. Otherwise visit the set bits of the mask. |
| `wave.scan` | Sum of the participating lanes before the caller. The first has zero. |
| `wave.any`, `all`, `votes` | Whether any or all participants agree, or their uint64 bit mask. |
| `wave.from`, `first`, `up`, `down`, `swap` | Select a lane by number, first participant, subtraction, addition or exclusive or. An inactive or out-of-range selection records code 4 and gives zero. |
| `wave.join(value, combine)` | Fold in lane order. The native input has a concrete `Combine` with associated scalar `T` and `call(a, b)`. Each lane uses its own capture. |
| `at.sum`, `min`, `max`, `scan` | Combine the whole group. Store one subtotal per wave. The first wave combines the subtotals and supplies each wave with the result or its exclusive offset. |
| `at.from(value, thread)` | Broadcast the given linear thread's value. The index may differ per caller. An invalid index records code 4 and gives zero. |

The group operations carry the barrier rule. A barrier precedes every
read from other waves' scratch storage and precedes its reuse. On the
three targets a group has at most 1024 threads. At 32 lanes or more
this needs at most 32 subtotals. The broadcast needs one value per
thread. Wave operations allocate no shared storage.

`test/native/waves.mojo` covers a multidimensional group spanning a
wave boundary, a final partial wave, alternating participants, votes,
lane exchanges, an inactive source, a custom combine, and all group
operations. A bad lane does not skip a later barrier.

## Scalar math

The public `gpu:math` overloads in `src/math.ts` preserve the input
format. Single and double precision have separate native functions. For
both 16-bit formats a Tsonic wrapper widens to float32, calls the single
precision operation and rounds the answer back to the input format.

| Operations | Native body |
| --- | --- |
| `sqrt`, `rsqrt`, `exp`, `exp2`, `log`, `log2`, `log10`, `sin`, `cos`, `tanh`, `pow` | `src/math.mojo` calls `std.math`. On Nvidia devices Float32 `tanh` uses the equivalent negative-exponent `expm1` form. It handles small arguments without subtracting nearly equal values and runs on devices without the PTX `tanh` instruction. `src/scalar-host.js` calls JavaScript Math with reciprocal square root and base-two exponential expressed using square root and power. |
| `floor`, `ceil`, `trunc`, `fma` | The same. Mojo has fused multiply-add. JavaScript computes the product and the sum with the ordinary number operations. |
| `abs`, `min`, `max` | Ordinary numeric operations of Tsonic, also for the eight integer types. The signed minimum wraps under negation. A NaN input propagates. Equal inputs to min and max give the first. |

The internal module `src/scalar.ts` pairs each operation with its result
format. The target files explicitly import the native operations. The
Mojo reader must establish the device and thread guarantees below.
The JavaScript single precision functions
round with Math.fround. There are no heap values, hidden failures or
retained inputs. Each operation is callable on any thread and uniform
for the same arguments. Domain errors such as a negative square root
produce a floating-point result, including NaN. Last digits may vary by
device. The ordinary feature checks apply to each type.

## Packed numbers

`src/small.ts` exports the two one-byte formats through `gpu:core`.
The constructor takes the raw bits. These plain values carry neither
cleanup nor state beyond the byte. They have conversions only.

`Float8.from(float32)` uses E4M3FN with bias 7, nearest ties to even,
minimum subnormal 2⁻⁹, signed zero, saturation at ±448 including
infinities and a NaN at magnitude 127. `value()` returns float32.
`Int4x2.from(low, high)` takes two int8 values, keeping the low four
bits of each. `low()` and `high()` sign extend their nibbles to int8.

`test/kernel/numbers.ts` compares exact powers, elementary values and
small-format rounding on the CPU and, if present, on a device. It
enumerates all byte encodings, checks the two NaNs independently,
ties, signed zero, saturation and both signed nibbles.

## Vectors

Import `Vector<T, N>` and `Mask<N>` from
[the SIMD package](../../simd/design/LLD.md). A GPU buffer accepts
the same values as a processor. Both are plain and implicitly copyable.
Only the host operations on slices are unavailable in a device function.

`test/kernel/vectors.ts` uses one type throughout. It checks arrays and repeated values, arithmetic,
dot, reductions, comparisons, selection, conversions, and a width that
is not a power of two. It also transfers a vector as an element of a
device buffer and uses a reduction from the kernel.

## Kernel error cases

| Program | Checks |
| --- | --- |
| `test/kernel/conversion.ts` | Conversion failures, checked arithmetic, excessive shifts, corresponding host errors and a clean launch after a bad one |
| `test/kernel/slices.ts` | Slice endpoints, split bounds, inverted ranges and corresponding host errors |

## Device algorithms in common

Keep the existing outside At, Wave and Cells identities. Preserve the
gpu.at field order, feature checks, uniform fields, devicePlace and
barrier facts at each public call. Use ordinary functions below those
entries in common/src/gpu. Pass the original place through checked
selection. Attribute failures to that place. No source constructor for
At and no duplicate position record.

* Position uses x first. Use the logical extent to test all three
  coordinates before entering the kernel. The physical thread index
  and count use the group dimensions. Derive lane and wave from the
  actual uniform width. Reject up before unsigned subtraction. Bound
  down before addition. Test membership before shifting a bit.
* Vote once to capture the participants. Pass that same mask to every
  physical shuffle. Every participating lane executes the shuffle even
  if its requested source is invalid. In that case read self, record
  code 4 at the original call and return zero. A join folds set bits
  in increasing order using the caller's concrete function. Sparse
  scans add only earlier lanes. For a contiguous low prefix double
  the stride up to the physical width, combining previous then current.
  A scan reads the preceding prefix or zero. A reduction broadcasts
  the last active lane. Keep the input number type throughout.
* A group gets typed scratch for its own site. Store one subtotal per
  wave including the partial last wave. After the first barrier the
  first wave combines those entries. After the second, every thread
  reads its wave result. All reach a third barrier before reuse.
  For an exclusive scan add the prior wave total to the local prefix.
  For broadcast, write every thread, synchronize, select the source
  or record the original error and synchronize again. Keep both
  barriers even for a bad thread. Use at most 32 subtotals or 1024
  broadcast cells. Do not require a public wave feature for a group.
* Arithmetic, predicates and bounds belong to these source functions.
  Only actual register reads, masked ballot and shuffle, bit counts,
  representation access, per-site storage, atomic fault recording,
  synchronization and selected native math require device bindings.

Check both widths, partial and sparse participation, lane 63, signed
and unsigned wrap, argument order, noncommutative joins, every
barrier on invalid selection, caller site identity and two simultaneous
scratch sites. Retain current physical bindings until selected device
calls pass the same cases.

### Device access and single precision tanh

Use the count of the actual view or room. Check index < count once
before an address, load, update or store. A bad access records code 1
at the original site. A failed read or update returns the zero of the
selected representation. A failed set or store makes no write. Keep
unchecked loadAt and storeAt private to the proven branch or an
explicit unsafe caller. The hardware supplies the physical operation
and the representation zero. Keep full width unsigned indices.

Reuse the existing numeric min and max bodies for comparisons with
the same semantics. Use direct numeric sum and integer and/or at the
selected width. Preserve the order of each combine. On NVIDIA only,
the float32 tanh body returns either signed zero unchanged. Otherwise
evaluate m = expm1(-2 * abs(x)) once at float32 precision. Divide m
for a negative input or its negation otherwise by 2 + m. The binding
selects the device variant. Keep the other native tanh calls and the
single fused operation for fma. Check both zero signs, small arguments,
infinities, NaN and the saturation tails against the original formula.

### Inputs to the ordinary device functions

In common/src/gpu use position for coordinates and lane selection,
cooperate for masked wave operations, group for the group phases,
access for the bounds decision and math for the single precision
NVIDIA formula. Keep this separation below the existing public entries.

Only the selected binding has the view's count, the site's allocation,
the note and the address operations together. Give the ordinary
functions typed operations for reads, writes and atomics on that
specific storage. Calling a free function with an invented count
must never give unchecked access to arbitrary Cells. No ordinary
helper grants this authority. Use the original physical width and
one ballot before lane selection. Get first and last participants
from trailing and leading zeros of the nonempty 64-bit mask.
A single lane has its own value as the first. Never shift by 64.
The ordered join calls its combine in increasing lane order.

On NVIDIA the selected MAX 26.8 device implementation refuses
sin(float64) and cos(float64). Report the operation, precision
and target at the requesting call before emitting an unusable
kernel. Do not change precision or synthesize a formula. This
restriction concerns the two device bindings alone. Retain both
ordinary overloads, other targets and the host calls.
