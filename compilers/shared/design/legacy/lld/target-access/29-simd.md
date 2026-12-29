# 29. Vectors on the processor

[Arrays, lists and slices](../17-arrays.md) · [Kernels](../25-kernels.md)

See [target coverage](../../../../../../docs/handbook/reference/targets.md#which-features-can-i-use) for platform support.

## 1. One pair of types

Import `Vector` and `Mask` from `@tsonic/simd`. The package is an ordinary
Tsonic library. It uses no new language syntax. The package has no GPU
or MAX dependency. The kernel and host use the same declaration.
A caller can pass a CPU vector to a GPU buffer without a conversion.
Both types implement `Plain` and `Copy`.

`Vector<T, N>` has a numeric element type and a `comptime<uint32>` length.
The ordinary rules for a fixed array of that length apply. Constructors
accept a fixed array of N values or a single value to repeat. The vector
owns its values. A later write to the input has no effect. `count()`
returns N. `get(i)` checks the index in Tsonic and reads one lane. An
invalid index raises the ordinary array fault. `lanes()` returns
an independent fixed array of all N values.

`Mask<N>` takes N bytes. `get(i)` is true for any nonzero byte. `bytes()`
returns the fixed array by value. Comparisons produce only zero and one.

## 2. Moving values and computing with them

`Vector.load<T, N>(values, start)` reads a `Slice<T>`. The operation
`v.store(values, start)` writes a `mut<Slice<T>>`. These host operations
check the complete range before any memory access. Refuse a start greater
than the count or a length greater than the count minus the start. A failed
store leaves the whole destination unchanged. The offset counts elements
from the start of this slice. There is no vector alignment precondition.
No address survives the call. On a device a vector is an element of the
same ordinary buffers as the other plain types.

For `Vector.loadAt<T, N>(values, start)` and `v.storeAt(values, start)` the caller
must establish the same range and wrap the call in `unsafe(() => …)`.
The caller guarantees that `start <= values.count` and
`N <= values.count - start` at that call. These library operations have
no check, including in `--test` builds. The test mode of [part 28](28-access.md)
applies to the language subscript itself.

| Operation | Result |
| --- | --- |
| `+`, `-`, `*`, `/` | Corresponding scalar operations in the same type, including integer wrapping and checked division. |
| `a.less(b)`, `a.equal(b)` | A mask from the scalar comparison in each lane. |
| `a.choose(mask, b)` | Take the lane of a on true and the lane of b on false. |
| `a.multiplyAdd(b, c)` | The product of a and b plus c. Integers wrap at the lane width. As in `gpu:math`, floating operations may fuse. JavaScript rounds the product and the sum to the lane type. The bfloat16 fallback rounds the product and the sum. |
| `sum()`, `dot(other)` | Add in increasing lane order starting from zero. Dot first multiplies corresponding lanes. |
| `min()`, `max()` | Start at lane zero and take each strict improvement or NaN. On an empty vector the read of lane zero fails. |
| `cast<U>()` | Apply the ordinary [numeric conversion](../../../../../../docs/language/VALUES.md) to every lane. |

All binary vector inputs have the same shape and element type. The
ordinary type checker enforces this. A comparison returns a mask of
that length. The scalar operators for NaN and signed zero still apply.

## 3. Whole numbers, permutations and indexed access

The root exports whole-number functions with the same type and count
on both sides. `bitAnd`, `bitOr`, `bitXor` and `bitNot` operate at lane width.
`shiftLeft`, `shiftRight` and `shiftRightUnsigned` take one `uint32` distance
for all lanes. As with `<<`, `>>` and `>>>`, the distance must be below the
width. `saturatingAdd` and `saturatingSubtract` clamp each mathematical
result to the range of the lane type. All nine take whole-number vectors
only. A mask has `any()`, `all()` and `count()`. Count the true lanes.
On an empty mask these give false, true and zero.

`v.shuffle(positions)` takes N positions as a `uint32[N]`. A constant
permutation can be written as `const p: uint32[3] = comptime([2, 0, 1]);`
followed by `v.shuffle(p)`.
`v.shuffle(w, positions)` numbers the lanes of v followed by those of w.
Positions may repeat. Any position outside the selected inputs fails.

`Vector.gather<T, N>(source, positions)` and
`v.scatter(destination, positions)` index a slice with a `Vector<uint32, N>`.
`Vector.maskedLoad<T, N>(source, start, mask, fallback)` reads element
start + i only on a true lane. The other lanes keep the corresponding
values of the fallback vector. `v.maskedStore(destination, start, mask)`
writes only the true lanes. No access is needed for an all-false mask.
Check all active positions before access, without wrapping the sum.
A failed check changes no destination element. Writes go in increasing
lane order, so the last lane wins at a repeated scatter position.

The four forms ending in `At` require an `unsafe` call. Their caller must
establish the same in-range positions for all active lanes.
`scatterAt`, `maskedLoadAt` and `maskedStoreAt` use the acknowledged
subscripts of [part 28](28-access.md), so `--test` rechecks those accesses.
`gatherAt` passes positions directly to the native gather. Like `loadAt`
and `storeAt` it has no language subscript for `--test` to check.
The ordinary checked forms use the same Tsonic range checks on every target.

The native register width is unavailable as a Tsonic constant. Mojo
chooses it for the target when it builds the generated program.

## 4. Representation and checks

The package sources in `libs/packages/simd` own the contract. The root exports
the two types and the whole-number operations from `src/whole.ts`. The implementation in `src/vector.ts` owns the checks and
the order of the reductions. The private `Packed` value and operations
carry their `native` contracts in `src/vector.ts`. They receive a checked
range, never replace a slice and never keep an input.

The private operations `within`, `masked` and `Packed.ordered`
let Mojo test a block of positions by its maximum, read a checked
mask without reading inactive positions and accumulate short vectors
in registers in increasing order. An empty block fits and has sum
zero. Skip an all-false block before forming an address. Keep the
position diagnostic and the checks of the mask in `vector.ts`.
The explicit `maskedLoadAt` still uses language subscripts so
`--test` checks the caller's assertion.

`src/vector.mojo` shares `numeric_type` from `tsonic_runtime.number` with
the kernel operations of `@tsonic/gpu`. It uses native SIMD operations on power-of-two blocks
and handles the remaining lanes without reading padding. The storage is
exactly N consecutive elements. The same alignment as a scalar suffices.
`src/vector.mjs` uses the appropriate typed array and operates lane by
lane. The numeric kind is explicit where JavaScript erases it.
Conversions, checked division and the bfloat16 fallback use ordinary
Tsonic arithmetic. A target-specific instruction belongs in the library
of that target.

Installed clients cover every element type, odd and even lane counts,
full and partial slices, the last valid offset, a failed store, masks,
arithmetic, conversion and reduction order. Check the two permutations,
signed and unsigned saturation, bit operations, sparse masks, repeated
indices, refusal of all six unacknowledged calls and unchanged bytes
on a failed write. A GPU client imports both
module paths and transfers vectors. The CPU comparisons time a dot
product, multiply-add, shuffle, saturating addition and masked load
against the same operations
written by hand on each target. Inspect the generated machine instructions
for eight-lane bitwise AND, left shift, saturating addition, shuffle of
constant positions and gather. Use native Mojo operations when ordinary
loops leave lanes scalar despite hardware support. Compare checked
against checked and unchecked against unchecked. Verify the results of every run.
Use the [shared measurement rule](../12-cases.md#cost-on-each-target) on native vector targets.
JavaScript has no time limit for these operations. Node executes scalar operations
on typed arrays, so these vectors serve portability and can be much slower than a loop.
