---
title: "Vectors on the CPU"
description: "Load a group of elements, operate on its lanes and store the result."
spec: ["lld/target-access/29-simd.md"]
---

## Choose an implementation

Install `@tsonic/simd` with npm for all four targets. A vector has a
fixed number of elements. A single operation in Tsonic can take several machine
instructions.

| Target | Platform setup and execution |
| --- | --- |
| [JavaScript](../javascript/build.md) | Node runs the operations one element at a time. Use an ordinary loop when speed matters. |
| [Mojo](../mojo/build.md) | The CPU implementation uses Mojo SIMD types. It needs no GPU. |
| [C#](../csharp/libraries.md) | Run `dotnet add reference node_modules/@tsonic/simd/simd.csproj`, then `dotnet restore`. Hardware acceleration depends on the processor, operation and element type. |
| [Rust](../rust/libraries.md) | Run `cargo add --path node_modules/@tsonic/simd`, then `cargo fetch`. The crate uses fixed arrays. The optimizer can combine operations on adjacent elements in a release build. |

To compare a loop and a vector operation, check their answers on the
same input first. Measure the calculation separately from reading the
input and printing the result. Use optimized builds on the same machine.

## Load a vector

The number of lanes is part of the type. A load copies the elements, so later changes to the source do not
change the vector.

```ts {file="dot.ts" call="invoice()" gives="26"}
import { Vector } from "@tsonic/simd";

export function invoice(): int32 {
    const prices: int32[] = [4, 6, 3, 2];
    const units: int32[] = [2, 1, 2, 3];
    const a = Vector.load<int32, 4>(prices, 0);
    const b = Vector.load<int32, 4>(units, 0);
    return a.dot(b);
}
```

The four products are 8, 6, 6 and 6. The dot product adds them in lane
order. Use `sum()` to add lanes without multiplying.

## Write a complete group

```ts {file="raise.ts" call="example()" gives="8"}
import { Vector } from "@tsonic/simd";

export function example(): int32 {
    let values: int32[] = [2, 3, 4, 5, 6];
    const block = Vector.load<int32, 4>(values, 1);
    const scale = new Vector<int32, 4>(2);
    const changed = block * scale;
    changed.store(values, 1);
    return values[2];
}
```

The offset counts elements from the start of the slice. Both operations
check the whole range first. A failed store changes no elements. When
the last group is short, finish with an ordinary loop.

For `Vector.loadAt` and `storeAt`, wrap the call in `unsafe(() => …)`.
First establish that the start is at most the count and that the lane
count fits in the remaining elements. These calls stay unchecked even
with `--test`.

## Select lanes

Use `a.less(b)` or `a.equal(b)` to obtain a mask. The expression
`a.choose(mask, b)` takes a lane from `a` where the mask is true and
from `b` elsewhere. A vector operation can use several instructions.
The floating-point operation `a.multiplyAdd(b, c)` can fuse its product
and sum, so the last bits can differ across machines.

The [GPU library](../gpu/layer.md) exports the same vector and mask
types from `gpu:core`. CPU vectors alone need no GPU device.

## Work with integer lanes

Use `bitAnd`, `bitOr`, `bitXor` and `bitNot` to change individual bits.
The methods `shiftLeft`, `shiftRight` and `shiftRightUnsigned` take one
`uint32` distance for every lane. It must be smaller than the lane width.
Use `saturatingAdd` and `saturatingSubtract` to clamp a result at the
limits of its lane type. For example, adding 20 to 250 in a saturating
`uint8` lane gives 255.

## Rearrange lanes and select addresses

For three lanes, `v.shuffle(comptime([2, 0, 1]))` places the last lane
first. In `v.shuffle(w, positions)` the positions count from zero through
the lanes of `v` and then those of `w`. A position can occur more than
once. A position outside the inputs fails.

Use `Vector.gather<T, N>(source, positions)` to read at N separate
indices. The positions form a `Vector<uint32, N>`. The reverse operation
is `v.scatter(destination, positions)`. If two lanes write to the same
position, the higher lane number wins.

A mask's `any()`, `all()` and `count()` tell you whether any lanes are
true, whether every lane is true and how many are true. An empty mask
gives false, true and zero respectively.

Use `Vector.maskedLoad<T, N>(source, start, mask, fallback)` for a short
last group. Lane i reads at start + i only when its mask is true.
Otherwise it takes the corresponding lane from `fallback`.
`v.maskedStore(destination, start, mask)` leaves the other positions
untouched. Both scatter and masked store check all active indices before
the first write.

The variants `gatherAt`, `scatterAt`, `maskedLoadAt` and `maskedStoreAt`
require `unsafe`. Prove that each active position is in bounds before the
call. With `--test` the compiler rechecks the subscripts in `scatterAt`,
`maskedLoadAt` and `maskedStoreAt`. The native read in `gatherAt` stays
unchecked. Use `gather` when you need the library to check the indices.
